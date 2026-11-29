import { BUILDINGS, BUILDING_ORDER, RESOURCE_KEYS, TROOP_KEYS } from "./data.js";
import { defaultDragon } from "./dragon.js";

/** Origin-wide storage. This prefix is only used by Stonehold. */
export const STORAGE_PREFIX = "stonehold.game.";
export const SAVE_KEY = `${STORAGE_PREFIX}save.v1`;
export const BACKUP_KEY = `${STORAGE_PREFIX}save.backup`;
export const SCHEMA_VERSION = 1;

export function defaultStats() {
  return {
    trained: {
      guardsman: 0,
      archer: 0,
      rider: 0,
      catapult: 0,
      titan: 0,
      drake: 0,
      elemental: 0,
    },
    wins: { horde: 0, camp: 0, crypt: 0, castle: 0, arena: 0, raid: 0 },
    losses: { horde: 0, camp: 0, crypt: 0, castle: 0, arena: 0, raid: 0 },
    mines: 0,
    crafted: 0,
    clanClaims: 0,
    raidsLaunched: 0,
    siegeAssaults: 0,
    dragonWins: 0,
  };
}

/**
 * Migration stub. Version 0 (missing) becomes 1 when the core shape exists.
 * Newer versions are rejected by the caller via validate, not silently chopped.
 */
export function migrate(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Save is not an object");
  }
  const version = data.version ?? 0;
  if (version === 0) {
    data.version = 1;
  } else if (version === 1) {
    // Current schema.
  } else if (typeof version === "number" && version > SCHEMA_VERSION) {
    throw new Error("Save is from a newer Stonehold");
  } else {
    throw new Error("Unknown save version");
  }
  return data;
}

export function isValid(data) {
  if (!data || data.version !== SCHEMA_VERSION) return false;
  const resources = data.resources;
  if (!resources || typeof resources !== "object") return false;
  for (const key of ["food", "wood", "stone", "gold"]) {
    if (typeof resources[key] !== "number" || !Number.isFinite(resources[key])) return false;
  }
  const keep = data.buildings?.keep;
  if (!keep || typeof keep.level !== "number" || !Number.isFinite(keep.level) || keep.level < 1) {
    return false;
  }
  if (typeof data.lastTick !== "number" || !Number.isFinite(data.lastTick)) return false;
  if (!data.troops || typeof data.troops !== "object" || Array.isArray(data.troops)) return false;
  if (data.heroes != null && !Array.isArray(data.heroes)) return false;
  if (data.buildQueue != null && !Array.isArray(data.buildQueue)) return false;
  if (data.reports != null && !Array.isArray(data.reports)) return false;
  return true;
}

export function ensureState(state) {
  state.version = SCHEMA_VERSION;
  state.resources = state.resources || {};
  for (const key of RESOURCE_KEYS) {
    const n = Number(state.resources[key]);
    state.resources[key] = Number.isFinite(n) ? n : 0;
  }
  state.buildings = state.buildings || {};
  for (const id of BUILDING_ORDER) {
    const level = Number(state.buildings[id]?.level);
    if (!state.buildings[id] || !Number.isFinite(level)) {
      state.buildings[id] = { level: BUILDINGS[id].start };
    } else {
      state.buildings[id] = { level: Math.max(0, Math.floor(level)) };
    }
  }
  state.troops = state.troops || {};
  for (const key of TROOP_KEYS) {
    state.troops[key] = Math.max(0, Math.floor(Number(state.troops[key]) || 0));
  }
  state.buildQueue = Array.isArray(state.buildQueue) ? state.buildQueue : [];
  state.trainQueue = Array.isArray(state.trainQueue) ? state.trainQueue : [];
  state.researchQueue = Array.isArray(state.researchQueue) ? state.researchQueue : [];
  state.research = { drills: 0, fletching: 0, roads: 0, ...(state.research || {}) };
  state.heroes = Array.isArray(state.heroes) ? state.heroes : [];
  for (const hero of state.heroes) {
    hero.gear = hero.gear || {};
    hero.gear.weapon = hero.gear.weapon || null;
    hero.gear.armor = hero.gear.armor || null;
    hero.gear.trinket = hero.gear.trinket || null;
    hero.level = Math.max(1, Math.floor(Number(hero.level) || 1));
    hero.xp = Math.max(0, Number(hero.xp) || 0);
    hero.defId = hero.defId || hero.id;
  }
  state.inventory = Array.isArray(state.inventory) ? state.inventory : [];
  state.dragon = { ...defaultDragon(), ...(state.dragon || {}) };
  state.marches = Array.isArray(state.marches) ? state.marches : [];
  state.incoming = Array.isArray(state.incoming) ? state.incoming : [];
  state.reports = Array.isArray(state.reports) ? state.reports : [];
  state.nodes = state.nodes && typeof state.nodes === "object" && !Array.isArray(state.nodes) ? state.nodes : {};
  state.arenaWins = state.arenaWins && typeof state.arenaWins === "object" ? state.arenaWins : {};
  const stats = defaultStats();
  const prev = state.stats || {};
  state.stats = {
    ...stats,
    ...prev,
    trained: { ...stats.trained, ...(prev.trained || {}) },
    wins: { ...stats.wins, ...(prev.wins || {}) },
    losses: { ...stats.losses, ...(prev.losses || {}) },
  };
  state.campaign = state.campaign || { done: {} };
  state.campaign.done = state.campaign.done || {};
  state.clan = state.clan || { claimed: {}, giftDay: "" };
  state.clan.claimed = state.clan.claimed || {};
  if (typeof state.clan.giftDay !== "string") state.clan.giftDay = "";
  state.settings = { raids: true, ...(state.settings || {}) };
  state.settings.raids = !!state.settings.raids;
  if (!Number.isFinite(Number(state.nextId))) state.nextId = 1;
  else state.nextId = Math.floor(Number(state.nextId));
  if (!Number.isFinite(Number(state.createdAt))) state.createdAt = state.lastTick;
  if (!Number.isFinite(Number(state.kingdomGrowth))) state.kingdomGrowth = 0;
  if (!Number.isFinite(Number(state.nextRaidAt))) state.nextRaidAt = state.lastTick + 3 * 60 * 60 * 1000;
  if (!Number.isFinite(Number(state.nextGrowthAt))) state.nextGrowthAt = state.lastTick + 10 * 60 * 1000;
  state.seenIntro = !!state.seenIntro;
  if (!state.liveBattle || typeof state.liveBattle !== "object" || !state.liveBattle.setup) {
    state.liveBattle = null;
  } else if (!Array.isArray(state.liveBattle.commands)) {
    state.liveBattle.commands = [];
  }
  return state;
}

export function loadGame(storage) {
  let raw = null;
  try {
    raw = storage.getItem(SAVE_KEY);
  } catch {
    return { state: null, recovered: false, error: "unavailable" };
  }
  if (raw == null || raw === "") return { state: null, recovered: false };
  try {
    const parsed = JSON.parse(raw);
    const migrated = migrate(parsed);
    if (!isValid(migrated)) throw new Error("invalid schema");
    return { state: ensureState(migrated), recovered: false };
  } catch {
    try {
      storage.setItem(BACKUP_KEY, String(raw));
    } catch {
      /* ignore backup failure */
    }
    try {
      storage.removeItem(SAVE_KEY);
    } catch {
      /* ignore */
    }
    return { state: null, recovered: true };
  }
}

export function persist(state, storage) {
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
