import {
  getCombatantCell,
  getGridDistanceFeet as getGridDistanceFeetFromBoard,
  syncCombatantPositionFields,
} from "./board";

export function getCombatantPosition(combatant) {
  const cell = getCombatantCell(combatant);
  return {
    xFeet: syncCombatantPositionFields(cell.x, cell.y).positionXFeet,
    yFeet: syncCombatantPositionFields(cell.x, cell.y).positionYFeet,
  };
}

export function getGridDistanceFeet(left, right) {
  return getGridDistanceFeetFromBoard(left, right);
}

export function isOccupiedPosition(combatants, xFeet, yFeet, ignoreCombatantId) {
  return combatants.some((combatant) => {
    if (ignoreCombatantId && combatant._id === ignoreCombatantId) {
      return false;
    }
    if (combatant.isDead) {
      return false;
    }
    const cell = getCombatantCell(combatant);
    return syncCombatantPositionFields(cell.x, cell.y).positionXFeet === xFeet &&
      syncCombatantPositionFields(cell.x, cell.y).positionYFeet === yFeet;
  });
}
