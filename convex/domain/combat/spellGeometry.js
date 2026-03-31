import {
  buildCombatCellKey,
  getCombatantCell,
  getGridDistanceCells,
  isCellWithinMap,
} from "./board";
import { inferAreaTemplate } from "./dice";
import { isTargetValidForProfile } from "./targeting";

function normalizeAreaTemplate(profile) {
  const template = inferAreaTemplate(profile) || {
    shape: "single",
    sizeFeet: profile?.rangeFeet || 5,
  };
  return {
    shape: template.shape || "single",
    sizeFeet: Number(template.sizeFeet || profile?.rangeFeet || 5),
  };
}

function buildSingleTargetCells({ actor, target }) {
  const focusCell = getCombatantCell(target || actor);
  return focusCell ? [focusCell] : [];
}

function buildRadiusCells(mapInstance, centerCell, rangeCells) {
  const cells = [];
  const width = Number(mapInstance?.width || 0);
  const height = Number(mapInstance?.height || 0);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (getGridDistanceCells({ x, y }, centerCell) > rangeCells) {
        continue;
      }
      cells.push({ x, y });
    }
  }

  return cells;
}

function buildConeCells(mapInstance, originCell, aimCell, rangeCells) {
  const cells = [];
  const dx = Math.sign(aimCell.x - originCell.x);
  const dy = Math.sign(aimCell.y - originCell.y);

  if (!dx && !dy) {
    return cells;
  }

  const width = Number(mapInstance?.width || 0);
  const height = Number(mapInstance?.height || 0);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const relativeX = x - originCell.x;
      const relativeY = y - originCell.y;
      const distance = getGridDistanceCells(originCell, { x, y });

      if (!distance || distance > rangeCells) {
        continue;
      }

      if (!dx || !dy) {
        const forward = dx ? relativeX * dx : relativeY * dy;
        const lateral = dx ? Math.abs(relativeY) : Math.abs(relativeX);
        if (forward < 1 || lateral > forward - 1) {
          continue;
        }
        cells.push({ x, y });
        continue;
      }

      const forwardX = relativeX * dx;
      const forwardY = relativeY * dy;
      if (forwardX < 1 || forwardY < 1) {
        continue;
      }
      if (Math.abs(forwardX - forwardY) > 1) {
        continue;
      }
      cells.push({ x, y });
    }
  }

  return cells;
}

function resolveAimCell({ actor, action, target }) {
  if (Number.isFinite(action?.destinationCellX) && Number.isFinite(action?.destinationCellY)) {
    return {
      x: Number(action.destinationCellX),
      y: Number(action.destinationCellY),
    };
  }
  if (target) {
    return getCombatantCell(target);
  }
  return getCombatantCell(actor);
}

export function buildSpellGeometry({
  mapInstance,
  combatants = [],
  actor,
  profile,
  action,
  target,
}) {
  const areaTemplate = normalizeAreaTemplate(profile);
  const actorCell = getCombatantCell(actor);
  const aimCell = resolveAimCell({ actor, action, target });
  const rangeCells = Math.max(1, Math.ceil(areaTemplate.sizeFeet / 5));
  let affectedCells = [];

  if (areaTemplate.shape === "cone") {
    affectedCells = buildConeCells(mapInstance, actorCell, aimCell, rangeCells);
  } else if (areaTemplate.shape === "radius") {
    affectedCells = buildRadiusCells(mapInstance, aimCell, rangeCells);
  } else {
    affectedCells = buildSingleTargetCells({ actor, target });
  }

  const affectedCellKeys = affectedCells
    .filter((cell) => isCellWithinMap(mapInstance, cell.x, cell.y))
    .map((cell) => buildCombatCellKey(cell.x, cell.y));
  const affectedCellSet = new Set(affectedCellKeys);
  const affectedCombatantIds = (combatants || [])
    .filter((combatant) => {
      if (!combatant || combatant.isDead) {
        return false;
      }
      const cell = getCombatantCell(combatant);
      if (!affectedCellSet.has(buildCombatCellKey(cell.x, cell.y))) {
        return false;
      }
      return isTargetValidForProfile(actor, combatant, profile);
    })
    .map((combatant) => combatant._id);

  return {
    areaTemplate,
    affectedCellKeys,
    affectedCombatantIds,
  };
}
