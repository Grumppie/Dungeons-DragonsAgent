import { assertActivationAvailable, getActivationType, getMovementRemainingFeet } from "./actionEconomy";
import {
  findCombatPath,
  getCombatantCell,
  getGridDistanceFeet,
  hasLineOfSight,
  trimPathToMovement,
} from "./board";
import { inferAreaTemplate } from "./dice";
import { buildSpellGeometry } from "./spellGeometry";
import {
  assertTargetMatchesProfile,
  resolveCombatActionTarget,
  resolveCombatProfile,
} from "./targeting";

export function buildPreviewPayload(encounter, actor, combatants, action, mapInstance) {
  if (action.type === "move") {
    const destination =
      Number.isFinite(action.destinationCellX) && Number.isFinite(action.destinationCellY)
        ? { x: Number(action.destinationCellX), y: Number(action.destinationCellY) }
        : null;
    if (!destination) {
      throw new Error("A valid destination cell is required.");
    }
    const actorCell = getCombatantCell(actor);
    const path = findCombatPath({
      mapInstance,
      combatants,
      start: actorCell,
      goal: destination,
      ignoreCombatantId: actor._id,
    });
    if (!path) {
      throw new Error("No legal path reaches that destination.");
    }
    const trimmed = trimPathToMovement(path, getMovementRemainingFeet(actor));
    if (!trimmed.destination) {
      throw new Error("No movement remains this turn.");
    }
    return {
      legal: true,
      reason: trimmed.reachedGoal
        ? "Move preview is valid."
        : "Destination is farther than your remaining movement; the move will stop early.",
      action,
      rangeFeet: getMovementRemainingFeet(actor),
      areaTemplate: { shape: "path", sizeFeet: trimmed.feetUsed },
      affectedCellKeys: trimmed.travelledPath.map((cell) => `${cell.x}:${cell.y}`),
      affectedCombatantIds: [actor._id],
      summary: `${actor.displayName || actor.name} can reach (${trimmed.destination.x}, ${trimmed.destination.y}) this turn.`,
    };
  }

  const profile = resolveCombatProfile(actor, action);
  if (!profile) {
    throw new Error("The selected action is not available to this combatant.");
  }
  if (profile.resolutionMode === "utility") {
    throw new Error("Use the dedicated movement controls for that feature.");
  }

  const activationType = getActivationType(profile, "action");
  assertActivationAvailable(actor, activationType);

  const combatantMap = new Map(combatants.map((combatant) => [combatant._id, combatant]));
  const resolvedTarget = resolveCombatActionTarget({
    actor,
    action,
    profile,
    combatantMap,
  });
  assertTargetMatchesProfile({
    actor,
    target: resolvedTarget,
    action,
    profile,
  });
  const distance = getGridDistanceFeet(resolvedTarget, actor);
  if (profile.rangeFeet && distance > profile.rangeFeet) {
    throw new Error("The target is out of range.");
  }
  if (resolvedTarget._id !== actor._id && mapInstance && !hasLineOfSight(mapInstance, actor, resolvedTarget)) {
    throw new Error("There is no clear line of sight to that target.");
  }
  const geometry = buildSpellGeometry({
    mapInstance,
    combatants,
    actor,
    profile,
    action,
    target: resolvedTarget,
  });

  return {
    legal: true,
    reason: "Preview validated against current combat state.",
    action,
    profileKey: profile.key,
    actionType: action.type,
    activationType,
    resolutionMode: profile.resolutionMode || profile.actionType,
    rangeFeet: profile.rangeFeet || 5,
    damageFormula: profile.damageFormula || null,
    healFormula: profile.healFormula || null,
    saveAbility: profile.saveAbility || null,
    saveDc: profile.saveDc || null,
    areaTemplate: geometry.areaTemplate || inferAreaTemplate(profile),
    affectedCellKeys: geometry.affectedCellKeys,
    affectedCombatantIds: geometry.affectedCombatantIds.length
      ? geometry.affectedCombatantIds
      : [resolvedTarget._id],
    summary:
      geometry.affectedCombatantIds.length > 1
        ? `${profile.name} reaches ${geometry.affectedCombatantIds.length} targets in the highlighted area.`
        : `${profile.name} targets ${resolvedTarget.displayName || resolvedTarget.name}.`,
  };
}
