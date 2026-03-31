export const COMBAT_ACTIVATION_LABELS = {
  action: "Action",
  bonus: "Bonus",
  reaction: "Reaction",
  free: "Free",
};

export function getProfileActivationType(profile, fallback = "action") {
  return profile?.activationType || fallback;
}

export function getCombatantMovementRemaining(combatant) {
  return Number.isFinite(combatant?.movementRemainingFeet)
    ? combatant.movementRemainingFeet
    : combatant?.speed || 0;
}

export function resolveProfileTargetCombatantId(controlledCombatant, selectedCombatTarget, profile) {
  if (!controlledCombatant || !profile) {
    return "";
  }

  if (profile.targetSide === "self") {
    return controlledCombatant._id;
  }

  if (profile.targetSide === "ally") {
    if (!selectedCombatTarget || selectedCombatTarget.side !== controlledCombatant.side) {
      return controlledCombatant._id;
    }
    return selectedCombatTarget._id;
  }

  if (profile.targetSide === "enemy") {
    if (!selectedCombatTarget || selectedCombatTarget.side === controlledCombatant.side) {
      return "";
    }
    return selectedCombatTarget._id;
  }

  return selectedCombatTarget?._id || "";
}

export function isControlledCombatTurn(combat, controlledCombatant) {
  return Boolean(
    combat?.currentCombatant?._id &&
    controlledCombatant?._id &&
    combat.currentCombatant._id === controlledCombatant._id,
  );
}

export function getSpecialCombatActions(controlledCombatant) {
  if (!controlledCombatant) {
    return [];
  }

  const actions = [
    {
      key: "dash-action",
      label: "Dash",
      description: "Spend your action to gain extra movement.",
      type: "dash",
      activationType: "action",
    },
    {
      key: "disengage-action",
      label: "Disengage",
      description: "Spend your action to avoid opportunity attacks.",
      type: "disengage",
      activationType: "action",
    },
    {
      key: "dodge-action",
      label: "Dodge",
      description: "Spend your action to impose disadvantage on attacks against you.",
      type: "dodge",
      activationType: "action",
    },
  ];

  const hasCunningAction = (controlledCombatant.spellProfiles || []).some(
    (profile) => profile.key === "cunning-action",
  );
  if (hasCunningAction) {
    actions.push(
      {
        key: "dash-bonus",
        label: "Cunning Dash",
        description: "Spend your bonus action to dash.",
        type: "dash",
        activationType: "bonus",
      },
      {
        key: "disengage-bonus",
        label: "Cunning Disengage",
        description: "Spend your bonus action to disengage.",
        type: "disengage",
        activationType: "bonus",
      },
    );
  }

  return actions;
}

export function shouldRenderProfileInTray(profile) {
  return profile?.key !== "cunning-action";
}
