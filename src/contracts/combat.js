export const COMBAT_ACTIVATION_LABELS = {
  action: "Action",
  bonus: "Bonus",
  reaction: "Reaction",
  free: "Free",
};

function hashCombatKey(key) {
  let hash = 0;
  const source = String(key || "");
  for (let index = 0; index < source.length; index += 1) {
    hash = (hash * 31 + source.charCodeAt(index)) >>> 0;
  }
  return hash;
}

export function getProfileActivationType(profile, fallback = "action") {
  return profile?.activationType || fallback;
}

export function getCombatantMovementRemaining(combatant) {
  return Number.isFinite(combatant?.movementRemainingFeet)
    ? combatant.movementRemainingFeet
    : combatant?.speed || 0;
}

export function buildCombatImpactIndex(events = []) {
  const impacts = new Map();

  for (const event of events || []) {
    const targetId = event?.payload?.targetId;
    if (!targetId) {
      continue;
    }
    if (impacts.has(String(targetId))) {
      continue;
    }

    let tone = "";
    if (event?.payload?.healing) {
      tone = "healed";
    } else if (
      event?.payload?.damage ||
      Number(event?.payload?.appliedDamage || 0) > 0 ||
      (event?.eventType === "death-save" && event?.payload?.outcome === "revived")
    ) {
      tone = "damaged";
    }

    if (!tone) {
      continue;
    }

    impacts.set(String(targetId), {
      tone,
      variant: hashCombatKey(`${event._id || event.createdAt}:${targetId}:${tone}`) % 3,
      createdAt: event.createdAt || 0,
      eventType: event.eventType || "",
    });
  }

  return impacts;
}

export function describeCombatantVitalState(combatant, viewerCombatantId) {
  if (!combatant) {
    return "Unknown";
  }
  if (combatant._id === viewerCombatantId) {
    return `${combatant.currentHp}/${combatant.maxHp} HP`;
  }
  if (combatant.isDead) {
    return "Defeated";
  }
  if (combatant.isDowned || combatant.currentHp <= 0) {
    return "Down";
  }
  if (combatant.currentHp >= combatant.maxHp) {
    return "Unhurt";
  }
  return "Wounded";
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
