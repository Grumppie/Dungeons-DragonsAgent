import test from "node:test";
import assert from "node:assert/strict";

import { buildTestDungeonLevel } from "../../shared/dungeonTestLevel.js";
import {
  filterDungeonLevelForRuntime,
  getCurrentRoom,
  getLevelCell,
  mergeDungeonLevelState,
  recomputePartyVisibility,
  syncParticipantsToDungeonLevel,
} from "../../convex/domain/world/levelRuntime.js";

function createQueryMock(handlers) {
  return {
    withIndex(_indexName, _builder) {
      return this;
    },
    unique: async () => handlers.unique?.() ?? null,
    collect: async () => handlers.collect?.() ?? [],
  };
}

test("syncParticipantsToDungeonLevel returns the patched coordinates used for initial reveal", async () => {
  const patches = [];
  const participants = [
    {
      _id: "participant-1",
      sessionId: "session-1",
      seatIndex: 2,
      status: "active",
      currentLevelId: null,
      sceneX: null,
      sceneY: null,
      visionRadiusCells: undefined,
      darkvisionRadiusCells: undefined,
    },
    {
      _id: "participant-left",
      sessionId: "session-1",
      seatIndex: 1,
      status: "left",
      currentLevelId: null,
      sceneX: 9,
      sceneY: 9,
    },
  ];
  const ctx = {
    db: {
      query(tableName) {
        if (tableName !== "sessionParticipants") {
          throw new Error(`Unexpected query table: ${tableName}`);
        }
        return createQueryMock({
          collect: () => participants,
        });
      },
      patch(id, patch) {
        patches.push({ id, patch });
        return Promise.resolve();
      },
    },
  };
  const level = {
    _id: "level-1",
    spawnPoint: { x: 4, y: 5 },
  };

  const synced = await syncParticipantsToDungeonLevel(ctx, {
    sessionId: "session-1",
    level,
  });

  assert.equal(patches.length, 1);
  assert.equal(patches[0].id, "participant-1");
  assert.equal(synced[0].currentLevelId, "level-1");
  assert.equal(synced[0].sceneX, 6);
  assert.equal(synced[0].sceneY, 5);
  assert.equal(synced[0].visionRadiusCells, 6);
  assert.equal(synced[0].darkvisionRadiusCells, 0);
  assert.equal(synced[1].status, "left");
  assert.equal(synced[1].sceneX, 9);
});

test("recomputePartyVisibility writes visible and revealed cells for active level participants", async () => {
  const template = buildTestDungeonLevel({});
  const level = {
    _id: "level-1",
    sessionId: "session-1",
    sceneId: "scene-1",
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
  };
  const levelState = {
    levelId: level._id,
    changedCells: [],
    doorStatesById: template.doors.map((door) => ({
      id: door.id,
      state: door.autoOpen ? "open" : "closed",
    })),
    entityStatesById: [],
    roomVisitStatesById: [],
    lightOverridesByCell: [],
  };
  const visibilityRecord = {
    _id: "visibility-1",
    sessionId: "session-1",
    levelId: "level-1",
    revealedCells: [],
    visibleCells: [],
  };
  const patches = [];
  const ctx = {
    db: {
      query(tableName) {
        if (tableName !== "partyVisibility") {
          throw new Error(`Unexpected query table: ${tableName}`);
        }
        return createQueryMock({
          unique: () => visibilityRecord,
        });
      },
      patch(id, patch) {
        patches.push({ id, patch });
        return Promise.resolve();
      },
    },
  };
  const participants = [
    {
      _id: "participant-1",
      status: "active",
      currentLevelId: "level-1",
      sceneX: 4,
      sceneY: 4,
      visionRadiusCells: 6,
    },
    {
      _id: "participant-other-level",
      status: "active",
      currentLevelId: "level-2",
      sceneX: 10,
      sceneY: 10,
      visionRadiusCells: 6,
    },
  ];

  const result = await recomputePartyVisibility(ctx, {
    sessionId: "session-1",
    level,
    participants,
    levelState,
  });

  assert.equal(result.visibleCells.has("4:4"), true);
  assert.equal(result.revealedCells.has("4:4"), true);
  assert.equal(patches.length, 1);
  assert.equal(patches[0].id, "visibility-1");
  assert.equal(patches[0].patch.visibleCells.includes("4:4"), true);
  assert.equal(patches[0].patch.revealedCells.includes("4:4"), true);
});

test("mergeDungeonLevelState and filterDungeonLevelForRuntime preserve door and entity state", () => {
  const template = buildTestDungeonLevel({});
  const level = {
    _id: "level-1",
    sceneId: "scene-1",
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
  };
  const levelState = {
    changedCells: ["28:7"],
    doorStatesById: template.doors.map((door) => ({
      id: door.id,
      state: door.id === "door-antechamber-commons" ? "open" : "closed",
    })),
    entityStatesById: [
      {
        id: "loot-ledger",
        status: "looted",
      },
    ],
    roomVisitStatesById: [
      {
        roomId: "room-library",
        visitedAt: 123,
      },
    ],
    lightOverridesByCell: [],
  };

  const resolved = mergeDungeonLevelState(level, levelState);
  const runtimeMap = filterDungeonLevelForRuntime(resolved, {
    visibleCells: new Set(["8:6", "28:7"]),
    revealedCells: new Set(["8:6", "28:7", "27:7"]),
  });
  const openedDoorCell = getLevelCell(resolved, 8, 6);
  const libraryRoom = getCurrentRoom(resolved, 28, 7);

  assert.equal(resolved.doors.find((door) => door.id === "door-antechamber-commons")?.state, "open");
  assert.equal(resolved.entities.find((entity) => entity.id === "loot-ledger")?.state, "looted");
  assert.equal(openedDoorCell?.doorState, "open");
  assert.equal(openedDoorCell?.walkable, true);
  assert.equal(libraryRoom?.id, "room-library");
  assert.equal(libraryRoom?.visited, true);
  assert.equal(runtimeMap.cellsByKey["8:6"].visibilityState, "visible");
  assert.equal(runtimeMap.cellsByKey["27:7"].visibilityState, "revealed");
  assert.equal(runtimeMap.entities.some((entity) => entity.id === "loot-ledger"), true);
  assert.equal(runtimeMap.rooms.some((room) => room.id === "room-library"), true);
});
