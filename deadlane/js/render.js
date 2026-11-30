// Canvas presentation. Object pools live here so the 60fps loop does not allocate.

const PARTS = 72;
const BOLTS = 48;
const FLOATS = 14;
const SOLDIERS = 52;

const QUEUE = [];

export function project(x, z, w, h) {
  const depth = z > 0 ? z : 0;
  const scale = 1 / (1 + depth * 0.08);
  const horizon = h * 0.22;
  const ground = h * 0.94;
  const sy = horizon + (ground - horizon) * scale + Math.min(0, z) * 18;
  const sx = w * 0.5 + x * w * 0.5 * scale;
  return { sx, sy, scale };
}

function makePart() {
  return { on: false, x: 0, z: 0, vx: 0, vz: 0, life: 0, max: 1, r: 3, grow: 0, color: '#b6f27d', yoff: 0 };
}

export function createView() {
  const parts = new Array(PARTS);
  const bolts = new Array(BOLTS);
  const floats = new Array(FLOATS);
  const formation = new Array(SOLDIERS);
  for (let i = 0; i < PARTS; i++) parts[i] = makePart();
  for (let i = 0; i < BOLTS; i++) {
    bolts[i] = { on: false, x: 0, z: 0, tx: 0, tz: 0, life: 0, max: 0.16 };
  }
  for (let i = 0; i < FLOATS; i++) {
    floats[i] = { on: false, x: 0, z: 0, text: '', life: 0, max: 0.8, color: '#fff', yoff: 0 };
  }
  for (let i = 0; i < SOLDIERS; i++) formation[i] = { kind: 'soldier', x: 0, z: 0, i, variant: i % 3 };
  return {
    parts,
    bolts,
    floats,
    formation,
    pi: 0,
    bi: 0,
    fi: 0,
    shake: 0,
    time: 0,
    dust: 0,
    w: 390,
    h: 844,
    sky: null,
    fog: null,
    skyH: 0,
  };
}

function emitPart(view, x, z, color, r, life, vx, vz) {
  const p = view.parts[view.pi];
  view.pi = (view.pi + 1) % PARTS;
  p.on = true;
  p.x = x;
  p.z = z;
  p.vx = vx;
  p.vz = vz;
  p.life = life;
  p.max = life;
  p.r = r;
  p.grow = r;
  p.color = color;
  p.yoff = 0;
}

function emitBolt(view, x, z, tx, tz) {
  const b = view.bolts[view.bi];
  view.bi = (view.bi + 1) % BOLTS;
  b.on = true;
  b.x = x;
  b.z = z;
  b.tx = tx;
  b.tz = tz;
  b.life = 0.16;
  b.max = 0.16;
}

function emitFloat(view, x, z, text, color) {
  const f = view.floats[view.fi];
  view.fi = (view.fi + 1) % FLOATS;
  f.on = true;
  f.x = x;
  f.z = z;
  f.text = text;
  f.life = 0.85;
  f.max = 0.85;
  f.color = color;
  f.yoff = 0;
}

export function burst(view, events, squad) {
  let fanned = false;
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (e.type === 'shot' && e.id && !fanned) {
      fanned = true;
      const n = Math.max(1, Math.min(10, squad));
      const spread = Math.min(0.7, 0.12 + n * 0.03);
      for (let k = 0; k < n; k++) {
        const t = n === 1 ? 0.5 : k / (n - 1);
        emitBolt(view, e.x + (t - 0.5) * spread, 0.45 + (k % 3) * 0.18, e.tx, e.tz);
      }
    } else if (e.type === 'splat') {
      const tint = e.kind === 'boulder' ? '#d7dbe3' : '#b6f27d';
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * 6.28;
        emitPart(view, e.x, Math.max(0.3, e.z), tint, 3 + (k % 3), 0.42, Math.cos(a) * 0.7, Math.sin(a) * 0.35);
      }
      view.shake = Math.max(view.shake, e.kind === 'boulder' ? 5 : 2.5);
    } else if (e.type === 'break') {
      view.shake = Math.max(view.shake, 7);
      for (let k = 0; k < 8; k++) {
        emitPart(view, e.x + (k - 4) * 0.06, Math.max(0.4, e.z), k % 2 ? '#c48a52' : '#8a5a32', 4, 0.5, (k - 4) * 0.25, -0.2);
      }
    } else if (e.type === 'gate') {
      const good = e.after >= e.before;
      emitFloat(view, e.x, 1.1, e.text, good ? '#d8ffe4' : '#ffd0d6');
    } else if (e.type === 'hurt' && e.amount > 0) {
      emitFloat(view, 0, 0.7, '-' + e.amount, '#ffe1e6');
    } else if (e.type === 'bossdown') {
      view.shake = 9;
      for (let k = 0; k < 10; k++) {
        emitPart(view, (k - 5) * 0.08, 1.2, '#c6f59a', 6, 0.6, (k - 5) * 0.2, 0.4);
      }
    }
  }
}

export function tickView(view, dt, scroll) {
  if (dt > 0.05) dt = 0.05;
  view.time += dt;
  if (view.shake > 0) view.shake *= Math.exp(-6 * dt);
  for (let i = 0; i < PARTS; i++) {
    const p = view.parts[i];
    if (!p.on) continue;
    p.life -= dt;
    p.z -= scroll + p.vz * dt;
    p.x += p.vx * dt;
    p.yoff -= 10 * dt;
    if (p.life <= 0) p.on = false;
  }
  for (let i = 0; i < BOLTS; i++) {
    const b = view.bolts[i];
    if (!b.on) continue;
    b.life -= dt;
    b.z -= scroll;
    b.tz -= scroll;
    if (b.life <= 0) b.on = false;
  }
  for (let i = 0; i < FLOATS; i++) {
    const f = view.floats[i];
    if (!f.on) continue;
    f.life -= dt;
    f.z -= scroll * 0.25;
    f.yoff -= 36 * dt;
    if (f.life <= 0) f.on = false;
  }
}

function ensureSky(view) {
  if (view.sky && view.skyH === view.h) return;
  const h = view.h;
  const w = view.w;
  const sky = view.ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#1a2744');
  sky.addColorStop(0.18, '#3d4d74');
  sky.addColorStop(0.32, '#e38962');
  sky.addColorStop(0.42, '#f0c09a');
  sky.addColorStop(1, '#2a303c');
  const fog = view.ctx.createLinearGradient(0, h * 0.2, 0, h * 0.48);
  fog.addColorStop(0, 'rgba(240, 196, 170, 0.0)');
  fog.addColorStop(0.45, 'rgba(226, 166, 140, 0.18)');
  fog.addColorStop(1, 'rgba(90, 98, 112, 0)');
  view.sky = sky;
  view.fog = fog;
  view.skyH = h;
  view.skyW = w;
}

function quad(ctx, a, b, c, d) {
  ctx.beginPath();
  ctx.moveTo(a.sx, a.sy);
  ctx.lineTo(b.sx, b.sy);
  ctx.lineTo(c.sx, c.sy);
  ctx.lineTo(d.sx, d.sy);
  ctx.closePath();
  ctx.fill();
}

function drawRoad(ctx, view, travel) {
  const { w, h } = view;
  ensureSky(view);
  ctx.fillStyle = view.sky;
  ctx.fillRect(0, 0, w, h);

  const far = 64;
  const near = 0.15;
  ctx.fillStyle = '#343a46';
  quad(ctx, project(-1.45, far, w, h), project(1.45, far, w, h), project(1.45, near, w, h), project(-1.45, near, w, h));
  ctx.fillStyle = '#4e5664';
  quad(ctx, project(-1, far, w, h), project(1, far, w, h), project(1, near, w, h), project(-1, near, w, h));

  ctx.fillStyle = view.fog;
  ctx.fillRect(0, h * 0.18, w, h * 0.32);

  const shift = travel % 3.2;
  ctx.fillStyle = 'rgba(230, 226, 216, 0.85)';
  for (let i = 0; i < 11; i++) {
    const z0 = i * 3.2 - shift + 0.4;
    if (z0 < 0.35) continue;
    const z1 = z0 + 1.35;
    quad(ctx, project(-0.035, z1, w, h), project(0.035, z1, w, h), project(0.045, z0, w, h), project(-0.045, z0, w, h));
  }

  // One continuous barrier each side. Two quads, not a stack of segments.
  drawWall(ctx, view, -1.34, -1.02, 0.3, 58, '#6d553f', '#e0a15a');
  drawWall(ctx, view, 1.02, 1.34, 0.3, 58, '#3e4a5c', '#49c8ea');

  // Sun disc, flat and low, behind the haze.
  ctx.fillStyle = 'rgba(255, 214, 170, 0.9)';
  ctx.beginPath();
  ctx.arc(w * 0.72, h * 0.2, Math.max(18, w * 0.045), 0, 6.2832);
  ctx.fill();
}

function drawWall(ctx, view, x0, x1, z0, z1, body, stripe) {
  const { w, h } = view;
  const a = project(x0, z0, w, h);
  const b = project(x1, z0, w, h);
  const c = project(x1, z1, w, h);
  const d = project(x0, z1, w, h);
  const lift = 58;
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(a.sx, a.sy);
  ctx.lineTo(b.sx, b.sy);
  ctx.lineTo(c.sx, c.sy - lift * c.scale);
  ctx.lineTo(d.sx, d.sy - lift * d.scale);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = stripe;
  ctx.beginPath();
  ctx.moveTo(a.sx, a.sy - 8 * a.scale);
  ctx.lineTo(b.sx, b.sy - 8 * b.scale);
  ctx.lineTo(c.sx, c.sy - 16 * c.scale);
  ctx.lineTo(d.sx, d.sy - 16 * d.scale);
  ctx.closePath();
  ctx.fill();
}

function layoutSquad(view, run) {
  const n = Math.min(run.squad, SOLDIERS);
  const cols = n <= 4 ? Math.max(1, n) : n <= 14 ? 4 : n <= 30 ? 6 : 8;
  const gap = cols >= 8 ? 0.1 : cols >= 6 ? 0.12 : 0.145;
  let minX = 9;
  let maxX = -9;
  for (let i = 0; i < n; i++) {
    const c = i % cols;
    const r = (i / cols) | 0;
    const rowCount = Math.min(cols, n - r * cols);
    const slot = view.formation[i];
    slot.x = run.squadX + (c - (rowCount - 1) / 2) * gap;
    slot.z = 0.42 + r * 0.38;
    slot.kind = 'soldier';
    if (slot.x < minX) minX = slot.x;
    if (slot.x > maxX) maxX = slot.x;
  }
  let shift = 0;
  if (minX < -0.78) shift = -0.78 - minX;
  if (maxX + shift > 0.78) shift = 0.78 - maxX;
  if (shift !== 0) {
    for (let i = 0; i < n; i++) view.formation[i].x += shift;
  }
  return n;
}

function drawShadow(ctx, x, y, rx, ry) {
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(x - rx, y - ry, rx * 2, ry * 2);
}

function drawSoldier(ctx, x, y, s, phase, variant) {
  const bob = Math.sin(phase) * s * 1.3;
  const yb = y + bob;
  ctx.fillStyle = '#171b24';
  ctx.fillRect(x - s * 3.2, yb - s * 9, s * 6.4, s * 9);
  ctx.fillStyle = variant === 0 ? '#3457c2' : variant === 1 ? '#3c6e9e' : '#2c4a96';
  ctx.fillRect(x - s * 5, yb - s * 20, s * 10, s * 12);
  ctx.fillStyle = '#f0b429';
  ctx.fillRect(x - s * 5, yb - s * 16.2, s * 10, s * 1.7);
  ctx.fillStyle = '#222833';
  ctx.fillRect(x + s * 2, yb - s * 18, s * 11, s * 2);
  ctx.fillStyle = '#f2c14e';
  ctx.fillRect(x - s * 3.6, yb - s * 27, s * 7.2, s * 7);
  ctx.fillStyle = '#161a22';
  ctx.fillRect(x - s * 2.8, yb - s * 23.4, s * 5.6, s * 1.6);
}

function drawZombie(ctx, x, y, s, phase) {
  const bob = Math.abs(Math.sin(phase)) * s * 1.1;
  const yb = y - bob;
  ctx.fillStyle = '#1d2820';
  ctx.fillRect(x - s * 3.2, yb - s * 8, s * 6.2, s * 8);
  ctx.fillStyle = '#4d7a3c';
  ctx.fillRect(x - s * 5, yb - s * 18, s * 10, s * 11);
  ctx.fillStyle = '#6ea85a';
  ctx.fillRect(x + s * 3, yb - s * 22, s * 2.4, s * 12);
  ctx.fillStyle = '#8ed06a';
  ctx.fillRect(x - s * 3.2, yb - s * 25, s * 7, s * 7);
  ctx.fillStyle = '#1c2418';
  ctx.fillRect(x - s * 2, yb - s * 22, s * 4.4, s * 1.3);
}

function drawBrute(ctx, x, y, s, phase) {
  const yb = y - Math.abs(Math.sin(phase)) * s;
  ctx.fillStyle = '#2a2824';
  ctx.fillRect(x - s * 5, yb - s * 10, s * 10, s * 10);
  ctx.fillStyle = '#66715a';
  ctx.fillRect(x - s * 12, yb - s * 26, s * 24, s * 16);
  ctx.fillStyle = '#8d97a3';
  ctx.fillRect(x - s * 13, yb - s * 24, s * 5, s * 8);
  ctx.fillRect(x + s * 8, yb - s * 24, s * 5, s * 8);
  ctx.fillStyle = '#9cb86e';
  ctx.fillRect(x - s * 16, yb - s * 20, s * 5, s * 14);
  ctx.fillRect(x + s * 11, yb - s * 22, s * 5, s * 16);
  ctx.fillStyle = '#c5d2a4';
  ctx.fillRect(x - s * 7, yb - s * 38, s * 14, s * 13);
  ctx.fillStyle = '#2a241c';
  ctx.fillRect(x - s * 4, yb - s * 33, s * 2.4, s * 2);
  ctx.fillRect(x + s * 1.6, yb - s * 33, s * 2.4, s * 2);
}

function drawBoss(ctx, x, y, s, phase) {
  const sway = Math.sin(phase * 0.6) * s * 1.2;
  const yb = y;
  ctx.fillStyle = '#232820';
  ctx.fillRect(x - s * 8 + sway, yb - s * 12, s * 5, s * 12);
  ctx.fillRect(x + s * 3 - sway, yb - s * 12, s * 5, s * 12);
  ctx.fillStyle = '#b7c4a6';
  ctx.fillRect(x - s * 16, yb - s * 34, s * 32, s * 22);
  ctx.fillStyle = '#8ea084';
  ctx.fillRect(x - s * 16, yb - s * 34, s * 32, s * 4);
  ctx.fillStyle = '#a9b996';
  ctx.fillRect(x - s * 22, yb - s * 16, s * 8, s * 18);
  ctx.fillRect(x + s * 14, yb - s * 18, s * 8, s * 20);
  ctx.fillStyle = '#d5e2c6';
  ctx.fillRect(x - s * 10, yb - s * 50, s * 20, s * 18);
  ctx.fillStyle = '#1c2218';
  ctx.fillRect(x - s * 6, yb - s * 44, s * 3.4, s * 2.2);
  ctx.fillRect(x + s * 2.4, yb - s * 44, s * 3.4, s * 2.2);
  ctx.fillStyle = '#efe8da';
  ctx.fillRect(x - s * 8, yb - s * 62, s * 3.2, s * 14);
  ctx.fillRect(x - s * 1.4, yb - s * 68, s * 3.2, s * 20);
  ctx.fillRect(x + s * 5, yb - s * 60, s * 3.2, s * 12);
}

function drawGate(ctx, view, e) {
  const { w, h } = view;
  const p = project(e.x, e.z, w, h);
  const half = (e.w / 2) * w * 0.5 * p.scale;
  const tall = Math.max(28, 86 * p.scale);
  const bad = e.op === 'sub' || e.op === 'div';
  const color = bad ? '#ff4d62' : '#3ad4ff';
  const x = p.sx;
  const top = p.sy - tall;
  ctx.fillStyle = bad ? 'rgba(255, 70, 96, 0.16)' : 'rgba(58, 212, 255, 0.16)';
  ctx.fillRect(x - half, top, half * 2, tall);
  ctx.fillStyle = color;
  const post = Math.max(3, 7 * p.scale);
  ctx.fillRect(x - half, top, post, tall);
  ctx.fillRect(x + half - post, top, post, tall);
  ctx.fillRect(x - half, top, half * 2, post);
  const label = e.op === 'add' ? '+' + e.value : e.op === 'sub' ? '-' + e.value : e.op === 'mul' ? 'x' + e.value : '/' + e.value;
  const px = Math.max(16, Math.round(36 * p.scale));
  ctx.font = '800 ' + px + 'px -apple-system, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, px * 0.16);
  ctx.strokeStyle = 'rgba(10, 12, 18, 0.85)';
  ctx.strokeText(label, x, top + tall * 0.48);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, x, top + tall * 0.48);
}

function drawBarricade(ctx, view, e) {
  const { w, h } = view;
  const p = project(e.x, e.z, w, h);
  const half = (e.w / 2) * w * 0.5 * p.scale;
  const tall = Math.max(16, 48 * p.scale);
  const left = p.sx - half;
  const top = p.sy - tall;
  const planks = 4;
  for (let i = 0; i < planks; i++) {
    ctx.fillStyle = i % 2 ? '#9a6236' : '#c4844c';
    const ph = tall / planks;
    ctx.fillRect(left, top + i * ph, half * 2, ph - 1);
  }
  ctx.fillStyle = '#5c6772';
  const band = Math.max(3, 6 * p.scale);
  ctx.fillRect(left + half * 0.28, top, band, tall);
  ctx.fillRect(left + half * 1.55, top, band, tall);
  ctx.fillStyle = '#d5dbe3';
  const rivet = Math.max(2, 3 * p.scale);
  ctx.fillRect(left + half * 0.28, top + 4, rivet, rivet);
  ctx.fillRect(left + half * 1.55, top + tall - 8, rivet, rivet);
  const hp = Math.ceil(e.hp);
  const px = Math.max(15, Math.round(30 * p.scale));
  ctx.font = '800 ' + px + 'px -apple-system, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(12, 10, 8, 0.9)';
  ctx.strokeText(String(hp), p.sx, top - 2);
  ctx.fillStyle = e.hp < e.maxHp * 0.35 ? '#ffb15a' : '#ffffff';
  ctx.fillText(String(hp), p.sx, top - 2);
}

function drawBoulder(ctx, view, e) {
  const { w, h } = view;
  const p = project(e.x, e.z, w, h);
  const r = Math.max(8, 30 * p.scale);
  drawShadow(ctx, p.sx, p.sy, r * 1.1, r * 0.4);
  ctx.save();
  ctx.translate(p.sx, p.sy - r * 0.85);
  ctx.rotate(view.time * 2.2 + e.id);
  ctx.fillStyle = '#9aa3ae';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, 6.2832);
  ctx.fill();
  ctx.fillStyle = '#6e7784';
  ctx.beginPath();
  ctx.moveTo(-r * 0.2, -r * 0.8);
  ctx.lineTo(r * 0.5, -r * 0.1);
  ctx.lineTo(r * 0.1, r * 0.6);
  ctx.lineTo(-r * 0.6, r * 0.2);
  ctx.fill();
  ctx.restore();
}

function drawSpikes(ctx, view, e) {
  const { w, h } = view;
  const p = project(e.x, e.z, w, h);
  const half = (e.w / 2) * w * 0.5 * p.scale;
  const s = Math.max(6, 16 * p.scale);
  const count = Math.max(3, Math.round(half / (s * 0.7)));
  ctx.fillStyle = '#d5dbe4';
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const x = p.sx - half + t * half * 2;
    ctx.beginPath();
    ctx.moveTo(x, p.sy - s * 2.1);
    ctx.lineTo(x + s * 0.45, p.sy);
    ctx.lineTo(x - s * 0.45, p.sy);
    ctx.fill();
  }
}

function bar(ctx, x, y, bw, bh, frac, fill) {
  ctx.fillStyle = 'rgba(8,10,14,0.7)';
  ctx.fillRect(x, y, bw, bh);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, Math.max(0, bw * frac), bh);
}

export function drawWorld(ctx, view, run, reduceMotion) {
  view.ctx = ctx;
  ensureSky(view);
  const { w, h } = view;
  const travel = run ? run.travel : view.time * 3;
  ctx.save();
  if (!reduceMotion && view.shake > 0.5) {
    ctx.translate((view.time * 40) % view.shake - view.shake * 0.5, 0);
  }
  drawRoad(ctx, view, travel);
  if (!run) {
    ctx.restore();
    return;
  }

  const phaseBase = reduceMotion ? 0 : view.time * 9;
  const squadN = run.squad > 0 && run.status !== 'lost' ? layoutSquad(view, run) : 0;
  QUEUE.length = 0;
  for (let i = 0; i < squadN; i++) QUEUE.push(view.formation[i]);
  const ents = run.entities;
  for (let i = 0; i < ents.length; i++) {
    const e = ents[i];
    if (!e.alive || e.z < -0.4 || e.z > 62) continue;
    QUEUE.push(e);
  }
  QUEUE.sort(byFar);

  for (let i = 0; i < QUEUE.length; i++) {
    const e = QUEUE[i];
    if (e.kind === 'soldier') {
      const p = project(e.x, e.z, w, h);
      const s = 2.25 * p.scale;
      if (s < 0.45) continue;
      drawSoldier(ctx, p.sx, p.sy, s, phaseBase + e.i, e.variant);
    } else if (e.kind === 'zombie') {
      const p = project(e.x, e.z, w, h);
      const s = 2.35 * p.scale;
      if (s < 0.4) continue;
      drawZombie(ctx, p.sx, p.sy, s, phaseBase * 0.7 + e.id);
    } else if (e.kind === 'brute') {
      const p = project(e.x, e.z, w, h);
      const s = 4.8 * p.scale;
      if (s < 0.5) continue;
      drawBrute(ctx, p.sx, p.sy, s, phaseBase * 0.55 + e.id);
      if (s > 1.6 && e.maxHp) {
        const bw = Math.max(36, 70 * p.scale);
        bar(ctx, p.sx - bw / 2, p.sy - s * 46, bw, Math.max(5, 8 * p.scale), e.hp / e.maxHp, '#f0a35a');
      }
    } else if (e.kind === 'boss') {
      const p = project(e.x, e.z, w, h);
      const s = 7.4 * p.scale;
      if (s < 0.6) continue;
      drawBoss(ctx, p.sx, p.sy, s, view.time * 2 + 1);
    } else if (e.kind === 'gate') {
      drawGate(ctx, view, e);
    } else if (e.kind === 'barricade') {
      drawBarricade(ctx, view, e);
    } else if (e.kind === 'boulder') {
      drawBoulder(ctx, view, e);
    } else if (e.kind === 'spike') {
      drawSpikes(ctx, view, e);
    }
  }

  ctx.strokeStyle = 'rgba(255, 196, 120, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  let boltOn = false;
  for (let i = 0; i < BOLTS; i++) {
    const b = view.bolts[i];
    if (!b.on) continue;
    const a = project(b.x, b.z, w, h);
    const t = project(b.tx, b.tz, w, h);
    ctx.moveTo(a.sx, a.sy - 16 * a.scale);
    ctx.lineTo(t.sx, t.sy);
    boltOn = true;
  }
  if (boltOn) ctx.stroke();

  for (let i = 0; i < PARTS; i++) {
    const p = view.parts[i];
    if (!p.on) continue;
    const at = project(p.x, p.z, w, h);
    const alpha = p.life / p.max;
    if (alpha <= 0) continue;
    const rad = Math.max(2, p.r * (1.2 - alpha) * (0.6 + at.scale));
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.fillRect(at.sx - rad, at.sy + p.yoff - rad, rad * 2, rad * 2);
  }
  ctx.globalAlpha = 1;

  ctx.font = '800 22px -apple-system, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < FLOATS; i++) {
    const f = view.floats[i];
    if (!f.on) continue;
    const at = project(f.x, f.z, w, h);
    ctx.globalAlpha = Math.max(0, f.life / f.max);
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10,12,16,0.8)';
    ctx.strokeText(f.text, at.sx, at.sy + f.yoff);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, at.sx, at.sy + f.yoff);
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}

function byFar(a, b) {
  return b.z - a.z;
}
