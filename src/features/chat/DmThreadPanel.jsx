import React, { useState } from "react";

import { DmAudioControls } from "../audio/DmAudioControls";

import { ChatComposer } from "./ChatComposer";
import { DmExchangeCard } from "./DmExchangeCard";

export function DmThreadPanel({
  currentParticipant,
  dmStatus,
  exchanges,
  autoShareDmThreadToParty,
  audioPaused,
  busy,
  onSubmitPrompt,
  onPlayReply,
  onPlayExchange,
  onPauseAudio,
  onResumeAudio,
  onShareExchange,
  onToggleAutoShare,
}) {
  const [promptDraft, setPromptDraft] = useState("");

  async function handleSubmit() {
    if (!promptDraft.trim()) {
      return;
    }
    await onSubmitPrompt?.({
      content: promptDraft,
      promptMode: "ask",
      visibility: autoShareDmThreadToParty ? "party" : "private",
    });
    setPromptDraft("");
  }

  return (
    <section className="runtime-channel-panel">
      <div className="runtime-channel-head">
        <div>
          <p className="eyebrow">Private DM Thread</p>
          <h3>{dmStatus !== "idle" ? `DM ${dmStatus}` : "Scene-to-DM exchange"}</h3>
        </div>
        <DmAudioControls
          audioPaused={audioPaused}
          onPause={onPauseAudio}
          onResume={onResumeAudio}
        />
      </div>

      <label className="runtime-inline-toggle">
        <input
          type="checkbox"
          checked={Boolean(autoShareDmThreadToParty)}
          onChange={(event) => onToggleAutoShare?.(event.target.checked)}
        />
        <span>Share all future DM exchanges with the party by default</span>
      </label>

      <ChatComposer
        label={`${currentParticipant?.visibleName || "Player"} to DM`}
        placeholder="Ask one clear question or describe one concrete action."
        value={promptDraft}
        busy={busy === "scene:submit"}
        submitLabel={dmStatus !== "idle" ? "Streaming..." : "Send to DM"}
        onChange={setPromptDraft}
        onSubmit={handleSubmit}
      />

      <div className="runtime-thread-list">
        {exchanges.length ? exchanges.map((exchange) => (
          <DmExchangeCard
            key={exchange.exchangeId}
            exchange={exchange}
            onPlayReply={onPlayReply}
            onPlayExchange={onPlayExchange}
            onShareExchange={onShareExchange}
            allowShare
          />
        )) : (
          <article className="runtime-empty-card">
            <p className="eyebrow">No private thread yet</p>
            <p>Ask the DM about the current scene or describe your next move. Your prompt and the reply will stay private unless you share the exchange.</p>
          </article>
        )}
      </div>
    </section>
  );
}
