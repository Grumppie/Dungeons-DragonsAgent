import { v } from "convex/values";

export const scenePurposeValidator = v.union(
  v.literal("introduce"),
  v.literal("complicate"),
  v.literal("reveal"),
  v.literal("threaten"),
  v.literal("resolve"),
  v.literal("climax"),
);

export const actStateValidator = v.union(
  v.literal("approach"),
  v.literal("contact"),
  v.literal("complication"),
  v.literal("reveal"),
  v.literal("climax"),
  v.literal("aftermath"),
);

export const pressureTierValidator = v.union(
  v.literal("low"),
  v.literal("medium"),
  v.literal("high"),
  v.literal("critical"),
);

export const interactableBlueprintValidator = v.object({
  id: v.string(),
  label: v.string(),
  kind: v.union(
    v.literal("object"),
    v.literal("door"),
    v.literal("clue"),
    v.literal("npc_anchor"),
    v.literal("hazard"),
  ),
  position: v.object({
    x: v.number(),
    y: v.number(),
  }),
  interactionModes: v.array(
    v.union(v.literal("inspect"), v.literal("use"), v.literal("speak"), v.literal("loot")),
  ),
  hidden: v.optional(v.boolean()),
});

export const investigationRuleValidator = v.object({
  sourceId: v.string(),
  requiredMode: v.union(v.literal("inspect"), v.literal("use"), v.literal("speak"), v.literal("loot")),
  unlocks: v.array(v.string()),
  progressDelta: v.optional(v.number()),
});

export const sceneNpcBriefValidator = v.object({
  name: v.string(),
  role: v.string(),
  motive: v.string(),
  voiceTone: v.optional(v.string()),
  voiceProvider: v.optional(v.string()),
  voiceId: v.optional(v.string()),
  stylePrompt: v.optional(v.string()),
});

export const stallRecoveryPlanValidator = v.object({
  mode: v.string(),
  triggerAfterInteractions: v.number(),
});

export const transitionRuleValidator = v.object({
  type: v.string(),
  anchorLabel: v.optional(v.string()),
});

export const landmarkValidator = v.object({
  name: v.string(),
  cells: v.array(v.array(v.number())),
});

export const lightLevelValidator = v.union(
  v.literal("bright"),
  v.literal("dim"),
  v.literal("dark"),
);

export const mapCellValidator = v.object({
  x: v.number(),
  y: v.number(),
  terrainKind: v.string(),
  walkable: v.boolean(),
  blocked: v.boolean(),
  losBlocker: v.boolean(),
  interactableId: v.optional(v.string()),
  landmarkId: v.optional(v.string()),
  hazardState: v.optional(v.string()),
  doorState: v.optional(v.string()),
  variantState: v.optional(v.string()),
  visibilityState: v.string(),
  lightLevel: v.optional(lightLevelValidator),
  roomId: v.optional(v.string()),
  corridorId: v.optional(v.string()),
});

export const roomDescriptorValidator = v.object({
  id: v.string(),
  key: v.string(),
  title: v.string(),
  summary: v.string(),
  firstEntryNarration: v.optional(v.string()),
  x: v.number(),
  y: v.number(),
  width: v.number(),
  height: v.number(),
  lightLevel: lightLevelValidator,
});

export const corridorDescriptorValidator = v.object({
  id: v.string(),
  from: v.object({
    x: v.number(),
    y: v.number(),
  }),
  to: v.object({
    x: v.number(),
    y: v.number(),
  }),
});

export const doorDescriptorValidator = v.object({
  id: v.string(),
  x: v.number(),
  y: v.number(),
  roomId: v.optional(v.string()),
  autoOpen: v.optional(v.boolean()),
});

export const entityPlacementValidator = v.object({
  id: v.string(),
  sourceId: v.optional(v.string()),
  label: v.string(),
  kind: v.union(
    v.literal("npc_anchor"),
    v.literal("object"),
    v.literal("lootable"),
    v.literal("enemy_group"),
    v.literal("transition"),
    v.literal("door"),
  ),
  x: v.number(),
  y: v.number(),
  roomId: v.optional(v.string()),
  roomTitle: v.optional(v.string()),
  interactionModes: v.array(
    v.union(v.literal("inspect"), v.literal("use"), v.literal("speak"), v.literal("loot")),
  ),
  promptMode: v.optional(v.string()),
  aggroRadiusCells: v.optional(v.number()),
  encounterScale: v.optional(v.string()),
  enemyRoster: v.optional(v.array(v.string())),
  spawnCells: v.optional(
    v.array(
      v.object({
        x: v.number(),
        y: v.number(),
      }),
    ),
  ),
  destinationSceneOrder: v.optional(v.union(v.number(), v.null())),
});

export const lightSourceValidator = v.object({
  id: v.string(),
  x: v.number(),
  y: v.number(),
  radiusCells: v.number(),
  lightLevel: lightLevelValidator,
});

export const levelTransitionDescriptorValidator = v.object({
  id: v.string(),
  label: v.string(),
  x: v.number(),
  y: v.number(),
  destinationSceneOrder: v.union(v.number(), v.null()),
  requiresInteraction: v.boolean(),
  entityId: v.optional(v.string()),
});

export const doorStateEntryValidator = v.object({
  id: v.string(),
  state: v.union(v.literal("open"), v.literal("closed"), v.literal("locked")),
});

export const entityStateEntryValidator = v.object({
  id: v.string(),
  status: v.union(
    v.literal("idle"),
    v.literal("active"),
    v.literal("defeated"),
    v.literal("consumed"),
    v.literal("triggered"),
  ),
  encounterId: v.optional(v.string()),
  metadata: v.optional(v.any()),
});

export const roomVisitStateEntryValidator = v.object({
  roomId: v.string(),
  visitedAt: v.number(),
});

export const lightOverrideEntryValidator = v.object({
  cellKey: v.string(),
  lightLevel: lightLevelValidator,
});

export const transitionAnchorValidator = v.object({
  anchorId: v.string(),
  label: v.string(),
  x: v.number(),
  y: v.number(),
  type: v.string(),
  destinationSceneOrder: v.union(v.number(), v.null()),
  requiresTransitionUnlock: v.boolean(),
  blockerReason: v.optional(v.string()),
  isActive: v.boolean(),
});

export const sceneFactValidator = v.object({
  sourceMessageId: v.optional(v.string()),
  factType: v.string(),
  summary: v.string(),
  isPublic: v.boolean(),
  targetParticipantId: v.optional(v.string()),
  relatedIds: v.optional(v.array(v.string())),
});
