import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

import { getViewerSessionParticipant, requireSessionParticipant } from "./domain/chat/helpers";

export const listForSession = query({
  args: {
    sessionId: v.id("gameSessions"),
  },
  handler: async (ctx, args) => {
    const participant = await getViewerSessionParticipant(ctx, args.sessionId);
    if (!participant) {
      throw new Error("You are not part of this session.");
    }
    return ctx.db
      .query("playerNotes")
      .withIndex("by_session_participant", (q) => q.eq("sessionId", args.sessionId).eq("participantId", participant._id))
      .collect();
  },
});

export const upsert = mutation({
  args: {
    sessionId: v.id("gameSessions"),
    noteId: v.optional(v.id("playerNotes")),
    title: v.string(),
    body: v.string(),
  },
  handler: async (ctx, args) => {
    const participant = await requireSessionParticipant(ctx, args.sessionId);
    const now = Date.now();

    if (args.noteId) {
      const existing = await ctx.db.get(args.noteId);
      if (!existing || existing.sessionId !== args.sessionId || existing.participantId !== participant._id) {
        throw new Error("Note not found.");
      }
      await ctx.db.patch(existing._id, {
        title: args.title.trim() || "Untitled note",
        body: args.body,
        updatedAt: now,
      });
      return ctx.db.get(existing._id);
    }

    const noteId = await ctx.db.insert("playerNotes", {
      sessionId: args.sessionId,
      participantId: participant._id,
      title: args.title.trim() || "Untitled note",
      body: args.body,
      createdAt: now,
      updatedAt: now,
    });
    return ctx.db.get(noteId);
  },
});

export const remove = mutation({
  args: {
    noteId: v.id("playerNotes"),
  },
  handler: async (ctx, args) => {
    const note = await ctx.db.get(args.noteId);
    if (!note) {
      throw new Error("Note not found.");
    }
    const participant = await requireSessionParticipant(ctx, note.sessionId);
    if (note.participantId !== participant._id) {
      throw new Error("You can only delete your own notes.");
    }
    await ctx.db.delete(args.noteId);
    return { removed: true };
  },
});
