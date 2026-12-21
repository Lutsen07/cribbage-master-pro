import { playSound } from "./audio.js?v=polish8";
import { castSvg, shortFor } from "./cast.js?v=polish8";

let shortTimer = 0;

export function prefersFewer() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function chipPoint(playerId) {
  const el = document.querySelector(`[data-player="${playerId}"]`);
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

function dropBuilding(kind, after, ms) {
  const layer = document.getElementById("fx-layer");
  if (!layer) return;
  const want = kind === "hotel" ? 5 : 1;
  const built = Object.entries(after.props || {}).find(([, prop]) => prop.houses === want || (kind === "house" && prop.houses > 0 && prop.houses < 5));
  const index = built ? Number(built[0]) : after.players[after.currentIndex].position;
  const to = spacePoint(index);
  const node = document.createElement("div");
  node.className = `fx-drop ${kind}`;
  node.style.left = `${to.x}px`;
  node.style.top = `${Math.max(24, to.y - 90)}px`;
  layer.appendChild(node);
  requestAnimationFrame(() => {
    node.style.transition = `transform ${ms}ms cubic-bezier(.2,.8,.2,1)`;
    node.style.transform = "translate(-50%, 86px)";
  });
  window.setTimeout(() => node.remove(), ms + 80);
}

function burst(fewer) {
  const layer = document.getElementById("fx-layer");
  if (!layer || fewer) return;
  for (let i = 0; i < 18; i++) {
    const bit = document.createElement("i");
    bit.className = "fx-confetti";
    bit.style.left = `${20 + Math.random() * 60}%`;
    bit.style.background = i % 2 ? "#e9c46a" : "#f4efe4";
    bit.style.animationDelay = `${i * 30}ms`;
    layer.appendChild(bit);
    window.setTimeout(() => bit.remove(), 1400);
  }
}

function fly(text, from, to, ms, className) {
  const layer = document.getElementById("fx-layer");
  if (!layer) return;
  const node = document.createElement("div");
  node.className = `fx-bit ${className || ""}`;
  node.textContent = text;
  node.style.left = `${from.x}px`;
  node.style.top = `${from.y}px`;
  node.style.transform = "translate(-50%, -50%)";
  layer.appendChild(node);
  requestAnimationFrame(() => {
    node.style.transition = `transform ${ms}ms ease, opacity ${Math.round(ms * 0.35)}ms ease ${Math.round(ms * 0.65)}ms`;
    node.style.transform = `translate(calc(-50% + ${to.x - from.x}px), calc(-50% + ${to.y - from.y}px))`;
    node.style.opacity = "0.2";
  });
  window.setTimeout(() => node.remove(), ms + 80);
}

function laterShort(kind, fewer) {
  window.setTimeout(() => playShort(kind, fewer), fewer || prefersFewer() ? 0 : 1200);
}

export function hideShort() {
  const layer = document.getElementById("short-layer");
  if (!layer) return;
  layer.hidden = true;
  layer.innerHTML = "";
  window.clearTimeout(shortTimer);
}

export function playShort(kind, fewer) {
  if (fewer || prefersFewer()) return;
  const spec = shortFor(kind);
  const layer = document.getElementById("short-layer");
  if (!spec || !layer) return;
  layer.hidden = false;
  layer.innerHTML = `<button type="button" class="short-stage enter" id="skip-short">
    <span class="cast" data-mood="${spec.mood}">${castSvg(spec.who, spec.mood)}</span>
    <span class="bubble"><strong>${spec.title}</strong><span>${spec.line}</span><em>Tap to skip</em></span>
  </button>`;
  window.clearTimeout(shortTimer);
  shortTimer = window.setTimeout(hideShort, 2400);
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
  else if (/passed GO|landed on GO/.test(text)) fx.kind = "go";
  else if (/Income Tax|Luxury Tax/.test(text)) fx.kind = "tax";
  else if (after.phase === "card" && before.phase !== "card") fx.kind = after.pending?.deck === "chest" ? "chest" : "chance";
  else if (/built a hotel/.test(text)) fx.kind = "hotel";
  else if (/built a house/.test(text)) fx.kind = "build";
  else if (/mortgaged/.test(text)) fx.kind = "mortgage";
  else if (after.phase === "auction") fx.kind = "auction";
  else if (/offered a trade|Trade completed/i.test(text)) fx.kind = "trade";
  else if (after.dice && (!before.dice || before.dice.join() !== after.dice.join())) fx.kind = "roll";
  fx.sound = fx.kind;
  fx.before = before;
  fx.after = after;
  return fx;
}

export function playFx(fx, fewer) {
  if (!fx || !fx.kind) return;
  const ms = fewer || prefersFewer() ? 180 : 1100;
  playSound(fx.sound === "leave" ? "go" : fx.sound === "bust" ? "tax" : fx.sound);
  const after = fx.after;
  if (fx.kind === "buy") {
    const buyer = after.players[after.currentIndex];
    const space = buyer.position;
    fly("Deed", spacePoint(space), chipPoint(buyer.id), ms, "deed");
    laterShort("buy", fewer);
  } else if (fx.kind === "rent") {
    const line = fx.lines.find((l) => / rent for /.test(l)) || "";
    const m = line.match(/^(.+) paid (.+) \$(\d+) rent/);
    const payer = after.players.find((p) => m && p.name === m[1]);
    const owner = after.players.find((p) => m && p.name === m[2]);
    if (payer && owner) fly(`$${m[3]}`, chipPoint(payer.id), chipPoint(owner.id), ms, "coin");
  } else if (fx.kind === "go") {
    const p = after.players.find((pl) => fx.lines.some((l) => l.startsWith(pl.name) && /GO/.test(l))) || after.players[after.currentIndex];
    fly("+$200", { x: window.innerWidth / 2, y: window.innerHeight / 2 }, chipPoint(p.id), ms, "coin");
    laterShort("go", fewer);
  } else if (fx.kind === "tax") {
    const p = after.players[after.currentIndex];
    fly("Tax", chipPoint(p.id), { x: window.innerWidth / 2, y: window.innerHeight * 0.42 }, ms, "coin");
    laterShort("tax", fewer);
  } else if (fx.kind === "card" || fx.kind === "chance" || fx.kind === "chest") {
    const layer = document.getElementById("fx-layer");
    if (layer && !fewer && !prefersFewer()) {
      const card = document.createElement("div");
      const chest = fx.kind === "chest" || after.pending?.deck === "chest";
      card.className = `fx-cardflip ${chest ? "chest" : "chance"}`;
      card.textContent = chest ? "Community Chest" : "Chance";
      layer.appendChild(card);
      window.setTimeout(() => card.remove(), 1600);
    }
  } else if (fx.kind === "jail") {
    fly("Jail", spacePoint(after.players[after.currentIndex].position), spacePoint(10), ms, "jail-bit");
    laterShort("jail", fewer);
  } else if (fx.kind === "win") {
    laterShort("win", fewer);
    burst(fewer);
    document.body.classList.add("celebrate");
    window.setTimeout(() => document.body.classList.remove("celebrate"), fewer ? 400 : 1600);
  } else if (fx.kind === "build" || fx.kind === "hotel") {
    dropBuilding(fx.kind === "hotel" ? "hotel" : "house", after, ms);
    laterShort("build", fewer);
  } else if (fx.kind === "mortgage") {
    fly("Pledged", { x: window.innerWidth / 2, y: 80 }, { x: window.innerWidth / 2, y: window.innerHeight / 2 }, ms, "deed");
    laterShort("mortgage", fewer);
  } else if (fx.kind === "auction") {
    fly("Going once", { x: window.innerWidth * 0.7, y: window.innerHeight * 0.35 }, { x: window.innerWidth * 0.45, y: window.innerHeight * 0.55 }, ms, "coin");
    laterShort("auction", fewer);
  } else if (fx.kind === "trade") {
    const a = after.players[0];
    const b = after.players[1];
    if (a && b) {
      fly("Deed", chipPoint(a.id), chipPoint(b.id), ms, "deed");
      fly("Deed", chipPoint(b.id), chipPoint(a.id), ms, "deed");
    }
    laterShort("trade", fewer);
  } else if (fx.kind === "bust") {
    fly("Out", { x: window.innerWidth / 2, y: window.innerHeight / 2 }, chipPoint(after.players.find((p) => p.bankrupt)?.id ?? after.players[0].id), ms, "bust-bit");
    laterShort("bust", fewer);
  } else if (fx.kind === "leave") {
    fly("Free", spacePoint(10), chipPoint(after.players[after.currentIndex].id), ms, "coin");
  }
}
