import React, { useMemo, useState } from "react";

import {
  COMBAT_ACTIVATION_LABELS,
  getCombatantMovementRemaining,
  getProfileActivationType,
  resolveProfileTargetCombatantId,
  getSpecialCombatActions,
  isControlledCombatTurn,
  shouldRenderProfileInTray,
} from "../../contracts/combat";
import { CombatPreviewPopover } from "./CombatPreviewPopover";
import { TurnTimer } from "./TurnTimer";

function buildProfileActions(controlledCombatant) {
  const actions = [];

  for (const profile of controlledCombatant?.attackProfiles || []) {
    if (!shouldRenderProfileInTray(profile)) {
      continue;
    }
    actions.push({
      key: profile.key,
      label: profile.name,
      source: "profile",
      actionType: "attack",
      activationType: getProfileActivationType(profile, "action"),
      profile,
    });
  }

  for (const profile of controlledCombatant?.spellProfiles || []) {
    if (!shouldRenderProfileInTray(profile)) {
      continue;
    }
    actions.push({
      key: profile.key,
      label: profile.name,
      source: "profile",
      actionType: "castSpell",
      activationType: getProfileActivationType(profile, "action"),
      profile,
    });
  }

  return actions;
}

function getActivationState(controlledCombatant, activationType) {
  if (!controlledCombatant) {
    return "spent";
  }
  if (activationType === "action") {
    return controlledCombatant.actionAvailable ? "ready" : "spent";
  }
  if (activationType === "bonus") {
    return controlledCombatant.bonusActionAvailable ? "ready" : "spent";
  }
  if (activationType === "reaction") {
    return controlledCombatant.reactionAvailable ? "ready" : "spent";
  }
  return "ready";
}

export function ActionTray({
  combat,
  controlledCombatant,
  selectedCombatTarget,
  selectedCell,
  onPerformCombatAction,
  onIssueCombatPreview,
  onConfirmCombatPreview,
  onPreviewChange,
  busy,
  onOpenSheet,
}) {
  const [pendingAction, setPendingAction] = useState(null);
  const [serverPreview, setServerPreview] = useState(null);
  const isMyTurn = isControlledCombatTurn(combat, controlledCombatant);
  const target = useMemo(
    () => combat?.combatants?.find((combatant) => combatant._id === selectedCombatTarget) || null,
    [combat?.combatants, selectedCombatTarget],
  );
  const movementRemaining = getCombatantMovementRemaining(controlledCombatant);
  const trayActions = useMemo(() => {
    const grouped = {
      action: [],
      bonus: [],
      free: [],
      reaction: [],
    };
    for (const entry of buildProfileActions(controlledCombatant)) {
      grouped[entry.activationType] ||= [];
      grouped[entry.activationType].push(entry);
    }
    for (const entry of getSpecialCombatActions(controlledCombatant)) {
      grouped[entry.activationType] ||= [];
      grouped[entry.activationType].push({
        ...entry,
        source: "special",
      });
    }
    return grouped;
  }, [controlledCombatant]);

  if (!controlledCombatant) {
    return null;
  }

  async function requestProfilePreview(entry) {
    setPendingAction(entry);
    const targetCombatantId = resolveProfileTargetCombatantId(
      controlledCombatant,
      target,
      entry.profile,
    );
    const preview = await onIssueCombatPreview({
      type: entry.actionType,
      profileKey: entry.profile.key,
      targetCombatantId: targetCombatantId || undefined,
    });
    setServerPreview(preview);
    onPreviewChange?.(preview);
  }

  async function triggerSpecialAction(entry) {
    setPendingAction(null);
    setServerPreview(null);
    onPreviewChange?.(null);
    await onPerformCombatAction({
      type: entry.type,
      activationType: entry.activationType,
    });
  }

  async function confirmPendingAction() {
    if (!serverPreview?.previewId) {
      return;
    }
    await onConfirmCombatPreview(serverPreview.previewId);
    setPendingAction(null);
    setServerPreview(null);
    onPreviewChange?.(null);
  }

  function renderActionButtons(activationType) {
    const items = trayActions[activationType] || [];
    if (!items.length) {
      return <p className="beta-copy">No {COMBAT_ACTIVATION_LABELS[activationType].toLowerCase()} options.</p>;
    }

    return (
      <div className="runtime-action-list">
        {items.map((entry) => {
          const targetCombatantId =
            entry.source === "profile"
              ? resolveProfileTargetCombatantId(controlledCombatant, target, entry.profile)
              : "";
          const requiresTarget = entry.source === "profile" && entry.profile.targetSide !== "self";
          const disabled =
            !isMyTurn ||
            getActivationState(controlledCombatant, entry.activationType) !== "ready" ||
            (requiresTarget && !targetCombatantId) ||
            busy.startsWith("combat:");

          return (
            <button
              key={entry.key}
              type="button"
              disabled={disabled}
              onClick={() =>
                entry.source === "profile"
                  ? requestProfilePreview(entry)
                  : triggerSpecialAction(entry)
              }
            >
              {entry.label}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <section className="panel runtime-action-tray">
      <div className="runtime-transcript-head">
        <div>
          <p className="eyebrow">Combat</p>
          <h3>{isMyTurn ? "Your turn" : "Waiting on the initiative order"}</h3>
        </div>
        <button type="button" className="secondary" onClick={onOpenSheet}>Sheet</button>
      </div>

      <div className="action-tray-status">
        <span className="status-pill">Target: {target ? target.displayName || target.name : "none"}</span>
        <span className="status-pill">Focus: {selectedCell ? `${selectedCell.x},${selectedCell.y}` : "none"}</span>
        <span className="status-pill">Move: {movementRemaining}/{controlledCombatant.speed} ft</span>
        <span className={`status-pill ${controlledCombatant.actionAvailable ? "ready" : "spent"}`}>Action {controlledCombatant.actionAvailable ? "ready" : "spent"}</span>
        <span className={`status-pill ${controlledCombatant.bonusActionAvailable ? "ready" : "spent"}`}>Bonus {controlledCombatant.bonusActionAvailable ? "ready" : "spent"}</span>
        <span className={`status-pill ${controlledCombatant.reactionAvailable ? "ready" : "spent"}`}>Reaction {controlledCombatant.reactionAvailable ? "ready" : "spent"}</span>
        <TurnTimer turnTimerEndsAt={combat?.encounter?.turnTimerEndsAt} />
      </div>

      <p className="beta-copy">
        {isMyTurn
          ? `Click an open tile on the board to move up to ${movementRemaining} ft before ending your turn.`
          : "Board movement unlocks only on your turn."}
      </p>

      <div className="runtime-action-groups">
        {["action", "bonus", "free"].map((activationType) => (
          <div key={activationType} className="runtime-action-group">
            <div className="runtime-action-group-head">
              <strong>{COMBAT_ACTIVATION_LABELS[activationType]}</strong>
              <span>{getActivationState(controlledCombatant, activationType)}</span>
            </div>
            {renderActionButtons(activationType)}
          </div>
        ))}

        <div className="runtime-action-group">
          <div className="runtime-action-group-head">
            <strong>Turn</strong>
            <span>{isMyTurn ? "active" : "locked"}</span>
          </div>
          <div className="runtime-action-list">
            <button
              type="button"
              disabled={!isMyTurn || busy === "combat:endTurn"}
              onClick={() => onPerformCombatAction({ type: "endTurn" })}
            >
              End Turn
            </button>
          </div>
        </div>
      </div>

      <CombatPreviewPopover
        pendingAction={pendingAction}
        controlledCombatant={controlledCombatant}
        selectedCell={selectedCell}
        movementOptions={[]}
        preview={pendingAction?.profile || null}
        serverPreview={serverPreview}
        busy={busy}
        isMyTurn={isMyTurn}
        onCancel={() => {
          setPendingAction(null);
          setServerPreview(null);
          onPreviewChange?.(null);
        }}
        onConfirm={confirmPendingAction}
      />
    </section>
  );
}
