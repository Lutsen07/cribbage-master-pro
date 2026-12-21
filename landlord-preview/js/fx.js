import { playSound } from "./audio.js?v=polish9b";
import { castSvg, shortFor } from "./cast.js?v=polish9b";
import { SPACES, GROUPS } from "./data.js?v=polish9b";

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
  node.innerHTML = `<i></i><strong>${sp.name}</strong><span>Rent $${rent}</span><em>$${sp.price || ""}</em>`;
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
  ], { duration: 640, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" });
  window.setTimeout(() => ring.remove(), 680);
  for (let i = 0; i < 14; i++) {
    const bit = document.createElement("i");
    bit.className = "fx-spark";
    bit.style.left = `${point.x}px`;
    bit.style.top = `${point.y}px`;
    const ang = (Math.PI * 2 * i) / 14;
    bit.animate([
      { transform: "translate(-50%, -50%) scale(0.45) rotate(0deg)", opacity: 1 },
      { transform: `translate(calc(-50% + ${Math.cos(ang) * 118}px), calc(-50% + ${Math.sin(ang) * 118}px)) scale(1.85) rotate(58deg)`, opacity: 0 },
    ], { duration: 680, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" });
    host.appendChild(bit);
    window.setTimeout(() => bit.remove(), 680);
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
    const start = onScreen({ x: from.x + nx * lane * 38, y: from.y + ny * lane * 38 }, 34);
    const end = onScreen({ x: to.x + nx * lane * 28, y: to.y + ny * lane * 28 }, 34);
    place(coin, start);
    coin.style.opacity = "0";
    const delay = i * 34;
    window.setTimeout(() => {
      coin.style.opacity = "1";
      arc(coin, start, end, 700, 78 + (i % 4) * 10 + Math.abs(lane) * 6, lane * 9, 0.9);
      window.setTimeout(() => coin.remove(), 740);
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
  if (document.body.classList.contains("motion-busy") || overlayOpen() || cardHold || !host.hidden || document.querySelector(".fx-deed, .fx-coin, .fx-note, .fx-go, .fx-flip, .fx-house, .fx-hotel, .fx-stamp, .fx-auction, .fx-bars, .fx-hop, .fx-puff, .fx-spark, .fx-spark-ring")) {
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
  host.innerHTML = `<button type="button" class="short-stage enter scene scene-${kind}" id="skip-short">
    <span class="scene-set scene-bg-${kind}">
      <span class="scene-floor" aria-hidden="true"></span>
      <span class="cast" data-mood="${spec.mood}">${castSvg(spec.who, spec.mood)}</span>
      <span class="scene-prop prop-${kind}" aria-hidden="true"></span>
      ${jail ? `<span class="jail-bars"><i></i><i></i><i></i><i></i><i></i></span><span class="scene-lantern" aria-hidden="true"></span>` : ""}
    </span>
    <span class="scene-caption"><strong>${spec.title}</strong><span>${spec.line}</span><em>Tap to skip</em></span>
  </button>`;
  if (jail) document.body.classList.add("jail-cam");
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
  else if (/goes to Jail|sent to Jail|Go to Jail/i.test(text)) fx.kind = "jail";
  else if (/out of Jail|leaves Jail/.test(text)) fx.kind = "leave";
  else if (/bought /.test(text)) fx.kind = "buy";
  else if (/ rent for /.test(text)) fx.kind = "rent";
  else if (/passed GO|landed on GO|collected \$200 for GO/.test(text)) fx.kind = "go";
  else if (/Income Tax|Luxury Tax/.test(text)) fx.kind = "tax";
  else if (after.phase === "card" && before.phase !== "card") fx.kind = after.pending?.deck === "chest" ? "chest" : "chance";
  else if (/built a hotel/.test(text)) fx.kind = "hotel";
  else if (/built a house/.test(text)) fx.kind = "build";
  else if (/mortgaged/.test(text)) fx.kind = "mortgage";
  else if (after.phase === "auction" && before.phase !== "auction") fx.kind = "auction";
  else if (/ bid \$/.test(text)) fx.kind = "bid";
  else if (/offered a trade|Trade completed/i.test(text)) fx.kind = "trade";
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
  card.innerHTML = `<div class="fx-flip-inner"><div class="fx-flip-back">${chest ? `<span class="chest-mark" aria-hidden="true"><i></i><b></b></span>` : "?"}</div><div class="fx-flip-front">${chest ? "Chest" : "Chance"}</div></div>`;
  host.appendChild(card);
  const inner = card.querySelector(".fx-flip-inner");
  const anim = inner.animate([
    { transform: "rotateY(0deg) scale(0.78) rotate(-6deg)" },
    { transform: "rotateY(0deg) scale(1) rotate(0deg)", offset: 0.16 },
    { transform: "rotateY(0deg) scale(1) rotate(0deg)", offset: 0.48 },
    { transform: "rotateY(90deg) scale(1.04) rotate(0deg)", offset: 0.66 },
    { transform: "rotateY(180deg) scale(1) rotate(0deg)" },
  ], { duration: 1100, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" });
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
  window.setTimeout(() => {
    card.remove();
    cardHold = false;
    window.dispatchEvent(new Event("landlord-card-revealed"));
  }, 1160);
}

function spawnConfetti() {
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
      ], { duration: 280, easing: "cubic-bezier(.2,1.15,.3,1)", fill: "forwards" });
      window.setTimeout(() => {
        arc(card, from, chipPoint(buyer.id), 700, 110, 14, 0.9);
        window.setTimeout(() => {
          sparkle(chipPoint(buyer.id));
          card.remove();
        }, 720);
      }, 460);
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
      const goAt = inward(spacePoint(0), 148);
      place(burst, goAt);
      host.appendChild(burst);
      burst.animate([
        { transform: "translate(-50%, -50%) scale(0.3) rotate(-12deg)", opacity: 0 },
        { transform: "translate(-50%, -50%) scale(1.28) rotate(6deg)", opacity: 1, offset: 0.42 },
        { transform: "translate(-50%, -50%) scale(1) rotate(0deg)", opacity: 1, offset: 0.72 },
        { transform: "translate(-50%, -50%) scale(0.86) rotate(-4deg)", opacity: 0 },
      ], { duration: 900, easing: "cubic-bezier(.2,.9,.2,1)", fill: "forwards" });
      window.setTimeout(() => burst.remove(), 940);
      for (let i = 0; i < 6; i++) {
        const note = document.createElement("div");
        note.className = "fx-note";
        note.innerHTML = "<b>$200</b><span>BANK</span>";
        host.appendChild(note);
        const noteFrom = inward(spacePoint(0), 96);
        place(note, noteFrom);
        window.setTimeout(() => {
          arc(note, noteFrom, chipPoint(p.id), 780, 90 + i * 14, i * 12 - 24, 0.9);
          window.setTimeout(() => note.remove(), 820);
        }, i * 42);
      }
      const prev = before.players.find((pl) => pl.id === p.id);
      if (prev) tickCash(p.id, prev.cash, p.cash, 980);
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
      const bars = document.createElement("div");
      bars.className = "fx-bars";
      bars.innerHTML = "<i></i><i></i><i></i><i></i><i></i>";
      place(bars, inward(spacePoint(10), 96));
      host.appendChild(bars);
      window.setTimeout(() => bars.remove(), 1100);
      document.body.classList.add("jail-cam");
    }
    laterShort("jail", fewer);
  } else if (fx.kind === "leave") {
    if (!quiet && host) {
      const bars = document.createElement("div");
      bars.className = "fx-bars lift";
      bars.innerHTML = "<i></i><i></i><i></i><i></i><i></i>";
      place(bars, inward(spacePoint(10), 96));
      host.appendChild(bars);
      window.setTimeout(() => bars.remove(), 1080);
      const token = document.querySelector(`[data-piece="${after.players[after.currentIndex].id}"]`);
      token?.animate([
        { transform: "translateY(0) scale(1) rotate(0deg)" },
        { transform: "translateY(-46px) scale(1.18) rotate(-8deg)" },
        { transform: "translateY(0) scale(1) rotate(0deg)" },
      ], { duration: 720, easing: "cubic-bezier(.2,.9,.2,1)" });
    }
  } else if (fx.kind === "build" || fx.kind === "hotel") {
    const hotel = fx.kind === "hotel";
    const index = builtSpace(after, hotel, fx.lines);
    if (!quiet && host) {
      const p = inward(spacePoint(index), hotel ? 108 : 96);
      const rise = Math.min(148, Math.max(88, p.y - 72));
      if (hotel) {
        for (let i = 0; i < 4; i++) {
          const h = document.createElement("i");
          h.className = "fx-house merge";
          h.style.left = `${p.x - 126 + i * 84}px`;
          h.style.top = `${p.y - 96}px`;
          host.appendChild(h);
          h.animate([
            { transform: "translate(-50%, -50%) scale(1) rotate(0deg)", opacity: 1 },
            { transform: `translate(calc(-50% + ${126 - i * 84}px), calc(-50% + 54px)) scale(0.38) rotate(${i % 2 ? 18 : -18}deg)`, opacity: 0.2 },
          ], { duration: 520, delay: i * 24, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" });
          window.setTimeout(() => h.remove(), 620);
        }
      }
      const drop = document.createElement("i");
      drop.className = hotel ? "fx-hotel" : "fx-house";
      drop.style.left = `${p.x}px`;
      drop.style.top = `${p.y}px`;
      host.appendChild(drop);
      drop.animate([
        { transform: `translate(-50%, calc(-50% - ${rise}px)) scale(0.7, 1.28) rotate(-8deg)`, opacity: hotel ? 0 : 0.2, offset: 0 },
        { transform: "translate(-50%, -28%) scale(1.22, 0.72) rotate(3deg)", opacity: 1, offset: 0.74 },
        { transform: "translate(-50%, -50%) scale(1, 1) rotate(0deg)", opacity: 1, offset: 1 },
      ], { duration: hotel ? 640 : 700, delay: hotel ? 480 : 0, easing: "cubic-bezier(.2,.8,.2,1)", fill: "both" });
      const puff = document.createElement("i");
      puff.className = "fx-puff";
      puff.style.left = `${p.x}px`;
      puff.style.top = `${p.y}px`;
      puff.style.animationDelay = hotel ? "1040ms" : "640ms";
      host.appendChild(puff);
      window.setTimeout(() => { drop.remove(); puff.remove(); }, hotel ? 1180 : 1140);
    }
    laterShort(hotel ? "hotel" : "build", fewer);
  } else if (fx.kind === "mortgage") {
    const line = fx.lines.find((l) => /mortgaged/.test(l)) || "";
    const space = SPACES.find((sp) => line.includes(sp.name));
    if (!quiet && host) {
      const card = deedCard(space?.index ?? 1);
      host.appendChild(card);
      const spot = inward(spacePoint(space?.index ?? 1), 118);
      place(card, spot);
      card.animate([
        { transform: "translate(-50%, -50%) rotateY(0deg) scale(1)" },
        { transform: "translate(-50%, -50%) rotateY(180deg) scale(1.04)" },
      ], { duration: 520, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" });
      window.setTimeout(() => card.classList.add("face-down"), 260);
      const stamp = document.createElement("div");
      stamp.className = "fx-stamp";
      stamp.textContent = "Mortgaged";
      place(stamp, spot);
      host.appendChild(stamp);
      stamp.animate([
        { transform: "translate(-50%, -90%) scale(1.7) rotate(-20deg)", opacity: 0 },
        { transform: "translate(-50%, -50%) scale(1) rotate(-12deg)", opacity: 1 },
      ], { duration: 280, delay: 500, easing: "cubic-bezier(.2,1.4,.3,1)", fill: "forwards" });
      window.setTimeout(() => { card.remove(); stamp.remove(); }, 1120);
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
        { transform: "translate(-50%, -40%) scale(0.7)", opacity: 0 },
        { transform: "translate(-50%, -50%) scale(1.06)", opacity: 1 },
        { transform: "translate(-50%, -58%) scale(1)", opacity: 0 },
      ], { duration: 900, easing: "cubic-bezier(.2,.9,.2,1)", fill: "forwards" });
      window.setTimeout(() => panel.remove(), 940);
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
      const left = deedCard(Number(moved[0] ?? 1));
      const right = deedCard(Number(moved[1] ?? moved[0] ?? 3));
      host.appendChild(left);
      host.appendChild(right);
      const fromA = chipPoint(a.id);
      const fromB = chipPoint(b.id);
      arcVia(left, fromA, { x: window.innerWidth * 0.58, y: window.innerHeight * 0.34 }, fromB, 980, 18, 0.9);
      arcVia(right, fromB, { x: window.innerWidth * 0.46, y: window.innerHeight * 0.52 }, fromA, 980, -18, 0.9);
      window.setTimeout(() => { left.remove(); right.remove(); }, 1020);
    }
    laterShort("trade", fewer);
  } else if (fx.kind === "bust") {
    shortEpoch += 1;
    hideShort(true);
    const gone = after.players.find((p) => p.bankrupt && !before.players.find((b) => b.id === p.id)?.bankrupt) || after.players.find((p) => p.bankrupt);
    if (gone && !quiet && host) {
      const chip = document.querySelector(`[data-player="${gone.id}"]`);
      chip?.classList.add("cracked");
      const owned = Object.entries(before.props || {}).filter(([, prop]) => prop.owner === gone.id);
      owned.slice(0, 6).forEach(([index], i) => {
        const card = deedCard(Number(index));
        host.appendChild(card);
        window.setTimeout(() => {
          arc(card, chipPoint(gone.id), { x: window.innerWidth / 2, y: window.innerHeight / 2 }, 860, 70, 24, 0.8);
          window.setTimeout(() => card.remove(), 900);
        }, i * 46);
      });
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
