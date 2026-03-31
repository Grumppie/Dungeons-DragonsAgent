import React from "react";

const ABILITY_ORDER = ["str", "dex", "con", "int", "wis", "cha"];

function formatModifier(value) {
  const number = Number(value || 0);
  return number >= 0 ? `+${number}` : String(number);
}

export function PlayerStatsStrip({ controlledCombatant }) {
  if (!controlledCombatant) {
    return null;
  }

  return (
    <section className="runtime-stats-strip">
      {ABILITY_ORDER.map((ability) => (
        <article key={ability} className="runtime-stat-pill">
          <span>{ability.toUpperCase()}</span>
          <strong>{formatModifier(controlledCombatant.savingThrows?.[ability])}</strong>
        </article>
      ))}
    </section>
  );
}
