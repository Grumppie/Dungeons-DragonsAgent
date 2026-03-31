export function buildSceneExchangeId(participantId) {
  return `${String(participantId)}:${Date.now()}`;
}

export async function listSceneMessagesForExchange(ctx, { sessionId, exchangeId }) {
  if (!exchangeId) {
    return [];
  }

  return ctx.db
    .query("sceneMessages")
    .withIndex("by_session_exchange", (q) => q.eq("sessionId", sessionId).eq("exchangeId", exchangeId))
    .collect();
}

export async function shareSceneExchangeForParticipant(ctx, {
  sessionId,
  exchangeId,
  ownerParticipantId,
}) {
  const now = Date.now();
  const messages = await listSceneMessagesForExchange(ctx, {
    sessionId,
    exchangeId,
  });
  if (!messages.length) {
    throw new Error("Exchange not found.");
  }
  const ownedByParticipant = messages.some((message) => message.participantId === ownerParticipantId);
  if (!ownedByParticipant) {
    throw new Error("Only the exchange owner can share this exchange.");
  }

  await Promise.all(messages.map((message) =>
    ctx.db.patch(message._id, {
      visibility: "party",
      targetParticipantId: undefined,
      sharedAt: now,
      sharedByParticipantId: ownerParticipantId,
    })
  ));

  const voiceEvents = await ctx.db
    .query("voiceEvents")
    .withIndex("by_room_exchange", (q) => q.eq("roomId", sessionId).eq("exchangeId", exchangeId))
    .collect();
  await Promise.all(voiceEvents.map((entry) =>
    ctx.db.patch(entry._id, {
      visibility: "party",
      targetParticipantId: undefined,
    })
  ));

  const messageIds = new Set(messages.map((message) => String(message._id)));
  const facts = await ctx.db
    .query("sceneFacts")
    .withIndex("by_scene_source", (q) => q.eq("sceneId", messages[0].sceneId))
    .collect();
  const matchingFacts = facts.filter((entry) => entry.sourceMessageId && messageIds.has(String(entry.sourceMessageId)));

  await Promise.all(matchingFacts.map((entry) =>
    ctx.db.patch(entry._id, {
      isPublic: true,
      targetParticipantId: undefined,
      updatedAt: now,
    })
  ));

  return {
    shared: true,
    sharedAt: now,
    messageIds: [...messageIds],
  };
}
