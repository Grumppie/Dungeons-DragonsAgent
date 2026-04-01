import { buildSpawnCellsForSide, getCombatantCell, normalizeCombatantCells, syncCombatantPositionFields } from "./board";
import { ENEMY_TEMPLATES, PLAYER_SHEETS } from "./sheets";
import { rollDie } from "./dice";
import { clone } from "./helpers";

export function buildPlayerCombatant({
  participant,
  sheetKey,
  cellX,
  cellY,
  partySize,
}) {
  const sheet = PLAYER_SHEETS[sheetKey];
  if (!sheet) {
    throw new Error(`Unknown archetype sheet: ${sheetKey}`);
  }
  const position = syncCombatantPositionFields(cellX, cellY);
  return {
    participantId: participant._id,
    kind: "player",
    side: "party",
    sheetKey,
    name: participant.displayName || sheet.name,
    displayName: participant.displayName || sheet.name,
    level: 3,
    armorClass: sheet.armorClass,
    maxHp: sheet.maxHp,
    currentHp: sheet.maxHp,
    tempHp: 0,
    initiativeBonus: sheet.initiativeBonus,
    initiativeRoll: rollDie(20),
    initiativeTotal: 0,
    speed: sheet.speed,
    ...position,
    attackProfiles: clone(sheet.attackProfiles),
    spellProfiles: clone(sheet.spellProfiles),
    resources: clone(sheet.resources),
    readiedWeaponKeys: [],
    movementRemainingFeet: sheet.speed,
    actionAvailable: true,
    bonusActionAvailable: true,
    reactionAvailable: true,
    conditions: [],
    deathSaves: { successes: 0, failures: 0 },
    concentration: { active: false },
    resistances: clone(sheet.resistances || []),
    isDowned: false,
    isDead: false,
    partySize,
  };
}

export function buildEnemyRoster(partySize, encounterScale) {
  const countByScale = {
    light: Math.max(1, partySize - 1),
    standard: partySize,
    standard_plus: partySize + 1,
  };
  const count = countByScale[encounterScale] || partySize;
  const roster = [];
  for (let index = 0; index < count; index += 1) {
    let templateKey = "scavenger";
    if (encounterScale === "standard_plus" && index === 0) {
      templateKey = "brute";
    } else if (index === 0 && count >= 3) {
      templateKey = "brute";
    } else if (index === count - 1 && count >= 4) {
      templateKey = "archer";
    }
    roster.push(templateKey);
  }
  return roster;
}

export function buildEnemyCombatant({ templateKey, index, baseXFeet, baseYFeet }) {
  const template = ENEMY_TEMPLATES[templateKey];
  if (!template) {
    throw new Error(`Unknown enemy template: ${templateKey}`);
  }
  const cellX = Math.round(baseXFeet / 5);
  const cellY = Math.round(baseYFeet / 5);
  const position = syncCombatantPositionFields(cellX, cellY);
  return {
    participantId: undefined,
    kind: "enemy",
    side: "enemy",
    sheetKey: templateKey,
    name: template.name,
    displayName: `${template.name} ${index + 1}`.trim(),
    level: 3,
    armorClass: template.armorClass,
    maxHp: template.maxHp,
    currentHp: template.maxHp,
    tempHp: 0,
    initiativeBonus: template.initiativeBonus,
    initiativeRoll: rollDie(20),
    initiativeTotal: 0,
    speed: template.speed,
    ...position,
    attackProfiles: clone(template.attackProfiles),
    spellProfiles: clone(template.spellProfiles),
    resources: clone(template.resources),
    movementRemainingFeet: template.speed,
    actionAvailable: true,
    bonusActionAvailable: true,
    reactionAvailable: true,
    conditions: [],
    deathSaves: { successes: 0, failures: 0 },
    concentration: { active: false },
    resistances: clone(template.resistances || []),
    isDowned: false,
    isDead: false,
  };
}

export function buildFormationYFeet(count) {
  if (count <= 1) {
    return [10];
  }
  const spacingFeet = 10;
  const totalSpanFeet = (count - 1) * spacingFeet;
  const startFeet = Math.max(0, Math.round((20 - totalSpanFeet / 2) / 5) * 5);
  return Array.from({ length: count }, (_, index) => startFeet + index * spacingFeet);
}

export function buildPlayerFormation(participants, partySize, mapInstance) {
  const spawnCells = buildSpawnCellsForSide(mapInstance, "party", participants.length);
  return participants.map((participant, index) =>
    buildPlayerCombatant({
      participant,
      sheetKey: participant.archetypeKey,
      cellX:
        typeof participant.sceneX === "number" ? participant.sceneX : spawnCells[index]?.x ?? 2,
      cellY:
        typeof participant.sceneY === "number" ? participant.sceneY : spawnCells[index]?.y ?? index + 1,
      partySize,
    }),
  );
}

export function buildEnemyFormation(enemyRoster, mapInstance, spawnCellsOverride = []) {
  const spawnCells = spawnCellsOverride.length
    ? spawnCellsOverride
    : buildSpawnCellsForSide(mapInstance, "enemy", enemyRoster.length);
  return enemyRoster.map((templateKey, index) => {
    const cell = spawnCells[index] || {
      x: templateKey === "archer" ? 10 : templateKey === "brute" ? 9 : 10,
      y: index + 1,
    };
    return buildEnemyCombatant({
      templateKey,
      index,
      baseXFeet: cell.x * 5,
      baseYFeet: cell.y * 5,
    });
  });
}

export async function backfillEncounterCoordinates(ctx, encounterId) {
  const combatants = await ctx.db
    .query("combatants")
    .withIndex("by_encounter", (q) => q.eq("encounterId", encounterId))
    .collect();

  const missingCoordinates = combatants.filter(
    (combatant) =>
      typeof combatant.positionXFeet !== "number" ||
      typeof combatant.positionYFeet !== "number" ||
      typeof combatant.cellX !== "number" ||
      typeof combatant.cellY !== "number" ||
      typeof combatant.movementRemainingFeet !== "number" ||
      typeof combatant.actionAvailable !== "boolean" ||
      typeof combatant.bonusActionAvailable !== "boolean" ||
      typeof combatant.reactionAvailable !== "boolean",
  );
  if (!missingCoordinates.length) {
    return normalizeCombatantCells(combatants);
  }

  for (const combatant of missingCoordinates) {
    const cell = getCombatantCell(combatant);
    await ctx.db.patch(combatant._id, {
      ...syncCombatantPositionFields(cell.x, cell.y),
      movementRemainingFeet:
        typeof combatant.movementRemainingFeet === "number"
          ? combatant.movementRemainingFeet
          : combatant.speed,
      actionAvailable:
        typeof combatant.actionAvailable === "boolean" ? combatant.actionAvailable : true,
      bonusActionAvailable:
        typeof combatant.bonusActionAvailable === "boolean"
          ? combatant.bonusActionAvailable
          : true,
      reactionAvailable:
        typeof combatant.reactionAvailable === "boolean" ? combatant.reactionAvailable : true,
      updatedAt: Date.now(),
    });
  }

  return normalizeCombatantCells(
    await ctx.db
    .query("combatants")
    .withIndex("by_encounter", (q) => q.eq("encounterId", encounterId))
    .collect(),
  );
}

export function normalizeEncounterCoordinates(combatants) {
  return normalizeCombatantCells(combatants).map((combatant) => ({
    ...combatant,
    movementRemainingFeet:
      typeof combatant.movementRemainingFeet === "number"
        ? combatant.movementRemainingFeet
        : combatant.speed,
    actionAvailable:
      typeof combatant.actionAvailable === "boolean" ? combatant.actionAvailable : true,
    bonusActionAvailable:
      typeof combatant.bonusActionAvailable === "boolean" ? combatant.bonusActionAvailable : true,
    reactionAvailable:
      typeof combatant.reactionAvailable === "boolean" ? combatant.reactionAvailable : true,
  }));
}

export function applyDamageToCombatant(combatant, damage) {
  let remaining = damage;
  let tempHp = combatant.tempHp;
  if (tempHp > 0) {
    const absorbed = Math.min(tempHp, remaining);
    tempHp -= absorbed;
    remaining -= absorbed;
  }

  const currentHp = Math.max(0, combatant.currentHp - remaining);
  const isDead = combatant.kind === "enemy" ? currentHp <= 0 : combatant.isDead;
  const isDowned = combatant.kind === "player" && currentHp <= 0;
  const next = {
    ...combatant,
    tempHp,
    currentHp,
    isDead,
    isDowned,
  };

  if (currentHp > 0) {
    next.deathSaves = { successes: 0, failures: 0 };
    next.isDowned = false;
    next.isDead = false;
  }

  return next;
}

export function healCombatant(combatant, healing) {
  const currentHp = Math.min(combatant.maxHp, combatant.currentHp + healing);
  return {
    ...combatant,
    currentHp,
    isDowned: currentHp <= 0 ? combatant.isDowned : false,
    isDead: false,
    deathSaves: currentHp > 0 ? { successes: 0, failures: 0 } : combatant.deathSaves,
  };
}
