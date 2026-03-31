import { getCurrentAppUser, getOrCreateAppUser } from "../../lib/auth";

function sortParticipantIds(leftId, rightId) {
  return [String(leftId), String(rightId)].sort();
}

export function buildDirectParticipantKey(leftId, rightId) {
  return sortParticipantIds(leftId, rightId).join(":");
}

function orderParticipantIds(leftId, rightId) {
  return String(leftId) <= String(rightId)
    ? [leftId, rightId]
    : [rightId, leftId];
}

export async function requireSessionParticipant(ctx, sessionId) {
  const user = await getOrCreateAppUser(ctx);
  const participant = await ctx.db
    .query("sessionParticipants")
    .withIndex("by_session_user", (q) => q.eq("sessionId", sessionId).eq("userId", user._id))
    .unique();
  if (!participant) {
    throw new Error("You are not part of this session.");
  }
  return participant;
}

export async function getViewerSessionParticipant(ctx, sessionId) {
  const user = await getCurrentAppUser(ctx);
  if (!user) {
    return null;
  }
  return ctx.db
    .query("sessionParticipants")
    .withIndex("by_session_user", (q) => q.eq("sessionId", sessionId).eq("userId", user._id))
    .unique();
}

export async function requireDirectThreadParticipant(ctx, threadId) {
  const user = await getOrCreateAppUser(ctx);
  const thread = await ctx.db.get(threadId);
  if (!thread) {
    throw new Error("Direct thread not found.");
  }

  const participant = await ctx.db
    .query("sessionParticipants")
    .withIndex("by_session_user", (q) => q.eq("sessionId", thread.sessionId).eq("userId", user._id))
    .unique();
  if (!participant) {
    throw new Error("You are not part of this session.");
  }
  if (thread.participantAId !== participant._id && thread.participantBId !== participant._id) {
    throw new Error("You are not part of this direct thread.");
  }

  return {
    thread,
    participant,
  };
}

export async function ensureDirectThreadForParticipants(ctx, {
  sessionId,
  participantId,
  targetParticipantId,
}) {
  const participantKey = buildDirectParticipantKey(participantId, targetParticipantId);
  const existing = await ctx.db
    .query("directThreads")
    .withIndex("by_participant_key", (q) => q.eq("participantKey", participantKey))
    .unique();
  if (existing) {
    return existing;
  }

  const now = Date.now();
  const [participantAId, participantBId] = orderParticipantIds(participantId, targetParticipantId);
  const threadId = await ctx.db.insert("directThreads", {
    sessionId,
    participantAId,
    participantBId,
    participantKey,
    createdAt: now,
    updatedAt: now,
  });
  return ctx.db.get(threadId);
}

export async function projectDirectThreads(ctx, {
  threads,
  currentParticipantId,
}) {
  const participantIds = new Map();
  for (const thread of threads) {
    participantIds.set(String(thread.participantAId), thread.participantAId);
    participantIds.set(String(thread.participantBId), thread.participantBId);
  }
  const participants = await Promise.all(
    [...participantIds.values()].map((id) => ctx.db.get(id)),
  );
  const participantMap = new Map(participants.filter(Boolean).map((entry) => [String(entry._id), entry]));

  const messages = await Promise.all(
    threads.map((thread) =>
      ctx.db
        .query("directMessages")
        .withIndex("by_thread", (q) => q.eq("threadId", thread._id))
        .order("desc")
        .take(1)
    ),
  );

  return threads.map((thread, index) => {
    const otherId = String(thread.participantAId) === String(currentParticipantId)
      ? thread.participantBId
      : thread.participantAId;
    const otherParticipant = participantMap.get(String(otherId));
    return {
      ...thread,
      otherParticipant: otherParticipant
        ? {
            _id: otherParticipant._id,
            visibleName: otherParticipant.characterName || otherParticipant.displayName,
            characterName: otherParticipant.characterName,
            displayName: otherParticipant.displayName,
          }
        : null,
      lastMessage: messages[index]?.[0] || null,
    };
  }).sort((left, right) => (right.lastMessage?.createdAt || right.updatedAt) - (left.lastMessage?.createdAt || left.updatedAt));
}
