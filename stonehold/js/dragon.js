import { DRAGON_COOLDOWN_MS, DRAGON_FEED_FOOD, DRAGON_FEED_XP } from "./data.js";

export function defaultDragon() {
  return {
    named: false,
    name: "",
    level: 1,
    xp: 0,
    cooldownUntil: 0,
  };
}

export function dragonUnlocked(state) {
  return (state.buildings?.keep?.level || 0) >= 2;
}

export function xpToAdvanceDragon(level) {
  return 30 + (level - 1) * 25;
}

const NAME_RE = /^[A-Za-z][A-Za-z' -]{1,15}$/;

export function nameDragon(dragon, raw) {
  if (dragon.named) return { ok: false, error: "The drake already has a name." };
  const name = String(raw || "").trim().replace(/\s+/g, " ");
  if (!NAME_RE.test(name)) {
    return { ok: false, error: "Use 2–16 letters." };
  }
  return {
    ok: true,
    dragon: { ...dragon, named: true, name, level: 1, xp: 0, cooldownUntil: 0 },
  };
}

export function addDragonXp(dragon, amount) {
  let xp = dragon.xp + Math.max(0, amount);
  let level = dragon.level;
  const ups = [];
  let guard = 0;
  while (level < 10 && xp >= xpToAdvanceDragon(level) && guard++ < 20) {
    xp -= xpToAdvanceDragon(level);
    level += 1;
    ups.push(level);
  }
  return { dragon: { ...dragon, xp, level }, ups };
}

export function feedDragon(state) {
  const dragon = state.dragon;
  if (!dragon?.named) return { ok: false, error: "Name the drake first." };
  if (dragon.level >= 10) return { ok: false, error: "The drake is fully grown." };
  if ((state.resources.food || 0) < DRAGON_FEED_FOOD) {
    return { ok: false, error: "Not enough food." };
  }
  state.resources.food -= DRAGON_FEED_FOOD;
  const result = addDragonXp(dragon, DRAGON_FEED_XP);
  state.dragon = result.dragon;
  return { ok: true, ups: result.ups };
}

/** Fraction added to attack when the drake fights. */
export function dragonPowerBonus(dragon) {
  if (!dragon?.named) return 0;
  return 0.12 + (dragon.level - 1) * 0.03;
}

export function dragonReady(dragon, now) {
  if (!dragon?.named) return false;
  return (dragon.cooldownUntil || 0) <= now;
}

export function startDragonCooldown(dragon, now, speed = 1) {
  const safe = Math.max(1, speed);
  return {
    ...dragon,
    cooldownUntil: now + DRAGON_COOLDOWN_MS / safe,
  };
}
