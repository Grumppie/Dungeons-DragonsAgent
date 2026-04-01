import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

import { backfillEncounterCoordinates } from "./domain/combat/formations";
import { buildPreviewPayload } from "./domain/combat/previews";
import { applyPlayerAction } from "./domain/combat/resolver";
import { getOrCreateAppUser } from "./lib/auth";
import {
  activateCombatEncounter as activateCombatEncounterState,
  createEncounterForScene,
  getActiveEncounterForSession,
  loadCombatSnapshot,
  writeEvent,
} from "./domain/combat/encounterState";
import { primeCombatEncounter, resolvePendingTurns } from "./domain/combat/aiTurns";
import { getRuntimeMapForEncounter } from "./domain/world/levelRuntime";

async function loadEncounterActor(ctx, sessionId) {
  const user = await getOrCreateAppUser(ctx);
  const session = await ctx.db.get(sessionId);
  if (!session?.currentRunId) {
    throw new Error("No active adventure run found.");
  }

  const run = await ctx.db.get(session.currentRunId);
  if (!run?.currentCombatEncounterId) {
    throw new Error("There is no active combat encounter.");
  }

  const encounter = await ctx.db.get(run.currentCombatEncounterId);
  if (!encounter || encounter.status !== "active") {
    throw new Error("The current combat encounter is not active.");
  }

  const participant = await ctx.db
    .query("sessionParticipants")
    .withIndex("by_session_user", (q) => q.eq("sessionId", session._id).eq("userId", user._id))
    .unique();
  if (!participant) {
    throw new Error("You are not part of this session.");
  }

  const combatants = await ctx.db
    .query("combatants")
    .withIndex("by_encounter", (q) => q.eq("encounterId", encounter._id))
    .collect();
  const actor = combatants.find((combatant) => combatant.participantId === participant._id);
  if (!actor) {
    throw new Error("No player combatant was found for this participant.");
  }

  return {
    user,
    session,
    run,
    encounter,
    participant,
    combatants,
    actor,
  };
}

async function loadRefreshedActorState(ctx, encounterId, participantId) {
  const combatants = await ctx.db
    .query("combatants")
    .withIndex("by_encounter", (q) => q.eq("encounterId", encounterId))
    .collect();
  const actor = combatants.find((combatant) => combatant.participantId === participantId);
  return {
    combatants,
    actor,
  };
}

function shouldAdvanceTurnAfterAction(action, actor) {
  if (action.type === "endTurn") {
    return true;
  }
  if (!actor) {
    return true;
  }
  return actor.isDead || actor.currentHp <= 0 || actor.isDowned;
}

async function runCombatAction(ctx, { sessionId, action }) {
  const { encounter, participant, actor } = await loadEncounterActor(ctx, sessionId);

  await backfillEncounterCoordinates(ctx, encounter._id);
  const refreshedEncounter = await ctx.db.get(encounter._id);
  if (!refreshedEncounter) {
    throw new Error("Combat encounter could not be refreshed.");
  }
  const { combatants, actor: refreshedActor } = await loadRefreshedActorState(
    ctx,
    encounter._id,
    participant._id,
  );
  if (!refreshedActor) {
    throw new Error("No player combatant was found for this participant.");
  }

  if (refreshedEncounter.currentCombatantId !== refreshedActor._id) {
    throw new Error("It is not your turn.");
  }
  if (refreshedEncounter.turnTimerEndsAt && Date.now() > refreshedEncounter.turnTimerEndsAt) {
    await writeEvent(
      ctx,
      refreshedEncounter._id,
      refreshedEncounter.round,
      "turn-expired",
      `${refreshedActor.displayName || refreshedActor.name} ran out of time.`,
      { actorId: refreshedActor._id },
      refreshedActor._id,
    );
    await resolvePendingTurns(ctx, refreshedEncounter._id);
    throw new Error("Your turn expired before the action was confirmed.");
  }

  const normalizedAction =
    action.type === "secondWind"
      ? { ...action, type: "castSpell", profileKey: "second-wind" }
      : action.type === "shieldOfFaith"
        ? { ...action, type: "castSpell", profileKey: "shield-of-faith" }
        : action;

  await applyPlayerAction(ctx, refreshedEncounter, refreshedActor, combatants, normalizedAction);

  const afterActionEncounter = await ctx.db.get(refreshedEncounter._id);
  if (!afterActionEncounter) {
    throw new Error("Combat encounter could not be refreshed.");
  }
  const afterActionState = await loadRefreshedActorState(ctx, refreshedEncounter._id, participant._id);
  if (shouldAdvanceTurnAfterAction(normalizedAction, afterActionState.actor)) {
    await resolvePendingTurns(ctx, refreshedEncounter._id);
  }

  const finalEncounter = await ctx.db.get(refreshedEncounter._id);
  if (!finalEncounter) {
    throw new Error("Combat encounter could not be refreshed.");
  }
  return loadCombatSnapshot(ctx, finalEncounter);
}

export const getForSession = query({
  args: {
    sessionId: v.id("gameSessions"),
  },
  handler: async (ctx, args) => getActiveEncounterForSession(ctx, args.sessionId),
});

export const performAction = mutation({
  args: {
    sessionId: v.id("gameSessions"),
    action: v.object({
      type: v.union(
        v.literal("attack"),
        v.literal("castSpell"),
        v.literal("move"),
        v.literal("endTurn"),
        v.literal("dash"),
        v.literal("disengage"),
        v.literal("dodge"),
        v.literal("secondWind"),
        v.literal("shieldOfFaith"),
      ),
      activationType: v.optional(
        v.union(v.literal("action"), v.literal("bonus"), v.literal("reaction"), v.literal("free")),
      ),
      profileKey: v.optional(v.string()),
      targetCombatantId: v.optional(v.id("combatants")),
      destinationXFeet: v.optional(v.number()),
      destinationYFeet: v.optional(v.number()),
      destinationCellX: v.optional(v.number()),
      destinationCellY: v.optional(v.number()),
    }),
  },
  handler: async (ctx, args) => {
    return runCombatAction(ctx, args);
  },
});

export const issuePreview = mutation({
  args: {
    sessionId: v.id("gameSessions"),
    action: v.object({
      type: v.union(v.literal("attack"), v.literal("castSpell"), v.literal("move")),
      profileKey: v.optional(v.string()),
      targetCombatantId: v.optional(v.id("combatants")),
      destinationXFeet: v.optional(v.number()),
      destinationYFeet: v.optional(v.number()),
    }),
  },
  handler: async (ctx, args) => {
    const { encounter, participant } = await loadEncounterActor(ctx, args.sessionId);
    await backfillEncounterCoordinates(ctx, encounter._id);
    const refreshedEncounter = await ctx.db.get(encounter._id);
    if (!refreshedEncounter) {
      throw new Error("Combat encounter could not be refreshed.");
    }
    const { combatants, actor } = await loadRefreshedActorState(ctx, encounter._id, participant._id);
    if (!actor) {
      throw new Error("No player combatant was found for this participant.");
    }

    if (refreshedEncounter.currentCombatantId !== actor._id) {
      throw new Error("It is not your turn.");
    }
    if (refreshedEncounter.turnTimerEndsAt && Date.now() > refreshedEncounter.turnTimerEndsAt) {
      throw new Error("Your turn has already expired.");
    }

    const mapInstance =
      (await getRuntimeMapForEncounter(ctx, refreshedEncounter)) ||
      null;
    const payload = buildPreviewPayload(refreshedEncounter, actor, combatants, args.action, mapInstance);
    const previewId = await ctx.db.insert("actionPreviews", {
      actorId: actor._id,
      encounterId: refreshedEncounter._id,
      turnRevision: refreshedEncounter.turnRevision ?? 0,
      payload,
      expiresAt: refreshedEncounter.turnTimerEndsAt || Date.now() + 10000,
      createdAt: Date.now(),
    });
    return {
      previewId,
      ...payload,
      expiresAt: refreshedEncounter.turnTimerEndsAt || Date.now() + 10000,
      turnRevision: refreshedEncounter.turnRevision ?? 0,
    };
  },
});

export const confirmPreview = mutation({
  args: {
    sessionId: v.id("gameSessions"),
    previewId: v.id("actionPreviews"),
  },
  handler: async (ctx, args) => {
    const { session, run, encounter, participant } = await loadEncounterActor(ctx, args.sessionId);
    await backfillEncounterCoordinates(ctx, encounter._id);
    const refreshedEncounter = await ctx.db.get(encounter._id);
    if (!refreshedEncounter) {
      throw new Error("Combat encounter could not be refreshed.");
    }
    const { combatants, actor } = await loadRefreshedActorState(ctx, encounter._id, participant._id);
    if (!actor) {
      throw new Error("No player combatant was found for this participant.");
    }
    const preview = await ctx.db.get(args.previewId);
    if (!preview) {
      throw new Error("Preview not found.");
    }
    if (!run?.currentCombatEncounterId || run.currentCombatEncounterId !== preview.encounterId) {
      throw new Error("preview_stale");
    }
    if (refreshedEncounter._id !== preview.encounterId || refreshedEncounter.status !== "active") {
      throw new Error("preview_stale");
    }
    if ((refreshedEncounter.turnRevision ?? 0) !== preview.turnRevision) {
      throw new Error("preview_stale");
    }
    if (
      Date.now() > preview.expiresAt ||
      (refreshedEncounter.turnTimerEndsAt && Date.now() > refreshedEncounter.turnTimerEndsAt)
    ) {
      throw new Error("turn_expired");
    }
    if (refreshedEncounter.currentCombatantId !== actor._id || actor._id !== preview.actorId) {
      throw new Error("actor_no_longer_active");
    }

    await applyPlayerAction(ctx, refreshedEncounter, actor, combatants, preview.payload.action);
    const afterActionState = await loadRefreshedActorState(ctx, refreshedEncounter._id, participant._id);
    if (shouldAdvanceTurnAfterAction(preview.payload.action, afterActionState.actor)) {
      await resolvePendingTurns(ctx, refreshedEncounter._id);
    }
    return { ok: true, sessionId: session._id };
  },
});

export const moveActiveCombatantToCell = mutation({
  args: {
    sessionId: v.id("gameSessions"),
    cellX: v.number(),
    cellY: v.number(),
  },
  handler: async (ctx, args) => {
    const result = await runCombatAction(ctx, {
      sessionId: args.sessionId,
      action: {
        type: "move",
        destinationCellX: args.cellX,
        destinationCellY: args.cellY,
      },
    });
    return result;
  },
});

export const primeEncounter = mutation({
  args: {
    sessionId: v.id("gameSessions"),
  },
  handler: async (ctx, args) => {
    const { encounter } = await loadEncounterActor(ctx, args.sessionId);

    await backfillEncounterCoordinates(ctx, encounter._id);

    const combatants = await ctx.db
      .query("combatants")
      .withIndex("by_encounter", (q) => q.eq("encounterId", encounter._id))
      .collect();
    const currentCombatant = combatants.find(
      (combatant) => combatant._id === encounter.currentCombatantId,
    );
    if (!currentCombatant || currentCombatant.kind !== "enemy") {
      return loadCombatSnapshot(ctx, encounter);
    }

    await resolvePendingTurns(ctx, encounter._id);
    const refreshedEncounter = await ctx.db.get(encounter._id);
    if (!refreshedEncounter) {
      return null;
    }
    return loadCombatSnapshot(ctx, refreshedEncounter);
  },
});

export async function seedCombatForScene(ctx, { sessionId, runId, scene, participants, activate }) {
  const encounterId = await createEncounterForScene(ctx, {
    sessionId,
    runId,
    scene,
    participants,
    activate,
  });
  if (activate) {
    await primeCombatEncounter(ctx, encounterId);
  }
  return encounterId;
}

export async function activateCombatEncounter(ctx, encounterId) {
  await activateCombatEncounterState(ctx, encounterId);
  await primeCombatEncounter(ctx, encounterId);
}
