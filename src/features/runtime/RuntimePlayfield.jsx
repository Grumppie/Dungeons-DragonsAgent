import React from "react";

import { SceneGrid } from "../map/SceneGrid";
import { NotesPanel } from "../notes/NotesPanel";
import { BoardTabs } from "./BoardTabs";
import { PlayerVitalsBar } from "./PlayerVitalsBar";
import { RuntimeCommandDeck } from "./RuntimeCommandDeck";
import { RuntimeRulesPanel } from "./RuntimeRulesPanel";
import { SceneDetailsPanel } from "./SceneDetailsPanel";

export function RuntimePlayfield({
  session,
  currentParticipant,
  controlledCombatant,
  combat,
  activeScene,
  mapInstance,
  sceneContext,
  sceneFacts,
  sceneProgress,
  combatPreview,
  boardView,
  onBoardViewChange,
  selectedCell,
  onSelectCell,
  onMovePlayerToken,
  onMoveCombatantToCell,
  selectedCombatTarget,
  onSelectTarget,
  searchQuery,
  searchResults,
  corpusSources,
  activeTranscript,
  dmStatus,
  speakerName,
  busy,
  setBusy,
  setError,
  onSearchQueryChange,
  onSearch,
}) {
  return (
    <section className="runtime-playfield">
      <div className="runtime-playfield-top">
        <RuntimeCommandDeck
          sessionTitle={session?.title}
          activeScene={activeScene}
          sceneProgress={sceneProgress}
          dmStatus={dmStatus}
          speakerName={speakerName}
          combat={combat}
          activeTranscript={activeTranscript}
          latestDmMessage={null}
          sceneFacts={sceneFacts}
        />

        <div className="runtime-playfield-support">
          <PlayerVitalsBar controlledCombatant={controlledCombatant} />
          <section className="runtime-board-tabs-shell">
            <BoardTabs value={boardView} onValueChange={onBoardViewChange} />
          </section>
        </div>
      </div>

      <div className="runtime-board-stage">
        {boardView === "map" ? (
          <SceneGrid
            key={activeScene?._id || "runtime-scene-grid"}
            participants={session?.participants || []}
            currentParticipantId={currentParticipant?._id}
            controlledCombatantId={controlledCombatant?._id}
            combat={combat}
            activeScene={activeScene}
            mapInstance={mapInstance}
            sceneProgress={sceneProgress}
            combatPreview={combatPreview}
            selectedCell={selectedCell}
            onSelectCell={onSelectCell}
            onMovePlayerToken={onMovePlayerToken}
            onMoveCombatantToCell={onMoveCombatantToCell}
            selectedCombatTarget={selectedCombatTarget}
            onSelectTarget={onSelectTarget}
            speakerName={speakerName}
          />
        ) : null}

        {boardView === "scene" ? (
          <SceneDetailsPanel
            activeScene={activeScene}
            sceneContext={sceneContext}
            sceneFacts={sceneFacts}
          />
        ) : null}

        {boardView === "lore" ? (
          <RuntimeRulesPanel
            searchQuery={searchQuery}
            searchResults={searchResults}
            corpusSources={corpusSources}
            busy={busy}
            onSearchQueryChange={onSearchQueryChange}
            onSearch={onSearch}
          />
        ) : null}

        {boardView === "notes" ? (
          <NotesPanel
            sessionId={session?._id}
            busy={busy}
            setBusy={setBusy}
            setError={setError}
          />
        ) : null}
      </div>
    </section>
  );
}
