import { HOME, NODE_DEFS, TROOP_KEYS } from "./data.js";
import { sumTroops } from "./util.js";

export function nodeById(id) {
  return NODE_DEFS.find((n) => n.id === id) || null;
}

export function ensureNode(state, id) {
  if (!state.nodes[id]) {
    state.nodes[id] = { kills: 0, defeated: false, respawnAt: 0, extra: {} };
  }
  if (!state.nodes[id].extra) state.nodes[id].extra = {};
  return state.nodes[id];
}

export function scaledTroops(def, runtime) {
  const out = {};
  if (!def?.troops) return out;
  const kills = runtime?.kills || 0;
  const scale = 1 + kills * 0.35;
  for (const [k, v] of Object.entries(def.troops)) {
    out[k] = Math.max(1, Math.round(v * scale));
  }
  for (const [k, v] of Object.entries(runtime?.extra || {})) {
    if (v) out[k] = (out[k] || 0) + Math.floor(v);
  }
  return out;
}

export function scaledReward(def, runtime) {
  const kills = runtime?.kills || 0;
  const scale = 1 + kills * 0.25;
  const out = {};
  for (const [k, v] of Object.entries(def?.reward || {})) {
    out[k] = Math.max(1, Math.round(v * scale));
  }
  return out;
}

export function marchMs(node, research) {
  const dist = Math.hypot(node.x - HOME.x, node.y - HOME.y);
  let ms = Math.max(7000, Math.round(dist * 26));
  if (research?.roads) ms = Math.round(ms * 0.9);
  return ms;
}

export function blankTroops() {
  const troops = {};
  for (const key of TROOP_KEYS) troops[key] = 0;
  return troops;
}

export function cloneTroops(troops) {
  const out = blankTroops();
  for (const key of TROOP_KEYS) {
    out[key] = Math.max(0, Math.floor(Number(troops?.[key]) || 0));
  }
  return out;
}

export function addTroops(target, extra) {
  for (const key of TROOP_KEYS) {
    const n = Math.floor(Number(extra?.[key]) || 0);
    if (n) target[key] = (target[key] || 0) + n;
  }
  return target;
}

export function troopsLabel(troops) {
  const parts = [];
  for (const key of TROOP_KEYS) {
    const n = Math.floor(troops?.[key] || 0);
    if (n > 0) parts.push(`${n} ${n === 1 ? key : key}`);
  }
  return parts;
}

export function heroAway(state, heroId) {
  if (!heroId) return false;
  return state.marches.some((m) => m.heroId === heroId);
}

export function dragonAway(state) {
  return state.marches.some((m) => m.withDragon);
}

export function extraSum(extra) {
  return sumTroops(extra);
}
