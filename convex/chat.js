import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

import {
  buildDirectParticipantKey,
  ensureDirectThreadForParticipants,
  getViewerSessionParticipant,
  projectDirectThreads,
  requireDirectThreadParticipant,
  requireSessionParticipant,
} from "./domain/chat/helpers";

export const listChannels = query({
  args: {
    sessionId: v.id("gameSessions"),
  },
  handler: async (ctx, args) => {
    const participant = await getViewerSessionParticipant(ctx, args.sessionId);
    if (!participant) {
      throw new Error("You are not part of this session.");
    }

    const participants = await ctx.db
      .query("sessionParticipants")
      .withIndex("by_session", (q) => q.eq("sessionId", args.sessionId))
      .collect();

    return {
      currentParticipantId: participant._id,
      participants: participants
        .filter((entry) => entry.status !== "left")
        .map((entry) => ({
          _id: entry._id,
          visibleName: entry.characterName || entry.displayName,
          characterName: entry.characterName,
          displayName: entry.displayName,
          isCurrentParticipant: entry._id === participant._id,
        })),
    };
  },
});

export const listPartyMessages = query({
  args: {
    sessionId: v.id("gameSessions"),
  },
  handler: async (ctx, args) => {
    const participant = await getViewerSessionParticipant(ctx, args.sessionId);
    if (!participant) {
      throw new Error("You are not part of this session.");
    }
    return ctx.db
      .query("partyChatMessages")
      .withIndex("by_session", (q) => q.eq("sessionId", args.sessionId))
      .collect();
  },
});

export const sendPartyMessage = mutation({
  args: {
    sessionId: v.id("gameSessions"),
    content: v.string(),
  },
  handler: async (ctx, args) => {
    const participant = await requireSessionParticipant(ctx, args.sessionId);
    const content = args.content.trim();
    if (!content) {
      throw new Error("Party message cannot be empty.");
    }
    const now = Date.now();
    const messageId = await ctx.db.insert("partyChatMessages", {
      sessionId: args.sessionId,
      participantId: participant._id,
      content,
      createdAt: now,
      updatedAt: now,
    });
    return ctx.db.get(messageId);
  },
});

export const listDirectThreads = query({
  args: {
    sessionId: v.id("gameSessions"),
  },
  handler: async (ctx, args) => {
    const participant = await getViewerSessionParticipant(ctx, args.sessionId);
    if (!participant) {
      throw new Error("You are not part of this session.");
    }

    const [asA, asB] = await Promise.all([
      ctx.db
        .query("directThreads")
        .withIndex("by_session_participant_a", (q) => q.eq("sessionId", args.sessionId).eq("participantAId", participant._id))
        .collect(),
      ctx.db
        .query("directThreads")
        .withIndex("by_session_participant_b", (q) => q.eq("sessionId", args.sessionId).eq("participantBId", participant._id))
        .collect(),
    ]);

    return projectDirectThreads(ctx, {
      threads: [...asA, ...asB],
      currentParticipantId: participant._id,
    });
  },
});

export const ensureDirectThread = mutation({
  args: {
    sessionId: v.id("gameSessions"),
    targetParticipantId: v.id("sessionParticipants"),
  },
  handler: async (ctx, args) => {
    const participant = await requireSessionParticipant(ctx, args.sessionId);
    if (participant._id === args.targetParticipantId) {
      throw new Error("Cannot create a direct thread with yourself.");
    }

    const target = await ctx.db.get(args.targetParticipantId);
    if (!target || target.sessionId !== args.sessionId || target.status === "left") {
      throw new Error("Target participant is not available.");
    }

    return ensureDirectThreadForParticipants(ctx, {
      sessionId: args.sessionId,
      participantId: participant._id,
      targetParticipantId: args.targetParticipantId,
    });
  },
});

export const listDirectMessages = query({
  args: {
    threadId: v.id("directThreads"),
  },
  handler: async (ctx, args) => {
    const thread = await ctx.db.get(args.threadId);
    if (!thread) {
      throw new Error("Direct thread not found.");
    }
    const participant = await getViewerSessionParticipant(ctx, thread.sessionId);
    if (!participant) {
      throw new Error("You are not part of this session.");
    }
    if (thread.participantAId !== participant._id && thread.participantBId !== participant._id) {
      throw new Error("You are not part of this direct thread.");
    }
    return ctx.db
      .query("directMessages")
      .withIndex("by_thread", (q) => q.eq("threadId", args.threadId))
      .collect();
  },
});

export const sendDirectMessage = mutation({
  args: {
    threadId: v.id("directThreads"),
    content: v.string(),
  },
  handler: async (ctx, args) => {
    const { thread, participant } = await requireDirectThreadParticipant(ctx, args.threadId);
    const content = args.content.trim();
    if (!content) {
      throw new Error("Direct message cannot be empty.");
    }
    const now = Date.now();
    const messageId = await ctx.db.insert("directMessages", {
      threadId: thread._id,
      senderParticipantId: participant._id,
      content,
      createdAt: now,
      updatedAt: now,
    });
    await ctx.db.patch(thread._id, {
      updatedAt: now,
    });
    return ctx.db.get(messageId);
  },
});

export const getDirectThreadByParticipants = query({
  args: {
    sessionId: v.id("gameSessions"),
    participantAId: v.id("sessionParticipants"),
    participantBId: v.id("sessionParticipants"),
  },
  handler: async (ctx, args) => {
    const viewer = await getViewerSessionParticipant(ctx, args.sessionId);
    if (!viewer) {
      throw new Error("You are not part of this session.");
    }
    const participantKey = buildDirectParticipantKey(args.participantAId, args.participantBId);
    const thread = await ctx.db
      .query("directThreads")
      .withIndex("by_participant_key", (q) => q.eq("participantKey", participantKey))
      .unique();
    if (!thread) {
      return null;
    }
    if (thread.participantAId !== viewer._id && thread.participantBId !== viewer._id) {
      throw new Error("You are not part of this direct thread.");
    }
    return thread;
  },
});
