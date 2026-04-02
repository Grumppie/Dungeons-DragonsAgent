import {
  addLandmark,
  createBaseLayout,
  keyFor,
  paintPoints,
  paintRect,
} from "./mapTemplates.js";

function carveRoom(layout, room) {
  paintRect(layout, room.x, room.y, room.x + room.width - 1, room.y + room.height - 1, {
    kind: room.terrainKind || "hall",
    blocked: false,
    roomId: room.id,
    lightLevel: room.lightLevel || "dim",
  });
}

function carveHorizontalCorridor(layout, y, fromX, toX, corridorId) {
  paintRect(layout, Math.min(fromX, toX), y, Math.max(fromX, toX), y, {
    kind: "hall",
    blocked: false,
    corridorId,
    lightLevel: "dim",
  });
}

function carveVerticalCorridor(layout, x, fromY, toY, corridorId) {
  paintRect(layout, x, Math.min(fromY, toY), x, Math.max(fromY, toY), {
    kind: "hall",
    blocked: false,
    corridorId,
    lightLevel: "dim",
  });
}

function buildDoors() {
  return [
    { id: "door-antechamber-commons", x: 8, y: 6, roomId: "room-antechamber", autoOpen: true },
    { id: "door-commons-shrine", x: 18, y: 10, roomId: "room-shrine", autoOpen: false },
    { id: "door-commons-crypt", x: 14, y: 16, roomId: "room-crypt", autoOpen: false },
    { id: "door-commons-library", x: 27, y: 8, roomId: "room-library", autoOpen: true },
    { id: "door-library-boss", x: 32, y: 14, roomId: "room-boss", autoOpen: false },
    { id: "door-boss-exit", x: 35, y: 22, roomId: "room-boss", autoOpen: false },
  ];
}

function buildRooms() {
  return [
    {
      id: "room-antechamber",
      key: "antechamber",
      title: "Collapsed Antechamber",
      summary: "The party arrives amid fallen stone and thin torchlight.",
      firstEntryNarration: "Dust hangs in the antechamber as fallen stone frames the first safe footing inside the ruin.",
      x: 2,
      y: 2,
      width: 7,
      height: 5,
      lightLevel: "bright",
    },
    {
      id: "room-commons",
      key: "commons",
      title: "Barracks Commons",
      summary: "A broad chamber with old cots, racks, and split stone columns.",
      firstEntryNarration: "The commons opens wide with broken cots, old racks, and too much space for an ambush to hide in plain sight.",
      x: 10,
      y: 7,
      width: 10,
      height: 9,
      lightLevel: "dim",
    },
    {
      id: "room-shrine",
      key: "shrine",
      title: "Whispering Shrine",
      summary: "An alcove shrine filled with soot-blackened braziers and carved saints.",
      firstEntryNarration: "Heatless braziers and soot-stained saints crowd the shrine, and every step seems to answer back with a whisper.",
      x: 14,
      y: 2,
      width: 8,
      height: 5,
      lightLevel: "dim",
    },
    {
      id: "room-library",
      key: "library",
      title: "Flooded Archive",
      summary: "Shallow water and scattered ledgers fill a long archive chamber.",
      firstEntryNarration: "Water laps around ruined shelves in the archive, carrying loose pages across the stone like pale fish.",
      x: 24,
      y: 4,
      width: 10,
      height: 7,
      lightLevel: "dim",
    },
    {
      id: "room-crypt",
      key: "crypt",
      title: "Sunken Crypt",
      summary: "A colder chamber where sarcophagi crowd the walls.",
      firstEntryNarration: "The crypt sinks colder than the halls behind it, with sealed stone coffers pressed shoulder to shoulder along the walls.",
      x: 8,
      y: 19,
      width: 10,
      height: 7,
      lightLevel: "dark",
    },
    {
      id: "room-boss",
      key: "boss",
      title: "Reliquary Vault",
      summary: "A vaulted reliquary chamber with a raised dais and heavy final seal.",
      firstEntryNarration: "The reliquary vault rises into darkness above a raised dais, and the sealed exit ahead feels more like a warning than a door.",
      x: 26,
      y: 16,
      width: 12,
      height: 9,
      lightLevel: "dark",
    },
  ];
}

function buildCorridors() {
  return [
    { id: "corridor-antechamber-commons", from: { x: 8, y: 4 }, to: { x: 10, y: 10 } },
    { id: "corridor-commons-shrine", from: { x: 15, y: 7 }, to: { x: 18, y: 6 } },
    { id: "corridor-commons-library", from: { x: 19, y: 9 }, to: { x: 24, y: 8 } },
    { id: "corridor-commons-crypt", from: { x: 14, y: 15 }, to: { x: 14, y: 19 } },
    { id: "corridor-library-boss", from: { x: 30, y: 10 }, to: { x: 32, y: 16 } },
    { id: "corridor-crypt-boss", from: { x: 17, y: 22 }, to: { x: 26, y: 22 } },
  ];
}

function buildLightSources() {
  return [
    { id: "light-entrance", x: 5, y: 4, radiusCells: 5, lightLevel: "bright" },
    { id: "light-shrine", x: 18, y: 4, radiusCells: 4, lightLevel: "bright" },
    { id: "light-library", x: 29, y: 7, radiusCells: 4, lightLevel: "dim" },
    { id: "light-boss", x: 32, y: 20, radiusCells: 3, lightLevel: "dim" },
  ];
}

function buildLevelTransitions(scene) {
  return [
    {
      id: "transition-exit",
      label: "Sealed Reliquary Door",
      x: 35,
      y: 22,
      destinationSceneOrder: Number(scene?.order || 0) + 1 || null,
      requiresInteraction: true,
      entityId: "transition-exit-entity",
    },
  ];
}

function buildBaseEntities(scene, rooms) {
  const commonModes = {
    npc_anchor: ["speak", "inspect"],
    object: ["inspect", "use"],
    lootable: ["inspect", "loot"],
    enemy_group: ["inspect", "use"],
    transition: ["use"],
  };

  const roomById = new Map(rooms.map((room) => [room.id, room]));
  const sceneInteractables = (scene?.interactables || []).slice(0, 4).map((entry, index) => {
    const fallbackRoom = rooms[Math.min(index, rooms.length - 1)];
    const position = entry.position || {
      x: fallbackRoom.x + 1 + (index % Math.max(1, fallbackRoom.width - 2)),
      y: fallbackRoom.y + 1,
    };
    return {
      id: `scene-interactable-${entry.id}`,
      sourceId: entry.id,
      label: entry.label,
      kind: entry.kind === "clue" ? "object" : entry.kind,
      x: position.x,
      y: position.y,
      roomId: fallbackRoom.id,
      interactionModes: entry.interactionModes?.length ? entry.interactionModes : ["inspect"],
    };
  });

  return [
    {
      id: "npc-sentinel",
      label: scene?.npcBriefs?.[0]?.name || "Hushed Sentinel",
      kind: "npc_anchor",
      x: 16,
      y: 4,
      roomId: "room-shrine",
      interactionModes: commonModes.npc_anchor,
      promptMode: "speak",
    },
    {
      id: "loot-ledger",
      label: "Archivist Ledger",
      kind: "lootable",
      x: 28,
      y: 7,
      roomId: "room-library",
      interactionModes: commonModes.lootable,
      promptMode: "loot",
    },
    {
      id: "enemy-scavengers",
      label: "Vault Scavengers",
      kind: "enemy_group",
      x: 31,
      y: 20,
      roomId: "room-boss",
      interactionModes: commonModes.enemy_group,
      promptMode: "inspect",
      aggroRadiusCells: 2,
      encounterScale: scene?.encounterScale || "standard",
      enemyRoster: ["brute", "scavenger", "archer"],
      spawnCells: [
        { x: 30, y: 19 },
        { x: 32, y: 20 },
        { x: 33, y: 21 },
      ],
    },
    {
      id: "transition-exit-entity",
      label: "Sealed Reliquary Door",
      kind: "transition",
      x: 35,
      y: 22,
      roomId: "room-boss",
      interactionModes: commonModes.transition,
      promptMode: "use",
      destinationSceneOrder: Number(scene?.order || 0) + 1 || null,
    },
    ...sceneInteractables.map((entity) => ({
      ...entity,
      roomTitle: roomById.get(entity.roomId)?.title || "",
    })),
  ];
}

function normalizeCells(layout, { doors, lightSources }) {
  const doorByKey = new Map(doors.map((door) => [keyFor(door.x, door.y), door]));
  const lightByKey = new Map(lightSources.map((light) => [keyFor(light.x, light.y), light]));

  return [...layout.cells.values()].map((cell) => {
    const door = doorByKey.get(keyFor(cell.x, cell.y));
    const light = lightByKey.get(keyFor(cell.x, cell.y));
    const terrainKind = door ? "doorway" : cell.kind;
    const blocked = Boolean(cell.blocked);
    return {
      x: cell.x,
      y: cell.y,
      terrainKind,
      walkable: !blocked,
      blocked,
      losBlocker: blocked,
      interactableId: undefined,
      landmarkId: undefined,
      hazardState: undefined,
      doorState: door ? "closed" : undefined,
      variantState: undefined,
      visibilityState: "hidden",
      lightLevel: light?.lightLevel || cell.lightLevel || "dark",
      roomId: cell.roomId,
      corridorId: cell.corridorId,
    };
  });
}

export function buildTestDungeonLevel(scene = {}) {
  const width = 40;
  const height = 30;
  const layout = createBaseLayout(width, height, "wall");

  paintRect(layout, 0, 0, width - 1, height - 1, {
    kind: "wall",
    blocked: true,
    lightLevel: "dark",
  });

  const rooms = buildRooms();
  for (const room of rooms) {
    carveRoom(layout, room);
    addLandmark(layout, room.title, [[room.x + 1, room.y + 1]]);
  }

  const corridors = buildCorridors();
  carveHorizontalCorridor(layout, 4, 8, 10, corridors[0].id);
  carveVerticalCorridor(layout, 10, 4, 10, corridors[0].id);
  carveVerticalCorridor(layout, 18, 6, 10, corridors[1].id);
  carveHorizontalCorridor(layout, 8, 19, 24, corridors[2].id);
  carveVerticalCorridor(layout, 24, 8, 9, corridors[2].id);
  carveVerticalCorridor(layout, 14, 15, 19, corridors[3].id);
  carveVerticalCorridor(layout, 32, 10, 16, corridors[4].id);
  carveHorizontalCorridor(layout, 22, 17, 26, corridors[5].id);

  paintPoints(
    layout,
    [
      [12, 10],
      [17, 10],
      [12, 13],
      [17, 13],
      [11, 21],
      [15, 21],
      [30, 18],
      [34, 18],
    ],
    {
      kind: "pillar",
      blocked: true,
      lightLevel: "dark",
    },
  );

  const doors = buildDoors();
  paintPoints(
    layout,
    doors.map((door) => [door.x, door.y]),
    {
      kind: "doorway",
      blocked: false,
      lightLevel: "dim",
    },
  );

  const lightSources = buildLightSources();
  paintPoints(
    layout,
    lightSources.map((light) => [light.x, light.y]),
    {
      kind: "torch",
      blocked: false,
      lightLevel: "bright",
    },
  );

  const entities = buildBaseEntities(scene, rooms);
  const levelTransitions = buildLevelTransitions(scene);
  const cells = normalizeCells(layout, { doors, lightSources });

  return {
    width,
    height,
    cells,
    rooms,
    corridors,
    doors,
    entities,
    lightSources,
    spawnPoint: { x: 4, y: 4 },
    levelTransitions,
  };
}
