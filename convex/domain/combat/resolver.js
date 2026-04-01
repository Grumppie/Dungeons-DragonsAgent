import {
  consumeActivation,
  consumeMovement,
  getActivationType,
  getMovementRemainingFeet,
  grantActionSurge,
  isDisengaging,
  isDodging,
  markDisengaging,
  markDodging,
} from "./actionEconomy";
import {
  FEET_PER_CELL,
  findCombatPath,
  getCombatantCell,
  getGridDistanceCells,
  getGridDistanceFeet,
  hasLineOfSight,
  syncCombatantPositionFields,
  trimPathToMovement,
} from "./board";
import { rollDie, rollDice } from "./dice";
import { consumeResource, consumeSpellSlot } from "./resources";
import { applyDamageToCombatant, healCombatant } from "./formations";
import { clone, getActiveArmorClass, getLivingBySide, getSaveBonus } from "./helpers";
import { completeEncounter, writeEvent } from "./encounterState";
import { getSceneMapInstance } from "../world/mapInstances";
import {
  assertTargetMatchesProfile,
  resolveCombatActionTarget,
  resolveCombatProfile,
} from "./targeting";
import { buildSpellGeometry } from "./spellGeometry";
import { getRuntimeMapForEncounter } from "../world/levelRuntime";

export async function finalizeEncounterIfResolved(ctx, encounterId) {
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
    return true;
  }

  if (!remainingEnemies.length) {
    await completeEncounter(ctx, encounterId, "party", "All enemies were defeated.");
    return true;
  }

  return false;
}

function buildCombatantMap(combatants) {
  return new Map(combatants.map((combatant) => [combatant._id, clone(combatant)]));
}

function consumeProfileResources(profile, resources) {
  let nextResources = clone(resources);
  if (profile.resourceKey) {
    nextResources = consumeResource(nextResources, profile.resourceKey);
  }
  if (profile.slotLevel) {
    nextResources = consumeSpellSlot(nextResources, profile.slotLevel);
  }
  return nextResources;
}

function resolveAttackRoll({ attacker, target, profile, disadvantage = false }) {
  const firstRoll = rollDie(20);
  const secondRoll = disadvantage ? rollDie(20) : null;
  const attackRoll = disadvantage ? Math.min(firstRoll, secondRoll) : firstRoll;
  const totalAttack = attackRoll + profile.attackBonus;
  const targetAc = getActiveArmorClass(target);
  const hit = attackRoll === 20 || totalAttack >= targetAc;

  return {
    attackRoll,
    firstRoll,
    secondRoll,
    totalAttack,
    targetAc,
    hit,
    critical: attackRoll === 20,
    disadvantage,
  };
}

async function patchDamagedTarget(ctx, target, damageTotal) {
  const damagedTarget = applyDamageToCombatant(target, damageTotal);
  let nextTarget = {
    ...target,
    ...damagedTarget,
  };

  const targetPatch = {
    currentHp: damagedTarget.currentHp,
    tempHp: damagedTarget.tempHp,
    isDowned: damagedTarget.isDowned,
    isDead: damagedTarget.isDead,
    deathSaves: damagedTarget.deathSaves,
    updatedAt: Date.now(),
  };

  if (target.concentration?.active && damageTotal > 0) {
    const concentrationDc = Math.max(10, Math.ceil(damageTotal / 2));
    const conRoll = rollDie(20) + getSaveBonus(target, "con");
    if (conRoll < concentrationDc) {
      targetPatch.concentration = { active: false };
      targetPatch.conditions = target.conditions.filter(
        (condition) => condition !== target.concentration?.effectCondition,
      );
      nextTarget = {
        ...nextTarget,
        concentration: { active: false },
        conditions: targetPatch.conditions,
      };
    }
  }

  await ctx.db.patch(target._id, targetPatch);
  return nextTarget;
}

function getOpportunityAttackProfile(attacker) {
  return (attacker.attackProfiles || []).find((profile) => Number(profile.rangeFeet || 0) <= FEET_PER_CELL) || null;
}

function getOpportunityAttackers(actor, fromCell, toCell, combatants) {
  return (combatants || []).filter((combatant) => {
    if (
      !combatant ||
      combatant._id === actor._id ||
      combatant.side === actor.side ||
      combatant.isDead ||
      combatant.currentHp <= 0 ||
      !combatant.reactionAvailable
    ) {
      return false;
    }
    if (!getOpportunityAttackProfile(combatant)) {
      return false;
    }

    return (
      getGridDistanceCells(getCombatantCell(combatant), fromCell) <= 1 &&
      getGridDistanceCells(getCombatantCell(combatant), toCell) > 1
    );
  });
}

async function resolveOpportunityAttack(ctx, { encounter, attacker, target }) {
  const profile = getOpportunityAttackProfile(attacker);
  if (!profile) {
    return target;
  }

  const roll = resolveAttackRoll({
    attacker,
    target,
    profile,
    disadvantage: isDodging(target),
  });
  const attackerPatch = {
    reactionAvailable: false,
    updatedAt: Date.now(),
  };
  await ctx.db.patch(attacker._id, attackerPatch);

  if (!roll.hit) {
    await writeEvent(
      ctx,
      encounter._id,
      encounter.round,
      "opportunity-attack",
      `${attacker.displayName || attacker.name} lashes out as ${target.displayName || target.name} breaks away, but misses.`,
      {
        attackRoll: roll.attackRoll,
        firstRoll: roll.firstRoll,
        secondRoll: roll.secondRoll,
        attackBonus: profile.attackBonus,
        totalAttack: roll.totalAttack,
        targetAc: roll.targetAc,
        hit: false,
        targetId: target._id,
      },
      attacker._id,
    );
    return {
      ...target,
    };
  }

  const damage = rollDice(profile.damageFormula, { critical: roll.critical });
  const nextTarget = await patchDamagedTarget(ctx, target, damage.total);
  await writeEvent(
    ctx,
    encounter._id,
    encounter.round,
    "opportunity-attack",
    `${attacker.displayName || attacker.name} catches ${target.displayName || target.name} with an opportunity attack for ${damage.total} ${profile.damageType} damage.`,
    {
      attackRoll: roll.attackRoll,
      firstRoll: roll.firstRoll,
      secondRoll: roll.secondRoll,
      attackBonus: profile.attackBonus,
      totalAttack: roll.totalAttack,
      targetAc: roll.targetAc,
      hit: true,
      damage,
      targetId: target._id,
      targetHp: nextTarget.currentHp,
    },
    attacker._id,
  );
  return nextTarget;
}

function parseDestinationCell(action) {
  if (Number.isFinite(action.destinationCellX) && Number.isFinite(action.destinationCellY)) {
    return {
      x: Number(action.destinationCellX),
      y: Number(action.destinationCellY),
    };
  }

  if (Number.isFinite(action.destinationXFeet) && Number.isFinite(action.destinationYFeet)) {
    return {
      x: Math.round(Number(action.destinationXFeet) / FEET_PER_CELL),
      y: Math.round(Number(action.destinationYFeet) / FEET_PER_CELL),
    };
  }

  return null;
}

async function resolveMoveAction(ctx, { encounter, actor, combatants, action, mapInstance }) {
  const destinationCell = parseDestinationCell(action);
  if (!destinationCell) {
    throw new Error("A valid destination cell is required for movement.");
  }

  const actorCell = getCombatantCell(actor);
  if (actorCell.x === destinationCell.x && actorCell.y === destinationCell.y) {
    return true;
  }

  const path = findCombatPath({
    mapInstance,
    combatants,
    start: actorCell,
    goal: destinationCell,
    ignoreCombatantId: actor._id,
  });
  if (!path) {
    throw new Error("No legal path reaches that destination.");
  }

  const movementRemainingFeet = getMovementRemainingFeet(actor);
  if (movementRemainingFeet <= 0) {
    throw new Error("No movement remains this turn.");
  }

  const trimmed = trimPathToMovement(path, movementRemainingFeet);
  if (trimmed.feetUsed <= 0 || !trimmed.destination) {
    throw new Error("No movement remains this turn.");
  }

  const workingCombatants = buildCombatantMap(combatants);
  let actorState = clone(actor);
  let currentCell = actorCell;
  let stepsMoved = 0;

  for (const nextCell of trimmed.travelledPath.slice(1)) {
    if (!isDisengaging(actorState)) {
      const attackers = getOpportunityAttackers(
        actorState,
        currentCell,
        nextCell,
        [...workingCombatants.values()],
      );
      for (const attacker of attackers) {
        const nextTarget = await resolveOpportunityAttack(ctx, {
          encounter,
          attacker,
          target: actorState,
        });
        actorState = {
          ...actorState,
          ...nextTarget,
        };
        workingCombatants.set(actorState._id, actorState);
        workingCombatants.set(attacker._id, {
          ...attacker,
          reactionAvailable: false,
        });
        if (actorState.isDead || actorState.currentHp <= 0) {
          break;
        }
      }
      if (actorState.isDead || actorState.currentHp <= 0) {
        break;
      }
    }

    currentCell = nextCell;
    stepsMoved += 1;
  }

  const feetUsed = stepsMoved * FEET_PER_CELL;
  const actorPatch = {
    ...syncCombatantPositionFields(currentCell.x, currentCell.y),
    ...consumeMovement(actorState, feetUsed),
    currentHp: actorState.currentHp,
    tempHp: actorState.tempHp,
    isDowned: actorState.isDowned,
    isDead: actorState.isDead,
    deathSaves: actorState.deathSaves,
    concentration: actorState.concentration,
    conditions: actorState.conditions,
    updatedAt: Date.now(),
  };
  await ctx.db.patch(actor._id, actorPatch);

  await writeEvent(
    ctx,
    encounter._id,
    encounter.round,
    "move",
    !trimmed.reachedGoal
      ? `${actor.displayName || actor.name} pushes as far as possible and stops at (${currentCell.x}, ${currentCell.y}).`
      : `${actor.displayName || actor.name} moves to (${currentCell.x}, ${currentCell.y}).`,
    {
      from: actorCell,
      to: currentCell,
      requestedDestination: destinationCell,
      feetUsed,
      movementRemainingFeet: Math.max(0, movementRemainingFeet - feetUsed),
    },
    actor._id,
  );
  await finalizeEncounterIfResolved(ctx, encounter._id);
  return true;
}

async function resolveDashAction(ctx, { encounter, actor, activationType }) {
  const activationPatch = consumeActivation(actor, activationType);
  const nextMovementRemainingFeet = getMovementRemainingFeet(actor) + actor.speed;
  await ctx.db.patch(actor._id, {
    ...activationPatch,
    movementRemainingFeet: nextMovementRemainingFeet,
    updatedAt: Date.now(),
  });
  await writeEvent(
    ctx,
    encounter._id,
    encounter.round,
    "dash",
    `${actor.displayName || actor.name} dashes, gaining ${actor.speed} extra feet of movement.`,
    {
      activationType,
      movementRemainingFeet: nextMovementRemainingFeet,
    },
    actor._id,
  );
  return true;
}

async function resolveDisengageAction(ctx, { encounter, actor, activationType }) {
  const activationPatch = consumeActivation(actor, activationType);
  const disengagePatch = markDisengaging(actor);
  await ctx.db.patch(actor._id, {
    ...activationPatch,
    ...disengagePatch,
    updatedAt: Date.now(),
  });
  await writeEvent(
    ctx,
    encounter._id,
    encounter.round,
    "disengage",
    `${actor.displayName || actor.name} disengages and can withdraw without provoking opportunity attacks this turn.`,
    {
      activationType,
    },
    actor._id,
  );
  return true;
}

async function resolveDodgeAction(ctx, { encounter, actor }) {
  const activationPatch = consumeActivation(actor, "action");
  const dodgePatch = markDodging(actor);
  await ctx.db.patch(actor._id, {
    ...activationPatch,
    ...dodgePatch,
    updatedAt: Date.now(),
  });
  await writeEvent(
    ctx,
    encounter._id,
    encounter.round,
    "dodge",
    `${actor.displayName || actor.name} braces defensively and takes the Dodge action.`,
    {},
    actor._id,
  );
  return true;
}

export async function applyPlayerAction(ctx, encounter, actor, combatants, action) {
  const combatantMap = buildCombatantMap(combatants);
  const mapInstance =
    (await getRuntimeMapForEncounter(ctx, encounter)) ||
    (await getSceneMapInstance(ctx, encounter.sceneId));

  if (action.type === "move") {
    return resolveMoveAction(ctx, {
      encounter,
      actor,
      combatants,
      action,
      mapInstance,
    });
  }

  if (action.type === "dash") {
    return resolveDashAction(ctx, {
      encounter,
      actor,
      activationType: action.activationType || "action",
    });
  }

  if (action.type === "disengage") {
    return resolveDisengageAction(ctx, {
      encounter,
      actor,
      activationType: action.activationType || "action",
    });
  }

  if (action.type === "dodge") {
    return resolveDodgeAction(ctx, {
      encounter,
      actor,
    });
  }

  if (action.type === "endTurn") {
    await writeEvent(
      ctx,
      encounter._id,
      encounter.round,
      "end-turn",
      `${actor.displayName || actor.name} ends the turn.`,
      {},
      actor._id,
    );
    return true;
  }

  const profile = resolveCombatProfile(actor, action);
  if (!profile) {
    throw new Error("The selected action is not available to this combatant.");
  }
  if (profile.resolutionMode === "utility") {
    throw new Error("Use the dedicated movement actions for that feature.");
  }

  const target = resolveCombatActionTarget({
    actor,
    action,
    profile,
    combatantMap,
  });
  assertTargetMatchesProfile({ actor, target, action, profile });

  const resolvedTarget = target || actor;
  const distance = getGridDistanceFeet(resolvedTarget, actor);
  if (profile.rangeFeet && distance > profile.rangeFeet) {
    throw new Error("The target is out of range.");
  }
  if (
    resolvedTarget._id !== actor._id &&
    mapInstance &&
    !hasLineOfSight(mapInstance, actor, resolvedTarget)
  ) {
    throw new Error("There is no clear line of sight to that target.");
  }

  const activationType =
    action.type === "attack" ? getActivationType(profile, "action") : getActivationType(profile, "action");
  const activationPatch = consumeActivation(actor, activationType);

  if (action.type === "attack" || profile.resolutionMode === "attack") {
    const roll = resolveAttackRoll({
      attacker: actor,
      target: resolvedTarget,
      profile,
      disadvantage: isDodging(resolvedTarget),
    });
    const payload = {
      attackRoll: roll.attackRoll,
      firstRoll: roll.firstRoll,
      secondRoll: roll.secondRoll,
      attackBonus: profile.attackBonus,
      totalAttack: roll.totalAttack,
      targetAc: roll.targetAc,
      hit: roll.hit,
    };

    await ctx.db.patch(actor._id, {
      ...activationPatch,
      updatedAt: Date.now(),
    });

    let summary = `${actor.displayName || actor.name} attacks ${resolvedTarget.displayName || resolvedTarget.name}.`;
    if (roll.hit) {
      const damage = rollDice(profile.damageFormula, { critical: roll.critical });
      const nextTarget = await patchDamagedTarget(ctx, resolvedTarget, damage.total);
      summary = `${actor.displayName || actor.name} hits ${resolvedTarget.displayName || resolvedTarget.name} for ${damage.total} ${profile.damageType} damage.`;
      payload.damage = damage;
      payload.targetId = resolvedTarget._id;
      payload.targetHp = nextTarget.currentHp;
    } else {
      summary = `${actor.displayName || actor.name} misses ${resolvedTarget.displayName || resolvedTarget.name}.`;
      payload.targetId = resolvedTarget._id;
    }

    await writeEvent(ctx, encounter._id, encounter.round, "attack", summary, payload, actor._id);
    await finalizeEncounterIfResolved(ctx, encounter._id);
    return true;
  }

  if (profile.resolutionMode === "healSelf" || profile.resolutionMode === "heal") {
    const nextResources = consumeProfileResources(profile, actor.resources);
    const healing = rollDice(profile.healFormula);
    const healedTarget = healCombatant(resolvedTarget, healing.total);

    await ctx.db.patch(resolvedTarget._id, {
      currentHp: healedTarget.currentHp,
      isDowned: healedTarget.isDowned,
      isDead: healedTarget.isDead,
      deathSaves: healedTarget.deathSaves,
      updatedAt: Date.now(),
    });
    await ctx.db.patch(actor._id, {
      ...activationPatch,
      resources: nextResources,
      updatedAt: Date.now(),
    });
    await writeEvent(
      ctx,
      encounter._id,
      encounter.round,
      "heal",
      `${actor.displayName || actor.name} restores ${healing.total} hit points to ${
        resolvedTarget.displayName || resolvedTarget.name
      }.`,
      { healing, targetId: resolvedTarget._id, targetHp: healedTarget.currentHp },
      actor._id,
    );
    await finalizeEncounterIfResolved(ctx, encounter._id);
    return true;
  }

  if (profile.resolutionMode === "saveDamage") {
    const nextResources = consumeProfileResources(profile, actor.resources);
    const geometry = buildSpellGeometry({
      mapInstance,
      combatants,
      actor,
      profile,
      action,
      target: resolvedTarget,
    });
    const targetIds = geometry.affectedCombatantIds.length
      ? geometry.affectedCombatantIds
      : resolvedTarget?._id
        ? [resolvedTarget._id]
        : [];
    const damage = rollDice(profile.damageFormula, { critical: false });
    const targetResults = [];

    for (const targetId of targetIds) {
      const targetCombatant = combatantMap.get(targetId);
      if (!targetCombatant || targetCombatant.isDead) {
        continue;
      }
      const targetSave = rollDie(20) + getSaveBonus(targetCombatant, profile.saveAbility || "dex");
      const success = targetSave >= (profile.saveDc || 10);
      const appliedDamage =
        success && profile.halfOnSave ? Math.floor(damage.total / 2) : success ? 0 : damage.total;
      const nextTarget = await patchDamagedTarget(ctx, targetCombatant, appliedDamage);
      targetResults.push({
        targetId,
        name: targetCombatant.displayName || targetCombatant.name,
        saveRoll: targetSave,
        success,
        appliedDamage,
        targetHp: nextTarget.currentHp,
      });
      combatantMap.set(targetId, {
        ...targetCombatant,
        ...nextTarget,
      });
    }

    await ctx.db.patch(actor._id, {
      ...activationPatch,
      resources: nextResources,
      updatedAt: Date.now(),
    });

    let summary = `${profile.name} flares out from ${actor.displayName || actor.name}.`;
    if (targetResults.length === 1) {
      const result = targetResults[0];
      summary = result.success
        ? `${result.name} resists ${profile.name}.`
        : `${profile.name} strikes ${result.name} for ${result.appliedDamage} damage.`;
    } else if (targetResults.length > 1) {
      summary = `${profile.name} sweeps through ${targetResults.map((entry) => entry.name).join(", ")}.`;
    } else if (geometry.affectedCellKeys.length) {
      summary = `${profile.name} washes across the highlighted area but catches no one.`;
    }

    await writeEvent(
      ctx,
      encounter._id,
      encounter.round,
      "spell",
      summary,
      {
        targetId: targetResults[0]?.targetId || resolvedTarget._id,
        saveRoll: targetResults[0]?.saveRoll,
        saveDc: profile.saveDc,
        success: targetResults[0]?.success,
        damage,
        appliedDamage: targetResults[0]?.appliedDamage || 0,
        targetHp: targetResults[0]?.targetHp,
        affectedCellKeys: geometry.affectedCellKeys,
        targetResults,
      },
      actor._id,
    );
    await finalizeEncounterIfResolved(ctx, encounter._id);
    return true;
  }

  if (profile.resolutionMode === "buff" && profile.buffCondition === "shield-of-faith") {
    const nextResources = consumeProfileResources(profile, actor.resources);
    const priorConcentration = actor.concentration?.active ? actor.concentration : null;
    if (priorConcentration?.targetId && priorConcentration.effectCondition) {
      const priorTarget = combatantMap.get(priorConcentration.targetId);
      if (priorTarget) {
        await ctx.db.patch(priorTarget._id, {
          conditions: (priorTarget.conditions || []).filter(
            (condition) => condition !== priorConcentration.effectCondition,
          ),
          updatedAt: Date.now(),
        });
      }
    }

    const nextConcentration = {
      active: true,
      spellKey: profile.key,
      targetId: resolvedTarget._id,
      sourceId: actor._id,
      effectCondition: "shield-of-faith",
    };
    const nextTargetConditions = Array.from(
      new Set([...(resolvedTarget.conditions || []), "shield-of-faith"]),
    );

    await ctx.db.patch(actor._id, {
      ...activationPatch,
      resources: nextResources,
      concentration: nextConcentration,
      updatedAt: Date.now(),
    });
    await ctx.db.patch(resolvedTarget._id, {
      conditions: nextTargetConditions,
      updatedAt: Date.now(),
    });
    await writeEvent(
      ctx,
      encounter._id,
      encounter.round,
      "buff",
      `${actor.displayName || actor.name} grants Shield of Faith to ${
        resolvedTarget.displayName || resolvedTarget.name
      }.`,
      { targetId: resolvedTarget._id, concentration: nextConcentration },
      actor._id,
    );
    await finalizeEncounterIfResolved(ctx, encounter._id);
    return true;
  }

  if (profile.resolutionMode === "grantAction") {
    const nextResources = consumeProfileResources(profile, actor.resources);
    const surgePatch = grantActionSurge(actor);
    await ctx.db.patch(actor._id, {
      ...activationPatch,
      ...surgePatch,
      resources: nextResources,
      updatedAt: Date.now(),
    });
    await writeEvent(
      ctx,
      encounter._id,
      encounter.round,
      "feature",
      `${actor.displayName || actor.name} drives forward with Action Surge.`,
      {
        actionAvailable: surgePatch.actionAvailable ?? actor.actionAvailable,
      },
      actor._id,
    );
    return true;
  }

  throw new Error("The selected spell cannot be resolved yet.");
}
