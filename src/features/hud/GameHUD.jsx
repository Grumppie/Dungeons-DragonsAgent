import React from "react";

export function GameHUD({
  activeScene,
  controlledCombatant,
  sceneContext,
}) {
  const conditions = controlledCombatant?.conditions?.length
    ? controlledCombatant.conditions.join(", ")
    : "Stable";
  const currentRoom = sceneContext?.currentRoom?.title || "Unmapped Passage";
  const nearbyEntityCount = sceneContext?.nearbyEntities?.length || 0;
  const objective = activeScene?.objective || sceneContext?.scene?.objective || "Explore the current level.";
  const objectiveWithContext =
    nearbyEntityCount > 0
      ? `${objective} Nearby activity: ${nearbyEntityCount} point${nearbyEntityCount === 1 ? "" : "s"} of interest.`
      : objective;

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
      <article>
        <span>Location</span>
        <strong>{currentRoom}</strong>
      </article>
      <article className="wide">
        <span>Objective</span>
        <strong>{objectiveWithContext}</strong>
      </article>
    </section>
  );
}
