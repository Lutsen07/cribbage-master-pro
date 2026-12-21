import { playSound } from "./audio.js?v=polish";
import { castSvg, shortFor } from "./cast.js?v=polish";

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

function fly(text, from, to, ms, className) {
  const layer = document.getElementById("fx-layer");
  if (!layer) return;
  const node = document.createElement("div");
  node.className = `fx-bit ${className || ""}`;
  node.textContent = text;
  node.style.left = `${from.x}px`;
  node.style.top = `${from.y}px`;
  layer.appendChild(node);
  requestAnimationFrame(() => {
    node.style.transition = `transform ${ms}ms ease, opacity ${ms}ms ease`;
    node.style.transform = `translate(${to.x - from.x}px, ${to.y - from.y}px)`;
    node.style.opacity = "0.15";
  });
  window.setTimeout(() => node.remove(), ms + 40);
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
  layer.innerHTML = `<button type="button" class="short-card" id="skip-short">
    <span class="cast">${castSvg(spec.who)}</span>
    <strong>${spec.title}</strong>
    <span>${spec.line}</span>
    <em>Tap to skip</em>
  </button>`;
  window.clearTimeout(shortTimer);
  shortTimer = window.setTimeout(hideShort, 2200);
}

export function describeFx(before, after) {
  if (!before || !after) return null;
  const lines = after.log.slice(before.log.length);
  const text = lines.join("\n");
  const fx = { kind: null, lines, sound: null };
  if (/wins\./.test(text) || after.phase === "gameover") fx.kind = "win";
  else if (/is bankrupt/.test(text)) fx.kind = "bust";
  else if (/goes to Jail|sent to Jail|Go to Jail/i.test(text)) fx.kind = "jail";
  else if (/leaves Jail|out of Jail/.test(text)) fx.kind = "leave";
  else if (/bought /.test(text)) fx.kind = "buy";
  else if (/ rent for /.test(text)) fx.kind = "rent";
  else if (/passed GO|landed on GO/.test(text)) fx.kind = "go";
  else if (/Income Tax|Luxury Tax/.test(text)) fx.kind = "tax";
  else if (after.phase === "card" && before.phase !== "card") fx.kind = "card";
  else if (/built |hotel/i.test(text)) fx.kind = "build";
  else if (/mortgaged/.test(text)) fx.kind = "mortgage";
  else if (after.phase === "auction") fx.kind = "auction";
  else if (/trade/i.test(text)) fx.kind = "trade";
  else if (after.dice && (!before.dice || before.dice.join() !== after.dice.join())) fx.kind = "roll";
  fx.sound = fx.kind;
  fx.before = before;
  fx.after = after;
  return fx;
}

export function playFx(fx, fewer) {
  if (!fx || !fx.kind) return;
  const ms = fewer || prefersFewer() ? 180 : 700;
  playSound(fx.sound === "leave" ? "go" : fx.sound === "bust" ? "tax" : fx.sound);
  const after = fx.after;
  if (fx.kind === "buy") {
    const buyer = after.players[after.currentIndex];
    const space = buyer.position;
    fly("Deed", spacePoint(space), chipPoint(buyer.id), ms, "deed");
    playShort("buy", fewer);
  } else if (fx.kind === "rent") {
    const line = fx.lines.find((l) => / rent for /.test(l)) || "";
    const m = line.match(/^(.+) paid (.+) \$(\d+) rent/);
    const payer = after.players.find((p) => m && p.name === m[1]);
    const owner = after.players.find((p) => m && p.name === m[2]);
    if (payer && owner) fly(`$${m[3]}`, chipPoint(payer.id), chipPoint(owner.id), ms, "coin");
  } else if (fx.kind === "go") {
    const p = after.players.find((pl) => fx.lines.some((l) => l.startsWith(pl.name) && /GO/.test(l))) || after.players[after.currentIndex];
    fly("+$200", { x: window.innerWidth / 2, y: window.innerHeight / 2 }, chipPoint(p.id), ms, "coin");
    playShort("go", fewer);
  } else if (fx.kind === "tax") {
    const p = after.players[after.currentIndex];
    fly("Tax", chipPoint(p.id), { x: window.innerWidth / 2, y: 40 }, ms, "coin");
    playShort("tax", fewer);
  } else if (fx.kind === "card") {
    const layer = document.getElementById("fx-layer");
    if (layer && !fewer && !prefersFewer()) {
      const card = document.createElement("div");
      card.className = "fx-cardflip";
      card.textContent = after.pending?.deck === "chest" ? "Chest" : "Chance";
      layer.appendChild(card);
      window.setTimeout(() => card.remove(), ms + 200);
    }
  } else if (fx.kind === "jail") {
    playShort("jail", fewer);
  } else if (fx.kind === "win") {
    playShort("win", fewer);
    document.body.classList.add("celebrate");
    window.setTimeout(() => document.body.classList.remove("celebrate"), fewer ? 400 : 1600);
  } else if (fx.kind === "build" || fx.kind === "mortgage" || fx.kind === "auction" || fx.kind === "trade" || fx.kind === "bust" || fx.kind === "leave") {
    document.body.dataset.fx = fx.kind;
    window.setTimeout(() => { delete document.body.dataset.fx; }, ms);
  }
}
