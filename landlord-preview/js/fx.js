import { playSound } from "./audio.js?v=polish9y";
import { castSvg, shortFor } from "./cast.js?v=polish9y";
import { SPACES, GROUPS } from "./data.js?v=polish9y";

let shortTimer = 0;
let shortRetry = 0;
let queuedShort = null;
let cardHold = false;
let shortEpoch = 0;

export function prefersFewer() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function cardFlipPending() {
  return cardHold;
}

function reduced(fewer) {
  return !!(fewer || prefersFewer());
}

function chipPoint(playerId) {
  const el = document.querySelector(`[data-player="${playerId}"] .cash`) || document.querySelector(`[data-player="${playerId}"]`);
  if (!el) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

function spacePoint(index) {
  const el = document.querySelector(`[data-space="${index}"]`);
  if (!el) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

function jailPoint() {
  const box = document.querySelector('[data-space="10"] .jail-box') || document.querySelector('[data-space="10"]');
  if (!box) return { x: 48, y: window.innerHeight - 48, w: 72, h: 64 };
  const r = box.getBoundingClientRect();
  return {
    x: r.left + r.width / 2,
    y: r.top + r.height / 2,
    w: Math.max(56, r.width),
    h: Math.max(48, r.height),
  };
}

function visitPoint() {
  const strip = document.querySelector('[data-space="10"] .jail-strip') || document.querySelector('[data-space="10"]');
  if (!strip) return { x: 86, y: window.innerHeight - 28 };
  const r = strip.getBoundingClientRect();
  return { x: r.left + r.width * 0.72, y: r.top + r.height / 2 };
}

function fitJailBars(bars) {
  const at = jailPoint();
  place(bars, at);
  bars.style.width = `${Math.round(at.w + 8)}px`;
  bars.style.height = `${Math.round(at.h + 6)}px`;
  return at;
}

function followJailBars(bars, ms) {
  const start = performance.now();
  const tick = () => {
    if (!bars.isConnected) return;
    fitJailBars(bars);
    if (bars.isConnected && performance.now() - start < ms + 400) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function afterPaint(fn) {
  let done = false;
  const run = () => {
    if (done) return;
    done = true;
    fn();
  };
  requestAnimationFrame(() => requestAnimationFrame(run));
  window.setTimeout(run, 120);
}

function dropJailBars(lift, ms) {
  const host = layer();
  if (!host) return jailPoint();
  host.querySelectorAll(".fx-bars").forEach((node) => node.remove());
  const bars = document.createElement("div");
  bars.className = lift ? "fx-bars lift" : "fx-bars";
  bars.innerHTML = "<i></i><i></i><i></i><i></i><i></i><i></i>";
  const at = fitJailBars(bars);
  host.appendChild(bars);
  followJailBars(bars, ms);
  afterPaint(() => window.setTimeout(() => bars.remove(), ms));
  return at;
}

function onScreen(point, pad = 108) {
  return {
    x: Math.min(window.innerWidth - pad, Math.max(pad, point.x)),
    y: Math.min(window.innerHeight - pad, Math.max(pad, point.y)),
  };
}

function inward(point, pad = 120) {
  const cx = window.innerWidth * 0.52;
  const cy = window.innerHeight * 0.46;
  return onScreen({
    x: point.x + (cx - point.x) * 0.34,
    y: point.y + (cy - point.y) * 0.34,
  }, pad);
}

export function clearFx() {
  const host = layer();
  if (host) host.innerHTML = "";
}

function layer() {
  return document.getElementById("fx-layer");
}

function deedCard(spaceIndex) {
  const sp = SPACES[spaceIndex] || SPACES[1];
  const group = sp.group && GROUPS[sp.group];
  const rent = sp.rents ? sp.rents[0] : (sp.price ? Math.round(sp.price / 2) : "");
  const node = document.createElement("div");
  node.className = "fx-deed";
  node.style.setProperty("--g", group?.color || "#6b3a2a");
  node.innerHTML = `<div class="fx-deed-inner"><div class="fx-deed-face"><i></i><strong>${sp.name}</strong><span>Rent $${rent}</span><em>$${sp.price || ""}</em></div><div class="fx-deed-back" aria-hidden="true"></div></div>`;
  return node;
}

function place(node, point) {
  node.style.left = `${point.x}px`;
  node.style.top = `${point.y}px`;
}

function arc(node, from, to, ms, lift, spin, endScale = 0.86) {
  place(node, from);
  const mid = onScreen({
    x: (from.x + to.x) / 2,
    y: Math.min(from.y, to.y) - lift,
  }, 42);
  node.animate([
    { transform: "translate(-50%, -50%) scale(1) rotate(-8deg)", offset: 0 },
    { transform: `translate(calc(-50% + ${mid.x - from.x}px), calc(-50% + ${mid.y - from.y}px)) scale(1.06) rotate(${spin}deg)`, offset: 0.52 },
    { transform: `translate(calc(-50% + ${to.x - from.x}px), calc(-50% + ${to.y - from.y}px)) scale(${endScale}) rotate(0deg)`, offset: 1 },
  ], { duration: ms, easing: "cubic-bezier(.2,.85,.25,1)", fill: "forwards" });
}

function arcVia(node, from, via, to, ms, spin, endScale = 0.92) {
  place(node, from);
  const mid = onScreen(via, 72);
  node.animate([
    { transform: "translate(-50%, -50%) scale(0.82) rotate(-10deg)", offset: 0 },
    { transform: `translate(calc(-50% + ${mid.x - from.x}px), calc(-50% + ${mid.y - from.y}px)) scale(1.08) rotate(${spin}deg)`, offset: 0.48 },
    { transform: `translate(calc(-50% + ${to.x - from.x}px), calc(-50% + ${to.y - from.y}px)) scale(${endScale}) rotate(0deg)`, offset: 1 },
  ], { duration: ms, easing: "cubic-bezier(.2,.85,.25,1)", fill: "forwards" });
}

function sparkle(point) {
  const host = layer();
  if (!host) return;
  const ring = document.createElement("i");
  ring.className = "fx-spark-ring";
  ring.style.left = `${point.x}px`;
  ring.style.top = `${point.y}px`;
  host.appendChild(ring);
  ring.animate([
    { transform: "translate(-50%, -50%) scale(0.3) rotate(0deg)", opacity: 1 },
    { transform: "translate(-50%, -50%) scale(1.7) rotate(28deg)", opacity: 0 },
  ], { duration: 520, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" });
  window.setTimeout(() => ring.remove(), 540);
  for (let i = 0; i < 16; i++) {
    const bit = document.createElement("i");
    bit.className = "fx-spark";
    bit.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="12,1 14.8,8.4 23,9.2 16.8,14.2 18.8,22.4 12,18.1 5.2,22.4 7.2,14.2 1,9.2 9.2,8.4" fill="#f0b429" stroke="#fff4c4" stroke-width="1.4"/></svg>`;
    bit.style.left = `${point.x}px`;
    bit.style.top = `${point.y}px`;
    const ang = (Math.PI * 2 * i) / 16;
    const dist = 78 + (i % 3) * 18;
    bit.animate([
      { transform: "translate(-50%, -50%) scale(0.35) rotate(0deg)", opacity: 1 },
      { transform: `translate(calc(-50% + ${Math.cos(ang) * dist}px), calc(-50% + ${Math.sin(ang) * dist}px)) scale(1.45) rotate(80deg)`, opacity: 0 },
    ], { duration: 560, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" });
    host.appendChild(bit);
    window.setTimeout(() => bit.remove(), 580);
  }
}

function coinNode() {
  const node = document.createElement("i");
  node.className = "fx-coin";
  node.innerHTML = "<b>$</b>";
  return node;
}

function coinStream(from, to, count) {
  const host = layer();
  if (!host) return;
  const n = Math.max(8, Math.min(12, count));
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  let nx = -dy / len;
  let ny = dx / len;
  const midX = (from.x + to.x) / 2;
  const midY = (from.y + to.y) / 2;
  if (nx * (window.innerWidth * 0.55 - midX) + ny * (window.innerHeight * 0.45 - midY) < 0) {
    nx = -nx;
    ny = -ny;
  }
  for (let i = 0; i < n; i++) {
    const coin = coinNode();
    host.appendChild(coin);
    const lane = i - (n - 1) / 2;
    const start = onScreen({ x: from.x + nx * lane * 22, y: from.y + ny * lane * 22 }, 28);
    const end = onScreen({ x: to.x + nx * lane * 16, y: to.y + ny * lane * 16 }, 28);
    place(coin, start);
    coin.style.opacity = "1";
    const delay = i * 26;
    window.setTimeout(() => {
      arc(coin, start, end, 780, 92 + (i % 4) * 12 + Math.abs(lane) * 8, lane * 11, 0.88);
      window.setTimeout(() => coin.remove(), 820);
    }, delay);
  }
}

function tickCash(playerId, from, to, ms) {
  const start = performance.now();
  const paint = (value, done) => {
    window.__landlordCashTick?.(playerId, value, done);
    const el = document.querySelector(`[data-player="${playerId}"] .cash`);
    if (!el) return;
    const delta = el.querySelector(".cash-delta");
    el.textContent = `$${value}`;
    if (delta) el.appendChild(delta);
    const banner = document.querySelector("#banner .cash");
    if (banner && document.querySelector(`[data-player="${playerId}"].current`)) banner.textContent = `$${value}`;
  };
  paint(from, false);
  const step = (now) => {
    const t = Math.min(1, (now - start) / ms);
    const eased = 1 - Math.pow(1 - t, 3);
    const value = Math.round(from + (to - from) * eased);
    paint(value, t >= 1);
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function overlayOpen() {
  const overlay = document.getElementById("overlay");
  return !!(overlay && !overlay.hidden);
}

function laterShort(kind, fewer) {
  if (kind === "win" || document.body.classList.contains("game-over")) return;
  shortEpoch += 1;
  const epoch = shortEpoch;
  window.setTimeout(() => playShort(kind, fewer, epoch), reduced(fewer) ? 0 : 1180);
}

export function hideShort(dropQueue = false) {
  const drop = dropQueue === true;
  const host = document.getElementById("short-layer");
  if (!host) return;
  host.hidden = true;
  host.innerHTML = "";
  document.body.classList.remove("jail-cam");
  window.clearTimeout(shortTimer);
  window.clearTimeout(shortRetry);
  const next = drop ? null : queuedShort;
  queuedShort = null;
  if (drop || document.body.classList.contains("game-over")) return;
  if (next) {
    shortRetry = window.setTimeout(() => playShort(next.kind, next.fewer, next.epoch), 180);
  }
}

export function cancelShorts() {
  shortEpoch += 1;
  queuedShort = null;
  hideShort(true);
}

export function playShort(kind, fewer, epoch = shortEpoch) {
  if (epoch !== shortEpoch) return;
  if (reduced(fewer)) return;
  if (document.body.classList.contains("game-over")) return;
  const spec = shortFor(kind);
  const host = document.getElementById("short-layer");
  if (!spec || !host) return;
  const hopBusy = document.body.classList.contains("motion-busy") && kind !== "jail";
  if (hopBusy || overlayOpen() || cardHold || !host.hidden || document.querySelector(".fx-deed, .fx-coin, .fx-note, .fx-go, .fx-flip, .fx-house, .fx-hotel, .fx-stamp, .fx-auction, .fx-hop, .fx-puff, .fx-spark, .fx-spark-ring, .fx-out") || (kind !== "jail" && document.querySelector(".fx-bars"))) {
    queuedShort = { kind, fewer, epoch };
    window.clearTimeout(shortRetry);
    shortRetry = window.setTimeout(() => playShort(kind, fewer, epoch), 220);
    return;
  }
  queuedShort = null;
  window.clearTimeout(shortRetry);
  const jail = kind === "jail";
  host.hidden = false;
  host.dataset.kind = kind;
  if (jail) {
    document.body.classList.add("jail-cam");
    host.innerHTML = `<div class="short-stage enter jail-scene">
      <span class="scene-set scene-bg-jail">
        <span class="scene-floor" aria-hidden="true"></span>
        <span class="cast" data-mood="${spec.mood}">${castSvg(spec.who, spec.mood)}</span>
      </span>
      <button type="button" class="scene-caption" id="skip-short"><strong>${spec.title}</strong><span>${spec.line}</span><em>Tap to skip</em></button>
    </div>`;
    dropJailBars(false, 4600);
  } else {
    host.innerHTML = `<div class="short-stage enter scene scene-${kind}">
      <span class="scene-set scene-bg-${kind}">
        <span class="scene-floor" aria-hidden="true"></span>
        <span class="cast" data-mood="${spec.mood}">${castSvg(spec.who, spec.mood)}</span>
        <span class="scene-prop prop-${kind}" aria-hidden="true"></span>
      </span>
      <button type="button" class="scene-caption" id="skip-short"><strong>${spec.title}</strong><span>${spec.line}</span><em>Tap to skip</em></button>
    </div>`;
  }
  window.clearTimeout(shortTimer);
  shortTimer = window.setTimeout(hideShort, jail ? 4600 : 3400);
}

export function describeFx(before, after) {
  if (!before || !after) return null;
  const lines = after.log.slice(before.log.length);
  const text = lines.join("\n");
  const fx = { kind: null, lines, sound: null };
  if (/wins\./.test(text) || after.phase === "gameover") fx.kind = "win";
  else if (/is bankrupt/.test(text)) fx.kind = "bust";
  else if (after.phase === "card" && before.phase !== "card") fx.kind = after.pending?.deck === "chest" ? "chest" : "chance";
  else if (/goes to Jail/.test(text)) fx.kind = "jail";
  else if (/out of Jail|leaves Jail|used a Get Out of Jail Free card/.test(text)) fx.kind = "leave";
  else if (/keeps a Get Out of Jail Free/.test(text)) fx.kind = "keep";
  else if (/bought /.test(text)) fx.kind = "buy";
  else if (/ rent for /.test(text)) fx.kind = "rent";
  else if (/passed GO|landed on GO|collected \$200 for GO/.test(text)) fx.kind = "go";
  else if (/Income Tax|Luxury Tax/.test(text)) fx.kind = "tax";
  else if (/built a hotel/.test(text)) fx.kind = "hotel";
  else if (/built a house/.test(text)) fx.kind = "build";
  else if (/mortgaged/.test(text)) fx.kind = "mortgage";
  else if (after.phase === "auction" && before.phase !== "auction") fx.kind = "auction";
  else if (/ won .+ for \$/.test(text)) fx.kind = "auctionWin";
  else if (/ bid \$/.test(text)) fx.kind = "bid";
  else if (/Trade completed/.test(text)) fx.kind = "trade";
  else if (after.dice && (!before.dice || before.dice.join() !== after.dice.join())) fx.kind = "roll";
  fx.sound = fx.kind;
  fx.before = before;
  fx.after = after;
  return fx;
}

function builtSpace(after, hotel, lines) {
  const text = (lines || []).join(" ");
  const named = SPACES.find((sp) => text.includes(sp.name));
  if (named) return named.index;
  const found = Object.entries(after.props || {}).find(([, prop]) => (hotel ? prop.houses === 5 : prop.houses > 0 && prop.houses < 5));
  return found ? Number(found[0]) : after.players[after.currentIndex].position;
}

function flipCard(chest) {
  const host = layer();
  if (!host) return;
  cardHold = true;
  const card = document.createElement("div");
  card.className = `fx-flip ${chest ? "chest" : "chance"}`;
  const pendingText = "";
  card.innerHTML = `<div class="fx-flip-inner"><div class="fx-flip-back">${chest ? `<span class="chest-mark" aria-hidden="true"><i></i><b></b></span>` : "?"}</div><div class="fx-flip-front">${chest ? "Community Chest" : "Chance"}${pendingText}</div></div>`;
  host.appendChild(card);
  const inner = card.querySelector(".fx-flip-inner");
  const anim = inner.animate([
    { transform: "rotateY(0deg) rotateX(8deg) scale(0.72) rotate(-8deg)" },
    { transform: "rotateY(0deg) rotateX(4deg) scale(1) rotate(0deg)", offset: 0.16 },
    { transform: "rotateY(0deg) rotateX(4deg) scale(1) rotate(0deg)", offset: 0.34 },
    { transform: "rotateY(88deg) rotateX(2deg) scale(1.04) rotate(0deg)", offset: 0.62 },
    { transform: "rotateY(180deg) rotateX(0deg) scale(1) rotate(0deg)" },
  ], { duration: 1100, easing: "linear", fill: "forwards" });
  const watchFlip = () => {
    const tf = getComputedStyle(inner).transform;
    let turned = 0;
    if (tf && tf.startsWith("matrix3d")) {
      const m = tf.slice(9, -1).split(",").map(Number);
      turned = Math.acos(Math.max(-1, Math.min(1, m[0]))) * 180 / Math.PI;
    }
    if (turned >= 72 || (Number(anim.currentTime) || 0) >= 900) card.classList.add("revealed");
    else if (card.isConnected) requestAnimationFrame(watchFlip);
  };
  requestAnimationFrame(watchFlip);
  afterPaint(() => {
    window.setTimeout(() => {
      card.remove();
      cardHold = false;
      window.dispatchEvent(new Event("landlord-card-revealed"));
    }, 1160);
  });
}

let celebrationTimer = 0;

export function stopCelebration() {
  window.clearTimeout(celebrationTimer);
  celebrationTimer = 0;
  const hostWin = document.getElementById("victory-fx");
  if (hostWin) {
    hostWin.innerHTML = "";
    hostWin.hidden = true;
  }
  document.body.classList.remove("celebrating");
  document.body.classList.remove("celebrate-paused");
}

export function pauseCelebration(paused) {
  document.body.classList.toggle("celebrate-paused", !!paused);
  const hostWin = document.getElementById("victory-fx");
  if (hostWin && paused) hostWin.hidden = true;
  else if (hostWin && !paused && hostWin.querySelector(".fx-confetti")) hostWin.hidden = false;
}

export function spawnConfetti() {
  if (document.body.classList.contains("fewer-motion") || prefersFewer()) return;
  document.body.classList.add("celebrating");
  window.clearTimeout(celebrationTimer);
  celebrationTimer = window.setTimeout(() => stopCelebration(), 2800);
  let hostWin = document.getElementById("victory-fx");
  if (!hostWin) {
    hostWin = document.createElement("div");
    hostWin.id = "victory-fx";
    hostWin.className = "victory-fx";
    document.body.appendChild(hostWin);
  }
  hostWin.hidden = false;
  hostWin.innerHTML = "";
  const colors = ["#e9c46a", "#f4efe4", "#7dcea0", "#e07a5f", "#8ec4ee"];
  for (let i = 0; i < 52; i++) {
    const bit = document.createElement("i");
    bit.className = "fx-confetti";
    bit.style.left = `${4 + Math.random() * 92}%`;
    bit.style.background = colors[i % colors.length];
    bit.style.width = `${10 + (i % 5) * 2}px`;
    bit.style.height = `${14 + (i % 4) * 3}px`;
    bit.style.animationDelay = `${(i % 12) * 18}ms`;
    bit.style.transform = `rotate(${(i * 17) % 40 - 20}deg)`;
    hostWin.appendChild(bit);
    window.setTimeout(() => bit.remove(), 1180);
  }
  window.setTimeout(() => {
    if (hostWin && !hostWin.querySelector(".fx-confetti")) hostWin.hidden = true;
  }, 1200);
}

export function playFx(fx, fewer) {
  if (!fx || !fx.kind) return;
  if (document.body.classList.contains("game-over") && fx.kind !== "win") return;
  const quiet = reduced(fewer);
  if (fx.kind !== "win") hideShort(true);
  playSound(fx.sound === "leave" ? "go" : fx.sound === "bust" ? "tax" : fx.sound === "hotel" ? "build" : fx.sound);
  const after = fx.after;
  const before = fx.before;
  const host = layer();

  if (fx.kind === "buy") {
    const buyer = after.players.find((p) => fx.lines.some((l) => l.startsWith(p.name) && /bought /.test(l))) || after.players[after.currentIndex];
    const space = buyer.position;
    if (!quiet && host) {
      const card = deedCard(space);
      host.appendChild(card);
      const landed = spacePoint(space);
      const from = onScreen({ x: landed.x, y: landed.y - 86 }, 112);
      place(card, from);
      card.animate([
        { transform: "translate(-50%, -20%) scale(0.35) rotate(-10deg)", opacity: 0 },
        { transform: "translate(-50%, -50%) scale(1.06) rotate(0deg)", opacity: 1 },
      ], { duration: 220, easing: "cubic-bezier(.2,1.15,.3,1)", fill: "forwards" });
      const stamp = document.createElement("div");
      stamp.className = "fx-stamp";
      stamp.style.setProperty("--pc", buyer.color || "#1b4332");
      stamp.textContent = "Sold";
      place(stamp, landed);
      host.appendChild(stamp);
      stamp.animate([
        { transform: "translate(-50%, -50%) scale(0.4)", opacity: 0 },
        { transform: "translate(-50%, -50%) scale(1.08)", opacity: 1, offset: 0.45 },
        { transform: "translate(-50%, -50%) scale(1)", opacity: 1 },
      ], { duration: 420, easing: "cubic-bezier(.2,1.1,.3,1)", fill: "forwards" });
      window.setTimeout(() => stamp.remove(), 1100);
      window.setTimeout(() => {
        arc(card, from, chipPoint(buyer.id), 520, 110, 14, 0.9);
        window.setTimeout(() => {
          sparkle(chipPoint(buyer.id));
          card.remove();
        }, 540);
      }, 280);
    }
    laterShort("buy", fewer);
  } else if (fx.kind === "rent") {
    const line = fx.lines.find((l) => / rent for /.test(l)) || "";
    const m = line.match(/^(.+) paid (.+) \$(\d+) rent/);
    const payer = after.players.find((p) => m && p.name === m[1]);
    const owner = after.players.find((p) => m && p.name === m[2]);
    if (payer && owner && !quiet) {
      const amount = Number(m[3]);
      coinStream(chipPoint(payer.id), chipPoint(owner.id), Math.max(8, Math.min(12, 6 + Math.round(amount / 20))));
      const tag = document.createElement("div");
      tag.className = "fx-rent-amount";
      tag.textContent = `Rent $${amount}`;
      const mid = { x: (chipPoint(payer.id).x + chipPoint(owner.id).x) / 2, y: (chipPoint(payer.id).y + chipPoint(owner.id).y) / 2 };
      place(tag, mid);
      host?.appendChild(tag);
      tag.animate([
        { transform: "translate(-50%, -40%) scale(0.7)", opacity: 0 },
        { transform: "translate(-50%, -50%) scale(1.06)", opacity: 1, offset: 0.35 },
        { transform: "translate(-50%, -70%) scale(1)", opacity: 0 },
      ], { duration: 1100, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" });
      window.setTimeout(() => tag.remove(), 1120);
      const prevPayer = before.players.find((p) => p.id === payer.id);
      const prevOwner = before.players.find((p) => p.id === owner.id);
      if (prevPayer) tickCash(payer.id, prevPayer.cash, payer.cash, 980);
      if (prevOwner) tickCash(owner.id, prevOwner.cash, owner.cash, 980);
    }
  } else if (fx.kind === "go") {
    const p = after.players.find((pl) => fx.lines.some((l) => l.startsWith(pl.name) && /GO/.test(l))) || after.players[after.currentIndex];
    if (!quiet && host) {
      const burst = document.createElement("div");
      burst.className = "fx-go";
      burst.innerHTML = "<b>GO</b><i></i>";
      const goAt = inward(spacePoint(0), 188);
      place(burst, goAt);
      host.appendChild(burst);
      burst.animate([
        { transform: "translate(-50%, -50%) scale(0.3) rotate(-12deg)", opacity: 0 },
        { transform: "translate(-50%, -50%) scale(1.28) rotate(6deg)", opacity: 1, offset: 0.36 },
        { transform: "translate(-50%, -50%) scale(1) rotate(0deg)", opacity: 1, offset: 0.78 },
        { transform: "translate(-50%, -50%) scale(0.86) rotate(-4deg)", opacity: 0 },
      ], { duration: 980, easing: "cubic-bezier(.2,.9,.2,1)", fill: "forwards" });
      burst.insertAdjacentHTML("beforeend", "<em>+$200</em>");
      window.setTimeout(() => burst.remove(), 1000);
      for (let i = 0; i < 6; i++) {
        const note = document.createElement("div");
        note.className = "fx-note";
        note.innerHTML = "<b>$200</b><span>BANK</span>";
        host.appendChild(note);
        const noteFrom = inward(spacePoint(0), 96);
        place(note, noteFrom);
        window.setTimeout(() => {
          arc(note, noteFrom, chipPoint(p.id), 620, 90 + i * 14, i * 12 - 24, 0.9);
          window.setTimeout(() => note.remove(), 640);
        }, i * 28);
      }
      const prev = before.players.find((pl) => pl.id === p.id);
      if (prev) tickCash(p.id, prev.cash, p.cash, 900);
    }
    laterShort("go", fewer);
  } else if (fx.kind === "tax") {
    const p = after.players[after.currentIndex];
    const pot = after.settings?.freeParkingPot;
    const taxSpace = /Luxury/.test(fx.lines.join(" ")) ? 38 : 4;
    if (!quiet) {
      coinStream(chipPoint(p.id), spacePoint(pot ? 20 : taxSpace), 10);
      const prev = before.players.find((pl) => pl.id === p.id);
      if (prev) tickCash(p.id, prev.cash, p.cash, 980);
    }
    laterShort("tax", fewer);
  } else if (fx.kind === "chance" || fx.kind === "chest" || fx.kind === "card") {
    const chest = fx.kind === "chest" || after.pending?.deck === "chest";
    if (!quiet && host) flipCard(chest);
    else {
      cardHold = false;
      window.dispatchEvent(new Event("landlord-card-revealed"));
    }
  } else if (fx.kind === "jail") {
    if (!quiet && host) {
      document.body.classList.add("jail-cam");
      dropJailBars(false, 5600);
    }
    laterShort("jail", fewer);
  } else if (fx.kind === "leave") {
    if (!quiet && host) {
      const jailAt = dropJailBars(true, 1280);
      const dest = visitPoint();
      const leaver = after.players.find((p) => fx.lines.some((l) => l.startsWith(p.name))) || after.players[after.currentIndex];
      const token = document.querySelector(`[data-piece="${leaver.id}"]`);
      if (token) {
        const ghost = document.createElement("div");
        ghost.className = "fx-hop";
        ghost.style.setProperty("--pc", token.style.getPropertyValue("--pc") || leaver.color || "#c0392b");
        ghost.innerHTML = token.innerHTML;
        ghost.querySelector(".piece-bob")?.classList.remove("hop");
        const live = token.getBoundingClientRect();
        const size = Math.max(54, Math.min(76, (live.width || 42) * 1.42));
        ghost.style.width = `${size}px`;
        ghost.style.height = `${size}px`;
        host.appendChild(ghost);
        const shade = document.createElement("i");
        shade.className = "fx-hop-shadow";
        shade.style.width = `${Math.round(size * 0.62)}px`;
        shade.style.height = `${Math.round(size * 0.16)}px`;
        host.appendChild(shade);
        token.style.opacity = "0";
        window.setTimeout(() => {
          ghost.animate([
            { transform: `translate(${jailAt.x}px, ${jailAt.y}px) translate(-50%, -50%) scale(1) rotate(0deg)` },
            { transform: `translate(${(jailAt.x + dest.x) / 2}px, ${Math.min(jailAt.y, dest.y) - 72}px) translate(-50%, -50%) scale(0.9, 1.18) rotate(-8deg)`, offset: 0.48 },
            { transform: `translate(${dest.x}px, ${dest.y}px) translate(-50%, -50%) scale(1.14, 0.84) rotate(0deg)`, offset: 0.86 },
            { transform: `translate(${dest.x}px, ${dest.y}px) translate(-50%, -50%) scale(1) rotate(0deg)` },
          ], { duration: 780, easing: "cubic-bezier(.2,.9,.2,1)", fill: "forwards" });
          shade.animate([
            { transform: `translate(${jailAt.x}px, ${jailAt.y + 22}px) translate(-50%, -50%) scale(1)`, opacity: 0.5 },
            { transform: `translate(${(jailAt.x + dest.x) / 2}px, ${Math.min(jailAt.y, dest.y) + 18}px) translate(-50%, -50%) scale(0.42)`, opacity: 0.14, offset: 0.48 },
            { transform: `translate(${dest.x}px, ${dest.y + 18}px) translate(-50%, -50%) scale(1.06)`, opacity: 0.44 },
          ], { duration: 780, easing: "cubic-bezier(.2,.9,.2,1)", fill: "forwards" });
        }, 220);
        window.setTimeout(() => {
          ghost.remove();
          shade.remove();
          const live = document.querySelector(`[data-piece="${leaver.id}"]`);
          if (live) live.style.opacity = "";
        }, 1040);
      }
    }
    laterShort("leave", fewer);
  } else if (fx.kind === "keep") {
    if (!quiet && host) {
      const keeper = after.players.find((p) => fx.lines.some((line) => line.startsWith(p.name + " keeps"))) || after.players[after.currentIndex];
      const card = document.createElement("div");
      card.className = "fx-keep";
      card.textContent = "Get Out of Jail Free";
      host.appendChild(card);
      const from = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
      const tray = document.querySelector(`[data-player="${keeper.id}"] .badge`) || document.querySelector(`[data-player="${keeper.id}"]`);
      const box = tray?.getBoundingClientRect();
      const to = box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : from;
      place(card, from);
      card.animate([
        { transform: "translate(-50%, -50%) scale(1) rotate(-8deg)", opacity: 1 },
        { transform: `translate(calc(-50% + ${to.x - from.x}px), calc(-50% + ${to.y - from.y}px)) scale(0.42) rotate(8deg)`, opacity: 1 },
      ], { duration: 720, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" });
      window.setTimeout(() => card.remove(), 760);
    }
  } else if (fx.kind === "build" || fx.kind === "hotel") {
    const hotel = fx.kind === "hotel";
    const index = builtSpace(after, hotel, fx.lines);
    if (!quiet && host) {
      const raw = spacePoint(index);
      const p = inward({ x: raw.x, y: raw.y - 28 }, hotel ? 156 : 132);
      const rise = Math.min(168, Math.max(108, p.y - 72));
      const marks = document.querySelector(`[data-space="${index}"] .houses`);
      marks?.classList.add("fx-hold");
      if (hotel) {
        for (let i = 0; i < 4; i++) {
          const h = document.createElement("i");
          h.className = "fx-house merge";
          const spread = 92;
          h.style.left = `${p.x + (i - 1.5) * spread}px`;
          h.style.top = `${p.y - 10}px`;
          host.appendChild(h);
          const inwardX = (1.5 - i) * spread;
          h.animate([
            { transform: "translate(-50%, -140%) scale(0.78) rotate(-10deg)", opacity: 0, offset: 0 },
            { transform: "translate(-50%, -50%) scale(1.08) rotate(0deg)", opacity: 1, offset: 0.16 },
            { transform: "translate(-50%, -50%) scale(1) rotate(0deg)", opacity: 1, offset: 0.46 },
            { transform: `translate(calc(-50% + ${inwardX * 0.58}px), calc(-50% + 6px)) scale(0.96) rotate(${i % 2 ? 6 : -6}deg)`, opacity: 1, offset: 0.74 },
            { transform: `translate(calc(-50% + ${inwardX}px), calc(-50% + 12px)) scale(0.34) rotate(${i % 2 ? 8 : -8}deg)`, opacity: 0.18, offset: 1 },
          ], { duration: 520, delay: i * 16, easing: "linear", fill: "both" });
          window.setTimeout(() => h.remove(), 560 + i * 16);
        }
      }
      const dropBuilding = () => {
        const drop = document.createElement("i");
        drop.className = hotel ? "fx-hotel" : "fx-house";
        drop.style.left = `${p.x}px`;
        drop.style.top = `${p.y}px`;
        host.appendChild(drop);
        drop.animate([
          { transform: `translate(-50%, calc(-50% - ${rise}px)) scale(0.62, 1.36) rotate(-10deg)`, opacity: 0.2, offset: 0 },
          { transform: "translate(-50%, -42%) scale(0.9, 1.14) rotate(-4deg)", opacity: 1, offset: 0.4 },
          { transform: "translate(-50%, -8%) scale(1.46, 0.5) rotate(5deg)", opacity: 1, offset: 0.6 },
          { transform: "translate(-50%, -8%) scale(1.4, 0.56) rotate(3deg)", opacity: 1, offset: 0.74 },
          { transform: "translate(-50%, -62%) scale(0.88, 1.16) rotate(-3deg)", opacity: 1, offset: 0.88 },
          { transform: "translate(-50%, -50%) scale(1, 1) rotate(0deg)", opacity: 1, offset: 1 },
        ], { duration: hotel ? 620 : 700, easing: "linear", fill: "forwards" });
        const puffY = p.y + (hotel ? 70 : 56);
        const puffs = [];
        for (let i = 0; i < 3; i++) {
          const puff = document.createElement("i");
          puff.className = "fx-puff";
          puff.style.left = `${p.x + (i - 1) * 34}px`;
          puff.style.top = `${puffY}px`;
          puff.style.animationDelay = `${(hotel ? 520 : 500) + i * 36}ms`;
          host.appendChild(puff);
          puffs.push(puff);
        }
        window.setTimeout(() => {
          drop.remove();
          puffs.forEach((puff) => puff.remove());
        }, hotel ? 700 : 760);
      };
      if (hotel) window.setTimeout(dropBuilding, 480);
      else dropBuilding();
      window.setTimeout(() => marks?.classList.remove("fx-hold"), hotel ? 1180 : 780);
    }
    laterShort(hotel ? "hotel" : "build", fewer);
  } else if (fx.kind === "mortgage") {
    const line = fx.lines.find((l) => /mortgaged/.test(l)) || "";
    const space = SPACES.find((sp) => line.includes(sp.name));
    if (!quiet && host) {
      const card = deedCard(space?.index ?? 1);
      card.classList.add("mortgage");
      host.appendChild(card);
      const raw = spacePoint(space?.index ?? 1);
      const spot = onScreen({ x: raw.x, y: Math.max(128, raw.y - 118) }, 108);
      place(card, spot);
      const inner = card.querySelector(".fx-deed-inner");
      inner.animate([
        { transform: "rotateY(0deg) scale(1) rotate(-4deg)" },
        { transform: "rotateY(92deg) scale(1.06) rotate(0deg)", offset: 0.48 },
        { transform: "rotateY(180deg) scale(1.02) rotate(0deg)" },
      ], { duration: 540, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" });
      const stamp = document.createElement("div");
      stamp.className = "fx-stamp";
      stamp.textContent = "Mortgaged";
      place(stamp, spot);
      host.appendChild(stamp);
      stamp.animate([
        { transform: "translate(-50%, -120%) scale(1.85) rotate(-22deg)", opacity: 0 },
        { transform: "translate(-50%, -50%) scale(1) rotate(-14deg)", opacity: 1 },
      ], { duration: 300, delay: 520, easing: "cubic-bezier(.2,1.45,.3,1)", fill: "both" });
      window.setTimeout(() => { card.remove(); stamp.remove(); }, 1180);
    }
    laterShort("mortgage", fewer);
  } else if (fx.kind === "bid") {
    if (!quiet && host) {
      const panel = document.createElement("div");
      panel.className = "fx-auction bid-pop";
      const amount = (fx.lines.join(" ").match(/bid \$(\d+)/) || [])[1] || "";
      panel.innerHTML = `<span class="gavel" aria-hidden="true"><i></i><b></b></span><strong>Bid $${amount}</strong>`;
      host.appendChild(panel);
      panel.animate([
        { transform: "translate(-50%, -36%) scale(0.78) rotate(-6deg)", opacity: 1 },
        { transform: "translate(-50%, -50%) scale(1.08) rotate(2deg)", opacity: 1, offset: 0.42 },
        { transform: "translate(-50%, -62%) scale(0.96) rotate(0deg)", opacity: 1 },
      ], { duration: 860, easing: "cubic-bezier(.2,.9,.2,1)", fill: "forwards" });
      window.setTimeout(() => panel.remove(), 880);
    }
  } else if (fx.kind === "auctionWin") {
    if (!quiet && host) {
      const stamp = document.createElement("div");
      stamp.className = "fx-stamp auction-win-stamp";
      const line = fx.lines.find((l) => / won /.test(l)) || "Sold";
      stamp.textContent = "Sold";
      stamp.setAttribute("aria-label", line);
      stamp.style.left = "50%";
      stamp.style.top = "42%";
      host.appendChild(stamp);
      stamp.animate([
        { transform: "translate(-50%, -50%) scale(1.7) rotate(-18deg)", opacity: 0 },
        { transform: "translate(-50%, -50%) scale(1) rotate(-12deg)", opacity: 1 },
      ], { duration: 320, easing: "cubic-bezier(.2,1.45,.3,1)", fill: "both" });
      window.setTimeout(() => stamp.remove(), 1100);
    }
  } else if (fx.kind === "auction") {
    if (!quiet && host) {
      const panel = document.createElement("div");
      panel.className = "fx-auction";
      panel.innerHTML = `<span class="gavel" aria-hidden="true"><i></i><b></b></span><strong>Auction</strong><span>Going once</span>`;
      host.appendChild(panel);
      panel.animate([
        { transform: "translate(40%, -30%) scale(0.9)", opacity: 0 },
        { transform: "translate(-50%, -50%) scale(1)", opacity: 1 },
      ], { duration: 460, easing: "cubic-bezier(.2,.9,.2,1)", fill: "forwards" });
      window.setTimeout(() => panel.remove(), 1100);
    }
    laterShort("auction", fewer);
  } else if (fx.kind === "trade") {
    const line = fx.lines.find((l) => /Trade completed between/.test(l)) || "";
    const names = line.match(/Trade completed between (.+) and (.+)\./);
    const a = after.players.find((p) => names && p.name === names[1]) || after.players[0];
    const b = after.players.find((p) => names && p.name === names[2]) || after.players[1];
    const moved = Object.keys(after.props || {}).filter((index) => before.props?.[index]?.owner !== after.props[index]?.owner);
    if (a && b && !quiet && host) {
      const fromA = chipPoint(a.id);
      const fromB = chipPoint(b.id);
      moved.forEach((index, i) => {
        const ownerBefore = before.props?.[index]?.owner;
        const start = ownerBefore === a.id ? fromA : fromB;
        const end = ownerBefore === a.id ? fromB : fromA;
        const card = deedCard(Number(index));
        host.appendChild(card);
        const via = {
          x: window.innerWidth * (ownerBefore === a.id ? 0.58 : 0.42),
          y: window.innerHeight * (0.32 + (i % 3) * 0.08),
        };
        window.setTimeout(() => {
          arcVia(card, start, via, end, 980, ownerBefore === a.id ? 18 : -18, 0.9);
          window.setTimeout(() => card.remove(), 1020);
        }, i * 70);
      });
      const prevA = before.players.find((p) => p.id === a.id);
      const prevB = before.players.find((p) => p.id === b.id);
      const trade = before.trade;
      const giveCash = trade?.fromId === a.id ? (trade.give?.cash || 0) : (trade?.want?.cash || 0);
      const wantCash = trade?.fromId === a.id ? (trade.want?.cash || 0) : (trade?.give?.cash || 0);
      const sendNotes = (from, to, amount, delay) => {
        if (amount <= 0) return;
        const n = Math.max(3, Math.min(6, 2 + Math.round(amount / 80)));
        for (let i = 0; i < n; i++) {
          const note = document.createElement("div");
          note.className = "fx-note";
          note.innerHTML = `<b>$${amount}</b><span>CASH</span>`;
          host.appendChild(note);
          place(note, from);
          window.setTimeout(() => {
            arc(note, from, to, 720, 78 + i * 10, i * 10 - 18, 0.9);
            window.setTimeout(() => note.remove(), 760);
          }, delay + i * 36);
        }
      };
      sendNotes(fromA, fromB, giveCash, moved.length ? 180 : 0);
      sendNotes(fromB, fromA, wantCash, moved.length ? 240 : 40);
      if (prevA) tickCash(a.id, prevA.cash, a.cash, 980);
      if (prevB) tickCash(b.id, prevB.cash, b.cash, 980);
    }
    laterShort("trade", fewer);
  } else if (fx.kind === "bust") {
    shortEpoch += 1;
    hideShort(true);
    const gone = after.players.find((p) => p.bankrupt && !before.players.find((b) => b.id === p.id)?.bankrupt) || after.players.find((p) => p.bankrupt);
    if (gone && !quiet && host) {
      const chip = document.querySelector(`[data-player="${gone.id}"]`);
      chip?.classList.add("cracked");
      const text = fx.lines.join(" ");
      const toBank = /Bank auctions/.test(text);
      const creditor = after.players.find((p) => text.includes(`${p.name} receives`));
      const dest = (!toBank && creditor) ? chipPoint(creditor.id) : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
      const owned = Object.entries(before.props || {}).filter(([, prop]) => prop.owner === gone.id);
      owned.slice(0, 8).forEach(([index], i) => {
        const card = deedCard(Number(index));
        host.appendChild(card);
        afterPaint(() => {
          window.setTimeout(() => {
            arc(card, chipPoint(gone.id), dest, 860, 70 + (i % 3) * 16, 18 + i * 6, 0.8);
            window.setTimeout(() => card.remove(), 900);
          }, i * 46);
        });
      });
      const out = document.createElement("div");
      out.className = "fx-out";
      out.innerHTML = `<span class="bust-cast">${castSvg("juniper", "stern")}</span><strong>${gone.name} is out</strong><span>${toBank || !creditor ? "Deeds return to the Bank" : `Deeds go to ${creditor.name}`}</span>`;
      host.appendChild(out);
      out.animate([
        { transform: "translate(-50%, -40%) scale(0.72)", opacity: 0 },
        { transform: "translate(-50%, -50%) scale(1.06)", opacity: 1, offset: 0.42 },
        { transform: "translate(-50%, -50%) scale(1)", opacity: 1 },
      ], { duration: 520, easing: "cubic-bezier(.2,.9,.2,1)", fill: "forwards" });
      afterPaint(() => window.setTimeout(() => out.remove(), 1680));
    }
    laterShort("bust", fewer);
  } else if (fx.kind === "win") {
    shortEpoch += 1;
    hideShort(true);
    clearFx();
    document.body.classList.add("game-over", "celebrate");
    if (!quiet) spawnConfetti();
  }
}
