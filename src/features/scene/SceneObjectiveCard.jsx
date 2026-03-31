import React from "react";

export function SceneObjectiveCard({ activeScene }) {
  return (
    <div className="runtime-scene-brief">
      <div className="runtime-scene-copy">
        <p className="eyebrow">Current Scene</p>
        <h1>{activeScene?.title || "Awaiting Scene"}</h1>
        <p className="beta-copy">{activeScene?.summary || "The run has not started yet."}</p>
      </div>
      <aside className="runtime-scene-objective">
        <p className="eyebrow">Objective</p>
        <p>{activeScene?.objectiveText || activeScene?.objective || "No objective yet"}</p>
      </aside>
    </div>
  );
}
