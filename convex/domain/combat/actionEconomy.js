const ACTION_SURGE_RESERVE = "action-surge-reserve";
const DODGING_CONDITION = "dodging";
const DISENGAGING_CONDITION = "disengaging";
const TURN_SCOPED_CONDITIONS = new Set([
  ACTION_SURGE_RESERVE,
  DODGING_CONDITION,
  DISENGAGING_CONDITION,
]);

export {
  ACTION_SURGE_RESERVE,
  DODGING_CONDITION,
  DISENGAGING_CONDITION,
};

function uniqueConditions(conditions) {
  return Array.from(new Set((conditions || []).filter(Boolean)));
}

export function clearTurnScopedConditions(conditions) {
  return (conditions || []).filter((condition) => !TURN_SCOPED_CONDITIONS.has(condition));
}

export function buildTurnRefreshPatch(combatant) {
  return {
    movementRemainingFeet: combatant.speed,
    actionAvailable: true,
    bonusActionAvailable: true,
    reactionAvailable: true,
    conditions: clearTurnScopedConditions(combatant.conditions),
  };
}

export function getMovementRemainingFeet(combatant) {
  return Number.isFinite(combatant?.movementRemainingFeet)
    ? combatant.movementRemainingFeet
    : combatant?.speed || 0;
}

export function getActivationType(profile, fallback = "action") {
  return profile?.activationType || fallback;
}

export function assertActivationAvailable(combatant, activationType) {
  if (activationType === "action" && !combatant.actionAvailable) {
    throw new Error("Your action has already been spent this turn.");
  }
  if (activationType === "bonus" && !combatant.bonusActionAvailable) {
    throw new Error("Your bonus action has already been spent this turn.");
  }
  if (activationType === "reaction" && !combatant.reactionAvailable) {
    throw new Error("Your reaction is no longer available.");
  }
}

export function consumeActivation(combatant, activationType) {
  assertActivationAvailable(combatant, activationType);

  if (activationType === "action") {
    if ((combatant.conditions || []).includes(ACTION_SURGE_RESERVE)) {
      return {
        actionAvailable: true,
        conditions: (combatant.conditions || []).filter(
          (condition) => condition !== ACTION_SURGE_RESERVE,
        ),
      };
    }
    return {
      actionAvailable: false,
    };
  }

  if (activationType === "bonus") {
    return {
      bonusActionAvailable: false,
    };
  }

  if (activationType === "reaction") {
    return {
      reactionAvailable: false,
    };
  }

  return {};
}

export function consumeMovement(combatant, feetUsed) {
  return {
    movementRemainingFeet: Math.max(0, getMovementRemainingFeet(combatant) - Number(feetUsed || 0)),
  };
}

export function grantActionSurge(combatant) {
  if ((combatant.conditions || []).includes(ACTION_SURGE_RESERVE)) {
    throw new Error("Action Surge has already been committed this turn.");
  }

  if (combatant.actionAvailable) {
    return {
      conditions: uniqueConditions([...(combatant.conditions || []), ACTION_SURGE_RESERVE]),
    };
  }

  return {
    actionAvailable: true,
  };
}

export function markDodging(combatant) {
  return {
    conditions: uniqueConditions([...(combatant.conditions || []), DODGING_CONDITION]),
  };
}

export function markDisengaging(combatant) {
  return {
    conditions: uniqueConditions([...(combatant.conditions || []), DISENGAGING_CONDITION]),
  };
}

export function isDodging(combatant) {
  return (combatant.conditions || []).includes(DODGING_CONDITION);
}

export function isDisengaging(combatant) {
  return (combatant.conditions || []).includes(DISENGAGING_CONDITION);
}
