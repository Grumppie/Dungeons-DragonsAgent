import { getOrCreateAppUser } from "../../lib/auth";
import { advanceSceneState } from "../world/transitions";
import { getGroupTransitionStatus } from "../world/transitions";

export async function advanceSceneAsHost(ctx, sessionId) {
  const user = await getOrCreateAppUser(ctx);
  const session = await ctx.db.get(sessionId);
  if (!session?.currentRunId) {
    throw new Error("No active adventure run found for this session.");
  }
  if (!session.hostUserId || session.hostUserId !== user._id) {
    throw new Error("Only the host can advance the adventure.");
  }
  return advanceSceneState(ctx, sessionId);
}

export async function advanceSceneFromMap(ctx, sessionId) {
  const session = await ctx.db.get(sessionId);
  if (!session?.currentRunId) {
    throw new Error("No active adventure run found for this session.");
  }
  const run = await ctx.db.get(session.currentRunId);
  if (!run) {
    throw new Error("Adventure run not found.");
  }
  const currentScene = (
    await ctx.db
      .query("adventureScenes")
      .withIndex("by_run", (q) => q.eq("runId", run._id))
      .collect()
  ).find((scene) => scene.order === run.activeSceneOrder);
  if (!currentScene) {
    throw new Error("Current scene not found.");
  }
  const groupStatus = await getGroupTransitionStatus(ctx, {
    sessionId,
    scene: currentScene,
  });
  if (!groupStatus.hasActiveExit || !groupStatus.everyoneInside) {
    throw new Error("All active players must gather at the exit zone before the scene can change.");
  }
  if (groupStatus.combatActive) {
    throw new Error("Finish combat before advancing to the next scene.");
  }
  return advanceSceneState(ctx, sessionId);
}
