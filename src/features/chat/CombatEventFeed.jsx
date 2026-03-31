import React from "react";

import { formatChatTime } from "@/contracts/chat";

function getCombatEventLabel(event) {
  if (!event?.eventType) {
    return "Combat";
  }

  return event.eventType
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function CombatEventFeed({ events = [] }) {
  const recentEvents = (events || []).slice(0, 8);

  if (!recentEvents.length) {
    return (
      <article className="runtime-empty-card">
        <p>No combat events yet.</p>
      </article>
    );
  }

  return (
    <div className="runtime-feed-list">
      {recentEvents.map((event) => (
        <article
          key={event._id || `${event.createdAt}-${event.summary.slice(0, 24)}`}
          className="runtime-feed-card combat"
        >
          <strong>{getCombatEventLabel(event)}</strong>
          <span>{`Round ${event.round} • ${formatChatTime(event.createdAt)}`}</span>
          <p>{event.summary}</p>
        </article>
      ))}
    </div>
  );
}
