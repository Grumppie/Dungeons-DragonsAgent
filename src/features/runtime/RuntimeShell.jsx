import React from "react";

import { AudioBroadcastPlayer } from "../audio/AudioBroadcastPlayer";
import {
  buildExchangePlaybackRequest,
  buildReplyPlaybackRequest,
} from "../audio/playbackSelectors";
import { SelectionPopover } from "../map/SelectionPopover";
import { SheetDrawer } from "../sheet/SheetDrawer";
import { RightRailBoundary } from "./RightRailBoundary";
import { RightRail } from "./RightRail";
import { RuntimePlayfield } from "./RuntimePlayfield";
import { useRuntimeController } from "./useRuntimeController";
import { useRuntimeShellState } from "./useRuntimeShellState";

export function RuntimeShell({
  session,
  adventure,
  combat,
  sceneRuntime,
  currentParticipant,
  controlledCombatant,
  busy,
  searchQuery,
  searchResults,
  corpusSources,
  selectedCombatTarget,
  selectedCell,
  setBusy,
  setError,
  onSearchQueryChange,
  onSearch,
  onSelectTarget,
  onSelectCell,
  onPerformCombatAction,
  onIssueCombatPreview,
  onConfirmCombatPreview,
  onSubmitPrompt,
  onMovePlayerStep,
  onInteractNearby,
  onMoveCombatantToCell,
}) {
  const {
    activeScene,
    activeSceneOpeningMessage,
    sceneFacts,
    transcriptAudioHistory,
    speakerName,
  } = useRuntimeController({ session, adventure, sceneRuntime });
  const shellState = useRuntimeShellState();
  const dmStatus = session?.dmStatus || "idle";

  async function handleQuickPrompt({ content, promptMode = "ask", sourceKind, sourceId, sourceLabel }) {
    if (!content?.trim()) {
      return;
    }
    shellState.setInteractionChoices([]);
    onSelectCell(null);
    await onSubmitPrompt({
      content,
      promptMode,
      visibility: currentParticipant?.autoShareDmThreadToParty ? "party" : "private",
      sourceKind,
      sourceId,
      sourceLabel,
    });
  }

  async function handleInteractNearby(entityId) {
    const result = await onInteractNearby?.(entityId);
    if (!result) {
      return null;
    }
    if (result.code !== "choose") {
      shellState.setInteractionChoices([]);
    }
    if (result.code === "prompt") {
      const verb =
        result.promptMode === "speak"
          ? `I speak to ${result.sourceLabel}.`
          : result.promptMode === "loot"
            ? `I search ${result.sourceLabel} for anything useful.`
            : `I inspect ${result.sourceLabel} closely.`;
      await handleQuickPrompt({
        content: verb,
        promptMode: result.promptMode,
        sourceKind: result.sourceKind,
        sourceId: result.sourceId,
        sourceLabel: result.sourceLabel,
      });
    }
    if (result.code === "choose" && result.options?.length) {
      shellState.setInteractionChoices(result.options);
    }
    return result;
  }

  function handleSelectCell(nextCell) {
    shellState.setInteractionChoices([]);
    onSelectCell(nextCell);
  }

  function handleCloseSelection() {
    shellState.setInteractionChoices([]);
    onSelectCell(null);
  }

  function playReply(message) {
    shellState.requestPlayback(
      buildReplyPlaybackRequest({
        message,
        transcriptAudioHistory,
      }),
    );
  }

  function playExchange(exchange) {
    shellState.requestPlayback(
      buildExchangePlaybackRequest({
        exchange,
        transcriptAudioHistory,
        currentParticipantName: currentParticipant?.visibleName || "You",
      }),
    );
  }

  return (
    <div className="runtime-shell runtime-shell-immersive" data-testid="runtime-shell-root">
      <div className={`runtime-main-grid ${shellState.railCollapsed ? "chat-collapsed" : ""}`}>
        <div className="runtime-left-column">
          <RuntimePlayfield
            session={session}
            currentParticipant={currentParticipant}
            controlledCombatant={controlledCombatant}
            combat={combat}
            activeScene={activeScene}
            mapInstance={sceneRuntime?.map || sceneRuntime?.mapInstance}
            sceneContext={sceneRuntime?.sceneContext}
            sceneFacts={sceneFacts}
            sceneProgress={sceneRuntime?.sceneProgress}
            combatPreview={shellState.combatPreview}
            boardView={shellState.boardView}
            onBoardViewChange={shellState.setBoardView}
            selectedCell={selectedCell}
            onSelectCell={handleSelectCell}
            onMovePlayerStep={onMovePlayerStep}
            onInteractNearby={handleInteractNearby}
            onMoveCombatantToCell={onMoveCombatantToCell}
            selectedCombatTarget={selectedCombatTarget}
            onSelectTarget={onSelectTarget}
            searchQuery={searchQuery}
            searchResults={searchResults}
            corpusSources={corpusSources}
            busy={busy}
            setBusy={setBusy}
            setError={setError}
            onSearchQueryChange={onSearchQueryChange}
            onSearch={onSearch}
            onPerformCombatAction={onPerformCombatAction}
            onIssueCombatPreview={onIssueCombatPreview}
            onConfirmCombatPreview={onConfirmCombatPreview}
            onPreviewChange={shellState.setCombatPreview}
            onOpenSheet={() => shellState.setSheetMode("sheet")}
          />
        </div>

        <div className="runtime-right-column">
          <div className="runtime-chat-toggle-row">
            <button
              type="button"
              className="secondary"
              onClick={() => shellState.setRailCollapsed(!shellState.railCollapsed)}
            >
              {shellState.railCollapsed ? "Open Chat" : "Hide Chat"}
            </button>
          </div>
          {!shellState.railCollapsed ? (
            <RightRailBoundary
              resetKey={`${session?._id || "no-session"}:${currentParticipant?._id || "no-participant"}:${shellState.channelView}`}
            >
              <RightRail
                sessionId={session?._id}
                currentParticipant={currentParticipant}
                combat={combat}
                sceneRuntime={sceneRuntime}
                dmStatus={dmStatus}
                busy={busy}
                channelView={shellState.channelView}
                audioPaused={shellState.audioPaused}
                setBusy={setBusy}
                setError={setError}
                onChannelViewChange={shellState.setChannelView}
                onSubmitPrompt={onSubmitPrompt}
                onPauseAudio={shellState.pauseAudio}
                onResumeAudio={shellState.resumeAudio}
                onPlayReply={playReply}
                onPlayExchange={playExchange}
              />
            </RightRailBoundary>
          ) : null}
        </div>
      </div>

      <AudioBroadcastPlayer
        history={transcriptAudioHistory}
        activeSceneId={activeScene?._id}
        sceneOpeningMessage={activeSceneOpeningMessage}
        playRequest={shellState.playRequest}
        controlRequest={shellState.controlRequest}
        audioPaused={shellState.audioPaused}
      />

      <SelectionPopover
        selectedCell={selectedCell}
        interactionChoices={shellState.interactionChoices}
        selectedCombatTarget={selectedCombatTarget}
        activeScene={activeScene}
        combat={combat}
        controlledCombatantId={controlledCombatant?._id}
        onSelectTarget={onSelectTarget}
        onChooseInteraction={handleInteractNearby}
        onClose={handleCloseSelection}
        onQuickPrompt={handleQuickPrompt}
      />

      <SheetDrawer
        combatant={controlledCombatant}
        mode={shellState.sheetMode}
        open={Boolean(shellState.sheetMode)}
        onClose={() => shellState.setSheetMode("")}
      />
    </div>
  );
}
