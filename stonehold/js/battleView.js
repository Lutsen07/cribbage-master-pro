/** Portrait battlefield. Drawing only; rules live in battleSim.js. */

import { PLAYER_HALF, SPELLS, STEP, createBattle, stepBattle, tryCommand } from "./battleSim.js";
import { TROOP_KEYS, UNITS } from "./data.js";

const RATE_CAP = 3;
const SHORT = {
  guardsman: "Guard",
  archer: "Archer",
  rider: "Rider",
  catapult: "Siege",
  titan: "Titan",
  drake: "Drake",
  elemental: "Mage",
};
const OFFSETS = [[0, 0], [-18, -6], [18, -4], [-12, 16], [14, 14], [2, -18]];

let running = false;
let paused = false;
let frame = 0;
let stopCurrent = null;
const sprites = new Map();

export function battleViewRunning() {
  return running;
}

export function setBattlePaused(next) {
  paused = !!next;
}

export function startBattleView(state, speed, hooks) {
  if (running || !state.liveBattle?.setup) return;
  running = true;
  paused = document.visibilityState === "hidden";
  const battle = createBattle(state.liveBattle.setup);
  const rate = Math.max(1, Math.min(RATE_CAP, Number(speed) || 1));
  const root = document.createElement("div");
  root.id = "battle-root";
  root.innerHTML = battleShell(battle);
  document.body.appendChild(root);
  const canvas = root.querySelector("[data-testid='battle-canvas']");
  const ctx = canvas.getContext("2d");
  let armed = null;
  let ghost = null;
  const flashes = [];
  const shots = pool(48);
  const sparks = pool(64);
  const floats = pool(36);
  const bodies = [];
  const seenFire = new Map();
  const seenHp = new Map();
  const seenBorn = new Map();
  let wallHp = battle.wall ? battle.wall.hp : 0;
  let ground = null;
  let last = performance.now();
  let acc = 0;
  let nextUi = 0;

  const onVis = () => {
    paused = document.visibilityState === "hidden";
    last = performance.now();
  };
  document.addEventListener("visibilitychange", onVis);

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(1.25, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    ground = ctx.createLinearGradient(0, 0, 0, canvas.height);
    ground.addColorStop(0, "#7f97a4");
    ground.addColorStop(0.42, "#cbb892");
    ground.addColorStop(1, "#5f8a58");
  }
  resize();
  window.addEventListener("resize", resize);

  function fieldPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 100,
      y: ((event.clientY - rect.top) / rect.height) * 100,
    };
  }

  canvas.addEventListener("pointermove", (event) => {
    ghost = fieldPoint(event);
  });
  canvas.addEventListener("click", (event) => {
    const point = fieldPoint(event);
    ghost = point;
    if (!armed) return;
    const before = new Map(battle.squads.map((squad) => [squad.id, squad.hp]));
    const command = armed.kind === "spell"
      ? { type: "spell", spell: armed.spell, x: point.x, y: point.y, time: battle.time }
      : { type: "drop", unit: armed.unit, x: point.x, y: point.y, time: battle.time };
    const result = tryCommand(battle, command);
    if (!result.ok) {
      hooks.onError(result.error);
      return;
    }
    state.liveBattle.commands.push(command);
    const until = performance.now() + 1100;
    flashes.push({ kind: command.spell || "drop", x: point.x, y: point.y, until, born: performance.now() });
    if (command.type === "spell") {
      for (const squad of battle.squads) {
        const delta = squad.hp - (before.get(squad.id) ?? squad.hp);
        if (Math.abs(delta) > 1) {
          take(floats, {
            text: `${delta > 0 ? "+" : ""}${Math.round(delta)}`,
            x: squad.x,
            y: squad.y,
            color: delta > 0 ? "#b6f0c0" : "#ffd0b0",
            until: performance.now() + 900,
          });
        }
      }
    }
    if (command.type === "drop") puff(sparks, point.x, point.y);
    armed = null;
    root.querySelectorAll(".spell, .reserve").forEach((button) => button.classList.remove("armed"));
    refreshReserve();
    hooks.onChange();
  });

  root.querySelectorAll("[data-spell]").forEach((button) => {
    button.addEventListener("click", () => {
      if (button.disabled) return;
      armed = { kind: "spell", spell: button.dataset.spell };
      root.querySelectorAll(".spell, .reserve").forEach((el) => el.classList.remove("armed"));
      button.classList.add("armed");
    });
  });
  root.querySelectorAll("[data-reserve]").forEach((button) => {
    button.addEventListener("click", () => {
      armed = { kind: "drop", unit: button.dataset.reserve };
      root.querySelectorAll(".spell, .reserve").forEach((el) => el.classList.remove("armed"));
      button.classList.add("armed");
    });
  });

  function refreshReserve() {
    for (const key of TROOP_KEYS) {
      const button = root.querySelector(`[data-reserve="${key}"]`);
      if (!button) continue;
      const count = battle.reserve[key] || 0;
      button.hidden = count <= 0;
      const label = button.querySelector("span");
      if (label) label.textContent = `${count} left`;
    }
  }

  function updateButtons() {
    for (const spell of Object.values(SPELLS)) {
      const button = root.querySelector(`[data-spell="${spell.id}"]`);
      if (!button) continue;
      const left = battle.cooldowns[spell.id] || 0;
      const pct = left <= 0 ? 0 : Math.min(100, (left / spell.cooldown) * 100);
      button.style.setProperty("--p", String(pct));
      button.dataset.cooling = left > 0.05 ? "1" : "0";
      button.disabled = (spell.needsDrake && !battle.withDragon) || left > 0.05;
    }
  }

  function noteChanges() {
    const now = performance.now();
    if (battle.wall && wallHp - battle.wall.hp > 8) {
      puff(sparks, 20 + (battle.time * 13) % 60, battle.wall.y);
      wallHp = battle.wall.hp;
    }
    for (const squad of battle.squads) {
      if (!seenBorn.has(squad.id)) seenBorn.set(squad.id, now);
      if (!seenHp.has(squad.id)) seenHp.set(squad.id, squad.hp);
      else {
        const prev = seenHp.get(squad.id);
        if (squad.hp < prev - 0.5 && squad.alive) {
          take(floats, {
            text: `-${Math.max(1, Math.round(prev - squad.hp))}`,
            x: squad.x,
            y: squad.y - 4,
            color: "#ffe1c4",
            until: now + 700,
          });
          take(sparks, { x: squad.x, y: squad.y, vx: 0, vy: -8, life: now + 280, color: "#fff2d8" });
        }
        if (!squad.alive && prev > 0) {
          bodies.push({ type: squad.type, side: squad.side, x: squad.x, y: squad.y, until: now + 1400 });
          if (bodies.length > 24) bodies.shift();
        }
        seenHp.set(squad.id, squad.hp);
      }
      if (!seenFire.has(squad.id)) seenFire.set(squad.id, squad.firedAt);
      else if (squad.firedAt !== seenFire.get(squad.id)) {
        seenFire.set(squad.id, squad.firedAt);
        const kind = squad.type === "catapult" ? "stone"
          : squad.type === "archer" || squad.type === "drake" || squad.type === "elemental" ? "shot"
            : "swing";
        take(shots, {
          kind,
          x: squad.x,
          y: squad.y,
          tx: squad.aimX,
          ty: squad.aimY,
          born: now,
          life: kind === "stone" ? 520 : 280,
        });
      }
    }
  }

  function draw() {
    const w = canvas.width;
    const h = canvas.height;
    if (w < 2 || h < 2) return;
    const now = performance.now();
    ctx.fillStyle = ground || "#8ea4b0";
    ctx.fillRect(0, 0, w, h);
    const split = (PLAYER_HALF / 100) * h;
    ctx.fillStyle = "rgba(74, 110, 62, 0.35)";
    ctx.fillRect(0, split, w, h - split);
    ctx.strokeStyle = "rgba(255, 248, 230, 0.55)";
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(0, split);
    ctx.lineTo(w, split);
    ctx.stroke();
    ctx.setLineDash([]);
    if (battle.wall) drawWall(ctx, w, h, battle.wall);
    const keep = bodies.filter((body) => body.until > now);
    bodies.length = 0;
    bodies.push(...keep);
    ctx.globalAlpha = 0.45;
    for (const body of bodies) {
      blit(ctx, body.type, body.side, (body.x / 100) * w, (body.y / 100) * h, 16 * (w / 390), 0.5);
    }
    ctx.globalAlpha = 1;
    for (const squad of battle.squads) {
      if (!squad.alive) continue;
      drawCluster(ctx, squad, w, h, now, seenBorn.get(squad.id) || now, battle.time);
    }
    drawShots(ctx, shots, w, h, now);
    drawSparks(ctx, sparks, w, h, now);
    for (const flash of flashes) {
      if (flash.until < now) continue;
      drawSpell(ctx, flash, w, h, now);
    }
    drawFloats(ctx, floats, w, h, now);
    if (ghost && armed) {
      ctx.beginPath();
      ctx.lineWidth = 3;
      ctx.strokeStyle = armed.kind === "drop" && ghost.y < PLAYER_HALF ? "#ffb4a8" : "#fff6df";
      ctx.arc((ghost.x / 100) * w, (ghost.y / 100) * h, w * 0.055, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = "#f6edd9";
    ctx.font = `${Math.max(16, Math.round(w * 0.04))}px Georgia, serif`;
    ctx.fillText("Their ground", 16, 36);
    ctx.fillText("Your ground", 16, h - 18);
  }

  function loop(now) {
    if (!running) return;
    if (!paused && !battle.over) {
      const wallDt = Math.min(0.05, (now - last) / 1000);
      last = now;
      acc += wallDt * rate;
      let steps = 0;
      while (acc >= STEP && steps < 8 && !battle.over) {
        stepBattle(battle, STEP);
        acc -= STEP;
        steps += 1;
      }
      noteChanges();
      if (now >= nextUi) {
        updateButtons();
        nextUi = now + 120;
      }
      if (battle.over) {
        const finished = battle;
        shutdown();
        hooks.onEnd(finished);
        return;
      }
    } else {
      last = now;
    }
    draw();
    frame = requestAnimationFrame(loop);
  }

  function shutdown() {
    running = false;
    cancelAnimationFrame(frame);
    document.removeEventListener("visibilitychange", onVis);
    window.removeEventListener("resize", resize);
    root.remove();
    stopCurrent = null;
  }
  stopCurrent = shutdown;
  frame = requestAnimationFrame(loop);
}

export function stopBattleView() {
  if (stopCurrent) stopCurrent();
  running = false;
}

function battleShell(battle) {
  const spells = Object.values(SPELLS).map((spell) => {
    const locked = spell.needsDrake && !battle.withDragon;
    const name = spell.id === "breath" ? "Breath" : spell.name;
    return `<button type="button" class="spell" data-spell="${spell.id}" data-testid="spell-${spell.id}" ${locked ? "disabled" : ""}>
      <i class="ring"></i>
      <strong>${name}</strong>
      <em>${locked ? "Resting" : "Ready"}</em>
    </button>`;
  }).join("");
  const reserves = TROOP_KEYS.filter((key) => (battle.reserve[key] || 0) > 0).map((key) => `
    <button type="button" class="reserve" data-reserve="${key}" data-testid="reserve-${key}">
      <strong>${SHORT[key]}</strong>
      <span>${battle.reserve[key]} left</span>
    </button>`).join("");
  return `
    <p class="battle-title">Live battle</p>
    <canvas data-testid="battle-canvas"></canvas>
    <div class="battle-bar" data-testid="battle-bar">
      <div class="spell-row">${spells}</div>
      <div class="reserve-row">${reserves || `<p class="reserve-empty">No reserves held back.</p>`}</div>
    </div>`;
}

function pool(size) {
  return Array.from({ length: size }, () => ({ alive: false }));
}

function take(list, fields) {
  const slot = list.find((item) => !item.alive) || list[0];
  Object.assign(slot, fields, { alive: true });
  return slot;
}

function puff(sparks, x, y) {
  const now = performance.now();
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2;
    take(sparks, {
      x, y,
      vx: Math.cos(angle) * 18,
      vy: Math.sin(angle) * 12 - 6,
      life: now + 500,
      color: i % 2 ? "#efe2c8" : "#c4a46a",
    });
  }
}

function sprite(type, side) {
  const key = `${type}:${side}`;
  if (sprites.has(key)) return sprites.get(key);
  const canvas = document.createElement("canvas");
  canvas.width = 72;
  canvas.height = 72;
  const g = canvas.getContext("2d");
  const cloth = side === "player" ? "#e0903a" : "#1f4f78";
  const skin = side === "player" ? "#f6d7b0" : "#e7c2a8";
  const metal = side === "player" ? "#f7f1e4" : "#c5d4e4";
  const ink = side === "player" ? "#3a2416" : "#0e1c2c";
  g.lineCap = "round";
  g.lineJoin = "round";
  g.translate(36, 40);
  paintFigure(g, type, cloth, skin, metal, ink);
  sprites.set(key, canvas);
  return canvas;
}

function paintFigure(g, type, cloth, skin, metal, ink) {
  g.strokeStyle = ink;
  g.lineWidth = 4;
  if (type === "archer") {
    g.strokeStyle = "#6b4224";
    g.lineWidth = 4;
    g.beginPath();
    g.arc(10, 0, 18, -1.3, 1.3);
    g.stroke();
    g.beginPath();
    g.moveTo(10, -18);
    g.lineTo(10, 18);
    g.stroke();
    g.fillStyle = cloth;
    g.fillRect(-10, -6, 16, 26);
    g.fillStyle = skin;
    g.beginPath();
    g.arc(-2, -16, 9, 0, 6.3);
    g.fill();
  } else if (type === "rider") {
    g.fillStyle = cloth;
    g.beginPath();
    g.ellipse(0, 8, 24, 12, 0, 0, 6.3);
    g.fill();
    g.stroke();
    g.strokeStyle = ink;
    g.beginPath();
    g.moveTo(-16, 14);
    g.lineTo(-20, 28);
    g.moveTo(14, 14);
    g.lineTo(18, 28);
    g.moveTo(-18, 4);
    g.lineTo(16, 2);
    g.stroke();
    g.fillStyle = skin;
    g.fillRect(-6, -18, 14, 16);
    g.beginPath();
    g.arc(2, -24, 8, 0, 6.3);
    g.fill();
  } else if (type === "catapult") {
    g.strokeStyle = "#5c4632";
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(-20, 14);
    g.lineTo(2, -22);
    g.lineTo(22, 14);
    g.stroke();
    g.fillStyle = "#6e6256";
    g.fillRect(-16, 8, 32, 8);
    g.fillStyle = metal;
    g.beginPath();
    g.arc(-14, 18, 7, 0, 6.3);
    g.arc(14, 18, 7, 0, 6.3);
    g.fill();
    g.fillStyle = "#5a5148";
    g.beginPath();
    g.arc(4, -24, 7, 0, 6.3);
    g.fill();
  } else if (type === "titan") {
    g.fillStyle = cloth;
    g.fillRect(-22, -6, 44, 30);
    g.strokeRect(-22, -6, 44, 30);
    g.fillStyle = skin;
    g.beginPath();
    g.arc(0, -18, 14, 0, 6.3);
    g.fill();
    g.strokeStyle = ink;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(-16, 24);
    g.lineTo(-16, 32);
    g.moveTo(16, 24);
    g.lineTo(16, 32);
    g.stroke();
  } else if (type === "drake") {
    g.fillStyle = "#c45a28";
    g.beginPath();
    g.moveTo(-26, 6);
    g.lineTo(-4, -10);
    g.lineTo(18, -28);
    g.lineTo(8, 0);
    g.lineTo(26, 10);
    g.lineTo(-2, 14);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = "#f2d07a";
    g.beginPath();
    g.arc(16, -22, 3, 0, 6.3);
    g.fill();
  } else if (type === "elemental") {
    g.fillStyle = cloth;
    g.globalAlpha = 0.92;
    g.beginPath();
    g.moveTo(0, -28);
    g.bezierCurveTo(24, -12, 20, 20, 0, 26);
    g.bezierCurveTo(-22, 18, -22, -8, 0, -28);
    g.fill();
    g.globalAlpha = 1;
    g.stroke();
    g.fillStyle = metal;
    g.beginPath();
    g.arc(-2, -2, 6, 0, 6.3);
    g.fill();
  } else {
    g.fillStyle = metal;
    g.beginPath();
    g.moveTo(-24, -6);
    g.lineTo(-8, -22);
    g.lineTo(-6, 18);
    g.lineTo(-24, 12);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = cloth;
    g.fillRect(-4, -8, 16, 28);
    g.fillStyle = skin;
    g.beginPath();
    g.arc(4, -18, 9, 0, 6.3);
    g.fill();
    g.strokeStyle = "#6b4224";
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(14, 24);
    g.lineTo(22, -28);
    g.stroke();
    g.fillStyle = metal;
    g.beginPath();
    g.moveTo(18, -28);
    g.lineTo(26, -24);
    g.lineTo(22, -34);
    g.closePath();
    g.fill();
  }
}

function blit(ctx, type, side, x, y, size) {
  ctx.drawImage(sprite(type, side), x - size / 2, y - size * 0.7, size, size);
}

function drawCluster(ctx, squad, w, h, now, born, simTime) {
  const x = (squad.x / 100) * w;
  const y = (squad.y / 100) * h;
  const frac = Math.max(0, squad.hp / squad.maxHp);
  const full = Math.max(3, Math.min(6, (squad.count || 1) + 2));
  const bodies = Math.max(1, Math.round(full * frac));
  const grow = Math.min(1, (now - born) / 180);
  const scale = w / 390;
  const size = (squad.type === "titan" ? 52 : squad.type === "drake" ? 46 : squad.type === "catapult" ? 42 : 40)
    * scale * (0.82 + grow * 0.18);
  const lunge = simTime - squad.firedAt < 0.18 ? (squad.side === "player" ? -7 : 7) * scale : 0;
  const drop = (1 - grow) * 22 * scale;
  ctx.fillStyle = "rgba(20, 16, 10, 0.28)";
  ctx.beginPath();
  ctx.ellipse(x, y + 8 * scale, size * 0.55, 4 * scale, 0, 0, 6.3);
  ctx.fill();
  for (let i = 0; i < bodies; i += 1) {
    const slot = OFFSETS[i % OFFSETS.length];
    blit(ctx, squad.type, squad.side, x + slot[0] * scale, y + slot[1] * scale + lunge - drop, size, 1);
  }
  if (simTime < squad.slowUntil) {
    ctx.strokeStyle = "#6fbf78";
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + simTime;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * 4 * scale, y + Math.sin(a) * 4 * scale);
      ctx.quadraticCurveTo(
        x + Math.cos(a + 0.8) * 14 * scale,
        y + 6 * scale,
        x + Math.cos(a) * 18 * scale,
        y + 12 * scale,
      );
      ctx.stroke();
    }
  }
  const bar = 28 * (w / 390);
  ctx.fillStyle = "rgba(20, 14, 10, 0.45)";
  ctx.fillRect(x - bar / 2, y - size * 0.85, bar, 4);
  ctx.fillStyle = frac > 0.45 ? "#3fba6a" : "#e15b4c";
  ctx.fillRect(x - bar / 2, y - size * 0.85, bar * frac, 4);
}

function drawWall(ctx, w, h, wall) {
  const y = (wall.y / 100) * h;
  const frac = Math.max(0, Math.min(1, wall.hp / wall.maxHp));
  const blocks = 10;
  const bw = w / blocks;
  const baseH = Math.max(34, h * 0.085);
  for (let i = 0; i < blocks; i += 1) {
    const wobble = ((i * 5) % 7) / 7;
    const gone = frac < (i + 0.35) / (blocks + 1);
    if (gone) {
      ctx.fillStyle = "#6a5e52";
      ctx.fillRect(i * bw + 4, y + 6, bw * 0.55, 7);
      continue;
    }
    const cracked = frac < 1 - (i / blocks) * 0.85;
    const bh = baseH * (cracked ? 0.55 + wobble * 0.15 : 1);
    ctx.fillStyle = i % 2 ? "#9a9084" : "#6e655c";
    ctx.fillRect(i * bw + 1, y - bh, bw - 2, bh + 12);
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.fillRect(i * bw + 2, y - bh, 3, bh);
    if (!cracked) {
      ctx.fillStyle = "#b7aa9c";
      ctx.fillRect(i * bw + 3, y - bh - 9, bw * 0.38, 9);
    } else {
      ctx.strokeStyle = "rgba(28, 16, 10, 0.85)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(i * bw + 6, y - bh + 4);
      ctx.lineTo(i * bw + bw * 0.45, y - bh * 0.4);
      ctx.lineTo(i * bw + bw * 0.3, y + 4);
      ctx.stroke();
    }
  }
}

function drawShots(ctx, shots, w, h, now) {
  for (const shot of shots) {
    if (!shot.alive) continue;
    const t = (now - shot.born) / shot.life;
    if (t >= 1) {
      shot.alive = false;
      continue;
    }
    const x = (shot.x + (shot.tx - shot.x) * t) / 100 * w;
    const y = (shot.y + (shot.ty - shot.y) * t) / 100 * h - Math.sin(t * Math.PI) * (shot.kind === "stone" ? 28 : 0);
    if (shot.kind === "stone") {
      ctx.fillStyle = "#4e4942";
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, 6.3);
      ctx.fill();
      ctx.strokeStyle = "rgba(90, 80, 70, 0.45)";
      ctx.beginPath();
      ctx.moveTo(x - 10, y + 8);
      ctx.quadraticCurveTo(x, y - 16, x + 8, y + 6);
      ctx.stroke();
    } else if (shot.kind === "shot") {
      ctx.strokeStyle = "#f6edd9";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 10, y + 4);
      ctx.stroke();
    } else {
      ctx.strokeStyle = "rgba(255, 236, 210, 0.95)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, 12, -1.1 + t, 0.7 + t);
      ctx.stroke();
    }
    if (t > 0.72) {
      ctx.fillStyle = `rgba(255, 244, 220, ${(1 - t) * 2.2})`;
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, 6.3);
      ctx.fill();
    }
  }
}

function drawSparks(ctx, sparks, w, h, now) {
  for (const spark of sparks) {
    if (!spark.alive) continue;
    const age = (spark.life - now) / 500;
    if (age <= 0) {
      spark.alive = false;
      continue;
    }
    const x = (spark.x / 100) * w + (spark.vx || 0) * (1 - age);
    const y = (spark.y / 100) * h + (spark.vy || 0) * (1 - age);
    ctx.globalAlpha = age;
    ctx.fillStyle = spark.color || "#efe2c8";
    ctx.fillRect(x, y, 3, 3);
    ctx.globalAlpha = 1;
  }
}

function drawFloats(ctx, floats, w, h, now) {
  ctx.font = `700 ${Math.max(16, Math.round(w * 0.04))}px sans-serif`;
  for (const item of floats) {
    if (!item.alive) continue;
    const age = (item.until - now) / 900;
    if (age <= 0) {
      item.alive = false;
      continue;
    }
    ctx.globalAlpha = Math.min(1, age);
    ctx.fillStyle = item.color;
    ctx.fillText(item.text, (item.x / 100) * w, (item.y / 100) * h - (1 - age) * 24);
    ctx.globalAlpha = 1;
  }
}

function drawSpell(ctx, flash, w, h, now) {
  const t = (now - flash.born) / (flash.until - flash.born);
  const x = (flash.x / 100) * w;
  const y = (flash.y / 100) * h;
  if (flash.kind === "breath") {
    const sx = -30 + (x + 40) * Math.min(1, t * 1.4);
    const sy = y - 70 + 50 * t;
    blit(ctx, "drake", "player", sx, sy, 54 * (w / 390), 1);
    const grad = ctx.createLinearGradient(sx, sy, x, y + 30);
    grad.addColorStop(0, `rgba(255, 220, 90, ${0.25 + (1 - t) * 0.55})`);
    grad.addColorStop(1, `rgba(190, 40, 12, ${0.15 + (1 - t) * 0.5})`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(x - 48, y + 26);
    ctx.lineTo(x + 48, y + 10);
    ctx.closePath();
    ctx.fill();
  } else if (flash.kind === "mend") {
    ctx.fillStyle = `rgba(80, 190, 100, ${(1 - t) * 0.4})`;
    ctx.beginPath();
    ctx.arc(x, y, w * 0.16, 0, 6.3);
    ctx.fill();
    ctx.strokeStyle = `rgba(226, 255, 214, ${1 - t})`;
    ctx.lineWidth = 3;
    for (const [dx, dy] of [[0, -6], [-26, 8], [28, 4], [6, 26]]) {
      ctx.beginPath();
      ctx.moveTo(x + dx - 7, y + dy);
      ctx.lineTo(x + dx + 7, y + dy);
      ctx.moveTo(x + dx, y + dy - 7);
      ctx.lineTo(x + dx, y + dy + 7);
      ctx.stroke();
    }
  } else if (flash.kind === "root") {
    ctx.strokeStyle = `rgba(42, 110, 52, ${1 - t * 0.3})`;
    ctx.lineWidth = 3;
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * 6, y + Math.sin(a) * 6);
      ctx.quadraticCurveTo(
        x + Math.cos(a + 0.6) * 22,
        y + Math.sin(a) * 16,
        x + Math.cos(a) * (30 + t * 16),
        y + Math.sin(a) * (26 + t * 10),
      );
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = `rgba(214, 176, 96, ${(1 - t) * 0.55})`;
    ctx.beginPath();
    ctx.ellipse(x, y + 10, 16 + t * 34, 7 + t * 8, 0, 0, 6.3);
    ctx.fill();
    ctx.fillStyle = `rgba(90, 70, 40, ${(1 - t) * 0.35})`;
    ctx.beginPath();
    ctx.ellipse(x, y + 6, 10 + t * 18, 4, 0, 0, 6.3);
    ctx.fill();
  }
}
