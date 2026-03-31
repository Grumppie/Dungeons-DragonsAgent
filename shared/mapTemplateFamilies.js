export const OPENER_MAP_TEMPLATE_FAMILIES = {
  hot_drop_arrival: {
    intro: ["intro_causeway", "twilight_city_alley", "fallback_exploration"],
    combat: ["arena_bridge", "twilight_city_alley", "intro_causeway"],
  },
  ambush_under_pressure: {
    intro: ["twilight_city_alley", "intro_causeway", "investigation_hall"],
    combat: ["arena_bridge", "arena_sanctum", "twilight_city_alley"],
  },
  briefing_with_live_problem: {
    intro: ["investigation_hall", "intro_causeway", "investigation_archive"],
    combat: ["arena_bridge", "investigation_hall", "arena_sanctum"],
  },
  mystery_site_with_visible_leads: {
    intro: ["investigation_archive", "investigation_hall", "fallback_exploration"],
    combat: ["arena_sanctum", "investigation_archive", "arena_bridge"],
  },
  infiltration_breach: {
    intro: ["twilight_city_alley", "investigation_archive", "intro_causeway"],
    combat: ["arena_bridge", "arena_sanctum", "twilight_city_alley"],
  },
  holdout_defense: {
    intro: ["investigation_hall", "intro_causeway", "resolution_chamber"],
    combat: ["arena_sanctum", "arena_bridge", "investigation_hall"],
  },
  chase_intercept: {
    intro: ["intro_causeway", "twilight_city_alley", "fallback_exploration"],
    combat: ["arena_bridge", "twilight_city_alley", "arena_sanctum"],
  },
  aftermath_pressure_room: {
    intro: ["investigation_archive", "resolution_chamber", "investigation_hall"],
    combat: ["arena_sanctum", "investigation_archive", "arena_bridge"],
  },
};

function buildSeedNumber(seed) {
  return String(seed || "")
    .split("")
    .reduce((total, char, index) => total + char.charCodeAt(0) * (index + 1), 0);
}

export function pickTemplateForOpenerFamily({ openerFamilyKey, flavorKey, sceneType }) {
  const family = OPENER_MAP_TEMPLATE_FAMILIES[openerFamilyKey] || OPENER_MAP_TEMPLATE_FAMILIES.hot_drop_arrival;
  const pool = sceneType === "combat" ? family.combat : family.intro;
  return pool[buildSeedNumber(`${openerFamilyKey}:${flavorKey}:${sceneType}`) % pool.length];
}
