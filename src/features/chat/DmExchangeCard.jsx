import React, { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatChatTime } from "@/contracts/chat";

import { shouldCollapseChatBubble } from "./chatSelectors";

function ThreadBubble({
  message,
  role,
  actionLabel,
  onAction,
}) {
  const [expanded, setExpanded] = useState(false);
  const canCollapse = shouldCollapseChatBubble(message?.content);

  if (!message?.content?.trim()) {
    return null;
  }

  return (
    <article className={`thread-bubble ${role}`}>
      <div className="thread-bubble-head">
        <strong>{role === "player" ? message.speakerLabel || "You" : message.speakerLabel || "DM"}</strong>
        <div className="thread-bubble-actions">
          <span>{formatChatTime(message.createdAt)}</span>
          {onAction ? (
            <Button type="button" variant="outline" size="xs" onClick={() => onAction(message)}>
              {actionLabel}
            </Button>
          ) : null}
        </div>
      </div>
      <p className={`thread-bubble-copy ${canCollapse && !expanded ? "clamped" : ""}`}>{message.content}</p>
      {canCollapse ? (
        <button
          type="button"
          className="runtime-transcript-toggle secondary"
          onClick={() => setExpanded((current) => !current)}
        >
          {expanded ? "Show less" : "Show more"}
        </button>
      ) : null}
    </article>
  );
}

export function DmExchangeCard({
  exchange,
  onPlayReply,
  onPlayExchange,
  onShareExchange,
  allowShare = false,
}) {
  return (
    <article className="runtime-thread-card">
      <div className="runtime-thread-card-head">
        <div className="runtime-thread-card-meta">
          <p className="eyebrow">Exchange</p>
          <h4>{formatChatTime(exchange.createdAt) || "Now"}</h4>
        </div>
        <div className="runtime-thread-card-actions">
          <Badge variant={exchange.isShared ? "secondary" : "outline"} className="rounded-full px-3 py-1">
            {exchange.isShared ? "Shared" : "Private"}
          </Badge>
          <Button type="button" variant="outline" size="xs" onClick={() => onPlayExchange?.(exchange)}>
            Play exchange
          </Button>
          {allowShare && !exchange.isShared ? (
            <Button type="button" variant="outline" size="xs" onClick={() => onShareExchange?.(exchange.exchangeId)}>
              Share with party
            </Button>
          ) : null}
        </div>
      </div>

      {exchange.playerMessage ? (
        <ThreadBubble
          message={{
            ...exchange.playerMessage,
            speakerLabel: exchange.playerMessage.speakerLabel || "You",
          }}
          role="player"
        />
      ) : null}

      {(exchange.dmReplies || []).map((reply) => (
        <ThreadBubble
          key={reply._id || `${exchange.exchangeId}-${reply.createdAt}`}
          message={reply}
          role="dm"
          actionLabel="Play reply"
          onAction={onPlayReply}
        />
      ))}

      {exchange.sceneFacts?.length ? (
        <div className="runtime-thread-facts">
          <p className="eyebrow">Revealed</p>
          <ul>
            {exchange.sceneFacts.map((fact) => (
              <li key={fact._id || `${exchange.exchangeId}-${fact.summary}`}>{fact.summary}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </article>
  );
}
