import React from "react";

import { getCombatantMovementRemaining } from "../../contracts/combat";

function formatSpellSlots(resources) {
  const entries = Object.entries(resources?.spellSlots || {});
  if (!entries.length) {
    return "None";
  }
  return entries
    .map(([level, remaining]) => `L${level}:${remaining}`)
    .join(" • ");
}

function formatWeapon(controlledCombatant) {
  const equipped = controlledCombatant?.attackProfiles?.[0];
  if (!equipped) {
    return "Unarmed";
  }
  return `${equipped.name} ready`;
}

export function PlayerVitalsBar({ controlledCombatant }) {
  if (!controlledCombatant) {
    return null;
  }

  const vitals = [
    { label: "HP", value: `${controlledCombatant.currentHp}/${controlledCombatant.maxHp}` },
    { label: "AC", value: controlledCombatant.armorClass },
    { label: "Move", value: `${getCombatantMovementRemaining(controlledCombatant)}/${controlledCombatant.speed} ft` },
    { label: "Spell Slots", value: formatSpellSlots(controlledCombatant.resources) },
    { label: "Weapon", value: formatWeapon(controlledCombatant) },
    { label: "Concentration", value: controlledCombatant.concentration?.spellKey || "None" },
  ];

  return (
    <section className="runtime-vitals-bar">
      {vitals.map((vital) => (
        <article key={vital.label} className="runtime-vital-chip">
          <span>{vital.label}</span>
          <strong>{vital.value}</strong>
        </article>
      ))}
    </section>
  );
}
