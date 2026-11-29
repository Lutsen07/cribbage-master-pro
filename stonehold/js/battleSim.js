/** Deterministic real-time battle. No DOM, no Math.random. */

import { COUNTER, TROOP_KEYS, UNITS } from "./data.js";
import { clamp, mulberry32 } from "./util.js";

export const LIVE_BATTLE_TYPES = new Set(["horde", "crypt", "castle"]);
export const STEP = 1 / 30;
export const BATTLE_LIMIT = 75;
export const PLAYER_HALF = 54;

export const SPELLS = {
  breath: { id: "breath", name: "Drake Breath", cooldown: 18, radius: 16, needsDrake: true },
  mend: { id: "mend", name: "Mend", cooldown: 12, radius: 15 },
  root: { id: "root", name: "Root", cooldown: 14, radius: 15, duration: 5 },
};

const RANGED = new Set(["archer", "catapult", "drake", "elemental"]);

export function splitForBattle(troops) {
  const field = {};
  const reserve = {};
  for (const key of TROOP_KEYS) {
    const count = Math.max(0, Math.floor(Number(troops?.[key]) || 0));
    const hold = count >= 4 ? Math.max(1, Math.floor(count * 0.25)) : 0;
    reserve[key] = hold;
    field[key] = count - hold;
  }
  return { field, reserve };
}

function emptyTroops() {
  const troops = {};
  for (const key of TROOP_KEYS) troops[key] = 0;
  return troops;
}

function squadCountFor(total) {
  if (total <= 0) return 0;
  if (total <= 8) return Math.min(4, Math.max(1, Math.ceil(total / 2)));
  return Math.min(5, Math.ceil(total / 8));
}

function makeRng(seed) {
  const next = mulberry32(seed || 1);
  return next;
}

/**
 * setup: {
 *   seed, attackerTroops, defenderTroops, wallLevel,
 *   playerBonus (atk-like fraction), withDragon, dragonPower
 * }
 */
export function createBattle(setup) {
  const seed = setup.seed >>> 0 || 1;
  const rng = makeRng(seed);
  const split = setup.reserve
    ? { field: { ...emptyTroops(), ...setup.field }, reserve: { ...emptyTroops(), ...setup.reserve } }
    : splitForBattle(setup.attackerTroops || {});
  const squads = [];
  let nextId = 1;
  const addSide = (troops, side) => {
    let placed = 0;
    for (const type of TROOP_KEYS) {
      const total = Math.max(0, Math.floor(troops[type] || 0));
      const groups = squadCountFor(total);
      if (!groups) continue;
      const base = Math.floor(total / groups);
      let extra = total - base * groups;
      for (let i = 0; i < groups; i += 1) {
        const count = base + (extra > 0 ? 1 : 0);
        if (extra > 0) extra -= 1;
        const hp = count * (UNITS[type].hp || 20);
        squads.push({
          id: nextId,
          side,
          type,
          count,
          hp,
          maxHp: hp,
          x: 50,
          y: side === "player" ? 84 : 16,
          laneX: 50,
          slowUntil: 0,
          attackWait: 0.2 + (nextId % 5) * 0.05,
          firedAt: -1,
          aimX: 50,
          aimY: 50,
          alive: true,
          born: 0,
        });
        nextId += 1;
        placed += 1;
      }
    }
    const mine = squads.filter((squad) => squad.side === side);
    const n = mine.length;
    mine.forEach((squad, index) => {
      const spread = n <= 1 ? 50 : 14 + (index / (n - 1)) * 72;
      const lane = clamp(spread + (rng() - 0.5) * 4, 10, 90);
      squad.laneX = lane;
      squad.x = lane;
      squad.y = side === "player"
        ? clamp(82 + (index % 2) * 6, 68, 94)
        : clamp(14 + (index % 2) * 5, 6, 30);
    });
  };
  addSide(split.field, "player");
  addSide(setup.defenderTroops || {}, "enemy");
  const wallLevel = Math.max(0, Math.floor(setup.wallLevel || 0));
  const wallHp = wallLevel > 0 ? wallLevel * 160 : 0;
  return {
    seed,
    time: 0,
    over: false,
    win: false,
    squads,
    nextId,
    reserve: { ...split.reserve },
    initial: {
      player: troopTotals(split.field, split.reserve),
      enemy: troopTotals(setup.defenderTroops || {}, {}),
    },
    wall: wallLevel > 0 ? { level: wallLevel, hp: wallHp, maxHp: wallHp, y: 42 } : null,
    playerBonus: setup.playerBonus || 0,
    withDragon: !!setup.withDragon,
    dragonPower: setup.dragonPower || 0,
    cooldowns: { breath: 0, mend: 0, root: 0 },
    rng,
  };
}

function troopTotals(field, reserve) {
  const totals = emptyTroops();
  for (const key of TROOP_KEYS) totals[key] = (field[key] || 0) + (reserve[key] || 0);
  return totals;
}

function living(battle, side) {
  return battle.squads.filter((squad) => squad.alive && (!side || squad.side === side));
}

function dist(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

function rangeOf(type) {
  if (type === "catapult") return 34;
  if (type === "archer" || type === "drake") return 24;
  if (type === "elemental") return 18;
  return 8;
}

function speedOf(squad, battle) {
  const base = squad.type === "catapult" ? 4.5 : squad.type === "titan" ? 6 : 8;
  return battle.time < squad.slowUntil ? base * 0.22 : base;
}

function pickTarget(battle, squad) {
  const foes = living(battle, squad.side === "player" ? "enemy" : "player");
  let best = null;
  let bestScore = Infinity;
  for (const foe of foes) {
    const advantage = COUNTER[squad.type]?.[foe.type] ?? 1;
    const score = Math.abs((squad.laneX || squad.x) - foe.x) * 1.7
      + Math.abs(squad.y - foe.y) * 0.35
      - advantage * 3
      + foe.id * 0.001;
    if (score < bestScore) {
      bestScore = score;
      best = foe;
    }
  }
  return best;
}

function wallBlocks(battle, squad, nextY) {
  if (!battle.wall || battle.wall.hp <= 0) return false;
  if (squad.side !== "player") return false;
  if (RANGED.has(squad.type) && squad.type !== "catapult") return false;
  return nextY < battle.wall.y + 3;
}

export function stepBattle(battle, dt) {
  if (battle.over) return battle;
  const step = Math.max(0, dt);
  battle.time += step;
  for (const key of Object.keys(battle.cooldowns)) {
    battle.cooldowns[key] = Math.max(0, battle.cooldowns[key] - step);
  }
  const squads = battle.squads.filter((squad) => squad.alive);
  for (const squad of squads) {
    const target = pickTarget(battle, squad);
    const speed = speedOf(squad, battle) * step;
    if (squad.side === "player" && squad.type === "catapult" && battle.wall && battle.wall.hp > 0) {
      const goalY = battle.wall.y + 12;
      squad.y += clamp(goalY - squad.y, -speed, speed);
    } else if (target) {
      const reach = rangeOf(squad.type) * 0.8;
      const gap = dist(squad, target);
      let nextX = squad.x;
      let nextY = squad.y;
      if (gap > reach) {
        nextX = squad.x + clamp(target.x - squad.x, -speed * 0.85, speed * 0.85);
        nextY = squad.y + clamp(target.y - squad.y, -speed, speed);
      }
      if (wallBlocks(battle, squad, nextY)) nextY = battle.wall.y + 4;
      squad.x = clamp(nextX, 4, 96);
      squad.y = clamp(nextY, 4, 96);
    } else if (squad.side === "player") {
      const nextY = squad.y - speed;
      squad.y = wallBlocks(battle, squad, nextY) ? battle.wall.y + 3 : clamp(nextY, 4, 96);
    } else {
      squad.y = clamp(squad.y + speed, 4, 96);
    }
    squad.attackWait -= step;
    if (squad.attackWait > 0) continue;
    if (squad.side === "player" && battle.wall && battle.wall.hp > 0 && !RANGED.has(squad.type) && squad.y <= battle.wall.y + 6) {
      const chip = (UNITS[squad.type].atk || 8) * Math.sqrt(squad.count) * 0.08 * (1 + (battle.playerBonus || 0));
      battle.wall.hp = Math.max(0, battle.wall.hp - chip);
      squad.firedAt = battle.time;
      squad.aimX = squad.x;
      squad.aimY = battle.wall.y;
      squad.attackWait = 0.55;
      continue;
    }
    if (squad.side === "player" && squad.type === "catapult" && battle.wall && battle.wall.hp > 0) {
      const hit = (UNITS.catapult.siege || 18) * Math.sqrt(squad.count) * 1.1 * (1 + battle.playerBonus);
      battle.wall.hp = Math.max(0, battle.wall.hp - hit);
      squad.firedAt = battle.time;
      squad.aimX = squad.x;
      squad.aimY = battle.wall.y;
      squad.attackWait = 0.85;
      continue;
    }
    if (!target || dist(squad, target) > rangeOf(squad.type)) continue;
    strike(battle, squad, target);
    squad.attackWait = squad.type === "catapult" ? 1.05 : 0.7;
  }
  separate(squads);
  finishIfReady(battle);
  return battle;
}

function strike(battle, squad, target) {
  const unit = UNITS[squad.type];
  const counter = COUNTER[squad.type]?.[target.type] ?? 1;
  if (battle.time < (target.vulnerableAt || 0)) return;
  target.vulnerableAt = battle.time + 0.7;
  let damage = (unit.atk || 8) * Math.sqrt(squad.count) * 0.175 * counter;
  if (squad.side === "player") damage *= 1 + (battle.playerBonus || 0);
  const mitigation = (UNITS[target.type].def || 0) / ((UNITS[target.type].def || 0) + 28);
  damage *= 1 - mitigation * 0.45;
  if (battle.wall && battle.wall.hp > 0 && squad.side === "player" && target.side === "enemy" && !RANGED.has(squad.type)) {
    damage *= 0.55;
  }
  squad.firedAt = battle.time;
  squad.aimX = target.x;
  squad.aimY = target.y;
  target.hp -= damage;
  if (squad.type === "catapult" && battle.wall && battle.wall.hp > 0 && squad.side === "player") {
    battle.wall.hp = Math.max(0, battle.wall.hp - damage * 0.35);
  }
  if (target.hp <= 0) {
    target.hp = 0;
    target.alive = false;
    target.count = 0;
  }
}

function separate(squads) {
  const ordered = [...squads].sort((a, b) => a.id - b.id);
  for (let i = 0; i < ordered.length; i += 1) {
    for (let j = i + 1; j < ordered.length; j += 1) {
      const a = ordered[i];
      const b = ordered[j];
      if (a.side !== b.side || !a.alive || !b.alive) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d >= 4.2 || d === 0) continue;
      const push = (4.2 - d) * 0.18;
      const nx = dx / (d || 1);
      const ny = dy / (d || 1);
      a.x = clamp(a.x - nx * push, 4, 96);
      b.x = clamp(b.x + nx * push, 4, 96);
      a.y = clamp(a.y - ny * push, 4, 96);
      b.y = clamp(b.y + ny * push, 4, 96);
    }
  }
}

function reserveLeft(battle) {
  return Object.values(battle.reserve).some((count) => count > 0);
}

function finishIfReady(battle) {
  const players = living(battle, "player").length;
  const enemies = living(battle, "enemy").length;
  const wallUp = !!(battle.wall && battle.wall.hp > 0);
  if (enemies === 0 && !wallUp) {
    battle.over = true;
    battle.win = players > 0 || reserveLeft(battle);
    return;
  }
  if (players === 0 && !reserveLeft(battle)) {
    battle.over = true;
    battle.win = false;
    return;
  }
  if (battle.time >= BATTLE_LIMIT) {
    battle.over = true;
    battle.win = scoreSide(battle, "player") > scoreSide(battle, "enemy");
  }
}

function scoreSide(battle, side) {
  let score = 0;
  for (const squad of living(battle, side)) {
    score += squad.hp * (UNITS[squad.type].power || 1);
  }
  if (side === "enemy" && battle.wall && battle.wall.hp > 0) score += battle.wall.hp * 1.4;
  if (side === "player") {
    for (const key of TROOP_KEYS) score += (battle.reserve[key] || 0) * (UNITS[key].hp || 10);
  }
  return score;
}

export function tryCommand(battle, command) {
  if (!battle || battle.over) return { ok: false, error: "The battle is over." };
  if (command.type === "spell") return castSpell(battle, command);
  if (command.type === "drop") return dropReserve(battle, command);
  return { ok: false, error: "Unknown order." };
}

function castSpell(battle, command) {
  const spell = SPELLS[command.spell];
  if (!spell) return { ok: false, error: "Unknown spell." };
  if (battle.cooldowns[spell.id] > 0) {
    return { ok: false, error: `${spell.name} is not ready.` };
  }
  if (spell.needsDrake && !battle.withDragon) {
    return { ok: false, error: "Your drake is not on the field." };
  }
  const x = clamp(Number(command.x) || 50, 0, 100);
  const y = clamp(Number(command.y) || 50, 0, 100);
  if (spell.id === "breath") {
    const power = 70 * (1 + (battle.dragonPower || 0));
    for (const squad of living(battle, "enemy")) {
      if (dist(squad, { x, y }) <= spell.radius) {
        squad.hp -= power;
        if (squad.hp <= 0) {
          squad.hp = 0;
          squad.alive = false;
          squad.count = 0;
        }
      }
    }
    if (battle.wall && dist({ x, y: battle.wall.y }, { x, y }) <= spell.radius) {
      battle.wall.hp = Math.max(0, battle.wall.hp - power * 0.45);
    }
  } else if (spell.id === "mend") {
    for (const squad of living(battle, "player")) {
      if (dist(squad, { x, y }) <= spell.radius) {
        squad.hp = Math.min(squad.maxHp, squad.hp + squad.maxHp * 0.28 + 24);
      }
    }
  } else if (spell.id === "root") {
    for (const squad of living(battle, "enemy")) {
      if (dist(squad, { x, y }) <= spell.radius) {
        squad.slowUntil = battle.time + spell.duration;
      }
    }
  }
  battle.cooldowns[spell.id] = spell.cooldown;
  return { ok: true };
}

function dropReserve(battle, command) {
  const type = command.unit;
  if (!UNITS[type]) return { ok: false, error: "Unknown troop." };
  const have = battle.reserve[type] || 0;
  if (have <= 0) return { ok: false, error: "No reserves of that troop." };
  const y = Number(command.y);
  const x = Number(command.x);
  if (!(y >= PLAYER_HALF)) return { ok: false, error: "Drop reserves on your half of the field." };
  const count = have;
  battle.reserve[type] = 0;
  const hp = count * UNITS[type].hp;
  battle.squads.push({
    id: battle.nextId,
    side: "player",
    type,
    count,
    hp,
    maxHp: hp,
    x: clamp(x, 6, 94),
    y: clamp(y, PLAYER_HALF + 2, 94),
    laneX: clamp(x, 6, 94),
    slowUntil: 0,
    attackWait: 0.3,
    firedAt: -1,
    aimX: x,
    aimY: y,
    alive: true,
    born: battle.time,
  });
  battle.nextId += 1;
  return { ok: true, count };
}

export function playBattle(setup, commands = [], step = STEP) {
  const battle = createBattle(setup);
  const queue = [...commands].sort((a, b) => a.time - b.time || String(a.spell || a.unit).localeCompare(String(b.spell || b.unit)));
  let index = 0;
  let guard = 0;
  while (!battle.over && battle.time < BATTLE_LIMIT + step && guard < 20000) {
    while (index < queue.length && queue[index].time <= battle.time + 1e-6) {
      tryCommand(battle, queue[index]);
      index += 1;
    }
    stepBattle(battle, step);
    guard += 1;
  }
  return battle;
}

export function battleResult(battle) {
  const playerAlive = emptyTroops();
  const enemyAlive = emptyTroops();
  for (const squad of battle.squads) {
    if (!squad.alive || squad.count <= 0) continue;
    const bag = squad.side === "player" ? playerAlive : enemyAlive;
    bag[squad.type] += squad.count;
  }
  for (const key of TROOP_KEYS) playerAlive[key] += battle.reserve[key] || 0;
  const playerLosses = emptyTroops();
  const enemyLosses = emptyTroops();
  for (const key of TROOP_KEYS) {
    playerLosses[key] = Math.max(0, (battle.initial.player[key] || 0) - playerAlive[key]);
    enemyLosses[key] = Math.max(0, (battle.initial.enemy[key] || 0) - enemyAlive[key]);
  }
  return {
    win: !!battle.win,
    time: battle.time,
    playerSurvivors: playerAlive,
    enemySurvivors: enemyAlive,
    playerLosses,
    enemyLosses,
    wallLevel: battle.wall ? battle.wall.level : 0,
    wallDamage: battle.wall ? Math.round(battle.wall.maxHp - battle.wall.hp) : 0,
    wallHp: battle.wall ? battle.wall.hp : 0,
  };
}

export function digestBattle(battle) {
  return {
    time: Math.round(battle.time * 1000) / 1000,
    over: battle.over,
    win: battle.win,
    wall: battle.wall ? Math.round(battle.wall.hp) : null,
    cooldowns: { ...battle.cooldowns },
    reserve: { ...battle.reserve },
    squads: battle.squads
      .filter((squad) => squad.alive)
      .map((squad) => ({
        id: squad.id,
        side: squad.side,
        type: squad.type,
        count: squad.count,
        hp: Math.round(squad.hp),
        x: Math.round(squad.x * 10) / 10,
        y: Math.round(squad.y * 10) / 10,
      })),
  };
}
