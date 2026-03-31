import React from "react";

import { ActionTray } from "../combat/ActionTray";
import { AudioBroadcastPlayer } from "../audio/AudioBroadcastPlayer";
import {
  buildExchangePlaybackRequest,
  buildReplyPlaybackRequest,
} from "../audio/playbackSelectors";
import { SelectionPopover } from "../map/SelectionPopover";
import { SheetDrawer } from "../sheet/SheetDrawer";
import { AvatarDock } from "./AvatarDock";
import { PlayerStatsStrip } from "./PlayerStatsStrip";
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
  onMovePlayerToken,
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
  const activeTranscript = sceneRuntime?.liveTranscript?.slice(-1)?.[0] || null;

  async function handleQuickPrompt({ content, promptMode = "ask", sourceKind, sourceId, sourceLabel }) {
    if (!content?.trim()) {
      return;
    }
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
      <div className="runtime-main-grid">
        <div className="runtime-left-column">
          <RuntimePlayfield
            session={session}
            currentParticipant={currentParticipant}
            controlledCombatant={controlledCombatant}
            combat={combat}
            activeScene={activeScene}
            mapInstance={sceneRuntime?.mapInstance}
            sceneContext={sceneRuntime?.sceneContext}
            sceneFacts={sceneFacts}
            sceneProgress={sceneRuntime?.sceneProgress}
            combatPreview={shellState.combatPreview}
            boardView={shellState.boardView}
            onBoardViewChange={shellState.setBoardView}
            selectedCell={selectedCell}
            onSelectCell={onSelectCell}
            onMovePlayerToken={onMovePlayerToken}
            onMoveCombatantToCell={onMoveCombatantToCell}
            selectedCombatTarget={selectedCombatTarget}
            onSelectTarget={onSelectTarget}
            searchQuery={searchQuery}
            searchResults={searchResults}
            corpusSources={corpusSources}
            activeTranscript={activeTranscript}
            dmStatus={dmStatus}
            speakerName={speakerName}
            busy={busy}
            setBusy={setBusy}
            setError={setError}
            onSearchQueryChange={onSearchQueryChange}
            onSearch={onSearch}
          />

          <div className="runtime-bottom-hud">
            <AvatarDock
              currentParticipant={currentParticipant}
              controlledCombatant={controlledCombatant}
              audioPaused={shellState.audioPaused}
              onOpenSheet={() => shellState.setSheetMode("sheet")}
              onOpenSpells={() => shellState.setSheetMode("spells")}
              onOpenGear={() => shellState.setSheetMode("gear")}
              onPauseAudio={shellState.pauseAudio}
              onResumeAudio={shellState.resumeAudio}
            />

            <div className="runtime-bottom-main">
              <ActionTray
                combat={combat}
                controlledCombatant={controlledCombatant}
                selectedCombatTarget={selectedCombatTarget}
                selectedCell={selectedCell}
                onSelectTarget={onSelectTarget}
                onPerformCombatAction={onPerformCombatAction}
                onIssueCombatPreview={onIssueCombatPreview}
                onConfirmCombatPreview={onConfirmCombatPreview}
                onPreviewChange={shellState.setCombatPreview}
                busy={busy}
                onOpenSheet={() => shellState.setSheetMode("sheet")}
              />
              <PlayerStatsStrip controlledCombatant={controlledCombatant} />
            </div>
          </div>
        </div>

        <div className="runtime-right-column">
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
        selectedCombatTarget={selectedCombatTarget}
        activeScene={activeScene}
        combat={combat}
        controlledCombatantId={controlledCombatant?._id}
        onSelectTarget={onSelectTarget}
        onClose={() => onSelectCell(null)}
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
