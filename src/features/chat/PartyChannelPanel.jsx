import React, { useMemo, useState } from "react";

import { formatChatTime } from "@/contracts/chat";

import { ChatComposer } from "./ChatComposer";
import { CombatEventFeed } from "./CombatEventFeed";
import { DmExchangeCard } from "./DmExchangeCard";

export function PartyChannelPanel({
  currentParticipantId,
  exchanges,
  combatEvents,
  broadcastMessages,
  partyMessages,
  participants,
  busy,
  onSendPartyMessage,
  onPlayReply,
  onPlayExchange,
}) {
  const [draft, setDraft] = useState("");

  const participantMap = useMemo(
    () => new Map((participants || []).map((participant) => [String(participant._id), participant])),
    [participants],
  );

  async function handleSubmit() {
    if (!draft.trim()) {
      return;
    }
    await onSendPartyMessage?.(draft);
    setDraft("");
  }

  return (
    <section className="runtime-channel-panel">
      <div className="runtime-channel-head">
        <div>
          <p className="eyebrow">Party Channel</p>
          <h3>Shared exchanges and table talk</h3>
        </div>
      </div>

      <ChatComposer
        label="Party chat"
        placeholder="Keep the table coordinated."
        value={draft}
        busy={busy === "party:send"}
        submitLabel="Send to party"
        onChange={setDraft}
        onSubmit={handleSubmit}
      />

      <div className="runtime-thread-section">
        <div className="runtime-thread-section-head">
          <p className="eyebrow">Shared DM Exchanges</p>
        </div>
        <div className="runtime-thread-list">
          {exchanges.length ? exchanges.map((exchange) => (
            <DmExchangeCard
              key={exchange.exchangeId}
              exchange={exchange}
              onPlayReply={onPlayReply}
              onPlayExchange={onPlayExchange}
            />
          )) : (
            <article className="runtime-empty-card">
              <p>No private exchange has been shared with the party yet.</p>
            </article>
          )}
        </div>
      </div>

      <div className="runtime-thread-section">
        <div className="runtime-thread-section-head">
          <p className="eyebrow">Scene Feed</p>
        </div>
        <div className="runtime-feed-list">
          {broadcastMessages.length ? broadcastMessages.map((message) => (
            <article key={message._id || `${message.createdAt}-${message.content.slice(0, 16)}`} className="runtime-feed-card">
              <strong>{message.speakerLabel || "DM"}</strong>
              <span>{formatChatTime(message.createdAt)}</span>
              <p>{message.content}</p>
            </article>
          )) : (
            <article className="runtime-empty-card">
              <p>Public DM narration will collect here.</p>
            </article>
          )}
        </div>
      </div>

      <div className="runtime-thread-section">
        <div className="runtime-thread-section-head">
          <p className="eyebrow">Combat Feed</p>
        </div>
        <CombatEventFeed events={combatEvents} />
      </div>

      <div className="runtime-thread-section">
        <div className="runtime-thread-section-head">
          <p className="eyebrow">Party Messages</p>
        </div>
        <div className="runtime-feed-list">
          {partyMessages.length ? partyMessages.map((message) => {
            const author = participantMap.get(String(message.participantId));
            return (
              <article key={message._id} className={`runtime-feed-card ${message.participantId === currentParticipantId ? "self" : ""}`}>
                <strong>{author?.visibleName || "Party member"}</strong>
                <span>{formatChatTime(message.createdAt)}</span>
                <p>{message.content}</p>
              </article>
            );
          }) : (
            <article className="runtime-empty-card">
              <p>Party chat is quiet.</p>
            </article>
          )}
        </div>
      </div>
    </section>
  );
}
