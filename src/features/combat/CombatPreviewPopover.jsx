import React from "react";

export function CombatPreviewPopover({
  pendingAction,
  controlledCombatant,
  preview,
  serverPreview,
  busy,
  isMyTurn,
  onCancel,
  onConfirm,
}) {
  if (!pendingAction) {
    return null;
  }

  return (
    <article className="runtime-preview-card combat-preview-popover">
      <p className="eyebrow">Preview</p>
      {serverPreview ? (
        <>
          <h4>{preview?.name || serverPreview.profileKey}</h4>
          <p className="beta-copy">{serverPreview.reason}</p>
          <p className="beta-copy">Activation: {serverPreview.activationType || preview?.activationType || "action"}</p>
          <p className="beta-copy">Range: {serverPreview.rangeFeet || preview?.rangeFeet} ft</p>
          <p className="beta-copy">
            Area: {serverPreview.areaTemplate?.shape || preview?.areaTemplate} {serverPreview.areaTemplate?.sizeFeet || ""}
          </p>
          <p className="beta-copy">Formula: {serverPreview.damageFormula || preview?.damageFormula || preview?.healFormula || "special"}</p>
        </>
      ) : null}
      <div className="runtime-preview-actions">
        <button type="button" className="secondary" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" onClick={onConfirm} disabled={!isMyTurn || busy.startsWith("combat:")}>
          {busy.startsWith("combat:") ? "Resolving..." : "Confirm"}
        </button>
      </div>
    </article>
  );
}
