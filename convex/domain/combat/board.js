const FEET_PER_CELL = 5;
const STEP_DIRECTIONS = [
  { dx: -1, dy: -1 },
  { dx: 0, dy: -1 },
  { dx: 1, dy: -1 },
  { dx: -1, dy: 0 },
  { dx: 1, dy: 0 },
  { dx: -1, dy: 1 },
  { dx: 0, dy: 1 },
  { dx: 1, dy: 1 },
];

export { FEET_PER_CELL };

export function buildCombatCellKey(x, y) {
  return `${x}:${y}`;
}

export function feetToCell(feet) {
  return Math.round(Number(feet || 0) / FEET_PER_CELL);
}

export function cellToFeet(cell) {
  return Number(cell || 0) * FEET_PER_CELL;
}

export function syncCombatantPositionFields(cellX, cellY) {
  const xFeet = cellToFeet(cellX);
  const yFeet = cellToFeet(cellY);
  return {
    cellX,
    cellY,
    positionFeet: xFeet,
    positionXFeet: xFeet,
    positionYFeet: yFeet,
  };
}

export function getCombatantCell(combatant) {
  if (typeof combatant?.cellX === "number" && typeof combatant?.cellY === "number") {
    return {
      x: combatant.cellX,
      y: combatant.cellY,
    };
  }

  return {
    x: feetToCell(combatant?.positionXFeet ?? combatant?.positionFeet ?? 0),
    y: feetToCell(combatant?.positionYFeet ?? 0),
  };
}

export function normalizeCombatantCells(combatants) {
  return (combatants || []).map((combatant) => {
    const cell = getCombatantCell(combatant);
    return {
      ...combatant,
      ...syncCombatantPositionFields(cell.x, cell.y),
    };
  });
}

export function buildMapCellIndex(mapInstance) {
  return new Map((mapInstance?.cells || []).map((cell) => [buildCombatCellKey(cell.x, cell.y), cell]));
}

export function getMapCell(mapInstance, x, y, cellIndex = buildMapCellIndex(mapInstance)) {
  return cellIndex.get(buildCombatCellKey(x, y)) || null;
}

export function isCellWithinMap(mapInstance, x, y) {
  return (
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    x >= 0 &&
    y >= 0 &&
    x < Number(mapInstance?.width || 0) &&
    y < Number(mapInstance?.height || 0)
  );
}

export function isCellBlocked(mapInstance, x, y, cellIndex = buildMapCellIndex(mapInstance)) {
  const cell = getMapCell(mapInstance, x, y, cellIndex);
  if (!cell) {
    return true;
  }
  return Boolean(cell.blocked || cell.walkable === false);
}

export function buildOccupiedCellSet(combatants, ignoreCombatantId) {
  const occupied = new Set();
  for (const combatant of combatants || []) {
    if (!combatant || combatant.isDead || combatant._id === ignoreCombatantId) {
      continue;
    }
    const cell = getCombatantCell(combatant);
    occupied.add(buildCombatCellKey(cell.x, cell.y));
  }
  return occupied;
}

function isDiagonalStepBlocked(mapInstance, from, next, cellIndex) {
  if (from.x === next.x || from.y === next.y) {
    return false;
  }

  return (
    isCellBlocked(mapInstance, from.x, next.y, cellIndex) ||
    isCellBlocked(mapInstance, next.x, from.y, cellIndex)
  );
}

export function isCombatCellWalkable({
  mapInstance,
  x,
  y,
  combatants = [],
  ignoreCombatantId,
  allowOccupiedDestination = false,
  cellIndex = buildMapCellIndex(mapInstance),
  occupiedCells = buildOccupiedCellSet(combatants, ignoreCombatantId),
}) {
  if (!isCellWithinMap(mapInstance, x, y)) {
    return false;
  }
  if (isCellBlocked(mapInstance, x, y, cellIndex)) {
    return false;
  }
  if (!allowOccupiedDestination && occupiedCells.has(buildCombatCellKey(x, y))) {
    return false;
  }
  return true;
}

export function getGridDistanceCells(left, right) {
  const leftCell = left?.x != null && left?.y != null ? left : getCombatantCell(left);
  const rightCell = right?.x != null && right?.y != null ? right : getCombatantCell(right);
  return Math.max(Math.abs(leftCell.x - rightCell.x), Math.abs(leftCell.y - rightCell.y));
}

export function getGridDistanceFeet(left, right) {
  return getGridDistanceCells(left, right) * FEET_PER_CELL;
}

export function hasLineOfSight(mapInstance, from, to) {
  if (!mapInstance) {
    return true;
  }

  const fromCell = from?.x != null && from?.y != null ? from : getCombatantCell(from);
  const toCell = to?.x != null && to?.y != null ? to : getCombatantCell(to);
  const cellIndex = buildMapCellIndex(mapInstance);
  const dx = Math.abs(toCell.x - fromCell.x);
  const dy = Math.abs(toCell.y - fromCell.y);
  const steps = Math.max(dx, dy);
  if (steps <= 1) {
    return true;
  }

  for (let step = 1; step < steps; step += 1) {
    const x = Math.round(fromCell.x + ((toCell.x - fromCell.x) * step) / steps);
    const y = Math.round(fromCell.y + ((toCell.y - fromCell.y) * step) / steps);
    if (x === fromCell.x && y === fromCell.y) {
      continue;
    }
    if (x === toCell.x && y === toCell.y) {
      continue;
    }
    const cell = getMapCell(mapInstance, x, y, cellIndex);
    if (cell?.losBlocker || cell?.blocked) {
      return false;
    }
  }

  return true;
}

export function findCombatPath({
  mapInstance,
  combatants = [],
  start,
  goal,
  ignoreCombatantId,
}) {
  const startCell = start?.x != null && start?.y != null ? start : getCombatantCell(start);
  const goalCell = goal?.x != null && goal?.y != null ? goal : getCombatantCell(goal);
  const cellIndex = buildMapCellIndex(mapInstance);
  const occupiedCells = buildOccupiedCellSet(combatants, ignoreCombatantId);
  const startKey = buildCombatCellKey(startCell.x, startCell.y);
  const goalKey = buildCombatCellKey(goalCell.x, goalCell.y);

  if (!isCombatCellWalkable({
    mapInstance,
    x: goalCell.x,
    y: goalCell.y,
    combatants,
    ignoreCombatantId,
    allowOccupiedDestination: goalKey === startKey,
    cellIndex,
    occupiedCells,
  })) {
    return null;
  }

  const queue = [startCell];
  const previous = new Map([[startKey, null]]);

  while (queue.length) {
    const current = queue.shift();
    const currentKey = buildCombatCellKey(current.x, current.y);
    if (currentKey === goalKey) {
      break;
    }

    for (const direction of STEP_DIRECTIONS) {
      const next = {
        x: current.x + direction.dx,
        y: current.y + direction.dy,
      };
      const nextKey = buildCombatCellKey(next.x, next.y);
      if (previous.has(nextKey)) {
        continue;
      }
      if (isDiagonalStepBlocked(mapInstance, current, next, cellIndex)) {
        continue;
      }
      if (!isCombatCellWalkable({
        mapInstance,
        x: next.x,
        y: next.y,
        combatants,
        ignoreCombatantId,
        cellIndex,
        occupiedCells,
      })) {
        continue;
      }
      previous.set(nextKey, currentKey);
      queue.push(next);
    }
  }

  if (!previous.has(goalKey)) {
    return null;
  }

  const path = [];
  let cursor = goalKey;
  while (cursor) {
    const [x, y] = cursor.split(":").map(Number);
    path.unshift({ x, y });
    cursor = previous.get(cursor);
  }
  return path;
}

export function trimPathToMovement(path, movementRemainingFeet) {
  if (!Array.isArray(path) || path.length < 2) {
    return {
      fullPath: path || [],
      travelledPath: path || [],
      destination: path?.[0] || null,
      feetUsed: 0,
      reachedGoal: true,
    };
  }

  const movementCells = Math.max(0, Math.floor(Number(movementRemainingFeet || 0) / FEET_PER_CELL));
  const stepsAvailable = Math.max(0, movementCells);
  const travelledLength = Math.min(path.length - 1, stepsAvailable);
  const travelledPath = path.slice(0, travelledLength + 1);
  const destination = travelledPath[travelledPath.length - 1] || path[0] || null;

  return {
    fullPath: path,
    travelledPath,
    destination,
    feetUsed: travelledLength * FEET_PER_CELL,
    reachedGoal: travelledLength >= path.length - 1,
  };
}

function buildSpawnRanking(cell, { side, width, height }) {
  const centerY = (height - 1) / 2;
  const preferredX = side === "party" ? Math.min(2, width - 1) : Math.max(width - 3, 0);
  const boundaryPenalty =
    cell.x === 0 || cell.x === width - 1 || cell.y === 0 || cell.y === height - 1 ? 2 : 0;
  const doorwayPenalty = cell.terrainKind === "doorway" ? 2 : 0;

  return {
    cell,
    score:
      Math.abs(cell.x - preferredX) * 4 +
      Math.abs(cell.y - centerY) * 2 +
      boundaryPenalty +
      doorwayPenalty,
  };
}

export function buildSpawnCellsForSide(mapInstance, side, count) {
  const width = Number(mapInstance?.width || 0);
  const height = Number(mapInstance?.height || 0);
  const walkableCells = (mapInstance?.cells || [])
    .filter((cell) => !cell.blocked && cell.walkable !== false)
    .map((cell) => buildSpawnRanking(cell, { side, width, height }))
    .sort((left, right) => left.score - right.score)
    .map((entry) => entry.cell);

  return walkableCells.slice(0, count).map((cell) => ({ x: cell.x, y: cell.y }));
}
