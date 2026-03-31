import React from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function formatSpellSlots(resources) {
  const entries = Object.entries(resources?.spellSlots || {});
  if (!entries.length) {
    return "No spell slots";
  }
  return entries.map(([level, remaining]) => `Level ${level}: ${remaining}`).join(" • ");
}

function renderProfiles(profiles, formatter) {
  if (!profiles?.length) {
    return <p className="beta-copy">None listed.</p>;
  }
  return profiles.map((profile) => (
    <p key={profile.key} className="beta-copy">{formatter(profile)}</p>
  ));
}

export function SheetDrawer({ combatant, open, mode = "sheet", onClose }) {
  if (!combatant) {
    return null;
  }

  const titles = {
    sheet: "Character sheet",
    spells: "Spellbook and abilities",
    gear: "Equipment and resources",
  };
  const descriptions = {
    sheet: "Core combat stats and readouts.",
    spells: "Available spells, powers, and slot pressure.",
    gear: "Weapons, equipment posture, and remaining resources.",
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose?.()}>
      <DialogContent className="runtime-sheet-dialog">
        <DialogHeader>
          <DialogTitle>{titles[mode] || titles.sheet}</DialogTitle>
          <DialogDescription>{combatant.displayName || combatant.name} • {descriptions[mode] || descriptions.sheet}</DialogDescription>
        </DialogHeader>

        <div className="sheet-grid">
          <article><span>Level</span><strong>{combatant.level}</strong></article>
          <article><span>HP</span><strong>{combatant.currentHp}/{combatant.maxHp}</strong></article>
          <article><span>AC</span><strong>{combatant.armorClass}</strong></article>
          <article><span>Speed</span><strong>{combatant.speed} ft</strong></article>
        </div>

        {mode !== "spells" ? (
          <div className="sheet-list">
            <div>
              <p className="eyebrow">Attacks</p>
              {renderProfiles(
                combatant.attackProfiles,
                (profile) => `${profile.name} · ${profile.damageFormula} · ${profile.rangeFeet} ft`,
              )}
            </div>
          </div>
        ) : null}

        {mode !== "gear" ? (
          <div className="sheet-list">
            <div>
              <p className="eyebrow">Spells / Abilities</p>
              {renderProfiles(
                combatant.spellProfiles,
                (profile) => `${profile.name}${profile.slotLevel ? ` · slot ${profile.slotLevel}` : ""}${profile.rangeFeet ? ` · ${profile.rangeFeet} ft` : ""}`,
              )}
            </div>
          </div>
        ) : null}

        {mode !== "sheet" ? (
          <div className="sheet-list">
            <div>
              <p className="eyebrow">Resources</p>
              <p className="beta-copy">Spell slots: {formatSpellSlots(combatant.resources)}</p>
              <p className="beta-copy">Second Wind: {combatant.resources?.secondWind?.usesRemaining ?? 0}</p>
              <p className="beta-copy">Action Surge: {combatant.resources?.actionSurge?.usesRemaining ?? 0}</p>
              {combatant.resistances?.length ? (
                <p className="beta-copy">Resistances: {combatant.resistances.join(", ")}</p>
              ) : null}
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
