import React from "react";

export function GameHUD({
  activeScene,
  controlledCombatant,
  sceneContext,
}) {
  const conditions = controlledCombatant?.conditions?.length
    ? controlledCombatant.conditions.join(", ")
    : "Stable";

  return (
    <section className="runtime-game-hud">
      <article>
        <span>HP</span>
        <strong>
          {controlledCombatant ? `${controlledCombatant.currentHp}/${controlledCombatant.maxHp}` : "--"}
        </strong>
      </article>
      <article>
        <span>AC</span>
        <strong>{controlledCombatant?.armorClass || "--"}</strong>
      </article>
      <article>
        <span>Conditions</span>
        <strong>{conditions}</strong>
      </article>
      <article className="wide">
        <span>Objective</span>
        <strong>{activeScene?.objective || sceneContext?.scene?.objective || "Explore the current level."}</strong>
      </article>
    </section>
  );
}
