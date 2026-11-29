import {
  ARENAS,
  BUILDINGS,
  DAILY_GIFT,
  FIRST_RAID_MS,
  GROWTH_MS,
  KINGDOMS,
  MAX_MARCHES,
  NODE_DEFS,
  RAID_EVERY_MS,
  TYPE_LABEL,
  RECIPES,
  REPORT_CAP,
  RESOURCE_KEYS,
  SECOND_QUEUE_KEEP,
  STUDIES,
  TRAIN_BATCH_MAX,
  UNITS,
} from "./data.js";
import { addBonus, battleNarrative, emptyBonus, resolveBattle, sidePower } from "./battle.js";
import { battleResult, LIVE_BATTLE_TYPES, playBattle } from "./battleSim.js";
import { applyCampaign, clanGoalById, clanProgress } from "./campaign.js";
import { craftItem, equipItem, unequipItem } from "./crafting.js";
import {
  dragonPowerBonus,
  dragonReady,
  feedDragon,
  nameDragon,
  startDragonCooldown,
} from "./dragon.js";
import {
  buildSlots,
  buildingCost,
  buildingGate,
  buildingTimeMs,
  canAfford,
  creditResources,
  trainCost,
  trainTimeMs,
} from "./economy.js";
import { addHeroXp, heroBonuses, sparHero, summonHero } from "./heroes.js";
import { ensureState, loadGame, persist, SAVE_KEY, SCHEMA_VERSION } from "./save.js";
import { dayKey, sumTroops } from "./util.js";
import {
  addTroops,
  blankTroops,
  cloneTroops,
  dragonAway,
  ensureNode,
  heroAway,
  marchMs,
  nodeById,
  scaledReward,
  scaledTroops,
} from "./world.js";

export { persist, SCHEMA_VERSION, SECOND_QUEUE_KEEP, buildSlots };

export function createGame(now, speed = 1) {
  const safe = Math.max(1, Number(speed) || 1);
  const buildings = {};
  for (const [id, def] of Object.entries(BUILDINGS)) {
    buildings[id] = { level: def.start };
  }
  return ensureState({
    version: SCHEMA_VERSION,
    createdAt: now,
    lastTick: now,
    nextId: 1,
    seenIntro: false,
    resources: {
      food: 500,
      wood: 520,
      stone: 420,
      gold: 40,
      iron: 0,
      hide: 0,
      crystal: 0,
    },
    buildings,
    buildQueue: [],
    troops: blankTroops(),
    trainQueue: [],
    researchQueue: [],
    research: { drills: 0, fletching: 0, roads: 0 },
    heroes: [],
    inventory: [],
    dragon: { named: false, name: "", level: 1, xp: 0, cooldownUntil: 0 },
    marches: [],
    incoming: [],
    reports: [],
    nodes: {},
    arenaWins: {},
    campaign: { done: {} },
    clan: { claimed: {}, giftDay: "" },
    settings: { raids: true },
    nextRaidAt: now + FIRST_RAID_MS / safe,
    nextGrowthAt: now + GROWTH_MS / safe,
    kingdomGrowth: 0,
    stats: {},
  });
}

export function bootState(storage, now, speed = 1) {
  const loaded = loadGame(storage);
  if (!loaded.state) {
    return {
      state: createGame(now, speed),
      fresh: true,
      recovered: !!loaded.recovered,
      summary: null,
      events: [],
    };
  }
  const { events, summary } = tick(loaded.state, now, speed);
  return {
    state: loaded.state,
    fresh: false,
    recovered: false,
    summary,
    events,
  };
}

export function beginGame(state) {
  state.seenIntro = true;
  return { ok: true };
}

function pay(state, cost) {
  const lack = canAfford(state.resources, cost);
  if (lack) return lack;
  for (const [key, amount] of Object.entries(cost || {})) {
    if (amount) state.resources[key] -= amount;
  }
  return null;
}

function refund(state, cost, ratio) {
  for (const [key, amount] of Object.entries(cost || {})) {
    state.resources[key] = (state.resources[key] || 0) + Math.floor((amount || 0) * ratio);
  }
}

export function tryUpgrade(state, id, now, speed = 1) {
  const def = BUILDINGS[id];
  if (!def || !state.buildings[id]) return { ok: false, error: "Unknown building." };
  const gate = buildingGate(state, id);
  if (gate) return { ok: false, error: gate };
  if (state.buildQueue.some((job) => job.building === id)) {
    return { ok: false, error: "Already upgrading." };
  }
  if (state.buildQueue.length >= buildSlots(state)) {
    return { ok: false, error: "The build queue is full." };
  }
  const level = state.buildings[id].level;
  const cost = buildingCost(id, level);
  const lack = pay(state, cost);
  if (lack) return { ok: false, error: `Not enough ${lack}.` };
  const timeMs = buildingTimeMs(id, level);
  state.buildQueue.push({
    id: state.nextId++,
    building: id,
    targetLevel: level + 1,
    startedAt: now,
    finishesAt: now + timeMs / Math.max(1, speed),
    cost,
  });
  return { ok: true };
}

export function cancelUpgrade(state, queueId) {
  const index = state.buildQueue.findIndex((job) => job.id === queueId);
  if (index < 0) return { ok: false, error: "That job is already finished." };
  const job = state.buildQueue[index];
  refund(state, job.cost, 0.7);
  state.buildQueue.splice(index, 1);
  return { ok: true };
}

export function tryTrain(state, unitId, count, now, speed = 1) {
  const unit = UNITS[unitId];
  if (!unit) return { ok: false, error: "Unknown unit." };
  if (!unit.unlock(state)) return { ok: false, error: unit.unlockText + "." };
  const n = Math.floor(Number(count));
  if (!Number.isFinite(n) || n <= 0) return { ok: false, error: "Choose how many." };
  if (n > TRAIN_BATCH_MAX) return { ok: false, error: `Train up to ${TRAIN_BATCH_MAX} at a time.` };
  if (state.trainQueue.length) return { ok: false, error: "The drill yard is busy." };
  const cost = trainCost(unit, n);
  const lack = pay(state, cost);
  if (lack) return { ok: false, error: `Not enough ${lack}.` };
  const timeMs = trainTimeMs(unit, n, state.buildings.barracks.level);
  state.trainQueue.push({
    id: state.nextId++,
    unit: unitId,
    count: n,
    startedAt: now,
    finishesAt: now + timeMs / Math.max(1, speed),
    cost,
  });
  return { ok: true };
}

export function cancelTrain(state, queueId) {
  const index = state.trainQueue.findIndex((job) => job.id === queueId);
  if (index < 0) return { ok: false, error: "That drill is already finished." };
  const job = state.trainQueue[index];
  refund(state, job.cost, 0.7);
  state.trainQueue.splice(index, 1);
  return { ok: true };
}

export function tryResearch(state, key, now, speed = 1) {
  const study = STUDIES[key];
  if (!study) return { ok: false, error: "Unknown study." };
  if (state.research[key]) return { ok: false, error: "Already studied." };
  if ((state.buildings.archive?.level || 0) < study.needArchive) {
    return { ok: false, error: `Requires Archive level ${study.needArchive}.` };
  }
  if (state.researchQueue.length) return { ok: false, error: "A study is already underway." };
  const lack = pay(state, study.cost);
  if (lack) return { ok: false, error: `Not enough ${lack}.` };
  state.researchQueue.push({
    id: state.nextId++,
    key,
    startedAt: now,
    finishesAt: now + study.timeMs / Math.max(1, speed),
    cost: study.cost,
  });
  return { ok: true };
}

export function trySummon(state, defId) {
  return summonHero(state, defId);
}

export function trySpar(state, heroId) {
  return sparHero(state, heroId);
}

export function tryCraft(state, recipeId) {
  return craftItem(state, recipeId);
}

export function tryEquip(state, heroId, uid) {
  return equipItem(state, heroId, uid);
}

export function tryUnequip(state, heroId, slot) {
  return unequipItem(state, heroId, slot);
}

export function tryNameDragon(state, rawName) {
  if ((state.buildings.keep?.level || 0) < 2) {
    return { ok: false, error: "Raise the Keep to level 2 to reach the egg." };
  }
  const result = nameDragon(state.dragon, rawName);
  if (!result.ok) return result;
  state.dragon = result.dragon;
  return { ok: true, name: state.dragon.name };
}

export function tryFeedDragon(state) {
  if ((state.buildings.keep?.level || 0) < 2) {
    return { ok: false, error: "The egg is still buried under the keep." };
  }
  return feedDragon(state);
}

export function tryMarch(state, order, now, speed = 1) {
  const def = nodeById(order?.targetId);
  if (!def) return { ok: false, error: "Unknown place." };
  if (def.type === "arena") return { ok: false, error: "Choose a fighter inside the arena." };
  const runtime = ensureNode(state, def.id);
  if (runtime.defeated && runtime.respawnAt > now) {
    return { ok: false, error: "They have scattered. Wait for them to return." };
  }
  const troops = cloneTroops(order?.troops);
  const total = sumTroops(troops);
  const min = def.type === "mine" ? def.minTroops || 5 : 1;
  if (total < min) {
    return {
      ok: false,
      error: def.type === "mine" ? `Send at least ${min} troops to hold the mine.` : "Send at least one troop.",
    };
  }
  for (const [key, count] of Object.entries(troops)) {
    if (count > (state.troops[key] || 0)) {
      return { ok: false, error: `Not enough ${UNITS[key].plural.toLowerCase()} at home.` };
    }
  }
  if (state.marches.length >= MAX_MARCHES) {
    return { ok: false, error: "Three marches are already out." };
  }
  let heroId = order?.heroId || null;
  if (heroId) {
    if (!state.heroes.some((hero) => hero.id === heroId)) {
      return { ok: false, error: "No such captain." };
    }
    if (heroAway(state, heroId)) return { ok: false, error: "That captain is already out." };
  }
  const withDragon = !!order?.withDragon;
  if (withDragon) {
    if (!state.dragon.named) return { ok: false, error: "Name your drake first." };
    if (!dragonReady(state.dragon, now)) return { ok: false, error: "Your drake is resting." };
    if (dragonAway(state)) return { ok: false, error: "Your drake is already out." };
  }
  for (const [key, count] of Object.entries(troops)) {
    if (count) state.troops[key] -= count;
  }
  const travel = marchMs(def, state.research) / Math.max(1, speed);
  const march = {
    id: state.nextId++,
    kind: def.type === "mine" ? "gather" : "attack",
    targetId: def.id,
    troops,
    sent: cloneTroops(troops),
    heroId,
    withDragon,
    phase: "outbound",
    departAt: now,
    arriveAt: now + travel,
    gatherUntil: 0,
    returnAt: 0,
    carry: null,
  };
  state.marches.push(march);
  return { ok: true, marchId: march.id };
}

export function tryArena(state, opponentId, order, now, speed = 1) {
  const foe = ARENAS.find((entry) => entry.id === opponentId);
  if (!foe) return { ok: false, error: "Unknown fighter." };
  const troops = cloneTroops(order?.troops);
  if (sumTroops(troops) < 1) return { ok: false, error: "Send at least one troop." };
  for (const [key, count] of Object.entries(troops)) {
    if (count > (state.troops[key] || 0)) {
      return { ok: false, error: `Not enough ${UNITS[key].plural.toLowerCase()} at home.` };
    }
  }
  let heroId = order?.heroId || null;
  if (heroId) {
    if (!state.heroes.some((hero) => hero.id === heroId)) return { ok: false, error: "No such captain." };
    if (heroAway(state, heroId)) return { ok: false, error: "That captain is already out." };
  }
  const withDragon = !!order?.withDragon;
  if (withDragon) {
    if (!state.dragon.named || !dragonReady(state.dragon, now) || dragonAway(state)) {
      return { ok: false, error: "Your drake cannot enter the arena right now." };
    }
  }
  for (const [key, count] of Object.entries(troops)) {
    if (count) state.troops[key] -= count;
  }
  const bonus = collectBonus(state, heroId, withDragon, now);
  const result = resolveBattle({
    attackerTroops: troops,
    defenderTroops: foe.troops,
    attackerBonus: bonus,
    defenderBonus: emptyBonus(),
    wallLevel: 0,
    seed: (state.nextId * 17 + foe.tier * 13) >>> 0,
  });
  addTroops(state.troops, result.attackerSurvivors);
  let loot = {};
  if (result.win) {
    loot = { ...foe.reward };
    for (const [key, amount] of Object.entries(loot)) {
      state.resources[key] = (state.resources[key] || 0) + amount;
    }
    state.arenaWins[foe.id] = (state.arenaWins[foe.id] || 0) + 1;
    state.stats.wins.arena += 1;
  } else {
    state.stats.losses.arena += 1;
  }
  let heroXp = 0;
  if (heroId) {
    const hero = state.heroes.find((entry) => entry.id === heroId);
    heroXp = (foe.xp || 12) + (result.win ? 8 : 0);
    const grown = addHeroXp(hero, heroXp);
    Object.assign(hero, grown.hero);
  }
  if (withDragon) {
    state.dragon = startDragonCooldown(state.dragon, now, speed);
    if (result.win) state.stats.dragonWins += 1;
  }
  const report = pushReport(state, {
    at: now,
    kind: "arena",
    win: result.win,
    targetId: foe.id,
    targetName: foe.name,
    biome: "desert",
    typeLabel: "Dust Arena",
    narrative: result.narrative,
    youTroops: troops,
    youLosses: result.attackerLosses,
    youSurvivors: result.attackerSurvivors,
    foeTroops: { ...foe.troops },
    foeLosses: result.defenderLosses,
    foeSurvivors: result.defenderSurvivors,
    wallLevel: 0,
    wallDamage: 0,
    loot,
    stolen: {},
    heroId,
    heroXp,
    withDragon,
  });
  return { ok: true, reportId: report.id, win: result.win };
}

export function claimClanGoal(state, goalId) {
  const goal = clanGoalById(goalId);
  if (!goal) return { ok: false, error: "Unknown clan goal." };
  if (state.clan.claimed[goalId]) return { ok: false, error: "Already claimed." };
  if (clanProgress(state, goal) < goal.goal) return { ok: false, error: "Not complete yet." };
  state.clan.claimed[goalId] = true;
  for (const [key, amount] of Object.entries(goal.reward)) {
    state.resources[key] = (state.resources[key] || 0) + amount;
  }
  state.stats.clanClaims += 1;
  return { ok: true, reward: goal.reward };
}

export function claimDailyGift(state, now) {
  const key = dayKey(now);
  if (state.clan.giftDay === key) {
    return { ok: false, error: "The clan gift was already claimed today." };
  }
  state.clan.giftDay = key;
  for (const [res, amount] of Object.entries(DAILY_GIFT)) {
    state.resources[res] = (state.resources[res] || 0) + amount;
  }
  state.stats.clanClaims += 1;
  return { ok: true, reward: { ...DAILY_GIFT } };
}

export function setRaids(state, on, now, speed = 1) {
  state.settings.raids = !!on;
  if (!state.settings.raids) {
    state.incoming = [];
  } else if (!state.nextRaidAt || state.nextRaidAt < now) {
    state.nextRaidAt = now + (10 * 60 * 1000) / Math.max(1, speed);
  }
  return { ok: true };
}

export function collectBonus(state, heroId, withDragon, now) {
  const bonus = emptyBonus();
  if (state.research?.drills) bonus.unit.guardsman = (bonus.unit.guardsman || 0) + 0.08;
  if (state.research?.fletching) bonus.unit.archer = (bonus.unit.archer || 0) + 0.08;
  if (heroId) {
    const hero = state.heroes.find((entry) => entry.id === heroId);
    if (hero) addBonus(bonus, heroBonuses(hero, RECIPES));
  }
  if (withDragon && state.dragon?.named && dragonReady(state.dragon, now)) {
    const scale = 1 + (bonus.drakePower || 0);
    const power = dragonPowerBonus(state.dragon) * scale;
    bonus.atk += power;
    bonus.def += power * 0.35;
  }
  return bonus;
}

export function estimateMatch(state, troops, heroId, withDragon, nodeId, now) {
  const def = nodeById(nodeId);
  if (!def) return null;
  const enemy = def.troops ? scaledTroops(def, state.nodes?.[nodeId]) : {};
  const bonus = collectBonus(state, heroId, withDragon, now);
  const wall = def.wall || 0;
  const attack = sidePower(troops, enemy, bonus, { attackingWall: wall });
  const defense = sidePower(enemy, troops, emptyBonus(), { wallLevel: wall });
  let outlook = "A close fight.";
  if (attack > defense * 1.15) outlook = "You look stronger.";
  else if (defense > attack * 1.15) outlook = "They look stronger.";
  if (def.type === "mine") outlook = "No fight. Troops hold the seam and bring gold home.";
  return {
    attack: Math.round(attack),
    defense: Math.round(defense),
    outlook,
    enemy,
    wall,
  };
}

function pushReport(state, report) {
  const full = { id: state.nextId++, ...report };
  state.reports.unshift(full);
  if (state.reports.length > REPORT_CAP) state.reports.length = REPORT_CAP;
  return full;
}

function freshSummary() {
  return {
    awayMs: 0,
    show: false,
    gained: {},
    builds: [],
    trained: [],
    battles: [],
    mines: [],
    raids: [],
    studies: [],
    goals: [],
  };
}

function nextEventAt(state) {
  let when = Infinity;
  for (const job of state.buildQueue) when = Math.min(when, job.finishesAt);
  for (const job of state.trainQueue) when = Math.min(when, job.finishesAt);
  for (const job of state.researchQueue) when = Math.min(when, job.finishesAt);
  for (const march of state.marches) {
    if (march.phase === "outbound") when = Math.min(when, march.arriveAt);
    else if (march.phase === "gathering") when = Math.min(when, march.gatherUntil);
    else if (march.phase === "returning") when = Math.min(when, march.returnAt);
  }
  for (const raid of state.incoming) when = Math.min(when, raid.arriveAt);
  for (const runtime of Object.values(state.nodes)) {
    if (runtime?.defeated && runtime.respawnAt) when = Math.min(when, runtime.respawnAt);
  }
  if (state.settings.raids && state.nextRaidAt) when = Math.min(when, state.nextRaidAt);
  if (state.nextGrowthAt) when = Math.min(when, state.nextGrowthAt);
  return when;
}

export function tick(state, now, speed = 1, options = {}) {
  const watch = options.watch === true;
  const safe = Math.max(0.01, Number(speed) || 1);
  const summary = freshSummary();
  const events = [];
  const started = state.lastTick;
  const before = {};
  for (const key of RESOURCE_KEYS) before[key] = state.resources[key] || 0;

  if (!watch && state.liveBattle) {
    resolvePendingLive(state, now, safe, summary, events);
  }

  if (!(now > started)) {
    state.lastTick = now;
    return { events, summary };
  }

  let guard = 0;
  while (state.lastTick < now && guard++ < 800) {
    const due = nextEventAt(state);
    if (due > now) {
      produce(state, now - state.lastTick, safe);
      state.lastTick = now;
      break;
    }
    if (due > state.lastTick) {
      produce(state, due - state.lastTick, safe);
      state.lastTick = due;
    }
    const changed = applyDue(state, state.lastTick, safe, summary, events, watch);
    if (!changed) state.lastTick = Math.min(now, state.lastTick + 1);
  }

  if (state.lastTick < now) {
    produce(state, now - state.lastTick, safe);
    state.lastTick = now;
    if (state.settings.raids) state.nextRaidAt = Math.max(state.nextRaidAt || 0, now + RAID_EVERY_MS / safe);
    state.nextGrowthAt = Math.max(state.nextGrowthAt || 0, now + GROWTH_MS / safe);
  }

  const goals = applyCampaign(state);
  for (const goal of goals) {
    summary.goals.push(goal.title);
    events.push({ type: "goal", id: goal.id, title: goal.title, reward: goal.reward });
  }

  for (const key of RESOURCE_KEYS) {
    summary.gained[key] = (state.resources[key] || 0) - (before[key] || 0);
  }
  summary.awayMs = Math.max(0, now - started);
  const interesting =
    summary.builds.length ||
    summary.trained.length ||
    summary.battles.length ||
    summary.mines.length ||
    summary.raids.length ||
    summary.studies.length ||
    summary.goals.length ||
    RESOURCE_KEYS.some((key) => Math.abs(summary.gained[key] || 0) >= 1);
  summary.show = summary.awayMs >= 20_000 && interesting;
  return { events, summary };
}

function produce(state, realMs, speed) {
  if (realMs <= 0) return;
  const credited = creditResources(state.resources, state.buildings, (realMs * speed) / 1000);
  state.resources.food = credited.resources.food;
  state.resources.wood = credited.resources.wood;
  state.resources.stone = credited.resources.stone;
}

function applyDue(state, now, speed, summary, events, watch) {
  let changed = 0;
  changed += completeBuilds(state, now, summary, events);
  changed += completeResearch(state, now, summary, events);
  changed += completeTraining(state, now, summary, events);
  changed += arriveMarches(state, now, speed, summary, events, watch);
  changed += finishGathers(state, now, speed, summary);
  changed += returnMarches(state, now, summary, events);
  changed += resolveIncoming(state, now, speed, summary, events);
  changed += respawnNodes(state, now);
  if (state.nextGrowthAt && state.nextGrowthAt <= now) {
    growKingdoms(state, now, speed);
    changed += 1;
  }
  if (state.settings.raids && state.nextRaidAt && state.nextRaidAt <= now) {
    launchRaid(state, now, speed, summary);
    changed += 1;
  }
  return changed;
}

function completeBuilds(state, now, summary, events) {
  let n = 0;
  state.buildQueue = state.buildQueue.filter((job) => {
    if (job.finishesAt > now) return true;
    const def = BUILDINGS[job.building];
    if (def && state.buildings[job.building]) {
      state.buildings[job.building].level = job.targetLevel;
      const line = `${def.name} is now level ${job.targetLevel}`;
      summary.builds.push(line);
      events.push({ type: "build", building: job.building, level: job.targetLevel, line });
    }
    n += 1;
    return false;
  });
  return n;
}

function completeResearch(state, now, summary, events) {
  let n = 0;
  state.researchQueue = state.researchQueue.filter((job) => {
    if (job.finishesAt > now) return true;
    const study = STUDIES[job.key];
    state.research[job.key] = 1;
    const line = study ? `${study.name} is finished` : "A study is finished";
    summary.studies.push(line);
    events.push({ type: "study", key: job.key, line });
    n += 1;
    return false;
  });
  return n;
}

function completeTraining(state, now, summary, events) {
  let n = 0;
  state.trainQueue = state.trainQueue.filter((job) => {
    if (job.finishesAt > now) return true;
    const unit = UNITS[job.unit];
    state.troops[job.unit] = (state.troops[job.unit] || 0) + job.count;
    state.stats.trained[job.unit] = (state.stats.trained[job.unit] || 0) + job.count;
    const line = `${job.count} ${unit ? unit.plural.toLowerCase() : job.unit} finished drills`;
    summary.trained.push(line);
    events.push({ type: "train", unit: job.unit, count: job.count, line });
    n += 1;
    return false;
  });
  return n;
}

function arriveMarches(state, now, speed, summary, events, watch) {
  let n = 0;
  for (const march of state.marches) {
    if (march.phase !== "outbound" || march.arriveAt > now) continue;
    const def = nodeById(march.targetId);
    const travel = Math.max(1000, march.arriveAt - march.departAt);
    if (!def) {
      march.phase = "returning";
      march.returnAt = now + travel;
      n += 1;
      continue;
    }
    if (march.kind === "gather") {
      march.phase = "gathering";
      march.gatherUntil = now + (def.gatherMs || 30000) / speed;
      n += 1;
      continue;
    }
    const runtime = ensureNode(state, def.id);
    if (runtime.defeated && runtime.respawnAt > now) {
      march.phase = "returning";
      march.returnAt = now + travel;
      n += 1;
      continue;
    }
    openOrResolveFight(state, march, def, runtime, now, speed, summary, events, watch, travel);
    n += 1;
  }
  return n;
}

function battleSetupFor(state, march, def, enemy, seed, now) {
  const bonus = collectBonus(state, march.heroId, march.withDragon, now);
  const playerBonus = (bonus.atk || 0) + 0.5 * (bonus.def || 0) + 0.35 * (bonus.hp || 0);
  return {
    seed,
    attackerTroops: cloneTroops(march.sent || march.troops),
    defenderTroops: enemy,
    wallLevel: def.wall || 0,
    playerBonus,
    withDragon: !!march.withDragon && !!state.dragon?.named,
    dragonPower: state.dragon?.named ? dragonPowerBonus(state.dragon) : 0,
  };
}

function openOrResolveFight(state, march, def, runtime, now, speed, summary, events, watch, travel) {
  const enemy = scaledTroops(def, runtime);
  const seed = (march.id * 9973 + Math.floor(march.arriveAt / 1000)) >>> 0;
  const live = watch && LIVE_BATTLE_TYPES.has(def.type);
  if (live) {
    state.liveBattle = {
      marchId: march.id,
      targetId: def.id,
      targetName: def.name,
      enemy,
      setup: battleSetupFor(state, march, def, enemy, seed, now),
      commands: [],
    };
    march.phase = "fighting";
    events.push({ type: "live", marchId: march.id, targetName: def.name });
    return;
  }
  const played = playBattle(battleSetupFor(state, march, def, enemy, seed, now), []);
  commitFieldResult(state, march, def, runtime, battleResult(played), enemy, now, speed, summary, events, travel, false);
}

function resolvePendingLive(state, now, speed, summary, events) {
  const live = state.liveBattle;
  if (!live?.setup) {
    state.liveBattle = null;
    return;
  }
  const march = state.marches.find((entry) => entry.id === live.marchId);
  const def = nodeById(live.targetId);
  if (!march || !def || march.resolved) {
    state.liveBattle = null;
    return;
  }
  const played = playBattle(live.setup, live.commands || []);
  const travel = Math.max(1000, march.arriveAt - march.departAt);
  commitFieldResult(
    state,
    march,
    def,
    ensureNode(state, def.id),
    battleResult(played),
    live.enemy || played && {},
    now,
    speed,
    summary,
    events,
    travel,
    true,
  );
  state.liveBattle = null;
}

export function commitWatchedBattle(state, battle, now, speed) {
  const live = state.liveBattle;
  if (!live) return null;
  const march = state.marches.find((entry) => entry.id === live.marchId);
  const def = nodeById(live.targetId);
  if (!march || !def) {
    state.liveBattle = null;
    return null;
  }
  const summary = freshSummary();
  const events = [];
  const travel = Math.max(1000, march.arriveAt - march.departAt);
  const report = commitFieldResult(
    state,
    march,
    def,
    ensureNode(state, def.id),
    battleResult(battle),
    live.enemy,
    now,
    speed,
    summary,
    events,
    travel,
    false,
  );
  state.liveBattle = null;
  for (const goal of applyCampaign(state)) {
    events.push({ type: "goal", id: goal.id, title: goal.title, reward: goal.reward });
  }
  return { report, events, summary };
}

function commitFieldResult(state, march, def, runtime, result, enemy, now, speed, summary, events, travel, settled) {
  if (march.resolved) return null;
  march.resolved = true;
  march.troops = cloneTroops(result.playerSurvivors);
  march.phase = "returning";
  march.returnAt = now + travel;
  const loot = {};
  if (result.win) {
    Object.assign(loot, scaledReward(def, runtime));
    for (const [key, amount] of Object.entries(loot)) {
      state.resources[key] = (state.resources[key] || 0) + amount;
    }
    runtime.kills = (runtime.kills || 0) + 1;
    runtime.defeated = true;
    const respawn = (90000 * (def.level || 1) * (1 + runtime.kills * 0.15)) / speed;
    runtime.respawnAt = now + respawn;
    state.stats.wins[def.type] = (state.stats.wins[def.type] || 0) + 1;
  } else {
    state.stats.losses[def.type] = (state.stats.losses[def.type] || 0) + 1;
  }
  if (def.type === "castle" && (march.sent?.catapult || 0) > 0) {
    state.stats.siegeAssaults += 1;
  }
  let heroXp = 0;
  if (march.heroId) {
    const hero = state.heroes.find((entry) => entry.id === march.heroId);
    if (hero) {
      heroXp = (def.xp || 18) + (result.win ? 12 : 4);
      const grown = addHeroXp(hero, heroXp);
      Object.assign(hero, grown.hero);
    }
  }
  if (march.withDragon && state.dragon.named) {
    state.dragon = startDragonCooldown(state.dragon, now, speed);
    if (result.win) state.stats.dragonWins += 1;
  }
  const sent = march.sent || march.troops;
  const narrativeCore = battleNarrative(sent, enemy, result.win, result.wallLevel, result.wallDamage);
  const narrative = settled ? `The fight was settled while the page was away. ${narrativeCore}` : narrativeCore;
  const report = pushReport(state, {
    at: now,
    kind: "battle",
    win: result.win,
    targetId: def.id,
    targetName: def.name,
    biome: def.biome,
    typeLabel: def.lord ? `${def.lord}'s castle` : (TYPE_LABEL[def.type] || def.type),
    narrative,
    youTroops: sent,
    youLosses: result.playerLosses,
    youSurvivors: result.playerSurvivors,
    foeTroops: enemy,
    foeLosses: result.enemyLosses,
    foeSurvivors: result.enemySurvivors,
    wallLevel: result.wallLevel || def.wall || 0,
    wallDamage: result.wallDamage || 0,
    loot,
    stolen: {},
    heroId: march.heroId,
    heroXp,
    withDragon: march.withDragon,
    settled: !!settled,
  });
  const line = `${result.win ? "Victory" : "Defeat"} at ${def.name}`;
  summary.battles.push(settled ? `${line} (settled while away)` : line);
  events.push({ type: "battle", reportId: report.id, win: result.win, line, settled: !!settled });
  return report;
}

function finishGathers(state, now, speed, summary) {
  let n = 0;
  for (const march of state.marches) {
    if (march.phase !== "gathering" || march.gatherUntil > now) continue;
    const def = nodeById(march.targetId);
    const runtime = def ? ensureNode(state, def.id) : null;
    const gold = Math.round((def?.gatherGold || 40) * (1 + (runtime?.kills || 0) * 0.1));
    march.carry = { gold };
    march.phase = "returning";
    const travel = Math.max(1000, march.arriveAt - march.departAt);
    march.returnAt = now + travel;
    if (runtime) runtime.kills = (runtime.kills || 0) + 1;
    summary.mines.push(`${def ? def.name : "A mine"} will yield ${gold} gold`);
    n += 1;
  }
  return n;
}

function returnMarches(state, now, summary, events) {
  let n = 0;
  const stay = [];
  for (const march of state.marches) {
    if (march.phase !== "returning" || march.returnAt > now) {
      stay.push(march);
      continue;
    }
    addTroops(state.troops, march.troops);
    if (march.carry?.gold) {
      state.resources.gold = (state.resources.gold || 0) + march.carry.gold;
      state.stats.mines += 1;
      const def = nodeById(march.targetId);
      const report = pushReport(state, {
        at: now,
        kind: "gather",
        win: true,
        targetId: march.targetId,
        targetName: def?.name || "Mine",
        biome: def?.biome || "mountain",
        typeLabel: "Abandoned mine",
        narrative: "The seam was quiet. The troops came home with gold.",
        youTroops: march.sent || march.troops,
        youLosses: {},
        youSurvivors: march.troops,
        foeTroops: {},
        foeLosses: {},
        foeSurvivors: {},
        wallLevel: 0,
        wallDamage: 0,
        loot: { gold: march.carry.gold },
        stolen: {},
        heroId: march.heroId,
        heroXp: 0,
        withDragon: march.withDragon,
      });
      summary.mines.push(`${def?.name || "Mine"} returned with ${march.carry.gold} gold`);
      events.push({ type: "gather", reportId: report.id, line: summary.mines[summary.mines.length - 1] });
    }
    n += 1;
  }
  state.marches = stay;
  return n;
}

function resolveIncoming(state, now, speed, summary, events) {
  const due = state.incoming.filter((raid) => raid.arriveAt <= now);
  if (!due.length) return 0;
  state.incoming = state.incoming.filter((raid) => raid.arriveAt > now);
  for (const raid of due) resolveRaid(state, raid, now, speed, summary, events);
  return due.length;
}

function resolveRaid(state, raid, now, speed, summary, events) {
  const hero = state.heroes.find((entry) => !heroAway(state, entry.id)) || null;
  const withDragon = !!(
    state.dragon.named &&
    dragonReady(state.dragon, now) &&
    !dragonAway(state)
  );
  const bonus = collectBonus(state, hero?.id || null, withDragon, now);
  const before = cloneTroops(state.troops);
  const result = resolveBattle({
    attackerTroops: raid.troops,
    defenderTroops: before,
    attackerBonus: emptyBonus(),
    defenderBonus: bonus,
    wallLevel: state.buildings.walls?.level || 0,
    seed: (raid.id * 7919 + 11) >>> 0,
  });
  const playerWin = !result.win;
  state.troops = blankTroops();
  addTroops(state.troops, result.defenderSurvivors);
  const loot = {};
  const stolen = {};
  if (playerWin) {
    loot.gold = 20 + (state.buildings.keep?.level || 1) * 5;
    state.resources.gold += loot.gold;
    state.stats.wins.raid += 1;
  } else {
    for (const key of ["food", "wood", "stone"]) {
      const take = Math.min(150, Math.floor((state.resources[key] || 0) * 0.08));
      if (take > 0) {
        stolen[key] = take;
        state.resources[key] -= take;
      }
    }
    state.stats.losses.raid += 1;
  }
  let heroXp = 0;
  if (hero) {
    heroXp = playerWin ? 18 : 8;
    const grown = addHeroXp(hero, heroXp);
    Object.assign(hero, grown.hero);
  }
  if (withDragon) {
    state.dragon = startDragonCooldown(state.dragon, now, speed);
    if (playerWin) state.stats.dragonWins += 1;
  }
  const report = pushReport(state, {
    at: now,
    kind: "raid",
    win: playerWin,
    targetId: raid.from,
    targetName: raid.name,
    biome: "",
    typeLabel: `${raid.kingdom} raid`,
    narrative: playerWin
      ? `${raid.name} broke against the walls.`
      : `${raid.name} got inside the yard.`,
    youTroops: before,
    youLosses: result.defenderLosses,
    youSurvivors: result.defenderSurvivors,
    foeTroops: raid.troops,
    foeLosses: result.attackerLosses,
    foeSurvivors: result.attackerSurvivors,
    wallLevel: state.buildings.walls?.level || 0,
    wallDamage: result.wallDamage,
    loot,
    stolen,
    heroId: hero?.id || null,
    heroXp,
    withDragon,
  });
  const line = playerWin ? `Held off ${raid.name}` : `${raid.name} raided the stores`;
  summary.raids.push(line);
  summary.battles.push(line);
  events.push({ type: "raid", reportId: report.id, win: playerWin, line });
}

function respawnNodes(state, now) {
  let n = 0;
  for (const runtime of Object.values(state.nodes)) {
    if (runtime?.defeated && runtime.respawnAt && runtime.respawnAt <= now) {
      runtime.defeated = false;
      runtime.respawnAt = 0;
      n += 1;
    }
  }
  return n;
}

function growKingdoms(state, now, speed) {
  state.kingdomGrowth = (state.kingdomGrowth || 0) + 1;
  for (const def of NODE_DEFS) {
    if (def.type !== "castle") continue;
    const runtime = ensureNode(state, def.id);
    const size = Object.values(runtime.extra).reduce((sum, value) => sum + (value || 0), 0);
    if (size < 80) {
      runtime.extra.guardsman = (runtime.extra.guardsman || 0) + 1;
      if (runtime.extra.guardsman % 3 === 0) {
        runtime.extra.archer = (runtime.extra.archer || 0) + 1;
      }
    }
  }
  state.nextGrowthAt = now + GROWTH_MS / speed;
}

function launchRaid(state, now, speed, summary) {
  if (!state.settings.raids) {
    state.nextRaidAt = 0;
    return;
  }
  if (state.incoming.length) {
    state.nextRaidAt = now + RAID_EVERY_MS / speed;
    return;
  }
  const kingdom = KINGDOMS[(state.stats.raidsLaunched || 0) % KINGDOMS.length];
  const count = Math.min(16, 4 + (state.buildings.keep?.level || 1) * 2);
  state.incoming.push({
    id: state.nextId++,
    from: kingdom.id,
    name: kingdom.lord,
    kingdom: kingdom.name,
    troops: { guardsman: count },
    arriveAt: now + 25000 / speed,
  });
  state.stats.raidsLaunched += 1;
  state.nextRaidAt = now + RAID_EVERY_MS / speed;
  summary.raids.push(`${kingdom.lord} set out toward Stonehold`);
}

export function resetGame(storage, now, speed = 1) {
  try {
    storage.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
  const state = createGame(now, speed);
  persist(state, storage);
  return state;
}
