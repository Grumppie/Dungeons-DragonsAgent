import { internal } from "../../_generated/api";
import { seedCombatForScene } from "../../combat";
import { persistDmReplyMessage } from "./messagePersistence";
import { getMapCellByCoordinates, getSceneMapInstance } from "./mapInstances";
import {
  getAdjacentLevelEntities,
  getCurrentRoom,
  getDungeonLevelByScene,
  getDungeonLevelState,
  getLevelCell,
  getLevelDoorAt,
  getLevelTransitionAt,
  loadDungeonLevelRuntime,
  patchDungeonLevelState,
  recomputePartyVisibility,
} from "./levelRuntime";
import { loadSceneRuntimeSnapshot } from "./runtimeSnapshot";

const STEP_DELTAS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

function buildCellKey(x, y) {
  return `${x}:${y}`;
}

function buildMoveResult(overrides = {}) {
  return {
    ok: false,
    code: "blocked",
    participantId: null,
    x: null,
    y: null,
    interactionRequired: false,
    blockerReason: null,
    encounterStarted: false,
    encounterId: null,
    transitioned: false,
    ...overrides,
  };
}

function upsertDoorState(entries = [], id, state) {
  const next = [...entries];
  const index = next.findIndex((entry) => entry.id === id);
  if (index >= 0) {
    next[index] = { ...next[index], state };
    return next;
  }
  next.push({ id, state });
  return next;
}

function upsertEntityState(entries = [], id, patch) {
  const next = [...entries];
  const index = next.findIndex((entry) => entry.id === id);
  if (index >= 0) {
    next[index] = { ...next[index], ...patch };
    return next;
  }
  next.push({ id, ...patch });
  return next;
}

function upsertRoomVisit(entries = [], roomId) {
  if (!roomId) {
    return entries;
  }
  if (entries.some((entry) => entry.roomId === roomId)) {
    return entries;
  }
  return [...entries, { roomId, visitedAt: Date.now() }];
}

function buildRoomEntryNarration(room) {
  if (!room) {
    return "";
  }
  if (room.firstEntryNarration) {
    return room.firstEntryNarration;
  }
  return `You enter ${room.title}. ${room.summary}`;
}

async function maybeTriggerEncounter(ctx, {
  runtime,
  participant,
  resolvedLevel,
  level,
  levelState,
  entity,
}) {
  if (!entity || entity.kind !== "enemy_group") {
    return null;
  }

  const existingState = (levelState?.entityStatesById || []).find((entry) => entry.id === entity.id);
  if (existingState?.status === "defeated" || existingState?.encounterId) {
    return existingState?.encounterId || null;
  }

  const participants = await ctx.db
    .query("sessionParticipants")
    .withIndex("by_session", (q) => q.eq("sessionId", runtime.session._id))
    .collect();
  const activeParticipants = participants.filter((entry) => entry.status !== "left");
  const encounterId = await seedCombatForScene(ctx, {
    sessionId: runtime.session._id,
    runId: runtime.run._id,
    scene: {
      _id: runtime.activeScene._id,
      encounterScale: entity.encounterScale || runtime.activeScene.encounterScale,
      title: entity.label || runtime.activeScene.title,
      levelId: level._id,
      enemyRoster: entity.enemyRoster,
      enemySpawnCells: entity.spawnCells,
    },
    participants: activeParticipants,
    activate: true,
  });

  await ctx.db.patch(runtime.run._id, {
    currentCombatEncounterId: encounterId,
    updatedAt: Date.now(),
  });

  await patchDungeonLevelState(ctx, level._id, {
    entityStatesById: upsertEntityState(levelState?.entityStatesById || [], entity.id, {
      status: "active",
      encounterId: String(encounterId),
      metadata: {
        triggeredByParticipantId: String(participant._id),
      },
    }),
    changedCells: [...new Set([...(levelState?.changedCells || []), buildCellKey(entity.x, entity.y)])],
  });

  return encounterId;
}

function getNearbyInteractionCandidates(resolvedLevel, x, y) {
  const entities = getAdjacentLevelEntities(resolvedLevel, x, y).map((entity) => ({
    id: entity.id,
    type: "entity",
    label: entity.label,
    x: entity.x,
    y: entity.y,
    entity,
  }));
  const doors = (resolvedLevel?.doors || [])
    .filter((door) => Math.abs(door.x - x) <= 1 && Math.abs(door.y - y) <= 1)
    .map((door) => ({
      id: `door:${door.id}`,
      type: "door",
      label: "Door",
      x: door.x,
      y: door.y,
      door,
    }));
  return [...entities, ...doors];
}

async function openDoor(ctx, level, levelState, door) {
  await patchDungeonLevelState(ctx, level._id, {
    doorStatesById: upsertDoorState(levelState?.doorStatesById || [], door.id, "open"),
    changedCells: [...new Set([...(levelState?.changedCells || []), buildCellKey(door.x, door.y)])],
  });
}

async function refreshVisibilityAfterMovement(ctx, {
  sessionId,
  level,
}) {
  const participants = await ctx.db
    .query("sessionParticipants")
    .withIndex("by_session", (q) => q.eq("sessionId", sessionId))
    .collect();
  const levelState = await getDungeonLevelState(ctx, level._id);
  return recomputePartyVisibility(ctx, {
    sessionId,
    level,
    participants,
    levelState,
  });
}

export async function moveParticipantStepForLevel(ctx, {
  sessionId,
  participant,
  direction,
}) {
  const runtime = await loadSceneRuntimeSnapshot(ctx, sessionId, participant._id);
  if (!runtime?.activeScene) {
    throw new Error("No active scene is available.");
  }
  const delta = STEP_DELTAS[direction];
  if (!delta) {
    return buildMoveResult({
      code: "invalid_direction",
      blockerReason: "Movement must be one cardinal step at a time.",
    });
  }
  if (runtime.run?.currentCombatEncounterId) {
    return buildMoveResult({
      code: "combat_locked",
      blockerReason: "Exploration movement is locked while combat is active.",
    });
  }

  const dungeonRuntime = await loadDungeonLevelRuntime(ctx, {
    sessionId,
    activeScene: runtime.activeScene,
  });
  if (!dungeonRuntime?.level) {
    throw new Error("No dungeon level is active for this scene.");
  }

  const level = dungeonRuntime.level;
  const resolvedLevel = dungeonRuntime.resolvedLevel;
  const levelState = dungeonRuntime.levelState;
  const nextX = Number(participant.sceneX || level.spawnPoint.x) + delta.x;
  const nextY = Number(participant.sceneY || level.spawnPoint.y) + delta.y;
  const destinationCell = getLevelCell(resolvedLevel, nextX, nextY);

  if (!destinationCell) {
    return buildMoveResult({
      code: "out_of_bounds",
      blockerReason: "That step leaves the known bounds of the level.",
    });
  }

  const occupiedParticipant = dungeonRuntime.participants.find(
    (entry) =>
      entry._id !== participant._id &&
      entry.status !== "left" &&
      entry.currentLevelId === level._id &&
      entry.sceneX === nextX &&
      entry.sceneY === nextY,
  );
  if (occupiedParticipant) {
    return buildMoveResult({
      code: "occupied",
      blockerReason: "Another party member is already standing there.",
    });
  }

  const blockingEnemyEntity = (resolvedLevel.entities || []).find(
    (entity) =>
      entity.kind === "enemy_group" &&
      entity.state !== "defeated" &&
      entity.x === nextX &&
      entity.y === nextY,
  );
  if (blockingEnemyEntity) {
    return buildMoveResult({
      code: "need_interaction",
      interactionRequired: true,
      blockerReason: `${blockingEnemyEntity.label} blocks the way. Interact to engage them.`,
    });
  }

  const door = getLevelDoorAt(resolvedLevel, nextX, nextY);
  if (door && door.state !== "open") {
    if (door.autoOpen) {
      await openDoor(ctx, level, levelState, door);
    } else {
      return buildMoveResult({
        code: "closed_door",
        interactionRequired: true,
        blockerReason: "The door is closed. Use interact to open it.",
      });
    }
  }

  const transition = getLevelTransitionAt(resolvedLevel, nextX, nextY);
  if (transition?.requiresInteraction) {
    return buildMoveResult({
      code: "need_interaction",
      interactionRequired: true,
      blockerReason: "That transition requires an explicit interaction.",
    });
  }

  if (destinationCell.blocked || destinationCell.walkable === false) {
    return buildMoveResult({
      code: "blocked",
      blockerReason: "That step is blocked by the terrain.",
    });
  }

  await ctx.db.patch(participant._id, {
    currentLevelId: level._id,
    sceneX: nextX,
    sceneY: nextY,
    updatedAt: Date.now(),
  });

  const previousRoom = getCurrentRoom(
    resolvedLevel,
    Number(participant.sceneX ?? level.spawnPoint.x),
    Number(participant.sceneY ?? level.spawnPoint.y),
  );
  const room = getCurrentRoom(resolvedLevel, nextX, nextY);
  const enteringNewRoom =
    room &&
    previousRoom?.id !== room.id &&
    !(levelState?.roomVisitStatesById || []).some((entry) => entry.roomId === room.id);
  if (enteringNewRoom) {
    await patchDungeonLevelState(ctx, level._id, {
      roomVisitStatesById: upsertRoomVisit(levelState?.roomVisitStatesById || [], room.id),
    });
    await persistDmReplyMessage(ctx, {
      sessionId,
      runId: runtime.run._id,
      sceneId: runtime.activeScene._id,
      exchangeId: undefined,
      targetParticipantId: undefined,
      visibility: "party",
      messageType: "narration",
      sourceKind: "room_entry",
      sourceId: room.id,
      sourceLabel: room.title,
      content: buildRoomEntryNarration(room),
    });
  }

  const refreshedVisibility = await refreshVisibilityAfterMovement(ctx, {
    sessionId,
    level,
  });
  const refreshedState = await getDungeonLevelState(ctx, level._id);
  const refreshedLevel = {
    ...resolvedLevel,
    entities: (await loadDungeonLevelRuntime(ctx, {
      sessionId,
      activeScene: runtime.activeScene,
    }))?.resolvedLevel?.entities || resolvedLevel.entities,
  };
  const nearbyEnemy = getAdjacentLevelEntities(refreshedLevel, nextX, nextY).find(
    (entity) =>
      entity.kind === "enemy_group" &&
      entity.state !== "defeated" &&
      Math.max(Math.abs(entity.x - nextX), Math.abs(entity.y - nextY)) <= Number(entity.aggroRadiusCells || 0),
  );
  const encounterId = await maybeTriggerEncounter(ctx, {
    runtime,
    participant,
    resolvedLevel: refreshedLevel,
    level,
    levelState: refreshedState,
    entity: nearbyEnemy,
  });

  return buildMoveResult({
    ok: true,
    code: "ok",
    participantId: participant._id,
    x: nextX,
    y: nextY,
    encounterStarted: Boolean(encounterId),
    encounterId,
    visibleCellKeys: [...(refreshedVisibility?.visibleCells || [])],
    revealedCellKeys: [...(refreshedVisibility?.revealedCells || [])],
  });
}

export async function interactNearbyForParticipant(ctx, {
  sessionId,
  participant,
  entityId,
}) {
  const runtime = await loadSceneRuntimeSnapshot(ctx, sessionId, participant._id);
  if (!runtime?.activeScene) {
    throw new Error("No active scene is available.");
  }
  const dungeonRuntime = await loadDungeonLevelRuntime(ctx, {
    sessionId,
    activeScene: runtime.activeScene,
  });
  if (!dungeonRuntime?.level) {
    throw new Error("No dungeon level is active for this scene.");
  }

  const level = dungeonRuntime.level;
  const levelState = dungeonRuntime.levelState;
  const resolvedLevel = dungeonRuntime.resolvedLevel;
  const position = {
    x: Number(participant.sceneX || level.spawnPoint.x),
    y: Number(participant.sceneY || level.spawnPoint.y),
  };
  const nearby = getNearbyInteractionCandidates(resolvedLevel, position.x, position.y);
  const selected = entityId
    ? nearby.find((candidate) => candidate.id === entityId || candidate.entity?.id === entityId)
    : nearby.length === 1
      ? nearby[0]
      : null;

  if (!selected && nearby.length > 1) {
    return {
      ok: false,
      code: "choose",
      options: nearby.map((candidate) => ({
        id: candidate.id,
        label: candidate.label,
        type: candidate.type,
        x: candidate.x,
        y: candidate.y,
      })),
    };
  }

  if (!selected) {
    return {
      ok: false,
      code: "none",
      blockerReason: "Nothing nearby can be interacted with right now.",
    };
  }

  if (selected.type === "door") {
    await openDoor(ctx, level, levelState, selected.door);
    await refreshVisibilityAfterMovement(ctx, {
      sessionId,
      level,
    });
    return {
      ok: true,
      code: "door_opened",
      doorId: selected.door.id,
    };
  }

  const entity = selected.entity;
  if (entity.kind === "enemy_group") {
    const encounterId = await maybeTriggerEncounter(ctx, {
      runtime,
      participant,
      resolvedLevel,
      level,
      levelState,
      entity,
    });
    return {
      ok: true,
      code: "combat_started",
      encounterStarted: Boolean(encounterId),
      encounterId,
      sourceKind: "entity",
      sourceId: entity.id,
      sourceLabel: entity.label,
    };
  }

  if (entity.kind === "transition") {
    const progress = runtime.sceneProgress;
    if (!progress?.transitionUnlocked) {
      return {
        ok: false,
        code: "transition_locked",
        blockerReason: "The chapter transition is still locked.",
      };
    }
    const transitionAdvance = await ctx.runMutation(internal.sessions.advanceSceneFromMapTransition, {
      sessionId,
    });
    return {
      ok: true,
      code: "transitioned",
      transitioned: true,
      nextSceneId: transitionAdvance?.nextSceneId ?? null,
      completed: Boolean(transitionAdvance?.completed),
    };
  }

  return {
    ok: true,
    code: "prompt",
    sourceKind: entity.kind === "npc_anchor" ? "npc" : "entity",
    sourceId: entity.sourceId || entity.id,
    sourceLabel: entity.label,
    promptMode:
      entity.promptMode ||
      (entity.kind === "npc_anchor"
        ? "speak"
        : entity.kind === "lootable"
          ? "loot"
          : "inspect"),
  };
}

export async function moveParticipantTokenForScene(ctx, {
  sessionId,
  participant,
  x,
  y,
}) {
  const runtime = await loadSceneRuntimeSnapshot(ctx, sessionId, participant._id);
  if (!runtime?.activeScene) {
    throw new Error("No active scene is available.");
  }

  const dungeonLevel = await getDungeonLevelByScene(ctx, runtime.activeScene._id);
  if (dungeonLevel) {
    const dx = Number(x) - Number(participant.sceneX || dungeonLevel.spawnPoint.x);
    const dy = Number(y) - Number(participant.sceneY || dungeonLevel.spawnPoint.y);
    const direction = Object.entries(STEP_DELTAS).find(
      ([, delta]) => delta.x === dx && delta.y === dy,
    )?.[0];
    if (!direction) {
      return buildMoveResult({
        code: "invalid_direction",
        blockerReason: "Exploration movement now happens one step at a time.",
      });
    }
    return moveParticipantStepForLevel(ctx, {
      sessionId,
      participant,
      direction,
    });
  }

  const mapInstance = runtime.mapInstance || (await getSceneMapInstance(ctx, runtime.activeScene._id));
  const inBounds =
    x >= 0 &&
    x < (mapInstance?.width || 12) &&
    y >= 0 &&
    y < (mapInstance?.height || 8);
  if (!inBounds) {
    throw new Error("That tile is outside the current map.");
  }

  const mapCell = getMapCellByCoordinates(mapInstance, x, y);
  if (!mapCell || mapCell.blocked) {
    throw new Error("That tile is blocked by the current terrain.");
  }

  const occupied = (
    await ctx.db
      .query("sessionParticipants")
      .withIndex("by_session", (q) => q.eq("sessionId", sessionId))
      .collect()
  ).find(
    (entry) =>
      entry._id !== participant._id &&
      entry.status !== "left" &&
      entry.sceneX === x &&
      entry.sceneY === y,
  );

  if (occupied) {
    throw new Error("Another player is already on that tile.");
  }

  await ctx.db.patch(participant._id, {
    sceneX: x,
    sceneY: y,
    updatedAt: Date.now(),
  });

  return {
    participantId: participant._id,
    x,
    y,
    transitioned: false,
    transitionBlocked: false,
    blockerReason: null,
  };
}
