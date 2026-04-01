import {
  findCombatPath,
  getCombatantCell,
  getGridDistanceCells,
  getGridDistanceFeet,
  hasLineOfSight,
  isCombatCellWalkable,
  syncCombatantPositionFields,
  trimPathToMovement,
} from "./board";
import { applyDamageToCombatant } from "./formations";
import { getActiveArmorClass, getLivingBySide, getSaveBonus } from "./helpers";
import { rollDie, rollDice } from "./dice";
import { completeEncounter, writeEvent } from "./encounterState";
import { advanceToNextCombatant } from "./state";
import { getSceneMapInstance } from "../world/mapInstances";
import { getRuntimeMapForEncounter } from "../world/levelRuntime";

export function getNearestEnemy(actor, combatants, side) {
  const candidates = combatants.filter(
    (combatant) => combatant.side === side && !combatant.isDead && combatant.currentHp > 0,
  );
  if (!candidates.length) {
    return null;
  }
  return candidates.reduce((closest, candidate) => {
    const closestDistance = getGridDistanceFeet(closest, actor);
    const candidateDistance = getGridDistanceFeet(candidate, actor);
    if (candidateDistance < closestDistance) {
      return candidate;
    }
    if (candidateDistance === closestDistance && candidate.currentHp < closest.currentHp) {
      return candidate;
    }
    return closest;
  }, candidates[0]);
}

function buildApproachCandidates(mapInstance, target, combatants, actorId, desiredRangeFeet) {
  const rangeCells = Math.max(1, Math.ceil(desiredRangeFeet / 5));
  const targetCell = getCombatantCell(target);
  const candidates = [];

  for (let y = targetCell.y - rangeCells; y <= targetCell.y + rangeCells; y += 1) {
    for (let x = targetCell.x - rangeCells; x <= targetCell.x + rangeCells; x += 1) {
      if (getGridDistanceCells({ x, y }, targetCell) > rangeCells) {
        continue;
      }
      if (
        !isCombatCellWalkable({
          mapInstance,
          x,
          y,
          combatants,
          ignoreCombatantId: actorId,
        })
      ) {
        continue;
      }
      candidates.push({ x, y });
    }
  }

  return candidates;
}

function findBestApproachPath(mapInstance, actor, target, combatants, desiredRangeFeet) {
  const actorCell = getCombatantCell(actor);
  const candidates = buildApproachCandidates(
    mapInstance,
    target,
    combatants,
    actor._id,
    desiredRangeFeet,
  );
  let bestPath = null;

  for (const candidate of candidates) {
    const path = findCombatPath({
      mapInstance,
      combatants,
      start: actorCell,
      goal: candidate,
      ignoreCombatantId: actor._id,
    });
    if (!path || path.length < 2) {
      continue;
    }
    if (!bestPath || path.length < bestPath.length) {
      bestPath = path;
    }
  }

  return bestPath;
}

export async function resolveEnemyTurn(ctx, encounterId, combatant) {
  const encounter = await ctx.db.get(encounterId);
  if (!encounter || encounter.status !== "active") {
    return null;
  }
  const combatants = await ctx.db
    .query("combatants")
    .withIndex("by_encounter", (q) => q.eq("encounterId", encounterId))
    .collect();
  const mapInstance =
    (await getRuntimeMapForEncounter(ctx, encounter)) ||
    (await getSceneMapInstance(ctx, encounter.sceneId));
  const target = getNearestEnemy(combatant, combatants, "party");
  if (!target) {
    const partyCombatants = combatants.filter((entry) => entry.side === "party" && !entry.isDead);
    if (!partyCombatants.length) {
      await completeEncounter(ctx, encounterId, "enemy", "The party has been routed.");
      return null;
    }
    return advanceToNextCombatant(ctx, encounterId);
  }

  const attackProfile = combatant.attackProfiles[0];
  const distance = getGridDistanceFeet(target, combatant);
  let nextCombatant = combatant;

  if (distance > attackProfile.rangeFeet) {
    const path = mapInstance
      ? findBestApproachPath(mapInstance, combatant, target, combatants, attackProfile.rangeFeet)
      : null;
    if (path?.length) {
      const trimmed = trimPathToMovement(
        path,
        combatant.movementRemainingFeet ?? combatant.speed,
      );
      if (trimmed.destination) {
        await ctx.db.patch(combatant._id, {
          ...syncCombatantPositionFields(trimmed.destination.x, trimmed.destination.y),
          movementRemainingFeet: Math.max(
            0,
            (combatant.movementRemainingFeet ?? combatant.speed) - trimmed.feetUsed,
          ),
          updatedAt: Date.now(),
        });
        nextCombatant = {
          ...combatant,
          ...syncCombatantPositionFields(trimmed.destination.x, trimmed.destination.y),
          movementRemainingFeet: Math.max(
            0,
            (combatant.movementRemainingFeet ?? combatant.speed) - trimmed.feetUsed,
          ),
        };
        await writeEvent(
          ctx,
          encounterId,
          encounter.round,
          "move",
          `${combatant.displayName || combatant.name} closes the distance.`,
          {
            from: getCombatantCell(combatant),
            to: trimmed.destination,
            feetUsed: trimmed.feetUsed,
          },
          combatant._id,
        );
      }
    }
  }

  const currentTargetDistance = getGridDistanceFeet(target, nextCombatant);
  if (currentTargetDistance > attackProfile.rangeFeet) {
    await writeEvent(
      ctx,
      encounterId,
      encounter.round,
      "npc-turn",
      `${combatant.displayName || combatant.name} cannot reach ${target.displayName || target.name}.`,
      { targetId: target._id, distance: currentTargetDistance },
      combatant._id,
    );
    return advanceToNextCombatant(ctx, encounterId);
  }

  if (mapInstance && !hasLineOfSight(mapInstance, nextCombatant, target)) {
    await writeEvent(
      ctx,
      encounterId,
      encounter.round,
      "npc-turn",
      `${combatant.displayName || combatant.name} cannot draw a clean line on ${target.displayName || target.name}.`,
      { targetId: target._id },
      combatant._id,
    );
    return advanceToNextCombatant(ctx, encounterId);
  }

  const firstRoll = rollDie(20);
  const secondRoll = target.conditions?.includes("dodging") ? rollDie(20) : null;
  const attackRoll = secondRoll == null ? firstRoll : Math.min(firstRoll, secondRoll);
  const totalAttack = attackRoll + attackProfile.attackBonus;
  const targetAc = getActiveArmorClass(target);
  const hit = attackRoll === 20 || totalAttack >= targetAc;
  let result = `${combatant.displayName || combatant.name} attacks ${target.displayName || target.name}.`;
  const payload = {
    attackRoll,
    firstRoll,
    secondRoll,
    attackBonus: attackProfile.attackBonus,
    totalAttack,
    targetAc,
    hit,
  };

  if (hit) {
    const damage = rollDice(attackProfile.damageFormula, { critical: attackRoll === 20 });
    const damagedTarget = applyDamageToCombatant(target, damage.total);
    const targetPatch = {
      currentHp: damagedTarget.currentHp,
      tempHp: damagedTarget.tempHp,
      isDowned: damagedTarget.isDowned,
      isDead: damagedTarget.isDead,
      deathSaves: damagedTarget.deathSaves,
      updatedAt: Date.now(),
    };
    if (target.concentration?.active && damage.total > 0) {
      const concentrationDc = Math.max(10, Math.ceil(damage.total / 2));
      const conRoll = rollDie(20) + getSaveBonus(target, "con");
      if (conRoll < concentrationDc) {
        targetPatch.concentration = { active: false };
        targetPatch.conditions = target.conditions.filter(
          (condition) => condition !== target.concentration?.effectCondition,
        );
      }
    }
    await ctx.db.patch(target._id, targetPatch);
    result = `${combatant.displayName || combatant.name} hits ${target.displayName || target.name} for ${damage.total} ${attackProfile.damageType} damage.`;
    payload.damage = damage;
    payload.targetId = target._id;
    payload.targetHp = damagedTarget.currentHp;
  }

  await ctx.db.patch(combatant._id, {
    actionAvailable: false,
    updatedAt: Date.now(),
  });
  await writeEvent(ctx, encounterId, encounter.round, "npc-attack", result, payload, combatant._id);
  const refreshedCombatants = await ctx.db
    .query("combatants")
    .withIndex("by_encounter", (q) => q.eq("encounterId", encounterId))
    .collect();
  const remainingPlayers = getLivingBySide(refreshedCombatants, "party").filter(
    (entry) => !entry.isDead,
  );
  const remainingEnemies = getLivingBySide(refreshedCombatants, "enemy").filter(
    (entry) => !entry.isDead,
  );

  if (!remainingPlayers.length) {
    await completeEncounter(ctx, encounterId, "enemy", "All party members were defeated.");
    return null;
  }
  if (!remainingEnemies.length) {
    await completeEncounter(ctx, encounterId, "party", "All enemies were defeated.");
    return null;
  }

  return advanceToNextCombatant(ctx, encounterId);
}

export async function resolvePendingTurns(ctx, encounterId) {
  let nextCombatant = await advanceToNextCombatant(ctx, encounterId);
  let safety = 0;
  while (nextCombatant && safety < 20) {
    safety += 1;
    const encounter = await ctx.db.get(encounterId);
    if (!encounter || encounter.status !== "active") {
      return null;
    }
    if (nextCombatant.kind === "player") {
      return nextCombatant;
    }
    nextCombatant = await resolveEnemyTurn(ctx, encounterId, nextCombatant);
  }
  return nextCombatant;
}

export async function primeCombatEncounter(ctx, encounterId) {
  const encounter = await ctx.db.get(encounterId);
  if (!encounter || encounter.status !== "active") {
    return null;
  }

  return resolvePendingTurns(ctx, encounterId);
}
