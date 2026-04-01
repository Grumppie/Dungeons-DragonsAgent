import { internalMutation, mutation, query } from "./_generated/server";
import { v } from "convex/values";

import { getOrCreateAppUser } from "./lib/auth";
import {
  getCurrentViewerParticipant,
  getParticipantForSession,
} from "./domain/session/participantAccess";
import {
  appendSceneMessageChunk,
  createDmReplyDraftMessage,
  persistDmReplyMessage,
  persistNpcMemoryRecords,
  persistVoiceEventRecord,
  replaceSceneMessageContent,
  setSessionDmStatus,
} from "./domain/world/messagePersistence";
import {
  interactNearbyForParticipant,
  moveParticipantStepForLevel,
  moveParticipantTokenForScene,
} from "./domain/world/playerMovement";
import { submitPlayerPromptForParticipant } from "./domain/world/playerPrompts";
import { getSessionRuntimePayload } from "./domain/world/runtimeQueries";
import { shareSceneExchangeForParticipant } from "./domain/world/exchanges";
import { updateParticipantDmThreadPreference } from "./domain/session/mutations";

export const getForSession = query({
  args: {
    sessionId: v.id("gameSessions"),
  },
  handler: async (ctx, args) => {
    const viewerParticipant = await getCurrentViewerParticipant(ctx, args.sessionId);
    return getSessionRuntimePayload(ctx, args.sessionId, viewerParticipant?._id);
  },
});

export const submitPlayerPrompt = mutation({
  args: {
    sessionId: v.id("gameSessions"),
    content: v.string(),
    promptMode: v.optional(v.string()),
    visibility: v.optional(v.union(v.literal("party"), v.literal("private"))),
    sourceKind: v.optional(v.string()),
    sourceId: v.optional(v.string()),
    sourceLabel: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await getOrCreateAppUser(ctx);
    const participant = await getParticipantForSession(ctx, args.sessionId, user._id);
    if (!participant) {
      throw new Error("You are not part of this session.");
    }
    return submitPlayerPromptForParticipant(ctx, {
      sessionId: args.sessionId,
      participant,
      content: args.content,
      promptMode: args.promptMode,
      visibility: args.visibility,
      sourceKind: args.sourceKind,
      sourceId: args.sourceId,
      sourceLabel: args.sourceLabel,
    });
  },
});

export const shareSceneExchange = mutation({
  args: {
    sessionId: v.id("gameSessions"),
    exchangeId: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await getOrCreateAppUser(ctx);
    const participant = await ctx.db
      .query("sessionParticipants")
      .withIndex("by_session_user", (q) => q.eq("sessionId", args.sessionId).eq("userId", user._id))
      .unique();
    if (!participant || participant.userId !== user._id) {
      throw new Error("Only the owning participant can share this exchange.");
    }

    return shareSceneExchangeForParticipant(ctx, {
      sessionId: args.sessionId,
      exchangeId: args.exchangeId,
      ownerParticipantId: participant._id,
    });
  },
});

export const shareSceneMessage = mutation({
  args: {
    messageId: v.id("sceneMessages"),
  },
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageId);
    if (!message?.sessionId || !message.exchangeId) {
      throw new Error("Message is not part of a shareable exchange.");
    }
    const user = await getOrCreateAppUser(ctx);
    const participant = await ctx.db
      .query("sessionParticipants")
      .withIndex("by_session_user", (q) => q.eq("sessionId", message.sessionId).eq("userId", user._id))
      .unique();
    if (!participant || participant.userId !== user._id) {
      throw new Error("Only the owning participant can share this exchange.");
    }
    return shareSceneExchangeForParticipant(ctx, {
      sessionId: message.sessionId,
      exchangeId: message.exchangeId,
      ownerParticipantId: participant._id,
    });
  },
});

export const updateDmThreadPreference = mutation({
  args: {
    sessionId: v.id("gameSessions"),
    autoShareDmThreadToParty: v.boolean(),
  },
  handler: async (ctx, args) => updateParticipantDmThreadPreference(ctx, args),
});

export const movePlayerToken = mutation({
  args: {
    sessionId: v.id("gameSessions"),
    x: v.number(),
    y: v.number(),
  },
  handler: async (ctx, args) => {
    const user = await getOrCreateAppUser(ctx);
    const participant = await getParticipantForSession(ctx, args.sessionId, user._id);
    if (!participant) {
      throw new Error("You are not part of this session.");
    }
    return moveParticipantTokenForScene(ctx, {
      sessionId: args.sessionId,
      participant,
      x: args.x,
      y: args.y,
    });
  },
});

export const movePlayerStep = mutation({
  args: {
    sessionId: v.id("gameSessions"),
    direction: v.union(
      v.literal("up"),
      v.literal("down"),
      v.literal("left"),
      v.literal("right"),
    ),
  },
  handler: async (ctx, args) => {
    const user = await getOrCreateAppUser(ctx);
    const participant = await getParticipantForSession(ctx, args.sessionId, user._id);
    if (!participant) {
      throw new Error("You are not part of this session.");
    }
    return moveParticipantStepForLevel(ctx, {
      sessionId: args.sessionId,
      participant,
      direction: args.direction,
    });
  },
});

export const interactNearby = mutation({
  args: {
    sessionId: v.id("gameSessions"),
    entityId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await getOrCreateAppUser(ctx);
    const participant = await getParticipantForSession(ctx, args.sessionId, user._id);
    if (!participant) {
      throw new Error("You are not part of this session.");
    }
    return interactNearbyForParticipant(ctx, {
      sessionId: args.sessionId,
      participant,
      entityId: args.entityId,
    });
  },
});

export const persistDmReply = internalMutation({
  args: {
    sessionId: v.id("gameSessions"),
    runId: v.id("adventureRuns"),
    sceneId: v.id("adventureScenes"),
    exchangeId: v.optional(v.string()),
    content: v.string(),
    messageType: v.union(v.literal("reply"), v.literal("narration"), v.literal("system")),
    visibility: v.optional(v.union(v.literal("party"), v.literal("private"))),
    targetParticipantId: v.optional(v.id("sessionParticipants")),
    sourceKind: v.optional(v.string()),
    sourceId: v.optional(v.string()),
    sourceLabel: v.optional(v.string()),
    sharedAt: v.optional(v.number()),
    sharedByParticipantId: v.optional(v.id("sessionParticipants")),
  },
  handler: async (ctx, args) => persistDmReplyMessage(ctx, args),
});

export const createDmReplyDraft = internalMutation({
  args: {
    sessionId: v.id("gameSessions"),
    runId: v.id("adventureRuns"),
    sceneId: v.id("adventureScenes"),
    exchangeId: v.optional(v.string()),
    messageType: v.union(v.literal("reply"), v.literal("narration"), v.literal("system")),
    visibility: v.optional(v.union(v.literal("party"), v.literal("private"))),
    targetParticipantId: v.optional(v.id("sessionParticipants")),
    sourceKind: v.optional(v.string()),
    sourceId: v.optional(v.string()),
    sourceLabel: v.optional(v.string()),
    sharedAt: v.optional(v.number()),
    sharedByParticipantId: v.optional(v.id("sessionParticipants")),
  },
  handler: async (ctx, args) => createDmReplyDraftMessage(ctx, args),
});

export const appendToSceneMessage = internalMutation({
  args: {
    messageId: v.id("sceneMessages"),
    chunk: v.string(),
  },
  handler: async (ctx, args) => appendSceneMessageChunk(ctx, args),
});

export const replaceSceneMessage = internalMutation({
  args: {
    messageId: v.id("sceneMessages"),
    content: v.string(),
  },
  handler: async (ctx, args) => replaceSceneMessageContent(ctx, args),
});

export const persistVoiceEvent = internalMutation({
  args: {
    sessionId: v.id("gameSessions"),
    sceneMessageId: v.optional(v.id("sceneMessages")),
    exchangeId: v.optional(v.string()),
    speakerType: v.union(v.literal("dm"), v.literal("npc")),
    speakerId: v.optional(v.string()),
    speakerName: v.string(),
    transcript: v.string(),
    provider: v.union(v.literal("deepgram"), v.literal("elevenlabs")),
    voiceProfileKey: v.string(),
    audioCacheKey: v.optional(v.string()),
    audioUrl: v.optional(v.string()),
    visibility: v.optional(v.union(v.literal("party"), v.literal("private"))),
    targetParticipantId: v.optional(v.id("sessionParticipants")),
  },
  handler: async (ctx, args) => persistVoiceEventRecord(ctx, args),
});

export const persistNpcMemories = internalMutation({
  args: {
    sessionId: v.id("gameSessions"),
    sceneId: v.id("adventureScenes"),
    npcIds: v.array(v.string()),
    eventSummary: v.string(),
    sourceEventId: v.optional(v.string()),
  },
  handler: async (ctx, args) => persistNpcMemoryRecords(ctx, args),
});

export const setDmStatus = internalMutation({
  args: {
    sessionId: v.id("gameSessions"),
    dmStatus: v.union(
      v.literal("idle"),
      v.literal("retrieving"),
      v.literal("responding"),
      v.literal("speaking"),
    ),
  },
  handler: async (ctx, args) => setSessionDmStatus(ctx, args),
});
