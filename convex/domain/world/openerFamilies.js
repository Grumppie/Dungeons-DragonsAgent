import { pickTemplateForOpenerFamily } from "../../../shared/mapTemplateFamilies";

const OPENER_FAMILIES = {
  hot_drop_arrival: {
    key: "hot_drop_arrival",
    label: "Hot Drop Arrival",
    introTitlePrefix: "Drop At",
    combatTitlePrefix: "Drop Into",
    defaultSceneType: "intro",
    summaryLead: "The party arrives already in motion at",
    introObjectiveLead: "Land, get a read on the opening pressure, and",
    combatObjectiveLead: "Survive the opening hit, stabilize the lane, and",
    openerLead: "The first scene begins at full tilt instead of in a hallway brief.",
  },
  ambush_under_pressure: {
    key: "ambush_under_pressure",
    label: "Ambush Under Pressure",
    introTitlePrefix: "Caught At",
    combatTitlePrefix: "Ambush At",
    defaultSceneType: "combat",
    summaryLead: "The party hits",
    introObjectiveLead: "Read the ambush, find the honest lane, and",
    combatObjectiveLead: "Break the ambush line, regain room to breathe, and",
    openerLead: "This opener starts with hostile pressure already closing in from the edges.",
  },
  briefing_with_live_problem: {
    key: "briefing_with_live_problem",
    label: "Briefing With Live Problem",
    introTitlePrefix: "Briefing At",
    combatTitlePrefix: "Briefing Gone Loud",
    defaultSceneType: "intro",
    summaryLead: "The party reaches",
    introObjectiveLead: "Take the live brief, read the visible problem, and",
    combatObjectiveLead: "Hold through the interrupted briefing, then",
    openerLead: "A useful briefing is underway, but the room already contains a problem that cannot wait.",
  },
  mystery_site_with_visible_leads: {
    key: "mystery_site_with_visible_leads",
    label: "Mystery Site With Visible Leads",
    introTitlePrefix: "Survey",
    combatTitlePrefix: "Secure",
    defaultSceneType: "exploration",
    summaryLead: "The party steps into",
    introObjectiveLead: "Survey the site, test the visible leads, and",
    combatObjectiveLead: "Secure the site long enough to read the visible leads and",
    openerLead: "The scene opens with a real site to read, not empty atmosphere: a clue, a witness, and a lever are all already in play.",
  },
  infiltration_breach: {
    key: "infiltration_breach",
    label: "Infiltration Breach",
    introTitlePrefix: "Breach",
    combatTitlePrefix: "Breach Under Fire",
    defaultSceneType: "intro",
    summaryLead: "The party is already inside the edge of",
    introObjectiveLead: "Exploit the breach, stay quiet long enough to learn the route, and",
    combatObjectiveLead: "Fight through the breached edge of the site and",
    openerLead: "The opener assumes the first barrier has already been crossed and the next mistake will wake the whole place.",
  },
  holdout_defense: {
    key: "holdout_defense",
    label: "Holdout Defense",
    introTitlePrefix: "Hold",
    combatTitlePrefix: "Hold The Line At",
    defaultSceneType: "combat",
    summaryLead: "The party reaches",
    introObjectiveLead: "Brace the position, sort the weak points, and",
    combatObjectiveLead: "Hold the line, keep the route alive, and",
    openerLead: "This opener treats the room like a position to keep, not a hallway to drift through.",
  },
  chase_intercept: {
    key: "chase_intercept",
    label: "Chase Intercept",
    introTitlePrefix: "Intercept",
    combatTitlePrefix: "Intercept Under Pressure",
    defaultSceneType: "intro",
    summaryLead: "The party is arriving at",
    introObjectiveLead: "Read the chase lane, predict the intercept point, and",
    combatObjectiveLead: "Win the intercept point before the target slips through and",
    openerLead: "The opening is about timing and route control instead of slowly clearing a room.",
  },
  aftermath_pressure_room: {
    key: "aftermath_pressure_room",
    label: "Aftermath Pressure Room",
    introTitlePrefix: "Read The Aftermath At",
    combatTitlePrefix: "Aftershock At",
    defaultSceneType: "exploration",
    summaryLead: "The party arrives just after violence at",
    introObjectiveLead: "Read the damage, question whoever is still breathing, and",
    combatObjectiveLead: "Survive the aftershock and then",
    openerLead: "The room has already paid a price before the party arrives, which means the clues are sharp but the safety is fake.",
  },
};

const OPENER_FAMILY_KEYWORDS = {
  hot_drop_arrival: ["drop", "arrival", "crash", "urgent", "immediate"],
  ambush_under_pressure: ["ambush", "surrounded", "trapped", "hunted", "under fire"],
  briefing_with_live_problem: ["briefing", "mission", "command", "brief", "orders"],
  mystery_site_with_visible_leads: ["mystery", "clue", "investigation", "explore", "discover", "visible leads"],
  infiltration_breach: ["infiltration", "stealth", "heist", "breach", "sneak"],
  holdout_defense: ["defend", "defense", "holdout", "hold the line", "siege"],
  chase_intercept: ["chase", "intercept", "pursuit", "convoy", "catch"],
  aftermath_pressure_room: ["aftermath", "survivor", "wreckage", "fallout", "aftershock"],
};

function scoreFamily(preferences, familyKey) {
  const combined = String(preferences.combinedPrompt || "").toLowerCase();
  return (OPENER_FAMILY_KEYWORDS[familyKey] || []).reduce(
    (total, keyword) => total + (combined.includes(keyword) ? 1 : 0),
    0,
  );
}

function selectDefaultFamily(preferences) {
  if (preferences.combatHeavy) {
    return "ambush_under_pressure";
  }
  if (preferences.investigationHeavy) {
    return "mystery_site_with_visible_leads";
  }
  return "briefing_with_live_problem";
}

function lowerCaseFirst(text) {
  return text ? `${text.charAt(0).toLowerCase()}${text.slice(1)}` : "";
}

export function selectOpenerFamily(preferences) {
  const ranked = Object.values(OPENER_FAMILIES)
    .map((family) => ({
      ...family,
      score: scoreFamily(preferences, family.key),
    }))
    .sort((left, right) => right.score - left.score);

  return ranked[0]?.score
    ? ranked[0]
    : OPENER_FAMILIES[preferences.preferredOpenerFamilyKey || selectDefaultFamily(preferences)];
}

export function buildOpeningSceneFromFamily(firstScene, theme, preferences) {
  const family = selectOpenerFamily(preferences);
  const sceneType = preferences.combatHeavy ? "combat" : family.defaultSceneType;
  const baseObjective = sceneType === "combat" ? theme.openingCombatObjective : theme.openingObjective;
  const titlePrefix = sceneType === "combat" ? family.combatTitlePrefix : family.introTitlePrefix;
  const titleTarget = sceneType === "combat" ? theme.openingCombatTitle : theme.openingTitle;

  return {
    ...firstScene,
    openerFamilyKey: family.key,
    type: sceneType,
    title: `${titlePrefix} ${titleTarget}`.trim(),
    objective: `${sceneType === "combat" ? family.combatObjectiveLead : family.introObjectiveLead} ${lowerCaseFirst(baseObjective)}`.trim(),
    summary: `${family.summaryLead} ${theme.location}, with ${theme.rival} already shaping the pressure around ${theme.relic}.`,
    pressure: sceneType === "combat" ? "high" : "rising",
    encounterScale: sceneType === "combat" ? "standard" : "none",
    enemyTheme: theme.enemyTheme,
    rewardPreview: sceneType === "combat"
      ? "Win the opener and create enough room to choose the next push."
      : "Get a meaningful read on the scene before the pressure hardens.",
    sceneOpener: `${family.openerLead} ${theme.patron} points the party toward ${theme.relic}, but ${theme.rival} already has the room leaning its way.${preferences.worldPrompt ? ` The requested world tone is ${preferences.worldPrompt}.` : ""}`,
    mapTemplateKey: pickTemplateForOpenerFamily({
      openerFamilyKey: family.key,
      flavorKey: preferences.flavorKey,
      sceneType,
    }),
  };
}
