import React, { useMemo, useState } from "react";

import { formatChatTime } from "@/contracts/chat";

import { ChatComposer } from "./ChatComposer";

export function DirectChannelPanel({
  currentParticipantId,
  participants,
  directThreads,
  selectedDirectThreadId,
  directMessages,
  busy,
  onSelectDirectThread,
  onOpenDirectThread,
  onSendDirectMessage,
}) {
  const [draft, setDraft] = useState("");

  const selectableParticipants = useMemo(
    () => (participants || []).filter((participant) => participant._id !== currentParticipantId),
    [currentParticipantId, participants],
  );

  const selectedThread = useMemo(
    () => directThreads.find((thread) => thread._id === selectedDirectThreadId) || null,
    [directThreads, selectedDirectThreadId],
  );

  const participantMap = useMemo(
    () => new Map((participants || []).map((participant) => [String(participant._id), participant])),
    [participants],
  );

  async function handleSubmit() {
    if (!selectedThread || !draft.trim()) {
      return;
    }
    await onSendDirectMessage?.({
      threadId: selectedThread._id,
      content: draft,
    });
    setDraft("");
  }

  return (
    <section className="runtime-channel-panel runtime-direct-channel">
      <div className="runtime-channel-head">
        <div>
          <p className="eyebrow">Direct Threads</p>
          <h3>One-to-one player chat</h3>
        </div>
      </div>

      <div className="runtime-direct-layout">
        <aside className="runtime-direct-sidebar">
          <div className="runtime-thread-section-head">
            <p className="eyebrow">Players</p>
          </div>
          <div className="runtime-direct-participant-list">
            {selectableParticipants.map((participant) => {
              const existingThread = directThreads.find(
                (thread) => thread.otherParticipant?._id === participant._id,
              );
              const isActive = existingThread?._id === selectedDirectThreadId;
              return (
                <button
                  key={participant._id}
                  type="button"
                  className={`runtime-thread-picker ${isActive ? "active" : ""}`}
                  onClick={async () => {
                    if (existingThread) {
                      onSelectDirectThread?.(existingThread._id);
                      return;
                    }
                    const thread = await onOpenDirectThread?.(participant._id);
                    if (thread?._id) {
                      onSelectDirectThread?.(thread._id);
                    }
                  }}
                >
                  <strong>{participant.visibleName}</strong>
                  <span>{existingThread?.lastMessage?.content || "Start a private thread"}</span>
                </button>
              );
            })}
          </div>
        </aside>

        <div className="runtime-direct-thread">
          {selectedThread ? (
            <>
              <div className="runtime-thread-section-head">
                <p className="eyebrow">Conversation</p>
                <h4>{selectedThread.otherParticipant?.visibleName || "Private thread"}</h4>
              </div>

              <div className="runtime-feed-list">
                {directMessages.length ? directMessages.map((message) => {
                  const author = participantMap.get(String(message.senderParticipantId));
                  return (
                    <article
                      key={message._id}
                      className={`runtime-feed-card ${message.senderParticipantId === currentParticipantId ? "self" : ""}`}
                    >
                      <strong>{author?.visibleName || "Player"}</strong>
                      <span>{formatChatTime(message.createdAt)}</span>
                      <p>{message.content}</p>
                    </article>
                  );
                }) : (
                  <article className="runtime-empty-card">
                    <p>No direct messages yet.</p>
                  </article>
                )}
              </div>

              <ChatComposer
                label={`Message ${selectedThread.otherParticipant?.visibleName || "player"}`}
                placeholder="Keep this between the two of you."
                value={draft}
                busy={busy === "direct:send"}
                submitLabel="Send direct"
                onChange={setDraft}
                onSubmit={handleSubmit}
              />
            </>
          ) : (
            <article className="runtime-empty-card">
              <p>Select a player to open a direct thread.</p>
            </article>
          )}
        </div>
      </div>
    </section>
  );
}
