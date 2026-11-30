import {
  SAVE_KEY,
  createRun,
  step,
  loadSave,
  writeSave,
  applyRunRewards,
  buyUpgrade,
  upgradeCost,
  effects,
  MAX_LEVEL,
} from './sim.js';
import { STAGES } from './stages.js';
import { createView, burst, tickView, drawWorld } from './render.js';

const params = new URLSearchParams(location.search);
let speed = Number(params.get('speed'));
if (!Number.isFinite(speed) || speed <= 0) speed = 1;
speed = Math.max(0.25, Math.min(12, speed));

const app = document.getElementById('app');
const canvas = document.getElementById('view');
const ctx = canvas.getContext('2d', { alpha: false });
const hud = document.getElementById('hud');
const squadNum = document.getElementById('squad-num');
const stageLabel = document.getElementById('stage-label');
const progressEl = document.getElementById('progress');
const bossBar = document.getElementById('bossbar');
const bossNameEl = document.getElementById('boss-name');
const bossFill = document.getElementById('boss-fill');
const steerHint = document.getElementById('steer-hint');
const selectEl = document.getElementById('select');
const stageGrid = document.getElementById('stage-grid');
const coinEl = document.getElementById('coin-count');
const upgradesEl = document.getElementById('upgrades');
const upgradeList = document.getElementById('upgrade-list');
const armoryCoins = document.getElementById('armory-coins');
const resultEl = document.getElementById('result');
const resultKicker = document.getElementById('result-kicker');
const resultTitle = document.getElementById('result-title');
const resultStars = document.getElementById('result-stars');
const resultCopy = document.getElementById('result-copy');
const resultCoins = document.getElementById('result-coins');
const resultNext = document.getElementById('result-next');

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const view = createView();

const storage = openStorage();
let save = loadSave(storage);
let screen = 'select';
let run = null;
let result = null;
let dragging = false;
let fps = 60;
let fpsFrames = 0;
let fpsAcc = 0;
const prof = { sim: 0, draw: 0, tick: 0 };
let lastHudSquad = -1;
let lastBossPct = -1;

function openStorage() {
  try {
    localStorage.setItem('deadlane.probe', '1');
    localStorage.removeItem('deadlane.probe');
    return localStorage;
  } catch {
    const map = new Map();
    return {
      getItem(k) {
        return map.has(k) ? map.get(k) : null;
      },
      setItem(k, v) {
        map.set(String(k), String(v));
      },
    };
  }
}

function resize() {
  // iPhone 14 is DPR 3. A cap of 2 measured about 50fps while compositing
  // this scene; 1.5 holds a steady 60 in the WebKit iPhone profile.
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  view.w = w;
  view.h = h;
  view.sky = null;
  view.dpr = dpr;
}

function show(next) {
  screen = next;
  app.dataset.screen = next;
  selectEl.hidden = next !== 'select';
  upgradesEl.hidden = next !== 'upgrades';
  resultEl.hidden = next !== 'win' && next !== 'lose';
  hud.hidden = next !== 'run';
  if (next === 'select') renderSelect();
  if (next === 'upgrades') renderUpgrades();
  if (next === 'win' || next === 'lose') renderResult();
}

function renderSelect() {
  coinEl.textContent = String(save.coins);
  const frag = document.createDocumentFragment();
  for (let i = 0; i < STAGES.length; i++) {
    const stage = STAGES[i];
    const rec = save.stages[i];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'stage' + (rec.unlocked ? '' : ' locked');
    btn.dataset.stage = String(stage.id);
    btn.dataset.stars = String(rec.stars);
    btn.disabled = !rec.unlocked;
    btn.setAttribute(
      'aria-label',
      rec.unlocked
        ? 'Stage ' + stage.id + ' ' + stage.name
        : 'Stage ' + stage.id + ' ' + stage.name + ' locked',
    );
    const num = document.createElement('span');
    num.className = 'num';
    num.textContent = String(stage.id).padStart(2, '0');
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = stage.name;
    const hint = document.createElement('span');
    hint.className = 'hint';
    hint.textContent = rec.unlocked ? stage.hint : 'Locked';
    const stars = document.createElement('span');
    stars.className = 'stars';
    stars.textContent = rec.unlocked ? starGlyph(rec.stars) : '—';
    btn.append(num, name, hint, stars);
    frag.append(btn);
  }
  stageGrid.replaceChildren(frag);
}

function starGlyph(n) {
  return '★'.repeat(n) + '☆'.repeat(3 - n);
}

const TRACKS = [
  { id: 'fire', name: 'Fire rate', blurb: 'Shorter pause between volleys.' },
  { id: 'damage', name: 'Damage', blurb: 'Each soldier hits harder.' },
  { id: 'squad', name: 'Starting squad', blurb: 'More soldiers at the line.' },
];

function renderUpgrades() {
  armoryCoins.textContent = String(save.coins);
  const fx = effects(save.upgrades);
  const frag = document.createDocumentFragment();
  for (let i = 0; i < TRACKS.length; i++) {
    const track = TRACKS[i];
    const level = save.upgrades[track.id];
    const cost = upgradeCost(track.id, level);
    const card = document.createElement('article');
    card.className = 'upgrade';
    card.dataset.track = track.id;
    card.dataset.level = String(level);
    const h = document.createElement('h3');
    h.textContent = track.name;
    const meta = document.createElement('p');
    meta.className = 'meta';
    meta.textContent = 'Level ' + level + ' / ' + MAX_LEVEL + ' · ' + track.blurb;
    const now = document.createElement('p');
    now.className = 'now';
    if (track.id === 'fire') now.textContent = 'Volley every ' + fx.fireInterval.toFixed(2) + 's';
    else if (track.id === 'damage') now.textContent = fx.damage.toFixed(2) + ' damage per soldier';
    else now.textContent = 'Start with ' + fx.startSquad;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.buy = track.id;
    if (cost == null) {
      btn.textContent = 'Maxed';
      btn.disabled = true;
    } else if (save.coins < cost) {
      btn.textContent = 'Buy · ' + cost;
      btn.disabled = true;
      btn.setAttribute('aria-label', 'Buy ' + track.name);
    } else {
      btn.textContent = 'Buy · ' + cost;
      btn.setAttribute('aria-label', 'Buy ' + track.name);
    }
    card.append(h, meta, now, btn);
    frag.append(card);
  }
  upgradeList.replaceChildren(frag);
}

function renderResult() {
  if (!result || !run) return;
  const won = result.status === 'won';
  resultEl.dataset.outcome = won ? 'win' : 'lose';
  resultKicker.textContent = run.stageName;
  resultTitle.textContent = won ? 'Lane clear' : 'Squad wiped';
  resultStars.textContent = won ? starGlyph(result.stars) : '☆☆☆';
  resultCopy.textContent = won
    ? run.squad + ' soldiers still standing.'
    : 'The lane took everyone.';
  resultCoins.textContent = '+' + result.earned + ' coins';
  const nextId = run.stageId + 1;
  const nextOpen = won && nextId <= STAGES.length && save.stages[nextId - 1].unlocked;
  resultNext.hidden = !nextOpen;
  resultNext.dataset.stage = nextOpen ? String(nextId) : '';
}

function startStage(id) {
  const index = id - 1;
  const rec = save.stages[index];
  const stage = STAGES[index];
  if (!stage || !rec || !rec.unlocked) return;
  run = createRun(stage, save.upgrades);
  result = null;
  lastHudSquad = -1;
  lastBossPct = -1;
  stageLabel.textContent = stage.name;
  squadNum.textContent = String(run.squad);
  bossBar.hidden = true;
  steerHint.hidden = false;
  show('run');
}

function settle() {
  if (!run || run.settled || run.status === 'running') return;
  run.settled = true;
  const applied = applyRunRewards(save, run.stageIndex, run);
  save = applied.save;
  writeSave(storage, save);
  result = applied;
  result.status = run.status;
  show(run.status === 'won' ? 'win' : 'lose');
}

function steerFrom(clientX) {
  if (!run || screen !== 'run' || run.status !== 'running') return;
  const rect = canvas.getBoundingClientRect();
  const t = rect.width > 0 ? (clientX - rect.left) / rect.width : 0.5;
  const x = (t - 0.5) * 2.35;
  run.inputX = x < -1 ? -1 : x > 1 ? 1 : x;
  if (!run.steered) {
    run.steered = true;
    steerHint.hidden = true;
  }
}

function updateHud() {
  if (!run || screen !== 'run') return;
  if (run.squad !== lastHudSquad) {
    lastHudSquad = run.squad;
    squadNum.textContent = String(run.squad);
  }
  const pct = run.goalZ > 0 ? Math.max(0, Math.min(1, run.travel / run.goalZ)) : 0;
  progressEl.style.transform = 'scaleX(' + pct.toFixed(3) + ')';
  let boss = null;
  for (let i = 0; i < run.entities.length; i++) {
    const e = run.entities[i];
    if (e.kind === 'boss') {
      boss = e;
      break;
    }
  }
  if (boss && boss.hp > 0 && boss.z < 28) {
    bossBar.hidden = false;
    const ratio = boss.maxHp > 0 ? Math.max(0, boss.hp / boss.maxHp) : 0;
    const shown = Math.round(ratio * 100);
    if (shown !== lastBossPct) {
      lastBossPct = shown;
      bossFill.style.transform = 'scaleX(' + ratio.toFixed(3) + ')';
    }
    if (bossNameEl.textContent !== run.bossName) bossNameEl.textContent = run.bossName;
  } else {
    bossBar.hidden = true;
  }
}

function frame(now) {
  const raw = Math.min(0.1, (now - last) / 1000);
  last = now;
  fpsFrames += 1;
  fpsAcc += raw;
  if (fpsAcc >= 0.5) {
    fps = fpsFrames / fpsAcc;
    fpsFrames = 0;
    fpsAcc = 0;
  }

  let scroll = 0;
  let simDt = 0;
  let t0 = performance.now();
  if (screen === 'run' && run && run.status === 'running') {
    acc += raw * speed;
    const stepDt = 1 / 60;
    let guard = 0;
    const events = [];
    while (acc >= stepDt && guard++ < 12 && run.status === 'running') {
      const ev = step(run, stepDt);
      scroll += run.scrollDt;
      simDt += stepDt;
      for (let i = 0; i < ev.length; i++) events.push(ev[i]);
      acc -= stepDt;
    }
    if (acc > stepDt * 3) acc = 0;
    if (events.length) burst(view, events, run.squad);
    if (run.status !== 'running') settle();
  }
  prof.sim = prof.sim * 0.92 + (performance.now() - t0) * 0.08;

  t0 = performance.now();
  if (simDt > 0) tickView(view, simDt, scroll);
  else if (screen === 'run') tickView(view, raw, 0);
  prof.tick = prof.tick * 0.92 + (performance.now() - t0) * 0.08;

  t0 = performance.now();
  if (run && (screen === 'run' || screen === 'win' || screen === 'lose')) {
    drawWorld(ctx, view, run, reduceMotion);
    if (screen === 'run') updateHud();
  } else {
    ctx.fillStyle = '#12151c';
    ctx.fillRect(0, 0, view.w, view.h);
  }
  prof.draw = prof.draw * 0.92 + (performance.now() - t0) * 0.08;
  requestAnimationFrame(frame);
}

let last = performance.now();
let acc = 0;

window.addEventListener('pointerdown', (e) => {
  if (screen !== 'run') return;
  if (e.target && e.target.closest && e.target.closest('button, a')) return;
  dragging = true;
  steerFrom(e.clientX);
});
window.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  steerFrom(e.clientX);
});
window.addEventListener('pointerup', () => {
  dragging = false;
});
window.addEventListener('pointercancel', () => {
  dragging = false;
});

window.addEventListener('keydown', (e) => {
  if (screen !== 'run' || !run || run.status !== 'running') return;
  if (e.key === 'ArrowLeft') run.inputX = Math.max(-1, run.squadX - 0.35);
  else if (e.key === 'ArrowRight') run.inputX = Math.min(1, run.squadX + 0.35);
});

stageGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-stage]');
  if (!btn || btn.disabled) return;
  startStage(Number(btn.dataset.stage));
});

document.getElementById('open-armory').addEventListener('click', () => show('upgrades'));
document.getElementById('close-armory').addEventListener('click', () => show('select'));
document.getElementById('result-stages').addEventListener('click', () => show('select'));
document.getElementById('result-armory').addEventListener('click', () => show('upgrades'));
document.getElementById('result-retry').addEventListener('click', () => {
  if (run) startStage(run.stageId);
});
resultNext.addEventListener('click', () => {
  const id = Number(resultNext.dataset.stage);
  if (id) startStage(id);
});
upgradeList.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-buy]');
  if (!btn || btn.disabled) return;
  const bought = buyUpgrade(save, btn.dataset.buy);
  if (!bought.ok) return;
  save = bought.save;
  writeSave(storage, save);
  renderUpgrades();
});

window.addEventListener('resize', resize);

function snapshot() {
  const stages = save.stages.map((s) => ({ unlocked: s.unlocked, stars: s.stars }));
  const base = {
    screen,
    coins: save.coins,
    upgrades: { fire: save.upgrades.fire, damage: save.upgrades.damage, squad: save.upgrades.squad },
    stages,
    fps,
    prof: { sim: prof.sim, draw: prof.draw, tick: prof.tick },
    dpr: view.dpr || 1,
    speed,
    saveKey: SAVE_KEY,
  };
  if (!run) {
    base.running = false;
    base.squad = 0;
    base.gates = [];
    base.barricades = [];
    base.zombies = 0;
    base.brute = null;
    base.boss = null;
    return base;
  }
  const gates = [];
  const barricades = [];
  let zombies = 0;
  let brute = null;
  let boss = null;
  for (let i = 0; i < run.entities.length; i++) {
    const e = run.entities[i];
    if (e.kind === 'gate' && e.alive) {
      gates.push({ z: e.z, x: e.x, op: e.op, value: e.value, w: e.w });
    } else if (e.kind === 'barricade' && e.alive) {
      barricades.push({ z: e.z, x: e.x, hp: e.hp, maxHp: e.maxHp });
    } else if (e.kind === 'zombie' && e.alive) {
      zombies += 1;
    } else if (e.kind === 'brute' && e.alive) {
      if (!brute || e.z < brute.z) brute = { z: e.z, x: e.x, hp: e.hp, maxHp: e.maxHp, alive: true };
    } else if (e.kind === 'boss') {
      boss = { z: e.z, x: e.x, hp: e.hp, maxHp: e.maxHp, alive: e.alive && e.hp > 0, name: run.bossName };
    }
  }
  base.running = run.status === 'running';
  base.status = run.status;
  base.stageId = run.stageId;
  base.stageName = run.stageName;
  base.squad = run.squad;
  base.startSquad = run.startSquad;
  base.peakSquad = run.peakSquad;
  base.squadX = run.squadX;
  base.inputX = run.inputX;
  base.travel = run.travel;
  base.blocked = run.blocked;
  base.kills = run.kills;
  base.barricadesBroken = run.barricadesBroken;
  base.gates = gates;
  base.barricades = barricades;
  base.zombies = zombies;
  base.brute = brute;
  base.boss = boss;
  base.earned = result && run.settled ? result.earned : 0;
  base.starsEarned = result && run.settled ? result.stars : 0;
  return base;
}

window.__DEADLANE__ = {
  getState: snapshot,
  setSpeed(n) {
    if (Number.isFinite(n) && n > 0) speed = Math.max(0.25, Math.min(12, n));
  },
  get fps() {
    return fps;
  },
};

resize();
show('select');
requestAnimationFrame(frame);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch((err) => {
    window.__DEADLANE_SW_ERROR = String(err && err.message ? err.message : err);
  });
}
