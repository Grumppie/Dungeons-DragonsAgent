import React from "react";

export function SceneDetailsPanel({ activeScene, sceneContext, sceneFacts }) {
  return (
    <section className="panel runtime-scene-details">
      <div className="runtime-channel-head">
        <div>
          <p className="eyebrow">Scene Details</p>
          <h3>{activeScene?.title || "Awaiting scene"}</h3>
        </div>
      </div>

      <div className="runtime-detail-grid">
        <article className="runtime-detail-card">
          <strong>Summary</strong>
          <p>{activeScene?.summary || sceneContext?.scene?.summary || "The scene has not resolved into view yet."}</p>
        </article>
        <article className="runtime-detail-card">
          <strong>Objective</strong>
          <p>{activeScene?.objectiveText || activeScene?.objective || sceneContext?.scene?.objective || "No objective yet."}</p>
        </article>
        <article className="runtime-detail-card">
          <strong>Pressure</strong>
          <p>{sceneContext?.scene?.pressure || "steady"} ({sceneContext?.scene?.pressureTier || "medium"})</p>
        </article>
        <article className="runtime-detail-card">
          <strong>Exit State</strong>
          <p>{sceneContext?.gates?.transition === "open" ? "The exit path is open." : "The exit path is still gated."}</p>
        </article>
      </div>

      <div className="runtime-detail-grid two-column">
        <article className="runtime-detail-card">
          <strong>Visible interactables</strong>
          <ul>
            {(sceneContext?.visibleInteractables || []).map((entry) => (
              <li key={entry.id}>{entry.label}</li>
            ))}
            {!sceneContext?.visibleInteractables?.length ? <li>No public leads are marked yet.</li> : null}
          </ul>
        </article>
        <article className="runtime-detail-card">
          <strong>Recent facts</strong>
          <ul>
            {(sceneFacts || []).map((fact) => (
              <li key={fact._id || `${fact.factType}-${fact.summary}`}>{fact.summary}</li>
            ))}
            {!sceneFacts?.length ? <li>No facts have been logged yet.</li> : null}
          </ul>
        </article>
      </div>
    </section>
  );
}
