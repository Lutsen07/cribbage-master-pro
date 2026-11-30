// Pure lane simulation. No DOM, no canvas, no time source of its own.
// The renderer and the unit tests both drive this with step().

export const SAVE_KEY = 'deadlane.save';
export const STAGE_COUNT = 10;
export const MAX_LEVEL = 8;
export const RUN_SPEED = 5.15;
export const CONTACT_Z = 0.9;
export const CROSS_Z = 0.5;
export const SHOOT_Z = 24;

const COST_BASE = { fire: 40, damage: 50, squad: 60 };

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

function clampInt(n, lo, hi) {
  if (!Number.isFinite(n)) return lo;
  return clamp(Math.floor(n), lo, hi);
}

export function applyGate(count, op, value) {
  const n = Math.floor(Number(count) || 0);
  const v = Number(value);
  let next = n;
  if (op === 'add') next = n + v;
  else if (op === 'sub') next = n - v;
  else if (op === 'mul') next = n * v;
  else if (op === 'div') next = v > 0 ? Math.floor(n / v) : n;
  else throw new Error('unknown gate ' + op);
  if (!Number.isFinite(next)) return 0;
  return Math.max(0, Math.floor(next));
}

export function effects(upgrades) {
  const fire = clampInt(upgrades && upgrades.fire, 0, MAX_LEVEL);
  const damage = clampInt(upgrades && upgrades.damage, 0, MAX_LEVEL);
  const squad = clampInt(upgrades && upgrades.squad, 0, MAX_LEVEL);
  return {
    fireInterval: 0.3 / (1 + fire * 0.22),
    damage: 1 + damage * 0.55,
    startSquad: 5 + squad * 3,
  };
}

/** Coins to raise `track` from `level` to the next one. Null at max. */
export function upgradeCost(track, level) {
  if (!Object.prototype.hasOwnProperty.call(COST_BASE, track)) {
    throw new Error('unknown upgrade ' + track);
  }
  if (level < 0 || level >= MAX_LEVEL) return null;
  return Math.round(COST_BASE[track] * Math.pow(1.72, level));
}

export function bodyHalf(squad) {
  return 0.13 + Math.min(Math.max(squad, 0), 36) * 0.0035;
}

export function aimHalf(squad) {
  return 0.22 + Math.min(Math.max(squad, 0), 40) * 0.012;
}

function overlaps(ax, ah, bx, bh) {
  return Math.abs(ax - bx) < ah + bh - 0.0001;
}

function gateText(op, value) {
  if (op === 'add') return '+' + value;
  if (op === 'sub') return '-' + value;
  if (op === 'mul') return 'x' + value;
  if (op === 'div') return '/' + value;
  return String(value);
}

export function defaultSave() {
  return {
    v: 1,
    coins: 0,
    upgrades: { fire: 0, damage: 0, squad: 0 },
    stages: Array.from({ length: STAGE_COUNT }, (_, i) => ({
      unlocked: i === 0,
      stars: 0,
    })),
  };
}

function cloneSave(save) {
  return {
    v: 1,
    coins: save.coins,
    upgrades: {
      fire: save.upgrades.fire,
      damage: save.upgrades.damage,
      squad: save.upgrades.squad,
    },
    stages: save.stages.map((s) => ({ unlocked: s.unlocked, stars: s.stars })),
  };
}

export function parseSave(raw) {
  const base = defaultSave();
  if (raw == null || raw === '') return base;
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return base;
  }
  if (!data || typeof data !== 'object') return base;
  base.coins = clampInt(data.coins, 0, 1000000);
  const ups = data.upgrades || {};
  base.upgrades.fire = clampInt(ups.fire, 0, MAX_LEVEL);
  base.upgrades.damage = clampInt(ups.damage, 0, MAX_LEVEL);
  base.upgrades.squad = clampInt(ups.squad, 0, MAX_LEVEL);
  if (Array.isArray(data.stages)) {
    for (let i = 0; i < STAGE_COUNT; i++) {
      const s = data.stages[i];
      if (!s || typeof s !== 'object') continue;
      base.stages[i].unlocked = i === 0 ? true : Boolean(s.unlocked);
      base.stages[i].stars = clampInt(s.stars, 0, 3);
    }
  }
  base.stages[0].unlocked = true;
  return base;
}

export function serializeSave(save) {
  return JSON.stringify(cloneSave(save));
}

export function loadSave(storage) {
  return parseSave(storage.getItem(SAVE_KEY));
}

export function writeSave(storage, save) {
  storage.setItem(SAVE_KEY, serializeSave(save));
}

export function starsFor(state) {
  if (!state || state.status !== 'won') return 0;
  const peak = Math.max(1, state.peakSquad || 0);
  const ratio = state.squad / peak;
  if (ratio >= 0.5 && state.squad >= state.startSquad) return 3;
  if (ratio >= 0.22) return 2;
  return 1;
}

export function coinsForRun(state) {
  const kills = state.kills || 0;
  if (state.status === 'won') {
    const squadBonus = Math.min(36, Math.max(0, state.squad || 0));
    return 50 + (state.stageIndex || 0) * 8 + kills * 2 + squadBonus;
  }
  return 5 + kills;
}

export function applyRunRewards(save, stageIndex, state) {
  const next = cloneSave(save);
  const earned = coinsForRun(state);
  const stars = starsFor(state);
  next.coins += earned;
  if (state.status === 'won') {
    const prev = next.stages[stageIndex];
    prev.stars = Math.max(prev.stars, stars);
    if (stageIndex + 1 < STAGE_COUNT) next.stages[stageIndex + 1].unlocked = true;
  }
  return { save: next, earned, stars };
}

export function buyUpgrade(save, track) {
  if (!Object.prototype.hasOwnProperty.call(COST_BASE, track)) {
    throw new Error('unknown upgrade ' + track);
  }
  const level = save.upgrades[track];
  const cost = upgradeCost(track, level);
  if (cost == null) return { ok: false, reason: 'max', save };
  if (save.coins < cost) return { ok: false, reason: 'coins', save };
  const next = cloneSave(save);
  next.coins -= cost;
  next.upgrades[track] = level + 1;
  return { ok: true, cost, save: next };
}

export function createRun(stage, upgrades) {
  const ups = {
    fire: clampInt(upgrades && upgrades.fire, 0, MAX_LEVEL),
    damage: clampInt(upgrades && upgrades.damage, 0, MAX_LEVEL),
    squad: clampInt(upgrades && upgrades.squad, 0, MAX_LEVEL),
  };
  const fx = effects(ups);
  const entities = (stage.entities || []).map((e, i) => ({
    id: i + 1,
    kind: e.kind,
    z: e.z,
    x: e.x,
    w: e.w,
    op: e.op || null,
    value: e.value || 0,
    hp: e.hp == null ? null : e.hp,
    maxHp: e.hp == null ? null : e.hp,
    speed: e.speed || 0,
    alive: true,
    hurtCd: null,
  }));
  if (!entities.some((e) => e.kind === 'boss')) {
    throw new Error('stage ' + stage.id + ' is missing a boss');
  }
  const boss = entities.find((e) => e.kind === 'boss');
  return {
    stageId: stage.id,
    stageIndex: stage.id - 1,
    stageName: stage.name,
    bossName: stage.bossName,
    squad: fx.startSquad,
    startSquad: fx.startSquad,
    peakSquad: fx.startSquad,
    squadX: 0,
    inputX: 0,
    travel: 0,
    scrollDt: 0,
    blocked: false,
    fireCooldown: 0,
    status: 'running',
    kills: 0,
    barricadesBroken: 0,
    time: 0,
    goalZ: boss.z,
    upgrades: ups,
    entities,
    settled: false,
  };
}

function pickTargets(run, limit) {
  const aim = aimHalf(run.squad);
  const pool = [];
  for (let i = 0; i < run.entities.length; i++) {
    const e = run.entities[i];
    if (!e.alive || e.hp == null || e.hp <= 0) continue;
    if (e.z < 0.45 || e.z > SHOOT_Z) continue;
    if (!overlaps(run.squadX, aim, e.x, e.w / 2)) continue;
    pool.push(e);
  }
  pool.sort((a, b) => a.z - b.z);
  if (pool.length > limit) pool.length = limit;
  return pool;
}

function lose(run, events) {
  run.squad = 0;
  run.status = 'lost';
  events.push({ type: 'lose' });
  return events;
}

function stepOnce(run, dt) {
  const events = [];
  if (run.status !== 'running' || dt <= 0) return events;
  run.time += dt;

  const steer = clamp(run.inputX, -1, 1);
  const lerp = 1 - Math.exp(-12 * dt);
  run.squadX += (steer - run.squadX) * lerp;
  run.squadX = clamp(run.squadX, -1, 1);

  const body = bodyHalf(run.squad);
  let scroll = RUN_SPEED * dt;
  let blocker = null;
  for (let i = 0; i < run.entities.length; i++) {
    const e = run.entities[i];
    if (!e.alive || e.kind !== 'barricade' || !(e.hp > 0)) continue;
    if (!overlaps(run.squadX, body, e.x, e.w / 2)) continue;
    if (e.z - scroll < CONTACT_Z) {
      const allow = Math.max(0, e.z - CONTACT_Z);
      if (allow <= scroll) {
        scroll = allow;
        blocker = e;
      }
    }
  }
  run.blocked = blocker != null;
  run.scrollDt = scroll;
  run.travel += scroll;
  const full = RUN_SPEED * dt;

  for (let i = 0; i < run.entities.length; i++) {
    const e = run.entities[i];
    if (!e.alive) continue;
    const inFront = blocker && e.z < blocker.z - 0.08;
    let move = inFront ? full : scroll;
    let extra = 0;
    if (!blocker || inFront) {
      if (e.kind === 'zombie' || e.kind === 'brute' || e.kind === 'boulder') {
        extra = (e.speed || 0) * dt;
      } else if (e.kind === 'boss' && e.z < 30) {
        extra = (e.speed || 0) * dt;
      }
    }
    e.z -= move + extra;
    if (e === blocker && e.z < CONTACT_Z) e.z = CONTACT_Z;
    if ((e.kind === 'boss' || e.kind === 'brute') && e.hp > 0 && e.z < 0.7) {
      if (overlaps(run.squadX, body + 0.04, e.x, e.w / 2)) e.z = 0.7;
    }
  }

  const fx = effects(run.upgrades);
  run.fireCooldown -= dt;
  let shots = 0;
  const pelletCap = Math.min(5, 1 + Math.floor(Math.min(run.squad, 48) / 10));
  while (run.fireCooldown <= 0 && shots < 8 && run.squad > 0 && run.status === 'running') {
    run.fireCooldown += fx.fireInterval;
    shots += 1;
    const volley = fx.damage * Math.min(run.squad, 40);
    const targets = pickTargets(run, pelletCap);
    if (targets.length === 0) {
      events.push({
        type: 'shot',
        x: run.squadX,
        z: 0.55,
        tx: run.squadX,
        tz: 14,
        id: 0,
        dmg: 0,
      });
    }
    for (let t = 0; t < targets.length; t++) {
      const target = targets[t];
      target.hp -= volley;
      events.push({
        type: 'shot',
        x: run.squadX,
        z: 0.55,
        tx: target.x,
        tz: Math.max(0.4, target.z),
        id: target.id,
        dmg: volley,
      });
      if (target.hp <= 0) {
        target.hp = 0;
        target.alive = false;
        if (target.kind === 'barricade') {
          run.barricadesBroken += 1;
          events.push({ type: 'break', x: target.x, z: Math.max(0.4, target.z), id: target.id });
        } else if (target.kind === 'boss') {
          events.push({ type: 'bossdown', x: target.x, z: target.z, id: target.id });
        } else {
          run.kills += 1;
          events.push({
            type: 'splat',
            x: target.x,
            z: Math.max(0.3, target.z),
            kind: target.kind,
            id: target.id,
          });
        }
      }
    }
  }

  for (let i = 0; i < run.entities.length; i++) {
    const e = run.entities[i];
    if (!e.alive) continue;
    if (e.z > CONTACT_Z) continue;
    // Gates and spikes only count while they cross the squad. Once they
    // slip behind CROSS_Z they are gone, so a late swerve cannot take them.
    const crossing = e.kind === 'gate' || e.kind === 'spike';
    if (crossing && e.z < CROSS_Z) {
      e.alive = false;
      continue;
    }
    const hit = e.kind === 'boss' || overlaps(run.squadX, body, e.x, e.w / 2);
    if (!hit) {
      if (!crossing && e.z < -1.4) e.alive = false;
      continue;
    }
    if (e.kind === 'gate') {
      const before = run.squad;
      run.squad = applyGate(run.squad, e.op, e.value);
      if (run.squad > run.peakSquad) run.peakSquad = run.squad;
      e.alive = false;
      events.push({
        type: 'gate',
        op: e.op,
        value: e.value,
        text: gateText(e.op, e.value),
        before,
        after: run.squad,
        x: e.x,
        z: 0.8,
      });
      if (run.squad <= 0) return lose(run, events);
      continue;
    }
    if (e.kind === 'spike') {
      const loss = Math.max(2, Math.ceil(run.squad * 0.35));
      const dealt = Math.min(run.squad, loss);
      run.squad -= dealt;
      e.alive = false;
      events.push({ type: 'hurt', amount: dealt, x: e.x, z: 0.55, kind: 'spike' });
      events.push({ type: 'splat', x: e.x, z: 0.5, kind: 'spike' });
      if (run.squad <= 0) return lose(run, events);
      continue;
    }
    if (e.kind === 'boulder') {
      if (e.hp != null && e.hp <= 0) continue;
      const dealt = Math.min(run.squad, 4);
      run.squad -= dealt;
      e.alive = false;
      e.hp = 0;
      events.push({ type: 'hurt', amount: dealt, x: e.x, z: 0.55, kind: 'boulder' });
      events.push({ type: 'splat', x: e.x, z: 0.55, kind: 'boulder' });
      if (run.squad <= 0) return lose(run, events);
      continue;
    }
    if (e.kind === 'zombie') {
      const dealt = Math.min(run.squad, 1);
      run.squad -= dealt;
      e.alive = false;
      run.kills += 1;
      events.push({ type: 'hurt', amount: dealt, x: e.x, z: 0.5, kind: 'zombie' });
      events.push({ type: 'splat', x: e.x, z: 0.45, kind: 'zombie' });
      if (run.squad <= 0) return lose(run, events);
      continue;
    }
    if (e.kind === 'barricade') {
      if (!(e.hp > 0)) continue;
      if (e.hurtCd == null) e.hurtCd = 0.34;
      e.hurtCd -= dt;
      if (e.hurtCd <= 0) {
        e.hurtCd += 0.5;
        const dealt = Math.min(run.squad, 1);
        run.squad -= dealt;
        events.push({ type: 'hurt', amount: dealt, x: run.squadX, z: 0.6, kind: 'barricade' });
        if (run.squad <= 0) return lose(run, events);
      }
      continue;
    }
    if (e.kind === 'brute' || e.kind === 'boss') {
      if (!(e.hp > 0)) continue;
      if (e.hurtCd == null) e.hurtCd = 0.12;
      e.hurtCd -= dt;
      const crush = e.kind === 'boss' ? 2 : 3;
      const gap = e.kind === 'boss' ? 0.26 : 0.32;
      if (e.hurtCd <= 0) {
        e.hurtCd += gap;
        const dealt = Math.min(run.squad, crush);
        run.squad -= dealt;
        events.push({ type: 'hurt', amount: dealt, x: e.x, z: e.z, kind: e.kind });
        if (run.squad <= 0) return lose(run, events);
      }
    }
  }

  for (let i = 0; i < run.entities.length; i++) {
    const e = run.entities[i];
    if (e.alive && e.z < -1.6 && e.kind !== 'boss') e.alive = false;
  }

  if (run.squad > run.peakSquad) run.peakSquad = run.squad;

  let bosses = 0;
  let bossesDown = 0;
  for (let i = 0; i < run.entities.length; i++) {
    const e = run.entities[i];
    if (e.kind !== 'boss') continue;
    bosses += 1;
    if (e.hp <= 0) bossesDown += 1;
  }
  if (bosses > 0 && bossesDown === bosses) {
    run.status = 'won';
    events.push({ type: 'win' });
  }
  return events;
}

export function step(run, dt) {
  if (run.status !== 'running') return [];
  if (!(dt > 0)) return [];
  const slice = 0.05;
  if (dt <= slice + 1e-8) return stepOnce(run, dt);
  const events = [];
  let left = Math.min(dt, slice * 40);
  let guard = 0;
  while (left > 1e-6 && guard++ < 40 && run.status === 'running') {
    const d = Math.min(slice, left);
    const ev = stepOnce(run, d);
    for (let i = 0; i < ev.length; i++) events.push(ev[i]);
    left -= d;
  }
  return events;
}
