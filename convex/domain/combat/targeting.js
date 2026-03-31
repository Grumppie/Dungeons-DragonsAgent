export function resolveCombatProfile(actor, action) {
  if (action.type === "attack") {
    return actor.attackProfiles.find((entry) => entry.key === action.profileKey) || null;
  }

  if (action.type === "castSpell") {
    return actor.spellProfiles.find((entry) => entry.key === action.profileKey) || null;
  }

  return null;
}

export function resolveCombatActionTarget({ actor, action, profile, combatantMap }) {
  if (profile.targetSide === "self") {
    return actor;
  }

  if (!action.targetCombatantId) {
    return null;
  }

  return combatantMap.get(action.targetCombatantId) || null;
}

export function assertTargetMatchesProfile({ actor, target, action, profile }) {
  if (!target) {
    throw new Error("A valid target is required.");
  }

  if (profile.targetSide === "self") {
    if (action.targetCombatantId && action.targetCombatantId !== actor._id) {
      throw new Error("Self-targeting actions cannot select a different target.");
    }
    if (target._id !== actor._id) {
      throw new Error("This action can only target yourself.");
    }
    return;
  }

  if (profile.targetSide === "enemy" && target.side === actor.side) {
    throw new Error("This action must target an enemy.");
  }

  if (profile.targetSide === "ally" && target.side !== actor.side) {
    throw new Error("This action must target an ally.");
  }
}

export function isTargetValidForProfile(actor, target, profile) {
  if (!actor || !target || !profile) {
    return false;
  }
  if (profile.targetSide === "self") {
    return target._id === actor._id;
  }
  if (profile.targetSide === "enemy") {
    return target.side !== actor.side;
  }
  if (profile.targetSide === "ally") {
    return target.side === actor.side;
  }
  return true;
}
