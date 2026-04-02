import React, { useEffect, useMemo, useState } from "react";

import { ActionTray } from "../combat/ActionTray";
import { GameHUD } from "../hud/GameHUD";
import { DungeonCanvas } from "../map/DungeonCanvas";
import { useMapState } from "../map/useMapState";
import { useWASDMovement } from "../map/useWASDMovement";
import { NotesPanel } from "../notes/NotesPanel";
import { RuntimeRulesPanel } from "./RuntimeRulesPanel";
import { SceneDetailsPanel } from "./SceneDetailsPanel";

function getCombatFocusCell(controlledCombatant) {
  if (!controlledCombatant) {
    return null;
  }
  return {
    x: controlledCombatant.cellX ?? 0,
    y: controlledCombatant.cellY ?? 0,
  };
}

function buildOptimisticParticipants(session, currentParticipant, optimisticPosition) {
  if (!optimisticPosition || !currentParticipant?._id) {
    return session?.participants || [];
  }
  return (session?.participants || []).map((participant) =>
    participant._id === currentParticipant._id
      ? {
          ...participant,
          sceneX: optimisticPosition.x,
          sceneY: optimisticPosition.y,
        }
      : participant,
  );
}

function buildOverlayButtons(boardView, onBoardViewChange) {
  return [
    { key: "map", label: "Map" },
    { key: "scene", label: "Scene" },
    { key: "lore", label: "Lore" },
    { key: "notes", label: "Notes" },
  ].map((entry) => (
    <button
      key={entry.key}
      type="button"
      className={`runtime-overlay-toggle ${boardView === entry.key ? "active" : ""}`}
      onClick={() => onBoardViewChange(entry.key)}
    >
      {entry.label}
    </button>
  ));
}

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
  onMovePlayerStep,
  onInteractNearby,
  onMoveCombatantToCell,
  selectedCombatTarget,
  onSelectTarget,
  searchQuery,
  searchResults,
  corpusSources,
  busy,
  setBusy,
  setError,
  onSearchQueryChange,
  onSearch,
  onPerformCombatAction,
  onIssueCombatPreview,
  onConfirmCombatPreview,
  onPreviewChange,
  onOpenSheet,
}) {
  const [optimisticPosition, setOptimisticPosition] = useState(null);

  useEffect(() => {
    setOptimisticPosition(null);
  }, [activeScene?._id, currentParticipant?._id, mapInstance?.levelId]);

  useEffect(() => {
    if (
      optimisticPosition &&
      currentParticipant &&
      optimisticPosition.x === currentParticipant.sceneX &&
      optimisticPosition.y === currentParticipant.sceneY
    ) {
      setOptimisticPosition(null);
    }
  }, [currentParticipant?.sceneX, currentParticipant?.sceneY, optimisticPosition, currentParticipant]);

  const combatActive = combat?.encounter?.status === "active";
  const derivedParticipants = useMemo(
    () => buildOptimisticParticipants(session, currentParticipant, optimisticPosition),
    [currentParticipant, optimisticPosition, session],
  );
  const mapState = useMapState({
    participants: derivedParticipants,
    currentParticipantId: currentParticipant?._id,
    controlledCombatantId: controlledCombatant?._id,
    combat,
    activeScene,
    mapInstance,
    sceneProgress,
    combatPreview,
    selectedCell,
    selectedCombatTarget,
    speakerName: "",
  });
  const focusCell = combatActive
    ? getCombatFocusCell(controlledCombatant)
    : optimisticPosition || (currentParticipant
      ? { x: currentParticipant.sceneX ?? 0, y: currentParticipant.sceneY ?? 0 }
      : null);

  async function handleMove(direction) {
    if (combatActive || !currentParticipant || !mapState.kind || mapState.kind !== "dungeonLevel") {
      return null;
    }
    const delta = direction === "up"
      ? { x: 0, y: -1 }
      : direction === "down"
        ? { x: 0, y: 1 }
        : direction === "left"
          ? { x: -1, y: 0 }
          : { x: 1, y: 0 };
    const origin = optimisticPosition || {
      x: currentParticipant.sceneX ?? 0,
      y: currentParticipant.sceneY ?? 0,
    };
    const target = {
      x: origin.x + delta.x,
      y: origin.y + delta.y,
    };
    const targetCell = mapState.cells.find((cell) => cell.x === target.x && cell.y === target.y);
    const blocksMovement =
      targetCell?.templateCell?.blocked &&
      !(targetCell?.door?.autoOpen && targetCell?.door?.state !== "open");
    if (!targetCell || targetCell.isHidden || blocksMovement || targetCell.combatant || targetCell.participant) {
      return null;
    }
    setOptimisticPosition(target);
    const result = await onMovePlayerStep?.(direction);
    if (!result?.ok) {
      setOptimisticPosition(null);
      return result;
    }
    setOptimisticPosition({
      x: result.x,
      y: result.y,
    });
    return result;
  }

  useWASDMovement({
    enabled: mapState.kind === "dungeonLevel" && !combatActive,
    busy: Boolean(busy),
    onMove: handleMove,
    onInteract: onInteractNearby,
  });

  return (
    <section className="runtime-playfield runtime-playfield-canvas">
      <GameHUD
        activeScene={activeScene}
        controlledCombatant={controlledCombatant}
        sceneContext={sceneContext}
      />

      <div className="runtime-canvas-stage">
        <div className="runtime-canvas-toolbar">
          {buildOverlayButtons(boardView, onBoardViewChange)}
          <span className="runtime-inline-hint">
            {mapState.kind === "dungeonLevel"
              ? "WASD to move, E to interact"
              : "Legacy scene grid remains available for non-level scenes"}
          </span>
        </div>

        <DungeonCanvas
          mapState={mapState}
          focusCell={focusCell}
          onSelectCell={onSelectCell}
          combatActive={combatActive}
          canMoveCombatant={Boolean(controlledCombatant?._id && combat?.currentCombatant?._id === controlledCombatant?._id)}
          onMoveCombatantToCell={onMoveCombatantToCell}
        />

        {boardView !== "map" ? (
          <section className="runtime-overlay-panel panel">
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
          </section>
        ) : null}
      </div>

      <ActionTray
        combat={combat}
        controlledCombatant={controlledCombatant}
        selectedCombatTarget={selectedCombatTarget}
        selectedCell={selectedCell}
        onSelectTarget={onSelectTarget}
        onPerformCombatAction={onPerformCombatAction}
        onIssueCombatPreview={onIssueCombatPreview}
        onConfirmCombatPreview={onConfirmCombatPreview}
        onPreviewChange={onPreviewChange}
        busy={busy}
        onOpenSheet={onOpenSheet}
      />
    </section>
  );
}
