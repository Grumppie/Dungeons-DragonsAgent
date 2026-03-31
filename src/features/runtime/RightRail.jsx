import React from "react";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CHANNEL_VIEW_OPTIONS } from "@/contracts/runtime";

import { DmThreadPanel } from "../chat/DmThreadPanel";
import { PartyChannelPanel } from "../chat/PartyChannelPanel";
import { DirectChannelPanel } from "../chat/DirectChannelPanel";
import { useRuntimeChat } from "../chat/useRuntimeChat";

export function RightRail({
  sessionId,
  currentParticipant,
  combat,
  sceneRuntime,
  dmStatus,
  busy,
  channelView,
  audioPaused,
  setBusy,
  setError,
  onChannelViewChange,
  onSubmitPrompt,
  onPauseAudio,
  onResumeAudio,
  onPlayReply,
  onPlayExchange,
}) {
  const chat = useRuntimeChat({
    sessionId,
    currentParticipant,
    sceneRuntime,
    setError,
    setBusy,
  });

  return (
    <aside className="runtime-right-rail">
      <Tabs value={channelView} onValueChange={onChannelViewChange} className="runtime-channel-tabs">
        <TabsList className="runtime-tabs-list runtime-channel-tabs-list">
          {CHANNEL_VIEW_OPTIONS.map((option) => (
            <TabsTrigger key={option.value} value={option.value} className="rounded-xl">
              {option.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {channelView === "dm" ? (
        <DmThreadPanel
          currentParticipant={currentParticipant}
          dmStatus={dmStatus}
          exchanges={chat.dmExchanges}
          autoShareDmThreadToParty={currentParticipant?.autoShareDmThreadToParty}
          audioPaused={audioPaused}
          busy={busy}
          onSubmitPrompt={onSubmitPrompt}
          onPlayReply={onPlayReply}
          onPlayExchange={onPlayExchange}
          onPauseAudio={onPauseAudio}
          onResumeAudio={onResumeAudio}
          onShareExchange={chat.handleShareExchange}
          onToggleAutoShare={chat.handleToggleAutoShare}
        />
      ) : null}

      {channelView === "party" ? (
        <PartyChannelPanel
          currentParticipantId={chat.currentParticipantId}
          exchanges={chat.sharedPartyExchanges}
          combatEvents={combat?.events || []}
          broadcastMessages={chat.partyBroadcastMessages}
          partyMessages={chat.partyMessages}
          participants={chat.participants}
          busy={busy}
          onSendPartyMessage={chat.handleSendPartyMessage}
          onPlayReply={onPlayReply}
          onPlayExchange={onPlayExchange}
        />
      ) : null}

      {channelView === "direct" ? (
        <DirectChannelPanel
          currentParticipantId={chat.currentParticipantId}
          participants={chat.participants}
          directThreads={chat.directThreads}
          selectedDirectThreadId={chat.selectedDirectThreadId}
          directMessages={chat.directMessages}
          busy={busy}
          onSelectDirectThread={chat.setSelectedDirectThreadId}
          onOpenDirectThread={chat.handleOpenDirectThread}
          onSendDirectMessage={chat.handleSendDirectMessage}
        />
      ) : null}
    </aside>
  );
}
