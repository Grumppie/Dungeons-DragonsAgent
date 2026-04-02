import { computeFOV } from "../../../shared/fov.js";
import { buildTestDungeonLevel } from "../../../shared/dungeonTestLevel.js";

function buildCellKey(x, y) {
  return `${x}:${y}`;
}

function buildDoorStateMap(entries = []) {
  return new Map((entries || []).map((entry) => [entry.id, entry.state]));
}

function buildEntityStateMap(entries = []) {
  return new Map((entries || []).map((entry) => [entry.id, entry]));
}

function buildRoomVisitMap(entries = []) {
  return new Map((entries || []).map((entry) => [entry.roomId, entry]));
}

function buildLightOverrideMap(entries = []) {
  return new Map((entries || []).map((entry) => [entry.cellKey, entry.lightLevel]));
}

function buildCellIndex(cells = []) {
  return new Map((cells || []).map((cell) => [buildCellKey(cell.x, cell.y), cell]));
}

function buildRoomIndex(rooms = []) {
  return new Map((rooms || []).map((room) => [room.id, room]));
}

function buildSpawnPosition(spawnPoint, seatIndex = 0) {
  const offset = seatIndex % 4;
  const rowOffset = Math.floor(seatIndex / 4);
  return {
    x: Number(spawnPoint?.x || 0) + offset,
    y: Number(spawnPoint?.y || 0) + rowOffset,
  };
}

export async function getDungeonLevelByScene(ctx, sceneId) {
  return ctx.db
    .query("dungeonLevels")
    .withIndex("by_scene", (q) => q.eq("sceneId", sceneId))
    .unique();
}

export async function getDungeonLevelState(ctx, levelId) {
  return ctx.db
    .query("dungeonLevelStates")
    .withIndex("by_level", (q) => q.eq("levelId", levelId))
    .unique();
}

export async function getPartyVisibility(ctx, sessionId, levelId) {
  return ctx.db
    .query("partyVisibility")
    .withIndex("by_session_level", (q) => q.eq("sessionId", sessionId).eq("levelId", levelId))
    .unique();
}

export async function ensureDungeonLevel(ctx, { run, scene }) {
  const existing = await getDungeonLevelByScene(ctx, scene._id);
  if (existing) {
    return existing;
  }

  const now = Date.now();
  const template = buildTestDungeonLevel(scene);
  const levelId = await ctx.db.insert("dungeonLevels", {
    runId: run._id,
    sessionId: scene.sessionId,
    sceneId: scene._id,
    levelOrder: scene.order,
    width: template.width,
    height: template.height,
    cells: template.cells,
    rooms: template.rooms,
    corridors: template.corridors,
    doors: template.doors,
    entities: template.entities,
    lightSources: template.lightSources,
    spawnPoint: template.spawnPoint,
    levelTransitions: template.levelTransitions,
    createdAt: now,
    updatedAt: now,
  });

  return ctx.db.get(levelId);
}

export async function ensureDungeonLevelState(ctx, { level }) {
  const existing = await getDungeonLevelState(ctx, level._id);
  if (existing) {
    return existing;
  }

  const now = Date.now();
  const stateId = await ctx.db.insert("dungeonLevelStates", {
    levelId: level._id,
    sessionId: level.sessionId,
    sceneId: level.sceneId,
    changedCells: [],
    doorStatesById: (level.doors || []).map((door) => ({
      id: door.id,
      state: "closed",
    })),
    entityStatesById: (level.entities || []).map((entity) => ({
      id: entity.id,
      status: "idle",
      encounterId: undefined,
      metadata: undefined,
    })),
    roomVisitStatesById: [],
    lightOverridesByCell: [],
    updatedAt: now,
  });
  return ctx.db.get(stateId);
}

export async function ensurePartyVisibilityRecord(ctx, { sessionId, levelId }) {
  const existing = await getPartyVisibility(ctx, sessionId, levelId);
  if (existing) {
    return existing;
  }
  const visibilityId = await ctx.db.insert("partyVisibility", {
    sessionId,
    levelId,
    revealedCells: [],
    visibleCells: [],
    updatedAt: Date.now(),
  });
  return ctx.db.get(visibilityId);
}

export async function ensureDungeonLevelArtifacts(ctx, {
  sessionId,
  run,
  scene,
}) {
  const level = await ensureDungeonLevel(ctx, {
    run,
    scene,
  });
  await ensureDungeonLevelState(ctx, { level });
  await ensurePartyVisibilityRecord(ctx, {
    sessionId,
    levelId: level._id,
  });
  return level;
}

export async function seedDungeonLevelRuntime(ctx, {
  sessionId,
  run,
  scene,
  preserveCoordinates = false,
}) {
  const level = await ensureDungeonLevel(ctx, {
    run,
    scene,
  });
  const participants = await syncParticipantsToDungeonLevel(ctx, {
    sessionId,
    level,
    preserveCoordinates,
  });
  const levelState = await ensureDungeonLevelState(ctx, { level });
  await ensurePartyVisibilityRecord(ctx, {
    sessionId,
    levelId: level._id,
  });
  await recomputePartyVisibility(ctx, {
    sessionId,
    level,
    participants,
    levelState,
  });
  return level;
}

export async function syncParticipantsToDungeonLevel(ctx, {
  sessionId,
  level,
  preserveCoordinates = false,
}) {
  const participants = await ctx.db
    .query("sessionParticipants")
    .withIndex("by_session", (q) => q.eq("sessionId", sessionId))
    .collect();

  const patchedParticipants = await Promise.all(
    participants.map(async (participant) => {
      if (participant.status === "left") {
        return participant;
      }

      const shouldPreserve =
        preserveCoordinates &&
        participant.currentLevelId === level._id &&
        typeof participant.sceneX === "number" &&
        typeof participant.sceneY === "number";
      const position = shouldPreserve
        ? { x: participant.sceneX, y: participant.sceneY }
        : buildSpawnPosition(level.spawnPoint, participant.seatIndex ?? 0);
      const nextPatch = {
        currentLevelId: level._id,
        sceneX: position.x,
        sceneY: position.y,
        visionRadiusCells:
          typeof participant.visionRadiusCells === "number" ? participant.visionRadiusCells : 6,
        darkvisionRadiusCells:
          typeof participant.darkvisionRadiusCells === "number"
            ? participant.darkvisionRadiusCells
            : 0,
        updatedAt: Date.now(),
      };
      const changed =
        participant.currentLevelId !== nextPatch.currentLevelId ||
        participant.sceneX !== nextPatch.sceneX ||
        participant.sceneY !== nextPatch.sceneY ||
        participant.visionRadiusCells !== nextPatch.visionRadiusCells ||
        participant.darkvisionRadiusCells !== nextPatch.darkvisionRadiusCells;

      if (changed) {
        await ctx.db.patch(participant._id, nextPatch);
      }

      return {
        ...participant,
        ...nextPatch,
      };
    }),
  );

  return patchedParticipants;
}

export function mergeDungeonLevelState(level, levelState) {
  const doorById = new Map((level?.doors || []).map((door) => [door.id, door]));
  const doorStates = buildDoorStateMap(levelState?.doorStatesById || []);
  const entityStates = buildEntityStateMap(levelState?.entityStatesById || []);
  const roomVisits = buildRoomVisitMap(levelState?.roomVisitStatesById || []);
  const lightOverrides = buildLightOverrideMap(levelState?.lightOverridesByCell || []);

  const cells = [...(level?.cells || [])].map((cell) => {
    const matchingDoor = (level?.doors || []).find((door) => door.x === cell.x && door.y === cell.y);
    const doorState = matchingDoor ? doorStates.get(matchingDoor.id) || "closed" : cell.doorState;
    const lightLevel = lightOverrides.get(buildCellKey(cell.x, cell.y)) || cell.lightLevel || "dark";
    return {
      ...cell,
      blocked: matchingDoor ? doorState !== "open" : cell.blocked,
      walkable: matchingDoor ? doorState === "open" : cell.walkable,
      losBlocker: matchingDoor ? doorState !== "open" : cell.losBlocker,
      doorState,
      lightLevel,
    };
  });
  const cellIndex = buildCellIndex(cells);
  const rooms = (level?.rooms || []).map((room) => ({
    ...room,
    visited: roomVisits.has(room.id),
    visitedAt: roomVisits.get(room.id)?.visitedAt || null,
  }));
  const roomIndex = buildRoomIndex(rooms);

  return {
    kind: "dungeonLevel",
    levelId: level?._id,
    sceneId: level?.sceneId,
    width: level?.width || 0,
    height: level?.height || 0,
    cells,
    cellIndex,
    rooms,
    roomIndex,
    corridors: level?.corridors || [],
    doors: (level?.doors || []).map((door) => ({
      ...door,
      state: doorStates.get(door.id) || "closed",
    })),
    entities: (level?.entities || []).map((entity) => ({
      ...entity,
      state: entityStates.get(entity.id)?.status || "idle",
      encounterId: entityStates.get(entity.id)?.encounterId || null,
      metadata: entityStates.get(entity.id)?.metadata || null,
    })),
    lightSources: level?.lightSources || [],
    levelTransitions: level?.levelTransitions || [],
    spawnPoint: level?.spawnPoint || { x: 0, y: 0 },
    changedCells: levelState?.changedCells || [],
  };
}

function computeParticipantFov(resolvedLevel, participant) {
  const originX = Number(participant?.sceneX);
  const originY = Number(participant?.sceneY);
  if (!Number.isFinite(originX) || !Number.isFinite(originY)) {
    return new Set();
  }
  const radius = Number(participant?.visionRadiusCells || 6);
  return computeFOV(originX, originY, radius, (x, y) => {
    const cell = resolvedLevel.cellIndex?.get(buildCellKey(x, y));
    return !cell || cell.losBlocker || cell.blocked;
  });
}

export async function recomputePartyVisibility(ctx, {
  sessionId,
  level,
  participants,
  levelState,
}) {
  const resolvedLevel = mergeDungeonLevelState(level, levelState);
  const visibleCells = new Set();

  for (const participant of participants || []) {
    if (participant.status === "left" || participant.currentLevelId !== level._id) {
      continue;
    }
    const participantFov = computeParticipantFov(resolvedLevel, participant);
    for (const cellKey of participantFov) {
      visibleCells.add(cellKey);
    }
  }

  const visibility = await ensurePartyVisibilityRecord(ctx, {
    sessionId,
    levelId: level._id,
  });
  const revealedCells = new Set([...(visibility?.revealedCells || []), ...visibleCells]);
  await ctx.db.patch(visibility._id, {
    visibleCells: [...visibleCells],
    revealedCells: [...revealedCells],
    updatedAt: Date.now(),
  });

  return {
    visibleCells,
    revealedCells,
    visibilityId: visibility._id,
    resolvedLevel,
  };
}

export function filterDungeonLevelForRuntime(resolvedLevel, {
  visibleCells,
  revealedCells,
}) {
  const visibleSet = visibleCells instanceof Set ? visibleCells : new Set(visibleCells || []);
  const revealedSet = revealedCells instanceof Set ? revealedCells : new Set(revealedCells || []);
  const cellsByKey = {};

  for (const cell of resolvedLevel.cells || []) {
    const cellKey = buildCellKey(cell.x, cell.y);
    const isVisible = visibleSet.has(cellKey);
    const isRevealed = revealedSet.has(cellKey);
    if (!isVisible && !isRevealed) {
      continue;
    }
    cellsByKey[cellKey] = {
      ...cell,
      visibilityState: isVisible ? "visible" : "revealed",
    };
  }

  return {
    kind: "dungeonLevel",
    levelId: resolvedLevel.levelId,
    sceneId: resolvedLevel.sceneId,
    width: resolvedLevel.width,
    height: resolvedLevel.height,
    cellsByKey,
    visibleCellKeys: [...visibleSet],
    revealedCellKeys: [...revealedSet],
    entities: (resolvedLevel.entities || []).filter((entity) =>
      revealedSet.has(buildCellKey(entity.x, entity.y)),
    ),
    doors: (resolvedLevel.doors || []).filter((door) =>
      revealedSet.has(buildCellKey(door.x, door.y)),
    ),
    levelTransitions: (resolvedLevel.levelTransitions || []).filter((entry) =>
      revealedSet.has(buildCellKey(entry.x, entry.y)),
    ),
    rooms: (resolvedLevel.rooms || []).filter((room) =>
      room.visited ||
      [...revealedSet].some((cellKey) => cellsByKey[cellKey]?.roomId === room.id),
    ),
    changedCells: resolvedLevel.changedCells || [],
    spawnPoint: resolvedLevel.spawnPoint,
  };
}

export async function loadDungeonLevelRuntime(ctx, {
  sessionId,
  activeScene,
}) {
  const level = await getDungeonLevelByScene(ctx, activeScene._id);
  if (!level) {
    return null;
  }

  const [participants, levelState, visibility] = await Promise.all([
    ctx.db
      .query("sessionParticipants")
      .withIndex("by_session", (q) => q.eq("sessionId", sessionId))
      .collect(),
    getDungeonLevelState(ctx, level._id),
    getPartyVisibility(ctx, sessionId, level._id),
  ]);
  if (!levelState || !visibility) {
    return null;
  }
  const resolvedLevel = mergeDungeonLevelState(level, levelState);
  const visibleCells = new Set(visibility.visibleCells || []);
  const revealedCells = new Set(visibility.revealedCells || []);

  return {
    level,
    levelState,
    resolvedLevel,
    runtimeMap: filterDungeonLevelForRuntime(resolvedLevel, {
      visibleCells,
      revealedCells,
    }),
    visibleCells,
    revealedCells,
    participants,
  };
}

export async function getRuntimeMapForEncounter(ctx, encounter) {
  if (encounter?.levelId) {
    const level = await ctx.db.get(encounter.levelId);
    if (level) {
      const levelState = await ensureDungeonLevelState(ctx, { level });
      return mergeDungeonLevelState(level, levelState);
    }
  }
  return null;
}

export async function patchDungeonLevelState(ctx, levelId, {
  changedCells,
  doorStatesById,
  entityStatesById,
  roomVisitStatesById,
  lightOverridesByCell,
} = {}) {
  const levelState = await getDungeonLevelState(ctx, levelId);
  if (!levelState) {
    return null;
  }
  await ctx.db.patch(levelState._id, {
    changedCells: changedCells || levelState.changedCells,
    doorStatesById: doorStatesById || levelState.doorStatesById,
    entityStatesById: entityStatesById || levelState.entityStatesById,
    roomVisitStatesById: roomVisitStatesById || levelState.roomVisitStatesById,
    lightOverridesByCell: lightOverridesByCell || levelState.lightOverridesByCell,
    updatedAt: Date.now(),
  });
  return ctx.db.get(levelState._id);
}

export function getAdjacentLevelEntities(resolvedLevel, x, y) {
  return (resolvedLevel?.entities || []).filter((entity) => {
    const dx = Math.abs(entity.x - x);
    const dy = Math.abs(entity.y - y);
    return dx <= 1 && dy <= 1;
  });
}

export function getCurrentRoom(resolvedLevel, x, y) {
  const cell = resolvedLevel?.cellIndex?.get(buildCellKey(x, y))
    || (resolvedLevel?.cells || []).find((entry) => entry.x === x && entry.y === y);
  if (!cell?.roomId) {
    return null;
  }
  return resolvedLevel?.roomIndex?.get(cell.roomId)
    || (resolvedLevel?.rooms || []).find((room) => room.id === cell.roomId)
    || null;
}

export function getLevelCell(resolvedLevel, x, y) {
  return resolvedLevel?.cellIndex?.get(buildCellKey(x, y))
    || (resolvedLevel?.cells || []).find((cell) => cell.x === x && cell.y === y)
    || null;
}

export function getLevelDoorAt(resolvedLevel, x, y) {
  return (resolvedLevel?.doors || []).find((door) => door.x === x && door.y === y) || null;
}

export function getLevelTransitionAt(resolvedLevel, x, y) {
  return (resolvedLevel?.levelTransitions || []).find((entry) => entry.x === x && entry.y === y) || null;
}
