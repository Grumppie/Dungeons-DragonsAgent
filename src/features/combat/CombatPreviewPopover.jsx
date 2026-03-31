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
          <p className="beta-copy">
            {serverPreview.damageFormula
              ? "Damage roll"
              : serverPreview.healFormula || preview?.healFormula
                ? "Healing roll"
                : "Formula"}: {serverPreview.damageFormula || serverPreview.healFormula || preview?.damageFormula || preview?.healFormula || "special"}
          </p>
          <p className="beta-copy">Affected cells: {serverPreview.affectedCellKeys?.length || 0}</p>
          <p className="beta-copy">Targets in area: {serverPreview.affectedCombatantIds?.length || 0}</p>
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
