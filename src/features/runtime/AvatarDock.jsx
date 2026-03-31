import React from "react";

import { Button } from "@/components/ui/button";

import { DmAudioControls } from "../audio/DmAudioControls";

export function AvatarDock({
  currentParticipant,
  controlledCombatant,
  audioPaused,
  onOpenSheet,
  onOpenSpells,
  onOpenGear,
  onPauseAudio,
  onResumeAudio,
}) {
  if (!currentParticipant) {
    return null;
  }

  return (
    <section className="runtime-avatar-dock">
      <div className="runtime-avatar-core">
        <strong>{(currentParticipant.visibleName || "Player").slice(0, 2).toUpperCase()}</strong>
        <span>{currentParticipant.visibleName}</span>
        <small>{controlledCombatant?.displayName || currentParticipant.archetypeKey || "Adventurer"}</small>
      </div>

      <div className="runtime-avatar-actions">
        <Button type="button" variant="outline" size="xs" className="runtime-avatar-action-button" onClick={onOpenSheet}>Sheet</Button>
        <Button type="button" variant="outline" size="xs" className="runtime-avatar-action-button" onClick={onOpenSpells}>Spells</Button>
        <Button type="button" variant="outline" size="xs" className="runtime-avatar-action-button" onClick={onOpenGear}>Gear</Button>
        <DmAudioControls audioPaused={audioPaused} onPause={onPauseAudio} onResume={onResumeAudio} />
      </div>
    </section>
  );
}
