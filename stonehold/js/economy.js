import { BASIC_RESOURCES, BUILDINGS, SECOND_QUEUE_KEEP } from "./data.js";

export function buildingCost(id, currentLevel) {
  const def = BUILDINGS[id];
  const mult = Math.pow(1.52, currentLevel);
  const cost = {};
  for (const [k, v] of Object.entries(def.base)) {
    cost[k] = Math.round(v * mult);
  }
  return cost;
}

export function buildingTimeMs(id, currentLevel) {
  const def = BUILDINGS[id];
  return Math.round(def.baseMs * Math.pow(1.55, currentLevel));
}

export function productionPerSec(buildings) {
  return {
    food: (BUILDINGS.farm.perLevel || 0) * (buildings.farm?.level || 0),
    wood: (BUILDINGS.lumber.perLevel || 0) * (buildings.lumber?.level || 0),
    stone: (BUILDINGS.quarry.perLevel || 0) * (buildings.quarry?.level || 0),
  };
}

export function storageCap(buildings) {
  const w = Math.max(1, buildings.warehouse?.level || 1);
  return 2000 + w * 900;
}

/**
 * Credit food/wood/stone for elapsed seconds. Warehouse caps each one.
 * Gold and materials are not produced here and are not capped.
 */
export function creditResources(resources, buildings, elapsedSec) {
  const rates = productionPerSec(buildings);
  const cap = storageCap(buildings);
  const gained = { food: 0, wood: 0, stone: 0 };
  const next = { ...resources };
  const seconds = Math.max(0, elapsedSec);
  for (const k of BASIC_RESOURCES) {
    const room = Math.max(0, cap - next[k]);
    const add = Math.min(room, rates[k] * seconds);
    gained[k] = add;
    next[k] += add;
  }
  return { resources: next, gained, cap, rates };
}

export function canAfford(resources, cost) {
  for (const [k, v] of Object.entries(cost || {})) {
    if (!v) continue;
    if ((resources[k] || 0) < v) return k;
  }
  return null;
}

export function resourceName(key) {
  const names = {
    food: "food",
    wood: "wood",
    stone: "stone",
    gold: "gold",
    iron: "iron",
    hide: "hide",
    crystal: "crystal",
  };
  return names[key] || key;
}

export function buildingGate(state, id) {
  const def = BUILDINGS[id];
  const level = state.buildings[id]?.level || 0;
  if (level === 0 && def.needKeep && state.buildings.keep.level < def.needKeep) {
    return `Requires Keep level ${def.needKeep}`;
  }
  if (id !== "keep" && level + 1 > state.buildings.keep.level) {
    return `Requires Keep level ${level + 1}`;
  }
  if (level >= def.max) return "Max level";
  return null;
}

export function buildSlots(state) {
  return state.buildings.keep.level >= SECOND_QUEUE_KEEP ? 2 : 1;
}

export function trainTimeMs(unitDef, count, barracksLevel) {
  const speed = Math.max(0.55, 1 - 0.07 * Math.max(0, barracksLevel - 1));
  return Math.round(unitDef.time * count * speed);
}

export function trainCost(unitDef, count) {
  const cost = {};
  for (const [k, v] of Object.entries(unitDef.cost)) {
    if (v) cost[k] = v * count;
  }
  return cost;
}

export function maxTrainable(resources, unitDef, cap = 50) {
  let m = cap;
  for (const [k, v] of Object.entries(unitDef.cost)) {
    if (v > 0) m = Math.min(m, Math.floor((resources[k] || 0) / v));
  }
  return Math.max(0, m);
}
