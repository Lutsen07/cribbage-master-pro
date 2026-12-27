import {
  SPACES,
  GROUPS,
  GROUP_MEMBERS,
  PROPERTY_INDEXES,
  TOKENS,
  PLAYER_COLORS,
  RULES,
  cardById,
} from "./data.js?v=polish9y";
import {
  createGame,
  apply,
  serialize,
  deserialize,
  migrate,
  auctionActorId,
  rentFor,
  buildCheck,
  sellCheck,
  canRaiseCash,
} from "./engine.js?v=polish9y";
import { tokenSvg } from "./tokens.js?v=polish9y";
import { landingMessage } from "./landing.js?v=polish9y";
import { boardTileLabel } from "./board-label.js?v=polish9y";
import { groupArt, specialArt } from "./board-art.js?v=polish9y";
import { noticesFromLog } from "./notices.js?v=polish9y";
import { migratePreview, seedHistory, recordHistory, recapGroups, historyTurns, endGameStats } from "./history.js?v=polish9y";
import { die3d } from "./dice3d.js?v=polish9y";
import { pieceHtml } from "./pieces.js?v=polish9y";
import { loadPrefs, savePrefs, getPrefs, unlockAudio, playSound, tapFeel } from "./audio.js?v=polish9y";
import { describeFx, playFx, playShort, hideShort, cancelShorts, cardFlipPending, clearFx, spawnConfetti, stopCelebration, pauseCelebration } from "./fx.js?v=polish9y";
import { castSvg } from "./cast.js?v=polish9y";

const SAVE_KEY = window.LANDLORD_SAVE_KEY || "landlord-save-v1";
const BACKUP_KEY = "landlord-save-backup";
const PREVIEW = !!window.LANDLORD_PREVIEW;
let saveNotice = "";

const setupEl = document.getElementById("setup");
const gameEl = document.getElementById("game");
const boardEl = document.getElementById("board");
const playersEl = document.getElementById("players");
const bannerEl = document.getElementById("banner");
const promptEl = document.getElementById("prompt");
const actionsEl = document.getElementById("actions");
const overlayEl = document.getElementById("overlay");
const rulesFlag = document.getElementById("rules-flag");
const toastEl = document.getElementById("toast");
const landLabelEl = document.getElementById("land-label");

let state = null;
let setup = freshSetup();
let tradeDraft = null;
let moveAnim = null;
let cardHold = false;
let tumbleUntil = 0;
let tumbleTimer = 0;
let zoomTimer = 0;
let pendingMove = null;
let pendingFrom = null;
let pendingMoverId = null;
let landing = null;
let turnNotices = [];
let toastTimer = 0;
let cashFlash = {};
let cashHold = {};
let cashHoldTimer = 0;
let recapTurnShown = 0;
let historyOpen = false;
let handoffSeenTurn = 0;
let pendingFx = null;
let streetForm = "full";
let railForm = "full";

function shownCash(player) {
  if (!player || player.bankrupt) return "—";
  if (cashHold[player.id] != null) return money(cashHold[player.id]);
  return money(player.cash);
}

function holdLandingCash(before, after, kind) {
  cashHold = {};
  window.clearTimeout(cashHoldTimer);
  if (!before || !after || prefs.fewer) return;
  if (kind !== "rent" && kind !== "go" && kind !== "tax") return;
  for (const p of after.players) {
    const prev = before.players.find((b) => b.id === p.id);
    if (prev && prev.cash !== p.cash) cashHold[p.id] = prev.cash;
  }
  if (!Object.keys(cashHold).length) return;
  cashHoldTimer = window.setTimeout(() => {
    cashHold = {};
    if (state) render();
  }, 3200);
}

window.__landlordCashTick = (playerId, value, done) => {
  if (done) delete cashHold[playerId];
  else cashHold[playerId] = value;
};
let prefs = loadPrefs();
let resumePrompt = false;
document.body.classList.toggle("fewer-motion", !!prefs.fewer);

function applyTableMood() {
  const night = prefs.night !== false;
  document.body.classList.toggle("night-table", night);
  document.body.classList.toggle("mood-still", !!prefs.fewer || window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const turn = state?.historyMeta?.turn || 1;
  document.body.dataset.mood = !night ? "day" : turn < 8 ? "warm" : turn < 18 ? "dusk" : "cool";
}

applyTableMood();

function freshSetup() {
  return {
    count: 3,
    freeParkingPot: false,
    players: [0, 1, 2, 3, 4, 5].map((i) => ({
      name: `Player ${i + 1}`,
      token: TOKENS[i].id,
    })),
  };
}

function save() {
  if (!state) return;
  migratePreview(state);
  localStorage.setItem(SAVE_KEY, serialize(state));
}

function backupRawSave(raw) {
  if (!raw) return;
  localStorage.setItem(BACKUP_KEY, raw);
}

function load() {
  const raw = localStorage.getItem(SAVE_KEY);
  if (!raw) return null;
  try {
    return migratePreview(migrate(deserialize(raw)));
  } catch {
    backupRawSave(raw);
    saveNotice = "The saved game could not be loaded. A backup was kept.";
    return null;
  }
}

function dispatch(action) {
  try {
    const before = state;
    state = apply(state, action);
    recordHistory(before, state, newLogLines(before, state));
    cancelShorts();
    save();
    noteMoney(before, state);
    pendingFx = describeFx(before, state);
    holdLandingCash(before, state, pendingFx?.kind);
    if (pendingFx && (pendingFx.kind === "chance" || pendingFx.kind === "chest") && !prefs.fewer) cardHold = true;
    beginMove(before, state);
    if (action.type === "buy" && landing && before.pending?.spaceIndex != null) {
      const sp = SPACES[before.pending.spaceIndex];
      landing.bought = sp.price;
      landing.space = sp.index;
      landing.spaceName = sp.name;
    }
    if (!moveAnim && !tumbleTimer && !pendingMove) flushFx();
    render();
  } catch (err) {
    promptEl.textContent = err.message || "That move is not allowed.";
  }
}

function boardFxBusy() {
  return !!pendingFx || !!document.querySelector("#fx-layer .fx-flip, #fx-layer .fx-deed, #fx-layer .fx-coin, #fx-layer .fx-note, #fx-layer .fx-go, #fx-layer .fx-house, #fx-layer .fx-hotel, #fx-layer .fx-stamp, #fx-layer .fx-auction, #fx-layer .fx-spark, #fx-layer .fx-spark-ring, #fx-layer .fx-puff");
}

function fxLayerBusy() {
  return !!document.querySelector("#fx-layer .fx-flip, #fx-layer .fx-deed, #fx-layer .fx-coin, #fx-layer .fx-note, #fx-layer .fx-go, #fx-layer .fx-house, #fx-layer .fx-hotel, #fx-layer .fx-stamp, #fx-layer .fx-auction, #fx-layer .fx-bars, #fx-layer .fx-spark, #fx-layer .fx-spark-ring, #fx-layer .fx-puff");
}

function flushFx() {
  const fx = pendingFx;
  pendingFx = null;
  if (fx) {
    playFx(fx, prefs.fewer);
    if (state) render();
    const started = performance.now();
    const settle = () => {
      if (!state) return;
      if (fxLayerBusy() && performance.now() - started < 2800) {
        window.setTimeout(settle, 50);
        return;
      }
      render();
    };
    window.setTimeout(settle, prefs.fewer ? 0 : 60);
  }
}

function money(n) {
  return `$${n}`;
}

function deedMoney(n) {
  return `$${Number(n).toLocaleString("en-US")}`;
}

function gridPos(index) {
  if (index <= 10) return { col: 11 - index, row: 11 };
  if (index <= 20) return { col: 1, row: 21 - index };
  if (index <= 30) return { col: index - 19, row: 1 };
  return { col: 11, row: index - 29 };
}

function ownerOf(index) {
  const prop = state.props[index];
  if (!prop || prop.owner == null) return null;
  return state.players.find((p) => p.id === prop.owner) || null;
}

function renderSetup() {
  setupEl.hidden = false;
  gameEl.hidden = true;
  const taken = new Set(setup.players.slice(0, setup.count).map((p) => p.token));
  setupEl.innerHTML = `
    <div class="setup-scroll title-screen">
      ${PREVIEW ? `<div class="preview-label">Preview build</div>` : ""}
      <p class="logo-kicker">Pass the iPad. Play together.</p>
      <h1 class="logo-shine">Landlord</h1>
      <p class="logo-sub">Choose a piece, then start the game.</p>
      <div class="cast-line">
        <span class="cast-mini">${castSvg("willa", "grin")}<b>Willa</b></span>
        <span class="cast-mini">${castSvg("ned", "smile")}<b>Ned</b></span>
        <span class="cast-mini">${castSvg("juniper", "stern")}<b>Juniper</b></span>
      </div>
      ${saveNotice ? `<p id="save-notice">${escapeAttr(saveNotice)}</p>` : ""}
      <div class="setup-row count-row" id="count-row">
        ${[2, 3, 4, 5, 6].map((n) => `<button type="button" class="setup-choice ${setup.count === n ? "on" : ""}" data-count="${n}" aria-label="${n} players" aria-pressed="${setup.count === n ? "true" : "false"}"><b>${n}</b><span>players</span></button>`).join("")}
      </div>
      <div class="player-grid">
      ${setup.players.slice(0, setup.count).map((p, i) => `
        <div class="player-card" style="--pc:${PLAYER_COLORS[i]}">
          <span class="player-stripe"></span>
          <span class="token-hero" aria-hidden="true">${tokenSvg(p.token)}</span>
          <div class="player-card-body">
            <input data-name="${i}" maxlength="16" value="${escapeAttr(p.name)}" aria-label="Name">
            <div class="token-name">${escapeAttr(TOKENS.find((t) => t.id === p.token)?.name || p.token)}</div>
            <div class="token-picks" role="group" aria-label="Choose a token for ${escapeAttr(p.name)}">
              ${TOKENS.map((t) => {
                const mine = p.token === t.id;
                const used = taken.has(t.id) && !mine;
                return `<button type="button" data-token="${i}:${t.id}" class="${mine ? "on" : ""}" ${used ? "disabled" : ""} title="${t.name}" aria-label="${t.name}" aria-pressed="${mine ? "true" : "false"}">${tokenSvg(t.id)}</button>`;
              }).join("")}
            </div>
          </div>
        </div>
      `).join("")}
      </div>
      <button type="button" class="setup-choice pot-card ${setup.freeParkingPot ? "on" : ""}" id="pot-toggle" aria-label="Free Parking pot: ${setup.freeParkingPot ? "on" : "off"}" aria-pressed="${setup.freeParkingPot ? "true" : "false"}">
        <b>Free Parking</b>
        <span>${setup.freeParkingPot ? "Pot on" : "Pot off"}</span>
      </button>
      <div class="setup-bar">
        <button type="button" class="primary start-glow" id="start">Play</button>
        ${load() ? `<button type="button" id="resume">Resume saved game</button>` : ""}
      </div>
    </div>
  `;
}

function escapeAttr(s) {
  return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function displayPosition(player) {
  if (moveAnim && moveAnim.playerId === player.id) return moveAnim.shown;
  if ((pendingMove || tumbleTimer) && pendingMoverId === player.id && pendingFrom != null) return pendingFrom;
  return player.position;
}

function pathBetween(from, to, backward) {
  const path = [];
  let cur = from;
  if (from === to) return path;
  if (backward) {
    while (cur !== to) {
      cur = (cur + 39) % 40;
      path.push(cur);
    }
  } else {
    while (cur !== to) {
      cur = (cur + 1) % 40;
      path.push(cur);
    }
  }
  return path;
}

function beginMove(before, after) {
  if (!before || !after) return;
  const mover = after.players.find((p) => {
    const prev = before.players.find((b) => b.id === p.id);
    return prev && prev.position !== p.position;
  });
  if (!mover) {
    if (landing && after.players[after.currentIndex]?.id !== landing.playerId) landing = null;
    return;
  }
  const prev = before.players.find((b) => b.id === mover.id);
  const jailJump = mover.inJail && mover.position === RULES.jailIndex && !prev.inJail;
  const backward = !jailJump && mover.position !== prev.position && ((prev.position - mover.position + 40) % 40) <= 3
    && ((mover.position - prev.position + 40) % 40) > 3;
  const steps = jailJump ? [mover.position] : pathBetween(prev.position, mover.position, backward);
  landing = {
    playerId: mover.id,
    space: mover.position,
    color: mover.color,
    name: mover.name,
    spaceName: SPACES[mover.position].name,
    detail: landingMessage(after, mover.id),
    bought: null,
  };
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches || prefs.fewer;
  if (reduce || steps.length === 0) {
    moveAnim = null;
    return;
  }
  const startMove = () => {
    pendingFrom = null;
    pendingMoverId = null;
    moveAnim = { playerId: mover.id, shown: prev.position, steps, index: 0, timer: 0 };
    const hopMs = prefs.fewer ? 70 : (steps.length > 6 ? 180 : 320);
    const tick = () => {
      if (!moveAnim) return;
      const from = moveAnim.shown;
      moveAnim.shown = moveAnim.steps[moveAnim.index];
      moveAnim.index += 1;
      playSound("hop");
      renderBoard();
      fitTokens();
      followCamera(moveAnim.shown);
      try { hopPiece(mover.id, from, moveAnim.shown); } catch (err) { console.warn(err); }
      if (moveAnim.index >= moveAnim.steps.length) {
        moveAnim.timer = window.setTimeout(() => {
          if (!moveAnim) return;
          moveAnim = null;
          followCamera(null);
          flushFx();
          if (landing?.space != null) zoomToLanding(landing.space);
          render();
          bounceLanding();
        }, hopMs);
        return;
      }
      moveAnim.timer = window.setTimeout(tick, hopMs);
    };
    moveAnim.timer = window.setTimeout(tick, hopMs);
  };
  const rolled = !!(after.dice && (!before.dice || before.dice.join() !== after.dice.join() || before.log.length !== after.log.length));
  if (rolled && !reduce) {
    pendingFrom = prev.position;
    pendingMoverId = mover.id;
    pendingMove = startMove;
    window.clearTimeout(tumbleTimer);
    tumbleTimer = window.setTimeout(() => {
      tumbleTimer = 0;
      const go = pendingMove;
      pendingMove = null;
      if (go) go();
    }, 900);
    return;
  }
  startMove();
}

function hopPiece(playerId, fromIndex, toIndex) {
  const piece = document.querySelector(`[data-piece="${playerId}"]`);
  const fromEl = document.querySelector(`[data-space="${fromIndex}"]`);
  const toEl = document.querySelector(`[data-space="${toIndex}"]`);
  const host = document.getElementById("fx-layer");
  if (!piece || !fromEl || !toEl || !host || prefs.fewer) return;
  piece.classList.add("hopping");
  piece.style.opacity = "0";
  const live = piece.getBoundingClientRect();
  const origin = fromEl.getBoundingClientRect();
  const dest = toEl.getBoundingClientRect();
  const start = { x: origin.left + origin.width / 2, y: origin.top + origin.height * 0.46 };
  const end = { x: dest.left + dest.width / 2, y: dest.top + dest.height * 0.46 };
  const size = Math.max(54, Math.min(76, (live.width || origin.width || 42) * 1.42));
  const ghost = document.createElement("div");
  ghost.className = "fx-hop";
  ghost.style.setProperty("--pc", piece.style.getPropertyValue("--pc") || "#c0392b");
  ghost.innerHTML = piece.innerHTML;
  ghost.querySelector(".piece-bob")?.classList.remove("hop");
  ghost.style.width = `${size}px`;
  ghost.style.height = `${size}px`;
  host.appendChild(ghost);
  const shade = document.createElement("i");
  shade.className = "fx-hop-shadow";
  shade.style.width = `${Math.round(size * 0.62)}px`;
  shade.style.height = `${Math.round(size * 0.16)}px`;
  host.appendChild(shade);
  const midX = (start.x + end.x) / 2;
  const lift = Math.min(118, Math.max(74, Math.hypot(end.x - start.x, end.y - start.y) * 0.88));
  const midY = Math.max(size * 0.52 + 10, Math.min(start.y, end.y) - lift);
  const ease = "cubic-bezier(.2,.9,.2,1)";
  const dur = 430;
  ghost.animate([
    { transform: `translate(${start.x}px, ${start.y}px) translate(-50%, -50%) scale(1) rotate(0deg)` },
    { transform: `translate(${midX}px, ${midY}px) translate(-50%, -50%) scale(0.9, 1.18) rotate(-8deg)`, offset: 0.46 },
    { transform: `translate(${end.x}px, ${end.y}px) translate(-50%, -50%) scale(1.16, 0.82) rotate(0deg)`, offset: 0.86 },
    { transform: `translate(${end.x}px, ${end.y}px) translate(-50%, -50%) scale(1) rotate(0deg)` },
  ], { duration: dur, easing: ease, fill: "forwards" });
  shade.animate([
    { transform: `translate(${start.x}px, ${start.y + size * 0.38}px) translate(-50%, -50%) scale(1)`, opacity: 0.5 },
    { transform: `translate(${midX}px, ${Math.min(start.y, end.y) + size * 0.34}px) translate(-50%, -50%) scale(0.42)`, opacity: 0.16, offset: 0.46 },
    { transform: `translate(${end.x}px, ${end.y + size * 0.38}px) translate(-50%, -50%) scale(1.08)`, opacity: 0.46 },
  ], { duration: dur, easing: ease, fill: "forwards" });
  window.setTimeout(() => {
    ghost.remove();
    shade.remove();
    const live = document.querySelector(`[data-piece="${playerId}"]`);
    if (live) {
      live.style.opacity = "";
      live.classList.remove("hopping");
    }
  }, dur + 12);
}

function skipMove() {
  if (tumbleTimer) {
    window.clearTimeout(tumbleTimer);
    tumbleTimer = 0;
    pendingMove = null;
    pendingFrom = null;
    pendingMoverId = null;
    tumbleUntil = 0;
  }
  document.querySelectorAll(".fx-hop, .fx-hop-shadow").forEach((node) => node.remove());
  document.querySelectorAll(".piece.hopping").forEach((piece) => {
    piece.style.opacity = "";
    piece.classList.remove("hopping");
  });
  if (!moveAnim) {
    followCamera(null);
    flushFx();
    render();
    return;
  }
  window.clearTimeout(moveAnim.timer);
  moveAnim = null;
  followCamera(null);
  flushFx();
  render();
}

function paintLandingLabel() {
  if (!landLabelEl) return;
  if (!landing || moveAnim || pendingMove || tumbleTimer || cardHold || cardFlipPending() || state?.phase === "card") {
    landLabelEl.hidden = true;
    return;
  }
  landLabelEl.hidden = false;
  if (landing.bought) {
    landLabelEl.textContent = `Bought ${landing.spaceName} for $${landing.bought}`;
    placeLandingLabel();
    return;
  }
  const detail = landing.detail || "";
  landLabelEl.textContent = detail
    ? `${landing.name} landed on ${landing.spaceName}. ${detail}`
    : `${landing.name} landed on ${landing.spaceName}`;
  placeLandingLabel();
}

function placeLandingLabel() {
  if (!landLabelEl || landLabelEl.hidden || !promptEl) return;
  const prompt = promptEl.getBoundingClientRect();
  const ui = document.getElementById("center-ui")?.getBoundingClientRect();
  const bottom = Math.max(8, Math.round(window.innerHeight - prompt.top + 8));
  landLabelEl.style.bottom = `${bottom}px`;
  const leftCol = document.querySelector(".plaza-left")?.getBoundingClientRect();
  if (ui) {
    landLabelEl.style.left = `${Math.round((leftCol?.left || ui.left) + 2)}px`;
    landLabelEl.style.transform = "none";
    landLabelEl.style.maxWidth = `${Math.round((leftCol?.width || ui.width * 0.42))}px`;
  }
  const sheet = !overlayEl.hidden ? overlayEl.querySelector(".sheet") : null;
  if (sheet) {
    const sr = sheet.getBoundingClientRect();
    const br = landLabelEl.getBoundingClientRect();
    if (br.top < sr.bottom + 4 && br.bottom > sr.top) {
      const top = Math.min(sr.bottom + 6, prompt.top - br.height - 6);
      landLabelEl.style.bottom = `${Math.max(8, Math.round(window.innerHeight - top - br.height))}px`;
    }
  }
}

function showToast(text) {
  // One transient banner is the landing label. The ticker keeps the log.
  if (toastEl) toastEl.hidden = true;
  void text;
}

function newLogLines(before, after) {
  if (after.log.length > before.log.length) return after.log.slice(before.log.length);
  const prevLast = before.log[before.log.length - 1];
  const idx = prevLast ? after.log.lastIndexOf(prevLast) : -1;
  return idx >= 0 ? after.log.slice(idx + 1) : [];
}

function noteMoney(before, after) {
  if (!before || !after) return;
  if (after.currentIndex !== before.currentIndex) turnNotices = [];
  const fresh = noticesFromLog(newLogLines(before, after));
  if (fresh.length) {
    turnNotices = turnNotices.concat(fresh);
    showToast(fresh[fresh.length - 1]);
  }
  cashFlash = {};
  for (const p of after.players) {
    const prev = before.players.find((b) => b.id === p.id);
    if (!prev || prev.cash === p.cash) continue;
    cashFlash[p.id] = { dir: p.cash > prev.cash ? "flash-up" : "flash-down", delta: p.cash - prev.cash };
  }
  if (Object.keys(cashFlash).length) {
    window.setTimeout(() => {
      cashFlash = {};
      if (state) renderPlayers();
    }, 700);
  }
}

function syncAppHeight() {
  const vv = window.visualViewport;
  const height = Math.round(vv && vv.height ? vv.height : window.innerHeight);
  document.documentElement.style.setProperty("--app-height", `${height}px`);
}

function fitBoard() {
  if (!state || gameEl.hidden) return;
  boardEl.style.width = "100%";
  boardEl.style.height = "100%";
  boardEl.style.setProperty("--space-font", "16px");
  const ui = document.getElementById("center-ui");
  // Zoom and camera moves transform the board. Layout must use the untransformed size,
  // or a redraw during the animation shifts the Build button and Playwright sees it move.
  const transformed = boardEl.classList.contains("land-zoom")
    || boardEl.classList.contains("cam-follow")
    || document.body.classList.contains("jail-cam");
  const board = transformed
    ? { width: boardEl.offsetWidth, height: boardEl.offsetHeight }
    : boardEl.getBoundingClientRect();
  const sideNode = boardEl.querySelector("[data-space='11']");
  const topNode = boardEl.querySelector("[data-space='21']");
  const side = !sideNode ? null : transformed ? { width: sideNode.offsetWidth } : sideNode.getBoundingClientRect();
  const top = !topNode ? null : transformed ? { height: topNode.offsetHeight } : topNode.getBoundingClientRect();
  if (ui && side && top) {
    ui.style.width = `${Math.max(0, Math.floor(board.width - side.width * 2))}px`;
    ui.style.height = `${Math.max(0, Math.floor(board.height - top.height * 2))}px`;
  }
  fitTokens();
  fitBoardNames();
  fitSpaceText();
  fitRentLabels();
  fitTokens();
  clampSpaceText();
  for (const space of boardEl.querySelectorAll('.space[data-side="top"]:not([data-kind="street"])')) dropTopRowPrice(space);
  placeCityPlate();
  refreshOwnedNames();
}

function placeCityPlate() {
  const plate = boardEl.querySelector(".city-plate");
  const center = boardEl.querySelector(".center");
  if (!plate || !center) return;
  const cr = center.getBoundingClientRect();
  const dice = document.querySelector(".dice-tray")?.getBoundingClientRect();
  const prompt = document.getElementById("prompt")?.getBoundingClientRect();
  const topLimit = (dice ? dice.bottom : cr.top + cr.height * 0.42) + 8;
  const botLimit = (prompt ? prompt.top : cr.bottom - 10) - 6;
  const avail = Math.max(72, botLimit - topLimit);
  plate.style.width = `${Math.round(cr.width * 0.5)}px`;
  plate.style.maxHeight = `${Math.floor(avail)}px`;
  plate.style.bottom = `${Math.max(8, Math.round(cr.bottom - botLimit))}px`;
}

function nameFits(nm) {
  const limit = nm.clientWidth || 40;
  if (nm.scrollWidth > nm.clientWidth + 0.5) return false;
  return [...nm.querySelectorAll(".nw")].every((word) => word.getBoundingClientRect().width <= limit + 0.5);
}

function shrinkNameToFit(nm) {
  nm.style.letterSpacing = "";
  let size = 16;
  nm.style.fontSize = "16px";
  let guard = 0;
  while (guard++ < 20 && !nameFits(nm) && size > 12) {
    size -= 0.5;
    nm.style.fontSize = `${size}px`;
  }
  if (!nameFits(nm)) {
    let tracking = -0.02;
    while (tracking >= -0.08 && !nameFits(nm)) {
      nm.style.letterSpacing = `${tracking}em`;
      tracking -= 0.02;
    }
  }
}

function fitBoardNames() {
  const rails = [...boardEl.querySelectorAll('.space[data-kind="railroad"]')];
  railForm = "full";
  for (const space of rails) {
    const nm = space.querySelector(".nm");
    const sp = SPACES[Number(space.dataset.space)];
    if (!nm || !sp) continue;
    nm.style.letterSpacing = "";
    nm.innerHTML = spaceNameHtml(railroadDisplayName(sp, "full"));
    nm.style.fontSize = "16px";
    if (!nameFits(nm)) {
      shrinkNameToFit(nm);
      if (!nameFits(nm)) railForm = "rr";
    }
  }
  for (const space of rails) {
    const nm = space.querySelector(".nm");
    const sp = SPACES[Number(space.dataset.space)];
    if (!nm || !sp) continue;
    nm.innerHTML = spaceNameHtml(railroadDisplayName(sp, railForm));
    shrinkNameToFit(nm);
  }
  const streets = [...boardEl.querySelectorAll('.space[data-kind="street"]')];
  streetForm = "full";
  for (const space of streets) {
    const nm = space.querySelector(".nm");
    const sp = SPACES[Number(space.dataset.space)];
    if (!nm || !sp) continue;
    nm.style.letterSpacing = "";
    nm.style.fontSize = "16px";
    nm.innerHTML = spaceNameHtml(sp.name);
    if (!nameFits(nm)) streetForm = "bare";
  }
  for (const space of streets) {
    const nm = space.querySelector(".nm");
    const sp = SPACES[Number(space.dataset.space)];
    if (!nm || !sp) continue;
    nm.innerHTML = spaceNameHtml(streetForm === "bare" ? streetBareName(sp.name) : sp.name);
    shrinkNameToFit(nm);
  }
  for (const space of boardEl.querySelectorAll(".space.corner")) {
    const nm = space.querySelector(".nm");
    if (nm) shrinkNameToFit(nm);
  }
}

function refreshOwnedNames() {
  for (const btn of document.querySelectorAll(".mini-deed[data-space-jump]")) {
    const sp = SPACES[Number(btn.dataset.spaceJump)];
    const label = btn.querySelector("b");
    if (sp && label) label.innerHTML = spaceNameHtml(uiName(sp));
  }
  fitWholeWords();
}

function fitWholeWords() {
  const nodes = [
    ...document.querySelectorAll(".mini-deed b, .hold-item > span:first-child, .manage-name, .trade-prop, .pay-log li"),
  ];
  for (const el of nodes) {
    el.style.letterSpacing = "";
    let size = parseFloat(getComputedStyle(el).fontSize) || 13;
    const max = size;
    el.style.fontSize = `${max}px`;
    let guard = 0;
    while (guard++ < 16 && !wholeWordsFit(el) && size > 10) {
      size -= 0.5;
      el.style.fontSize = `${size}px`;
    }
  }
}

function wholeWordsFit(el) {
  const words = [...el.querySelectorAll(".nw")];
  if (!words.length) return el.scrollWidth <= el.clientWidth + 0.5;
  const limit = el.clientWidth || 40;
  return words.every((word) => word.getBoundingClientRect().width <= limit + 0.5);
}

function tokenSizeFor() {
  return 24;
}

function spaceSide(index) {
  if (index >= 1 && index <= 9) return "bottom";
  if (index >= 11 && index <= 19) return "left";
  if (index >= 21 && index <= 29) return "top";
  if (index >= 31 && index <= 39) return "right";
  return "corner";
}

function fitTokens() {
  for (const space of boardEl.querySelectorAll(".space")) {
    const pieces = [...space.querySelectorAll(".piece")];
    const box = space.getBoundingClientRect();
    const copy = space.querySelector(".corner-copy");
    const labels = [...space.querySelectorAll(".nm, .pr, .glyph, .houses, .bar")];
    if (copy) {
      copy.style.position = "";
      copy.style.left = "";
      copy.style.right = "";
      copy.style.top = "";
      copy.style.bottom = "";
      copy.style.width = "";
      copy.style.height = "";
    }
    for (const label of labels) {
      label.style.position = "";
      label.style.left = "";
      label.style.right = "";
      label.style.bottom = "";
      label.style.width = "";
      label.style.maxWidth = "";
    }
    for (const piece of pieces) {
      piece.style.position = "absolute";
      piece.style.margin = "0";
      piece.style.zIndex = "8";
      piece.style.pointerEvents = "none";
    }
    if (!pieces.length) {
      dropTopRowPrice(space);
      continue;
    }
    if (space.dataset.kind === "jail") {
      placeJailTokens(space, box);
      continue;
    }
    const n = pieces.length;
    let size = tokenSizeFor();
    if (space.classList.contains("corner")) {
      placeCornerTokens(space, box, pieces, copy);
      continue;
    }
    const side = space.dataset.side || spaceSide(Number(space.dataset.space));
    placeStripTokens(space, box, pieces, side, size);
  }
}

function clampInside(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function placeStripTokens(space, box, pieces, side, size) {
  const n = pieces.length;
  const inset = 2;
  const along = side === "left" || side === "right" ? box.height : box.width;
  const step = n > 1 ? Math.min(size * 0.5, Math.max(7, (along - size - inset * 2) / (n - 1))) : 0;
  const cluster = size + step * (n - 1);
  pieces.forEach((piece, i) => {
    piece.style.width = `${size}px`;
    piece.style.height = `${size}px`;
    piece.style.transform = "";
    let left = inset;
    let top = inset;
    if (side === "bottom") {
      left = (box.width - cluster) / 2 + i * step;
      top = inset;
    } else if (side === "top") {
      left = space.dataset.kind === "street"
        ? (box.width - cluster) / 2 + i * step
        : box.width - size - inset - i * step;
      top = box.height - size - inset;
    } else if (side === "left") {
      left = box.width - size - inset;
      top = (box.height - cluster) / 2 + i * step;
    } else {
      left = inset;
      top = (box.height - cluster) / 2 + i * step;
    }
    piece.style.left = `${clampInside(left, inset, box.width - size - inset)}px`;
    piece.style.top = `${clampInside(top, inset, box.height - size - inset)}px`;
  });
  if (space.dataset.kind !== "street") {
    liftTopRowPrice(space, box, size, inset);
    parkTokensClearOfText(space, box, pieces, side, size);
    dropTopRowPrice(space);
  }
}

function spaceTextRects(space) {
  const rects = [];
  const walker = document.createTreeWalker(space, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    if (node.textContent.trim() && !node.parentElement?.closest(".piece")) {
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) {
        if (r.width > 0.5 && r.height > 0.5) rects.push(r);
      }
    }
    node = walker.nextNode();
  }
  return rects;
}

function rectsOverlap(a, b, pad = 1) {
  return a.left < b.right - pad && a.right > b.left + pad && a.top < b.bottom - pad && a.bottom > b.top + pad;
}

function dropTopRowPrice(space) {
  if (space.dataset.side !== "top" || space.dataset.kind === "street") return;
  const price = space.querySelector(".pr");
  if (!price || !price.textContent.trim()) return;
  price.style.marginTop = "";
  const box = space.getBoundingClientRect();
  const priceBox = price.getBoundingClientRect();
  const token = space.querySelector(".piece");
  const floor = token ? token.getBoundingClientRect().top - 4 : box.bottom - 4;
  const gap = floor - priceBox.bottom;
  if (gap > 1 || gap < 0) price.style.marginTop = `${gap < 0 ? Math.floor(gap) : Math.round(gap)}px`;
}

function liftTopRowPrice(space, box, size, inset) {
  if (space.dataset.side !== "top") return;
  const price = space.querySelector(".pr");
  const glyph = space.querySelector(".glyph");
  const nm = space.querySelector(".nm");
  if (!price || !price.textContent.trim()) return;
  price.style.fontSize = "12px";
  price.style.lineHeight = "1";
  price.style.marginTop = "";
  const tokenTop = box.height - size - inset;
  const tooClose = () => price.getBoundingClientRect().bottom > space.getBoundingClientRect().top + tokenTop - 4;
  if (!tooClose()) return;
  if (nm) {
    nm.style.whiteSpace = "nowrap";
    nm.style.fontSize = "12px";
    nm.style.letterSpacing = "-0.04em";
    if (nm.scrollWidth > nm.clientWidth + 0.5) {
      nm.style.whiteSpace = "normal";
      nm.style.letterSpacing = "";
    }
  }
  let guard = 0;
  while (guard++ < 6 && tooClose() && glyph && glyph.getBoundingClientRect().height > 14) {
    const g = glyph.getBoundingClientRect();
    glyph.style.width = `${Math.max(14, g.width - 2)}px`;
    glyph.style.height = `${Math.max(14, g.height - 2)}px`;
  }
}

function topRowTokenTop(space, box, size, inset) {
  return box.height - size - inset;
}

function parkTokensClearOfText(space, box, pieces, side, size) {
  const texts = spaceTextRects(space);
  if (!texts.length) return;
  const hits = () => pieces.some((piece) => texts.some((text) => rectsOverlap(piece.getBoundingClientRect(), text)));
  if (!hits()) return;
  const inset = 2;
  const n = pieces.length;
  const along = side === "left" || side === "right" ? box.height : box.width;
  const step = n > 1 ? Math.min(size * 0.5, Math.max(7, (along - size - inset * 2) / (n - 1))) : 0;
  const cluster = size + step * (n - 1);
  const starts = side === "left" || side === "right"
    ? [inset, Math.max(inset, (box.height - cluster) / 2), Math.max(inset, box.height - cluster - inset)]
    : [inset, Math.max(inset, (box.width - cluster) / 2), Math.max(inset, box.width - cluster - inset)];
  for (const start of starts) {
    pieces.forEach((piece, i) => {
      if (side === "bottom") {
        piece.style.left = `${clampInside(start + i * step, inset, box.width - size - inset)}px`;
        piece.style.top = `${inset}px`;
      } else if (side === "top") {
        const rightAligned = space.dataset.kind !== "street";
        piece.style.left = `${clampInside(rightAligned ? box.width - size - inset - i * step : start + i * step, inset, box.width - size - inset)}px`;
        piece.style.top = `${topRowTokenTop(space, box, size, inset)}px`;
      } else if (side === "left") {
        piece.style.left = `${box.width - size - inset}px`;
        piece.style.top = `${clampInside(start + i * step, inset, box.height - size - inset)}px`;
      } else {
        piece.style.left = `${inset}px`;
        piece.style.top = `${clampInside(start + i * step, inset, box.height - size - inset)}px`;
      }
    });
    if (!hits()) return;
  }
}

function cornerTextHitsToken(space, pieces) {
  const copy = space.querySelector(".corner-copy");
  if (!copy) return false;
  const texts = spaceTextRects(copy);
  return pieces.some((piece) => texts.some((text) => rectsOverlap(piece.getBoundingClientRect(), text, 0.5)));
}

function clearCornerLabel(space, copy, pieces) {
  const glyph = copy.querySelector(".glyph");
  let guard = 0;
  while (guard++ < 6 && cornerTextHitsToken(space, pieces) && glyph) {
    const g = glyph.getBoundingClientRect();
    if (g.height <= 14) break;
    glyph.style.width = `${Math.max(14, g.width - 2)}px`;
    glyph.style.height = `${Math.max(14, g.height - 2)}px`;
  }
}

function placeCornerTokens(space, box, pieces, copy) {
  const n = pieces.length;
  const size = tokenSizeFor();
  const inset = 2;
  if (copy) {
    copy.style.position = "absolute";
    copy.style.left = "2px";
    copy.style.right = "2px";
    copy.style.top = "2px";
    copy.style.bottom = "2px";
    copy.style.width = "auto";
    copy.style.height = "auto";
    copy.style.justifyContent = "flex-start";
    copy.style.paddingBottom = `${size + 4}px`;
    const glyph = copy.querySelector(".glyph");
    if (glyph) {
      glyph.style.width = "20px";
      glyph.style.height = "20px";
    }
    for (const label of copy.querySelectorAll(".nm, .pr")) label.style.fontSize = "12px";
    clearCornerLabel(space, copy, pieces);
  }
  const step = n > 1 ? Math.min(12, Math.max(7, (box.width - size - inset * 2) / Math.max(1, n - 1))) : 0;
  pieces.forEach((piece, i) => {
    piece.style.width = `${size}px`;
    piece.style.height = `${size}px`;
    piece.style.transform = "";
    const left = box.width - size - inset - i * step;
    const top = box.height - size - inset;
    piece.style.left = `${clampInside(left, inset, box.width - size - inset)}px`;
    piece.style.top = `${clampInside(top, inset, box.height - size - inset)}px`;
  });
}

function placeJailTokens(space, box) {
  const size = tokenSizeFor();
  const zones = [
    { pieces: [...space.querySelectorAll('[data-zone="jail"] .piece')], host: space.querySelector(".jail-box") },
    { pieces: [...space.querySelectorAll('[data-zone="visit"] .piece')], host: space.querySelector(".jail-strip") },
  ];
  for (const zone of zones) {
    if (!zone.host || !zone.pieces.length) continue;
    const hr = zone.host.getBoundingClientRect();
    const sr = space.getBoundingClientRect();
    const visit = zone.host.classList.contains("jail-strip");
    zone.pieces.forEach((piece, i) => {
      piece.style.position = "absolute";
      piece.style.width = `${size}px`;
      piece.style.height = `${size}px`;
      const left = visit
        ? Math.min(sr.width - size - 2, hr.left - sr.left + hr.width - size - 2 - i * 10)
        : Math.min(sr.width - size - 2, Math.max(2, hr.left - sr.left + 3 + i * Math.max(8, size * 0.42)));
      const top = Math.min(sr.height - size - 1, Math.max(1, hr.top - sr.top + Math.max(1, (hr.height - size) / 2)));
      piece.style.left = `${left}px`;
      piece.style.top = `${top}px`;
      piece.style.zIndex = "5";
    });
  }
}

function clampSpaceText() {
  for (const space of boardEl.querySelectorAll(".space")) {
    const sr = space.getBoundingClientRect();
    const cs = getComputedStyle(space);
    const inset = {
      left: sr.left + (parseFloat(cs.paddingLeft) || 0) + 1,
      right: sr.right - (parseFloat(cs.paddingRight) || 0) - 1,
      top: sr.top + (parseFloat(cs.paddingTop) || 0) + 1,
      bottom: sr.bottom - (parseFloat(cs.paddingBottom) || 0) - 1,
    };
    const nodes = [...space.querySelectorAll(".nm, .pr, .corner-copy")].filter((el) => !el.classList.contains("rent") && !el.classList.contains("utility") && !el.classList.contains("mortgaged"));
    let guard = 0;
    while (guard++ < 16) {
      let overflow = false;
      for (const el of nodes) {
        const er = el.getBoundingClientRect();
        if (er.width > 0.5 && er.height > 0.5 && (er.left < inset.left || er.right > inset.right || er.top < inset.top || er.bottom > inset.bottom)) overflow = true;
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let node = walker.nextNode();
        while (node) {
          if (node.textContent.trim()) {
            const range = document.createRange();
            range.selectNodeContents(node);
            for (const r of range.getClientRects()) {
              if (r.width < 0.5 || r.height < 0.5) continue;
              if (r.left < inset.left || r.right > inset.right || r.top < inset.top || r.bottom > inset.bottom) overflow = true;
            }
          }
          node = walker.nextNode();
        }
      }
      if (!overflow) break;
      for (const el of nodes) {
        const size = parseFloat(getComputedStyle(el).fontSize) || 12;
        el.style.fontSize = `${Math.max(12, size - 0.5)}px`;
      }
    }
    const price = space.querySelector(".pr");
    const nm = space.querySelector(".nm");
    const glyph = space.querySelector(".glyph");
    let clear = 0;
    while (price && nm && clear++ < 12) {
      const pr = price.getBoundingClientRect();
      if (pr.bottom <= inset.bottom && pr.top >= inset.top) break;
      const size = parseFloat(getComputedStyle(nm).fontSize) || 12;
      if (size > 12) nm.style.fontSize = `${size - 0.5}px`;
      else if (glyph) {
        const g = glyph.getBoundingClientRect();
        if (g.height <= 20) break;
        glyph.style.width = `${Math.max(20, g.width - 2)}px`;
        glyph.style.height = `${Math.max(20, g.height - 2)}px`;
      } else break;
    }
  }
}

function streetBareName(name) {
  if (name === "Marvin Gardens") return name;
  return name.replace(/ (Avenue|Place)$/, "");
}

function railroadDisplayName(sp, form) {
  if (form === "rr") {
    if (sp.name === "Reading Railroad") return "Reading RR";
    if (sp.name === "Pennsylvania Railroad") return "Pennsylvania RR";
    if (sp.name === "B. & O. Railroad") return "B&O RR";
    return "Short Line RR";
  }
  return sp.name;
}

function uiName(sp) {
  if (!sp) return "";
  if (sp.type === "railroad") return railroadDisplayName(sp, railForm);
  if (sp.type === "street") return streetForm === "bare" ? streetBareName(sp.name) : sp.name;
  return sp.name;
}

function boardDisplayName(sp) {
  return uiName(sp);
}

function spaceNameHtml(name) {
  return name.split(/\s+/).filter(Boolean).map((word) => `<span class="nw">${escapeAttr(word)}</span>`).join(" ");
}

function spaceGlyph(sp) {
  const rich = specialArt(sp);
  if (rich) return rich;
  const common = `class="glyph" viewBox="0 0 32 32" aria-hidden="true"`;
  if (sp.type === "go") return `<svg ${common}><circle cx="16" cy="16" r="13" fill="#e7f6d8"/><path d="M6 16h12" stroke="#1e8449" stroke-width="3.2" stroke-linecap="round"/><path d="M16 8l10 8-10 8z" fill="#1e8449"/></svg>`;
  if (sp.type === "jail") return `<svg ${common}><rect x="5" y="5" width="22" height="22" rx="3" fill="#efe6d4" stroke="#1c1915" stroke-width="1.8"/><path d="M11 5v22M16 5v22M21 5v22M5 12h22M5 20h22" stroke="#1c1915" stroke-width="1.5"/></svg>`;
  if (sp.type === "parking") return `<svg ${common}><rect x="5" y="5" width="22" height="22" rx="5" fill="#1f6feb"/><path d="M12 23V9h6a4 4 0 0 1 0 8h-6" fill="none" stroke="#fff" stroke-width="2.2"/></svg>`;
  if (sp.type === "gotojail") return `<svg ${common}><rect x="6" y="7" width="20" height="18" rx="2" fill="#f8d7d2" stroke="#9b2226" stroke-width="1.8"/><path d="M11 7v18M16 7v18M21 7v18" stroke="#9b2226" stroke-width="1.5"/><path d="M8 16h16" stroke="#9b2226" stroke-width="1.5"/></svg>`;
  return "";
}

function cornerCast(kind) {
  const who = kind === "go" ? "willa" : kind === "parking" ? "ned" : "juniper";
  const mood = kind === "gotojail" || kind === "jail" ? "stern" : "grin";
  return `<span class="corner-cast" aria-hidden="true">${castSvg(who, mood)}</span>`;
}

function ownsFullSet(index) {
  const sp = SPACES[index];
  const owner = state.props[index]?.owner;
  if (owner == null || !sp.group || !GROUP_MEMBERS[sp.group]) return false;
  return GROUP_MEMBERS[sp.group].every((i) => state.props[i].owner === owner);
}

function buildingMarks(houses) {
  if (houses === 5) return `<span class="hotel" title="Hotel"><i></i></span>`;
  return Array.from({ length: houses }, () => `<span class="house" title="House"><i></i></span>`).join("");
}

function fitNonStreetName(nm) {
  nm.style.letterSpacing = "";
  nm.style.whiteSpace = "nowrap";
  let size = 16;
  nm.style.fontSize = "16px";
  let guard = 0;
  while (guard++ < 12 && nm.scrollWidth > nm.clientWidth + 0.5 && size > 12) {
    size -= 0.5;
    nm.style.fontSize = `${size}px`;
  }
  if (nm.scrollWidth <= nm.clientWidth + 0.5) return;
  nm.style.whiteSpace = "normal";
  shrinkNameToFit(nm);
}

function fitSpaceText() {
  for (const nm of boardEl.querySelectorAll(".nm")) shrinkNameToFit(nm);
  for (const space of boardEl.querySelectorAll('.space:not(.corner):not([data-kind="street"])')) {
    const nm = space.querySelector(".nm");
    if (nm) fitNonStreetName(nm);
  }
  for (const pr of boardEl.querySelectorAll(".corner-copy .pr")) {
    pr.style.fontSize = "16px";
    const words = [...pr.querySelectorAll(".nw")];
    if (!words.length) continue;
    let size = 16;
    let guard = 0;
    const limit = pr.clientWidth || pr.parentElement?.clientWidth || 40;
    while (guard++ < 28 && words.some((word) => word.getBoundingClientRect().width > limit + 0.5)) {
      if (size <= 12) break;
      size -= 0.5;
      pr.style.fontSize = `${size}px`;
    }
  }
}

function fitRentLabels() {
  for (const el of boardEl.querySelectorAll(".pr.rent, .pr.utility, .pr.mortgaged")) {
    el.style.transform = "";
    el.style.transformOrigin = "";
    el.style.fontSize = "13px";
    el.style.color = "#1c1915";
    el.style.fontWeight = "800";
  }
}

function renderBoard() {
  const cells = [];
  for (let i = 0; i < 40; i++) {
    const sp = SPACES[i];
    const pos = gridPos(i);
    const prop = state.props[i];
    const owner = ownerOf(i);
    const group = sp.group ? GROUPS[sp.group] : null;
    const here = state.players.filter((p) => !p.bankrupt && displayPosition(p) === i);
    const houses = prop?.houses || 0;
    const marks = buildingMarks(houses);
    const tile = boardTileLabel(state, i);
    const tileStyle = tile.color ? ` style="color:${tile.color}"` : "";
    const corner = sp.type === "go" || sp.type === "jail" || sp.type === "parking" || sp.type === "gotojail";
    const tokens = here.map((p) => pieceHtml(p, !!(moveAnim && moveAnim.playerId === p.id), p.id === current().id)).join("");
    let face = "";
    if (sp.type === "go") {
      face = `${cornerCast("go")}<span class="corner-copy"><svg class="glyph big" viewBox="0 0 32 32" aria-hidden="true"><path d="M4 16h16" stroke="#1e8449" stroke-width="4"/><path d="M16 6l12 10L16 26z" fill="#1e8449"/></svg><span class="nm">${spaceNameHtml("GO")}</span><span class="pr"><span class="nw">Collect</span> <span class="nw">$200</span></span></span><span class="tokens" data-count="${here.length}">${tokens}</span>`;
    } else if (sp.type === "jail") {
      const jailed = here.filter((p) => p.inJail);
      const visiting = here.filter((p) => !p.inJail);
      face = `${cornerCast("jail")}<span class="jail-layout"><span class="jail-box"><span class="jail-in-label">In Jail</span><span class="tokens" data-zone="jail" data-count="${jailed.length}">${jailed.map((p) => pieceHtml(p, false, p.id === current().id)).join("")}</span></span><span class="jail-strip"><span class="jail-visit-label">Just Visiting</span><span class="tokens" data-zone="visit" data-count="${visiting.length}">${visiting.map((p) => pieceHtml(p, false, p.id === current().id)).join("")}</span></span></span>`;
    } else if (corner) {
      face = `${cornerCast(sp.type)}<span class="corner-copy">${spaceGlyph(sp)}<span class="nm">${spaceNameHtml(sp.name)}</span>${tile.text ? `<span class="pr ${tile.kind}"${tileStyle}>${tile.text}</span>` : ""}${i === RULES.freeParkingIndex && state.settings.freeParkingPot ? `<span class="pr"><span class="nw">Pot</span> <span class="nw">${money(state.pot)}</span></span>` : ""}</span><span class="tokens" data-count="${here.length}">${tokens}</span>`;
    } else {
      face = `${group && sp.type === "street" ? `<span class="bar" style="background:${group.color}"></span>` : ""}
        ${sp.type === "street" ? groupArt(sp.group) : spaceGlyph(sp)}
        <span class="nm">${spaceNameHtml(boardDisplayName(sp))}</span>
        ${tile.text ? `<span class="pr ${tile.kind}"${tileStyle}>${tile.text}</span>` : ""}
        <span class="houses">${marks}</span>
        <span class="tokens" data-count="${here.length}">${tokens}</span>`;
    }
    const ownedClass = owner && sp.type === "street" ? ` owned${ownsFullSet(i) ? " set" : ""}` : "";
    cells.push(`
      <button type="button" class="space ${corner ? "corner" : ""}${ownedClass} ${prop?.mortgaged ? "mortgaged" : ""} ${landing && landing.space === i ? "landed" : ""}" data-space="${i}" data-kind="${sp.type}" data-side="${spaceSide(i)}" style="grid-column:${pos.col};grid-row:${pos.row};${owner ? `--own:${owner.color};` : ""}${landing && landing.space === i ? `--land:${landing.color}` : ""}">
        ${face}
        ${owner ? `<span class="own flag" style="--own:${owner.color}"></span>` : `<span class="own"></span>`}
      </button>
    `);
  }
  boardEl.innerHTML = cells.join("") + `
    <div class="center">
      <div class="city-plate" aria-hidden="true">
        <svg viewBox="0 0 360 200" role="presentation">
          <rect x="0" y="0" width="360" height="200" rx="18" fill="#7eb6d9"/>
          <circle cx="292" cy="38" r="18" fill="#f4d27a"/>
          <ellipse cx="70" cy="42" rx="28" ry="12" fill="#eef6fb"/>
          <ellipse cx="92" cy="42" rx="18" ry="10" fill="#eef6fb"/>
          <rect x="18" y="118" width="52" height="46" rx="3" fill="#f3e0c4"/>
          <path d="M14 118 L44 92 L74 118" fill="#c45c3e"/>
          <rect x="28" y="130" width="12" height="14" fill="#7eb6d9"/>
          <rect x="48" y="130" width="12" height="14" fill="#7eb6d9"/>
          <rect x="78" y="86" width="70" height="78" rx="3" fill="#efe2c8"/>
          <path d="M72 86 L113 52 L154 86" fill="#8c3f2c"/>
          <rect x="90" y="100" width="14" height="16" fill="#6aa0c4"/>
          <rect x="122" y="100" width="14" height="16" fill="#6aa0c4"/>
          <rect x="90" y="126" width="14" height="16" fill="#6aa0c4"/>
          <rect x="122" y="126" width="14" height="16" fill="#6aa0c4"/>
          <rect x="104" y="146" width="18" height="18" fill="#6b3a2a"/>
          <rect x="168" y="48" width="78" height="116" rx="4" fill="#d9c09a"/>
          <rect x="168" y="36" width="78" height="16" rx="3" fill="#9b2226"/>
          <rect x="198" y="22" width="18" height="16" fill="#9b2226"/>
          <rect x="180" y="60" width="14" height="14" fill="#f7f1e6"/>
          <rect x="202" y="60" width="14" height="14" fill="#f7f1e6"/>
          <rect x="224" y="60" width="14" height="14" fill="#f7f1e6"/>
          <rect x="180" y="84" width="14" height="14" fill="#f7f1e6"/>
          <rect x="202" y="84" width="14" height="14" fill="#f7f1e6"/>
          <rect x="224" y="84" width="14" height="14" fill="#f7f1e6"/>
          <rect x="180" y="108" width="14" height="14" fill="#f7f1e6"/>
          <rect x="202" y="108" width="14" height="14" fill="#f7f1e6"/>
          <rect x="224" y="108" width="14" height="14" fill="#f7f1e6"/>
          <rect x="196" y="136" width="22" height="28" fill="#5c3a1e"/>
          <rect x="258" y="100" width="58" height="64" rx="3" fill="#f0d7b0"/>
          <path d="M252 100 L287 74 L322 100" fill="#b5523a"/>
          <rect x="270" y="114" width="14" height="16" fill="#6aa0c4"/>
          <rect x="292" y="114" width="14" height="16" fill="#6aa0c4"/>
          <rect x="86" y="148" width="8" height="18" fill="#6b4a28"/>
          <circle cx="90" cy="140" r="16" fill="#2f7d4a"/>
          <rect x="318" y="146" width="8" height="20" fill="#6b4a28"/>
          <circle cx="322" cy="136" r="18" fill="#3d8f55"/>
          <rect x="0" y="164" width="360" height="36" fill="#5d6a58"/>
          <rect x="0" y="176" width="360" height="16" fill="#4a463c"/>
          <rect x="20" y="182" width="28" height="4" rx="2" fill="#e9c46a"/>
          <rect x="70" y="182" width="28" height="4" rx="2" fill="#e9c46a"/>
          <rect x="120" y="182" width="28" height="4" rx="2" fill="#e9c46a"/>
          <rect x="170" y="182" width="28" height="4" rx="2" fill="#e9c46a"/>
          <rect x="220" y="182" width="28" height="4" rx="2" fill="#e9c46a"/>
          <rect x="270" y="182" width="28" height="4" rx="2" fill="#e9c46a"/>
          <rect x="320" y="182" width="28" height="4" rx="2" fill="#e9c46a"/>
        </svg>
      </div>
      <h2>LANDLORD</h2>
      <p>${state.settings.freeParkingPot ? `Free Parking pot ${money(state.pot)}` : ""}</p>
    </div>
  `;
  renderDice();
}

function renderDice() {
  const mount = document.getElementById("dice-mount");
  if (!mount) return;
  if (performance.now() < tumbleUntil && mount.querySelector("#dice-stage")) {
    const readout = document.getElementById("dice-readout");
    if (readout) readout.textContent = state.dice ? rollCaption() : diceIdlePrompt();
    return;
  }
  mount.innerHTML = diceHtml();
  maybeAnimateDice();
}

const PIP_MAP = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function dieFace(value) {
  return die3d(value);
}

function canTapDice() {
  return !!state && (state.phase === "roll" || state.phase === "jail" || state.phase === "utilityRoll");
}

function diceIdlePrompt() {
  if (canTapDice()) return "Tap the dice to roll";
  if (state?.phase === "trade") return "Finish the trade first";
  if (state?.phase === "auction") return "Auction in progress";
  if (state?.phase === "buy") return "Buy or auction this space";
  if (state?.phase === "card") return "Finish the card first";
  return "Dice wait for the next roll";
}

function rollCaption() {
  if (!state.dice) return "Roll the dice";
  const [a, b] = state.dice;
  const total = a + b;
  const sum = `${a} + ${b} = ${total}`;
  if (state.rollNote) return `${sum}. ${state.rollNote}`;
  return sum;
}

function diceHtml() {
  const a = state.dice ? state.dice[0] : 1;
  const b = state.dice ? state.dice[1] : 1;
  const idle = state.dice ? "" : " idle";
  const total = state.dice ? a + b : "";
  return `<div class="dice-stage${idle}" id="dice-stage">
    <div class="dice-tray" id="dice-roll" role="button" tabindex="0" aria-label="Roll the dice">
      <div class="dice-pair">${dieFace(a)}${dieFace(b)}</div>
      ${state.dice ? `<div class="dice-total" id="dice-total">${total}</div>` : ""}
    </div>
    <p class="dice-readout" id="dice-readout">${state.dice ? rollCaption() : diceIdlePrompt()}</p>
    <p class="doubles-call" id="doubles-call" ${state.dice && state.dice[0] === state.dice[1] ? "" : "hidden"}>Doubles!</p>
    <p class="skip-hint" id="skip-hint" hidden>Tap the board to skip</p>
  </div>`;
}

let lastDiceKey = "";
function maybeAnimateDice() {
  if (!state.dice) {
    lastDiceKey = "";
    return;
  }
  const rolls = state.log.filter((line) => / rolled /.test(line)).length;
  const key = `${state.dice[0]}-${state.dice[1]}-${rolls}`;
  if (key === lastDiceKey) return;
  lastDiceKey = key;
  const stage = document.getElementById("dice-stage");
  if (!stage) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches || prefs.fewer;
  if (reduce) return;
  stage.classList.add("tumbling");
  stage.querySelectorAll(".die").forEach((die) => die.classList.add("rolling"));
  tumbleUntil = performance.now() + 1000;
  document.body.classList.add("motion-busy");
  playSound("roll");
  const tumbleEnd = {
    1: "rotateX(-18deg) rotateY(26deg)",
    2: "rotateX(-64deg) rotateY(22deg)",
    3: "rotateX(-18deg) rotateY(-64deg)",
    4: "rotateX(-18deg) rotateY(64deg)",
    5: "rotateX(64deg) rotateY(22deg)",
    6: "rotateX(-18deg) rotateY(154deg)",
  };
  stage.querySelectorAll(".die").forEach((die, i) => {
    const value = Number(die.dataset.value || 1);
    const cube = die.querySelector(".cube");
    cube?.querySelectorAll(".face").forEach((face) => face.classList.remove("front"));
    cube?.querySelector(`.f${value}`)?.classList.add("front");
    const spinX = 540 + i * 70;
    const spinY = 420 + i * 90;
    cube?.animate([
      { transform: `rotateX(${-22 - i * 8}deg) rotateY(${28 + i * 16}deg)` },
      { transform: `rotateX(${spinX * 0.28}deg) rotateY(${spinY * 0.34}deg)`, offset: 0.24 },
      { transform: `rotateX(${spinX * 0.55}deg) rotateY(${-spinY * 0.62}deg)`, offset: 0.5 },
      { transform: `rotateX(${spinX * 0.82}deg) rotateY(${spinY * 0.86}deg)`, offset: 0.76 },
      { transform: tumbleEnd[value] || tumbleEnd[1] },
    ], { duration: 980, easing: "cubic-bezier(.12,.7,.18,1)", fill: "forwards" });
  });
  stage.querySelector(".dice-pair")?.animate([
    { transform: "translateY(0) scale(1, 1) rotate(0deg)" },
    { transform: "translateY(-28px) scale(1.08, 0.9) rotate(-8deg)", offset: 0.18 },
    { transform: "translateY(6px) scale(0.92, 1.1) rotate(6deg)", offset: 0.4 },
    { transform: "translateY(-16px) scale(1.05, 0.95) rotate(-3deg)", offset: 0.62 },
    { transform: "translateY(3px) scale(0.98, 1.03) rotate(2deg)", offset: 0.82 },
    { transform: "translateY(0) scale(1, 1) rotate(0deg)" },
  ], { duration: 980, easing: "cubic-bezier(.18,.8,.2,1)", fill: "forwards" });
  stage.querySelector(".dice-total")?.animate([
    { transform: "scale(0.4)", opacity: 0 },
    { transform: "scale(1.18)", opacity: 1, offset: 0.7 },
    { transform: "scale(1)", opacity: 1 },
  ], { duration: 420, delay: 620, easing: "cubic-bezier(.2,.9,.2,1)", fill: "both" });
  window.setTimeout(() => {
    stage.querySelector(".dice-pair")?.getAnimations().forEach((anim) => anim.cancel());
    stage.querySelectorAll(".die").forEach((die) => {
      die.querySelector(".cube")?.getAnimations().forEach((anim) => anim.cancel());
      die.classList.remove("rolling");
    });
    stage.classList.remove("tumbling");
  }, 1000);
  window.setTimeout(() => {
    tumbleUntil = 0;
    if (!moveAnim) document.body.classList.remove("motion-busy");
    if (state && !moveAnim && !pendingMove) render();
  }, 1000);
}

function focusPlayer() {
  if (state.phase === "auction") {
    const id = auctionActorId(state);
    return state.players.find((p) => p.id === id) || current();
  }
  return current();
}

function ownedSwatches(playerId) {
  const colors = ["brown", "lightBlue", "pink", "orange", "red", "yellow", "green", "darkBlue"];
  const sets = colors.map((g) => {
    const members = GROUP_MEMBERS[g] || [];
    const owned = members.filter((i) => state.props[i].owner === playerId).length;
    if (!owned) return "";
    const pips = members.map((i) => {
      const on = state.props[i].owner === playerId;
      return `<i class="set-pip${on ? " on" : ""}" style="--g:${GROUPS[g].color}" title="${SPACES[i].name}"></i>`;
    }).join("");
    return `<span class="set-pips" title="${GROUPS[g].name} ${owned}/${members.length}">${pips}</span>`;
  }).join("");
  const rr = (GROUP_MEMBERS.railroad || []).filter((i) => state.props[i].owner === playerId).length;
  const ut = (GROUP_MEMBERS.utility || []).filter((i) => state.props[i].owner === playerId).length;
  return `${sets}${rr ? `<span class="count-pip">RR ${rr}</span>` : ""}${ut ? `<span class="count-pip">UT ${ut}</span>` : ""}`;
}

function renderPlayers() {
  const focus = focusPlayer();
  playersEl.innerHTML = state.players.map((p) => `
    <button type="button" class="prow ${p.id === focus.id && !p.bankrupt ? "current" : ""} ${p.bankrupt ? "out cracked" : ""}" data-player="${p.id}">
      <span class="chip-piece" style="background:${p.color}">${tokenSvg(p.token)}</span>
      <span class="chip-name">${escapeAttr(p.name)}</span>
      <span class="cash ${cashFlash[p.id] ? cashFlash[p.id].dir : ""}" ${cashFlash[p.id] ? `data-cash-delta="${cashFlash[p.id].delta}"` : ""}>${shownCash(p)}${cashFlash[p.id] && cashHold[p.id] == null ? ` <span class="cash-delta">${cashFlash[p.id].delta > 0 ? "+" : "−"}${money(Math.abs(cashFlash[p.id].delta))}</span>` : ""}</span>
      <span class="chip-meta">
        <span class="swatches">${ownedSwatches(p.id)}</span>
        ${p.inJail ? `<span class="badge jail-badge">Jail</span>` : ""}
        <span class="badge" title="Get Out of Jail Free cards">${p.jailCards.length ? `GOOJF ${p.jailCards.length}` : ""}</span>
      </span>
    </button>`).join("");
  const strip = document.getElementById("owned-strip");
  if (strip) {
    const me = current();
    const owned = PROPERTY_INDEXES.filter((i) => state.props[i].owner === me.id);
    const cards = owned.length
      ? owned.map((i) => {
        const sp = SPACES[i];
        const color = sp.group ? GROUPS[sp.group].color : "#5d6d7e";
        const prop = state.props[i];
        const mark = prop.houses === 5 ? "Hotel" : prop.houses ? `${prop.houses}h` : prop.mortgaged ? "Mort" : money(sp.price);
        return `<button type="button" class="mini-deed" data-space-jump="${i}" style="--g:${color}"><span class="deed-band"></span><b>${spaceNameHtml(uiName(sp))}</b><em>${mark}</em></button>`;
      }).join("")
      : `<span class="owned-empty">No properties yet</span>`;
    strip.hidden = owned.length === 0;
    strip.innerHTML = owned.length
      ? `<div class="owned-head">Your properties</div><div class="owned-cards">${cards}</div>`
      : "";
  }
}

function current() {
  return state.players[state.currentIndex];
}

function paymentLogHtml() {
  if (!turnNotices.length) return "";
  return `<ul class="pay-log">${turnNotices.map((line) => `<li>${spaceNameHtml(line)}</li>`).join("")}</ul>`;
}

function tradeSideText(playerId, side) {
  const name = state.players[playerId].name;
  const bits = [];
  if (side.cash) bits.push(money(side.cash));
  for (const i of side.properties || []) bits.push(SPACES[i].name);
  for (const c of side.cards || []) bits.push("Get Out of Jail Free");
  return `${name} gives: ${bits.length ? bits.join(", ") : "nothing"}`;
}

function confirmButton(playerId, confirmed) {
  const name = state.players[playerId].name;
  if (confirmed) return `<button type="button" class="primary" disabled>${escapeAttr(name)} confirmed ✓</button>`;
  return `<button type="button" class="primary" data-act="confirmTrade" data-player="${playerId}">${escapeAttr(name)} confirms</button>`;
}

function buildingLabel(space, houses) {
  if (!space || space.type !== "street") return "";
  if (houses === 5) return "Hotel";
  if (houses === 1) return "1 house";
  if (houses > 1) return `${houses} houses`;
  return "No buildings";
}

function promptText() {
  if (moveAnim || tumbleTimer || pendingMove || performance.now() < tumbleUntil || cardHold || cardFlipPending()) return "Moving.";
  if (state.phase === "gameover") return `${state.players.find((p) => p.id === state.winnerId)?.name || "Someone"} wins.`;
  const p = current();
  if (p.bankrupt && state.phase !== "auction") return `Tap End turn.`;
  if (state.phase === "debt") {
    const d = state.debt;
    const who = state.players.find((x) => x.id === d.debtorId);
    return `${who.name} owes ${money(d.amount)}. Sell buildings or mortgage, then pay.`;
  }
  if (state.phase === "auction") {
    const actor = state.players.find((x) => x.id === auctionActorId(state));
    const prop = SPACES[state.auction.spaceIndex].name;
    return `Bid or pass.`;
  }
  if (state.phase === "trade") return `Both players confirm this trade, or cancel.`;
  if (state.phase === "buy") return `Buy this property or send it to auction.`;
  if (state.phase === "card") return `Read the card, then continue.`;
  if (state.phase === "utilityRoll") {
    return state.pending?.tenTimes === false
      ? "Throw the dice. Utility rent is based on this throw."
      : "Throw the dice. Rent is 10 times the roll.";
  }
  if (state.phase === "jail") return `Pay $50, use a card, or roll for doubles.`;
  if (state.phase === "roll" && state.extraRoll) return `Rolled doubles. Roll again.`;
  if (state.phase === "roll") return `Roll the dice.`;
  if (state.phase === "manage") return `Turn done. Build, mortgage, or trade, then tap End turn.`;
  return state.message || "";
}

function btnIcon(name) {
  const open = `<svg class="btn-ico" viewBox="0 0 24 24" aria-hidden="true">`;
  if (name === "dice") {
    return `${open}<rect x="3" y="3" width="18" height="18" rx="3.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8" cy="8" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="16" cy="16" r="1.5" fill="currentColor"/></svg>`;
  }
  if (name === "hammer") {
    return `${open}<path fill="currentColor" d="M4 10.5 11 3.5l4.2 4.2-2.2 2.2 1.6 1.6-2 2-1.6-1.6-2.4 2.4z"/><path d="M12.2 13.2 20 21" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`;
  }
  if (name === "hands") {
    return `${open}<path fill="currentColor" d="M2 11.5c1.2-2.2 3.4-3 5.2-1.6L9 11.2l1.2-1.4c1.4-1.6 3.6-1.4 4.8.2l1.2 1.6 1.4-1.2c1.6-1.3 3.6-.6 4.4 1.2l.6 1.6c.4 1.1-.4 2.2-1.5 2.2h-1.2l.4 1.6c.2 1-.6 1.8-1.6 1.6l-2.2-.5-1.4 1.6c-.7.8-2 .7-2.5-.2L11.4 16l-1.6 1.5c-.8.8-2.1.5-2.5-.5L6.4 15H4.2C3 15 2.2 13.8 2.6 12.7z"/></svg>`;
  }
  return "";
}

function renderActions() {
  const bits = [];
  const p = current();
  const motionBusy = !!moveAnim || !!tumbleTimer || !!pendingMove || performance.now() < tumbleUntil;
  if (motionBusy) {
    bits.push(`<p>Moving.</p>`);
    actionsEl.classList.remove("auction-live");
    actionsEl.innerHTML = bits.join("");
    return;
  }
  if (p.bankrupt && state.phase === "manage") {
    bits.push(`<button type="button" class="primary" data-act="endTurn">End turn</button>`);
    actionsEl.classList.remove("auction-live");
    actionsEl.innerHTML = bits.join("");
    return;
  }
  if (state.phase === "roll") {
    bits.push(`<button type="button" class="primary icon-roll" data-act="roll">${btnIcon("dice")}Roll</button>`);
  }
  if (state.phase === "jail") {
    bits.push(`<button type="button" class="primary" data-act="jailRoll">Roll for doubles</button>`);
    bits.push(`<div class="row"><button type="button" data-act="jailPay">Pay $50</button>${p.jailCards.length ? `<button type="button" data-act="jailCard">Use jail card</button>` : ""}</div>`);
  }
  if (state.phase === "buy") {
    const price = SPACES[state.pending.spaceIndex].price;
    if (p.cash >= price) bits.push(`<button type="button" class="primary" data-act="buy">Buy ${money(price)}</button>`);
    else bits.push(`<button type="button" data-act="raiseBuy">Raise cash to buy</button>`);
    bits.push(`<button type="button" data-act="declineBuy">Auction</button>`);
  }
  if (state.phase === "card" && (cardHold || cardFlipPending())) {
    bits.push(`<p>Drawing a card.</p>`);
  }
  if (state.phase === "utilityRoll") {
    bits.push(`<button type="button" class="primary" data-act="utilityRoll">Throw dice</button>`);
  }
  actionsEl.classList.toggle("auction-live", state.phase === "auction");
  if (state.phase === "auction") {
    bits.push(`<p class="auction-wait">Bid or pass on the auction stage.</p>`);
  }
  if (state.phase === "debt") {
    const d = state.debt;
    const who = state.players.find((x) => x.id === d.debtorId);
    bits.push(`<button type="button" class="primary" data-act="payDebt" ${who.cash < d.amount ? "disabled" : ""}>Pay ${money(d.amount)}</button>`);
    bits.push(`<button type="button" data-act="raise">Sell or mortgage</button>`);
    const canRaise = who.cash < d.amount && canRaiseCash(state, who.id);
    bits.push(`<button type="button" class="danger" data-act="bankrupt" ${canRaise ? "disabled" : ""}>Declare bankruptcy</button>`);
  }
  if (state.phase === "manage" || state.phase === "roll" || state.phase === "jail") {
    bits.push(`<div class="row"><button type="button" class="icon-build" data-act="manage">${btnIcon("hammer")}Build</button><button type="button" class="icon-trade" data-act="trade">${btnIcon("hands")}Trade</button></div>`);
  }
  if (state.phase === "manage") {
    bits.push(`<button type="button" class="primary end-turn-big" data-act="endTurn">End turn</button>`);
  }
  if (state.phase === "trade") {
    bits.push(`<p class="trade-summary">Both players confirm on the trade table.</p>`);
  }
  actionsEl.innerHTML = bits.join("");
}

function historyLayer() {
  return document.getElementById("history-layer");
}

function closeHistoryLayer() {
  const layer = historyLayer();
  if (!layer) return;
  layer.hidden = true;
  layer.innerHTML = "";
  delete layer.dataset.mode;
  historyOpen = false;
}

function showHistoryLog() {
  const layer = historyLayer();
  if (!layer || !state) return;
  historyOpen = true;
  layer.dataset.mode = "log";
  const turns = historyTurns(state);
  const body = turns.length
    ? turns.map((group) => `
      <section class="history-turn" data-turn="${group.turn}">
        <h3><span class="tok" style="background:${group.color}">${tokenSvg(group.token)}</span> Turn ${group.turn} - ${escapeAttr(group.playerName)}</h3>
        <ul>${group.lines.map((line) => `<li>${spaceNameHtml(line)}</li>`).join("")}</ul>
      </section>`).join("")
    : `<p class="history-empty">No turns recorded yet.</p>`;
  layer.hidden = false;
  layer.innerHTML = `
    <div class="history-sheet sheet-sticky" data-history-log="1" role="dialog" aria-label="History">
      <div class="sheet-body history-scroll">
        <h2>History</h2>
        ${body}
      </div>
      <div class="sheet-foot">
        <button type="button" class="primary history-close" id="history-close">Close</button>
      </div>
    </div>`;
  layer.querySelector("#history-close").onclick = () => {
    closeHistoryLayer();
    render();
  };
}

function showRecap() {
  const layer = historyLayer();
  if (!layer || !state || historyOpen) return;
  const groups = recapGroups(state);
  const turn = state.historyMeta?.turn || 1;
  const seen = Math.max(recapTurnShown, state.historyMeta?.recapSeenTurn || 0);
  if (!groups.length || seen === turn) {
    if (!historyOpen && layer.dataset.mode === "recap") closeHistoryLayer();
    return;
  }
  if (layer.dataset.mode === "recap" && !layer.hidden) return;
  if (layer.dataset.mode === "recap" && layer.hidden) {
    layer.hidden = false;
    return;
  }
  layer.hidden = false;
  layer.dataset.mode = "recap";
  layer.classList.toggle("still", !!prefs.fewer);
  layer.innerHTML = recapCardHtml(groups);
  const dismiss = () => {
    recapTurnShown = turn;
    if (state?.historyMeta) state.historyMeta.recapSeenTurn = turn;
    save();
    closeHistoryLayer();
    render();
  };
  bindRecapDismiss(layer, dismiss);
}

function syncHistoryUi(motionBusy) {
  const layer = historyLayer();
  if (!layer) return;
  if (!state) {
    closeHistoryLayer();
    return;
  }
  if (state.phase === "gameover") {
    closeHistoryLayer();
    return;
  }
  if (resumePrompt) {
    closeHistoryLayer();
    return;
  }
  if (historyOpen) return;
  if (motionBusy) {
    if (layer.dataset.mode === "recap") {
      layer.hidden = true;
    }
    return;
  }
  if (state.phase === "roll" || state.phase === "jail") showHandoff();
  else if (layer.dataset.mode === "recap" || layer.dataset.mode === "pass") closeHistoryLayer();
}

function recapCardHtml(groups) {
  return `
    <div class="history-recap" id="history-recap" role="dialog" aria-label="Since your last turn">
      <div class="history-kicker">Since your last turn</div>
      <div class="history-recap-list">
        ${groups.map((group) => `
          <div class="history-group">
            <div class="history-who"><span class="tok" style="background:${group.color}">${tokenSvg(group.token)}</span> ${escapeAttr(group.name)}</div>
            ${group.lines.map((line) => `<div class="history-line">${spaceNameHtml(line)}</div>`).join("")}
          </div>`).join("")}
      </div>
      <button type="button" class="history-dismiss" id="history-continue">Tap to continue</button>
    </div>`;
}

function bindRecapDismiss(layer, dismiss) {
  layer.querySelector("#history-continue")?.focus();
  const card = layer.querySelector("#history-recap");
  const list = layer.querySelector(".history-recap-list");
  if (!card || !list) return;
  let scrollGesture = false;
  let startY = 0;
  let startScroll = 0;
  list.addEventListener("pointerdown", (e) => {
    scrollGesture = false;
    startY = e.clientY;
    startScroll = list.scrollTop;
  });
  list.addEventListener("pointermove", (e) => {
    if (Math.abs(e.clientY - startY) > 8 || list.scrollTop !== startScroll) scrollGesture = true;
  });
  list.addEventListener("scroll", () => { scrollGesture = true; });
  card.addEventListener("click", (e) => {
    if (e.target.closest("#history-continue")) {
      dismiss();
      return;
    }
    if (scrollGesture || list.scrollTop !== startScroll) {
      scrollGesture = false;
      return;
    }
    dismiss();
  });
}

function showHandoff() {
  const layer = historyLayer();
  if (!layer || !state || historyOpen) return;
  const turn = state.historyMeta?.turn || 1;
  const handoffSeen = Math.max(handoffSeenTurn, state.historyMeta?.handoffSeenTurn || 0);
  if (turn <= 1 || handoffSeen === turn) {
    showRecap();
    return;
  }
  if (layer.dataset.mode === "pass" && !layer.hidden) return;
  const p = current();
  const groups = recapGroups(state);
  const seen = Math.max(recapTurnShown, state.historyMeta?.recapSeenTurn || 0);
  const recap = groups.length && seen !== turn ? groups : [];
  layer.hidden = false;
  layer.dataset.mode = "pass";
  layer.classList.toggle("still", !!prefs.fewer);
  layer.innerHTML = `
    <div class="pass-screen${recap.length ? " with-recap" : ""}" id="pass-screen" style="--pc:${p.color}" role="dialog" aria-label="Pass the iPad to ${escapeAttr(p.name)}">
      <div class="pass-head">
        <span class="pass-token" style="background:${p.color}">${tokenSvg(p.token)}</span>
        <strong>Pass the iPad to ${escapeAttr(p.name)}</strong>
      </div>
      ${recap.length ? recapCardHtml(recap) : `<button type="button" class="history-dismiss" id="history-continue">Tap to continue</button>`}
    </div>`;
  const dismiss = () => {
    handoffSeenTurn = turn;
    if (state.historyMeta) state.historyMeta.handoffSeenTurn = turn;
    if (recap.length) {
      recapTurnShown = turn;
      if (state.historyMeta) state.historyMeta.recapSeenTurn = turn;
    }
    save();
    closeHistoryLayer();
    render();
  };
  if (recap.length) bindRecapDismiss(layer, dismiss);
  else layer.querySelector("#history-continue")?.focus();
  layer.querySelector("#pass-screen").addEventListener("click", (e) => {
    if (e.target.closest("#history-recap")) return;
    dismiss();
  });
}

function render() {
  if (!state) {
    renderSetup();
    return;
  }
  setupEl.hidden = true;
  gameEl.hidden = false;
  const p = focusPlayer();
  const bannerWho = state.phase === "gameover"
    ? "Game over"
    : state.phase === "auction"
      ? `Auction: pass the iPad to ${escapeAttr(p.name)}`
      : state.phase === "trade"
        ? "Trade: both players confirm"
        : current().bankrupt
          ? `${escapeAttr(current().name)} is out. Tap End turn.`
          : `Pass the iPad to ${escapeAttr(p.name)}`;
  bannerEl.innerHTML = `
    <span class="tok" style="background:${p.color};width:40px;height:40px">${tokenSvg(p.token)}</span>
    <div>
      <div class="who">${bannerWho}</div>
      <div>${state.phase === "trade" ? "Both players must confirm" : state.dice ? `${state.dice[0]} + ${state.dice[1]} = ${state.dice[0] + state.dice[1]}` : "Waiting for a roll"}</div>
    </div>
    <div class="cash">${shownCash(p)}</div>
  `;
  bannerEl.style.boxShadow = `inset 0 -6px 0 ${p.color}`;
  renderBoard();
  renderPlayers();
  promptEl.innerHTML = `<div>${spaceNameHtml(promptText())}</div>`;
  fitWholeWords();
  renderActions();
  const motionBusy = !!moveAnim || !!tumbleTimer || !!pendingMove || performance.now() < tumbleUntil || !!document.querySelector(".dice-stage.tumbling");
  const fxBusy = boardFxBusy();
  document.body.classList.toggle("motion-busy", motionBusy || fxBusy);
  if (motionBusy || fxBusy) {
    overlayEl.hidden = true;
  } else if (state.phase === "card" && state.pending?.cardId && !cardHold && !cardFlipPending()) {
    hideShort();
    showCard(state.pending.cardId);
  } else if (state.phase === "buy" && state.pending?.spaceIndex != null) {
    hideShort();
    showBuyDeed(state.pending.spaceIndex);
  } else if (state.phase === "auction" && state.auction) {
    hideShort();
    showAuctionDeed();
  } else if (state.phase === "trade" && state.trade) {
    hideShort();
    showTradeConfirm();
  }
  else if (overlayEl.dataset.buy || overlayEl.dataset.auction || overlayEl.dataset.trade) {
    overlayEl.hidden = true;
    overlayEl.innerHTML = "";
    delete overlayEl.dataset.buy;
    delete overlayEl.dataset.auction;
    delete overlayEl.dataset.trade;
  }
  const sheetOpen = !overlayEl.hidden && !overlayEl.classList.contains("victory-layer");
  document.body.classList.toggle("sheet-open", sheetOpen);
  pauseCelebration(sheetOpen);
  if (state.phase === "gameover" && !overlayEl.querySelector("[data-new-game]")) {
    document.body.classList.add("game-over");
    hideShort(true);
    if (!document.querySelector(".winner-token")) clearFx();
    showWinner();
    if (!prefs.fewer && !document.body.dataset.confetti) {
      document.body.dataset.confetti = "1";
      spawnConfetti();
    }
  } else {
    document.body.classList.remove("game-over");
    delete document.body.dataset.confetti;
  }
  if (state.phase === "auction" && state.auction && !moveAnim) {
    landLabelEl.hidden = false;
    landLabelEl.textContent = `Auction for ${SPACES[state.auction.spaceIndex].name}`;
    placeLandingLabel();
  } else if (state.phase === "jail" && !moveAnim) {
    landLabelEl.hidden = false;
    landLabelEl.textContent = "In Jail";
    placeLandingLabel();
  } else {
    paintLandingLabel();
  }
  fitBoard();
  applyTableMood();
  placeLandingLabel();
  const skipHint = document.getElementById("skip-hint");
  if (skipHint) skipHint.hidden = !(moveAnim || pendingMove || tumbleTimer);
  syncHistoryUi(motionBusy || fxBusy);
  if (resumePrompt) showResumeCard();
}

function showResumeCard() {
  if (!state) return;
  const who = state.players[state.currentIndex];
  overlayEl.hidden = false;
  overlayEl.innerHTML = `
    <div class="sheet sheet-sticky resume-card" data-resume-card="1">
      <div class="sheet-body">
        <p class="resume-kicker">Saved game</p>
        <div class="resume-who">
          <span class="tok" style="background:${who.color}">${tokenSvg(who.token)}</span>
          <div>
            <h2>${escapeAttr(who.name)} is up</h2>
            <p>Turn ${state.historyMeta?.turn || 1}</p>
          </div>
        </div>
        <ul class="resume-cash">
          ${state.players.map((p) => `<li><span>${escapeAttr(p.name)}</span><b>${p.bankrupt ? "Out" : money(p.cash)}</b></li>`).join("")}
        </ul>
      </div>
      <div class="sheet-foot">
        <button type="button" class="primary" id="resume-continue">Continue</button>
        <button type="button" id="resume-new">New game</button>
      </div>
    </div>`;
}

function deedCardHtml(index) {
  const sp = SPACES[index];
  const prop = state.props[index];
  const group = sp.group ? GROUPS[sp.group] : null;
  const band = group ? group.color : "#5d6d7e";
  let rows = `<tr><td>Price</td><td>${money(sp.price)}</td></tr>`;
  if (sp.type === "street") {
    rows += `<tr><td>Rent</td><td>${money(sp.rents[0])}</td></tr>`;
    rows += `<tr><td>Rent with color set</td><td>${money(sp.rents[0] * 2)}</td></tr>`;
    for (let h = 1; h <= 4; h++) rows += `<tr><td>Rent with ${h} house${h > 1 ? "s" : ""}</td><td>${deedMoney(sp.rents[h])}</td></tr>`;
    rows += `<tr><td>Rent with hotel</td><td>${deedMoney(sp.rents[5])}</td></tr>`;
    rows += `<tr><td>House / hotel cost</td><td>${money(sp.houseCost)}</td></tr>`;
  } else if (sp.type === "railroad") {
    for (let n = 0; n < 4; n++) rows += `<tr><td>${n + 1} railroad${n ? "s" : ""}</td><td>${money(RULES.railroadRents[n])}</td></tr>`;
  } else {
    rows += `<tr><td>One utility</td><td>4× dice</td></tr>`;
    rows += `<tr><td>Both utilities</td><td>10× dice</td></tr>`;
  }
  rows += `<tr><td>Mortgage</td><td>${money(sp.mortgage)}</td></tr>`;
  if (prop?.mortgaged) rows += `<tr><td>Mortgaged</td><td>Yes</td></tr>`;
  return `<article class="deed-card" data-deed-card="${index}">
    <div class="deed-card-band" style="background:${band}"></div>
    <h2>${escapeAttr(sp.name)}</h2>
    <p class="deed-card-price">${money(sp.price)}</p>
    <table>${rows}</table>
  </article>`;
}

function showBuyDeed(index) {
  const sp = SPACES[index];
  const p = current();
  const price = sp.price;
  const canBuy = p.cash >= price;
  overlayEl.hidden = false;
  overlayEl.dataset.buy = "1";
  delete overlayEl.dataset.auction;
  overlayEl.innerHTML = `
    <div class="sheet sheet-sticky deed-popup" data-buy-deed="${index}">
      <div class="sheet-body">
        ${deedCardHtml(index)}
        <p class="deed-cash">Your cash ${money(p.cash)}</p>
        ${canBuy ? "" : `<p>Not enough cash to buy. Raise cash by mortgaging or selling houses, or send it to auction.</p>`}
      </div>
      <div class="sheet-foot">
        ${canBuy
          ? `<button type="button" class="primary" data-act="buy">Buy ${money(price)}</button>`
          : `<button type="button" data-act="raiseBuy">Raise cash</button>`}
        <button type="button" data-act="declineBuy">Auction</button>
      </div>
    </div>
  `;
}

function bidChips(amount) {
  const n = Math.max(1, Math.min(8, Math.ceil((amount || 10) / 10)));
  return Array.from({ length: n }, (_, i) => `<i class="bid-chip" style="--i:${i}"></i>`).join("");
}

function showAuctionDeed() {
  const index = state.auction.spaceIndex;
  const actor = state.players.find((x) => x.id === auctionActorId(state));
  const min = state.auction.highBid === 0 ? RULES.auctionMinBid : state.auction.highBid + RULES.auctionMinIncrement;
  const plus10 = state.auction.highBid + 10;
  const plus50 = state.auction.highBid + 50;
  const leader = state.players.find((x) => x.id === state.auction.highBidder);
  const passed = (state.auction.passed || []).map((id) => state.players.find((p) => p.id === id)?.name).filter(Boolean);
  overlayEl.hidden = false;
  overlayEl.dataset.auction = "1";
  delete overlayEl.dataset.buy;
  delete overlayEl.dataset.trade;
  overlayEl.innerHTML = `
    <div class="sheet sheet-sticky deed-popup auction-popup" data-auction-deed="${index}" data-bid="${state.auction.highBid}">
      <div class="sheet-body auction-body">
        ${deedCardHtml(index)}
        <div class="auction-side auction-stage">
          <p class="auction-kicker">Auction</p>
          <p class="auction-bidder">${escapeAttr(actor?.name || "Bidder")}</p>
          <p class="auction-bid">Current bid ${money(state.auction.highBid)}</p>
          <p class="auction-leader">${leader ? `${escapeAttr(leader.name)} leads` : "No bids yet"}</p>
          <div class="bid-chips" aria-label="Bid chips">${bidChips(state.auction.highBid)}</div>
          ${passed.length ? `<p class="auction-passed">Passed: ${passed.map((name) => escapeAttr(name)).join(", ")}</p>` : ""}
        </div>
      </div>
      <div class="sheet-foot auction-foot">
        <button type="button" class="primary" data-act="bid" data-amount="${min}" ${!actor || actor.cash < min ? "disabled" : ""}>Bid ${money(min)}</button>
        <button type="button" data-act="bid" data-amount="${plus10}" ${!actor || actor.cash < plus10 || plus10 < min ? "disabled" : ""}>+$10</button>
        <button type="button" data-act="bid" data-amount="${plus50}" ${!actor || actor.cash < plus50 || plus50 < min ? "disabled" : ""}>+$50</button>
        <button type="button" data-act="auctionPass">Pass</button>
      </div>
    </div>
  `;
}

function showTradeConfirm() {
  const t = state.trade;
  const from = state.players[t.fromId];
  const to = state.players[t.toId];
  overlayEl.hidden = false;
  overlayEl.dataset.trade = "1";
  delete overlayEl.dataset.buy;
  delete overlayEl.dataset.auction;
  overlayEl.innerHTML = `
    <div class="sheet sheet-sticky trade-confirm" data-trade-confirm="1">
      <div class="sheet-body">
        <h2>Confirm trade</h2>
        <p class="trade-handshake">${t.confirmFrom && t.confirmTo ? "Handshake" : "Both players confirm"}</p>
        <div class="trade-sides">
          <section class="trade-side" style="--pc:${from.color}">
            <span class="pass-token" style="background:${from.color}">${tokenSvg(from.token)}</span>
            <p>${escapeAttr(tradeSideText(t.fromId, t.give))}</p>
            ${confirmButton(t.fromId, t.confirmFrom)}
          </section>
          <section class="trade-side" style="--pc:${to.color}">
            <span class="pass-token" style="background:${to.color}">${tokenSvg(to.token)}</span>
            <p>${escapeAttr(tradeSideText(t.toId, t.want))}</p>
            ${confirmButton(t.toId, t.confirmTo)}
          </section>
        </div>
      </div>
      <div class="sheet-foot">
        <button type="button" data-act="cancelTrade">Cancel trade</button>
      </div>
    </div>`;
}

function showCard(cardId) {
  const card = cardById(cardId);
  const chance = card.deck === "chance";
  overlayEl.hidden = false;
  overlayEl.innerHTML = `
    <div class="sheet sheet-sticky card-popup" data-card="${card.deck}">
      <div class="sheet-body">
        <article class="play-card ${chance ? "chance" : "chest"}">
          <header>${chance ? "Chance" : "Community Chest"}</header>
          <div class="play-card-icon" aria-hidden="true">${chance ? "?" : "▣"}</div>
          <p>${escapeAttr(card.text)}</p>
        </article>
      </div>
      <div class="sheet-foot">
        <button type="button" class="primary" data-act="ackCard">Continue</button>
      </div>
    </div>
  `;
}

function standingWorth(player) {
  if (!player || player.bankrupt) return 0;
  let worth = player.cash;
  for (const i of PROPERTY_INDEXES) {
    const prop = state.props[i];
    if (!prop || prop.owner !== player.id) continue;
    const sp = SPACES[i];
    worth += prop.mortgaged ? Math.round((sp.mortgage || 0) / 2) : (sp.price || 0);
    worth += (prop.houses || 0) * (sp.houseCost || 0);
  }
  for (const cardId of player.jailCards || []) worth += 50;
  return worth;
}

function showWinner() {
  const w = state.players.find((p) => p.id === state.winnerId);
  overlayEl.hidden = false;
  overlayEl.classList.add("victory-layer");
  hideShort(true);
  cancelShorts();
  document.getElementById("short-layer")?.setAttribute("hidden", "");
  if (overlayEl.querySelector(".winner-token")) return;
  const standings = state.players.slice().sort((a, b) => {
    if (a.id === w.id) return -1;
    if (b.id === w.id) return 1;
    if (a.bankrupt !== b.bankrupt) return a.bankrupt ? 1 : -1;
    return standingWorth(b) - standingWorth(a) || a.id - b.id;
  });
  const stats = endGameStats(state);
  overlayEl.innerHTML = `
    <div class="sheet sheet-sticky winner">
      <div class="sheet-body">
        <div class="winner-art" aria-hidden="true">${castSvg("willa", "grin")}</div>
        <div class="trophy" aria-hidden="true">🏆</div>
        <div class="winner-token" style="--pc:${w.color}"><span class="winner-disc">${tokenSvg(w.token)}</span></div>
        <h2>${escapeAttr(w.name)} wins</h2>
        <p>Last player left in the game.</p>
        <div class="end-stats" data-end-stats>
          <div><b>${stats.turns}</b><span>Turns</span></div>
          <div><b>${money(stats.rent)}</b><span>Rent collected</span></div>
          <div><b>${stats.biggest.amount ? money(stats.biggest.amount) : "—"}</b><span>Biggest deal</span></div>
        </div>
        <p class="biggest-deal">${escapeAttr(stats.biggest.text)}</p>
        <ol class="standings">
          ${standings.map((p, i) => `<li class="${p.bankrupt ? "out" : ""}"><span>${i + 1}. ${escapeAttr(p.name)}</span><span>${p.bankrupt ? "Out" : money(standingWorth(p))}</span></li>`).join("")}
        </ol>
      </div>
      <div class="sheet-foot">
        <button type="button" class="primary" id="winner-rematch">Rematch</button>
      </div>
    </div>
  `;
}

function showDeed(index) {
  const sp = SPACES[index];
  const prop = state.props[index];
  const owner = ownerOf(index);
  const group = sp.group ? GROUPS[sp.group] : null;
  let body = `<p>${sp.name}</p>`;
  if (sp.price) {
    body += `<div class="deed-bar" style="background:${group ? group.color : "#ccc"}"></div>`;
    body += `<table>`;
    body += `<tr><td>Price</td><td>${money(sp.price)}</td></tr>`;
    if (sp.type === "street") {
      const ownedSet = prop && prop.owner != null && GROUP_MEMBERS[sp.group].every((i) => state.props[i].owner === prop.owner);
      const baseNow = prop && !prop.mortgaged && prop.houses === 0 && !ownedSet;
      const setNow = prop && !prop.mortgaged && prop.houses === 0 && ownedSet;
      body += `<tr class="${baseNow ? "current-rent" : ""}" ${baseNow ? "data-current-rent=\"1\"" : ""}><td>Rent${baseNow ? " (current)" : ""}</td><td>${money(sp.rents[0])}</td></tr>`;
      body += `<tr class="${setNow ? "current-rent" : ""}" ${setNow ? "data-current-rent=\"1\"" : ""}><td>Rent with color set${setNow ? " (current)" : ""}</td><td>${money(sp.rents[0] * 2)}</td></tr>`;
      for (let h = 1; h <= 4; h++) {
        const current = prop && prop.houses === h;
        body += `<tr class="${current ? "current-rent" : ""}" ${current ? "data-current-rent=\"1\"" : ""}><td>Rent with ${h} house${h > 1 ? "s" : ""}${current ? " (current)" : ""}</td><td>${deedMoney(sp.rents[h])}</td></tr>`;
      }
      const hotelNow = prop && prop.houses === 5;
      body += `<tr class="${hotelNow ? "current-rent" : ""}" ${hotelNow ? "data-current-rent=\"1\"" : ""}><td>Rent with hotel${hotelNow ? " (current)" : ""}</td><td>${deedMoney(sp.rents[5])}</td></tr>`;
      body += `<tr><td>House / hotel cost</td><td>${money(sp.houseCost)}</td></tr>`;
    } else if (sp.type === "railroad") {
      body += `<tr><td>Rent, 1 railroad</td><td>${money(RULES.railroadRents[0])}</td></tr>`;
      body += `<tr><td>2 railroads</td><td>${money(RULES.railroadRents[1])}</td></tr>`;
      body += `<tr><td>3 railroads</td><td>${money(RULES.railroadRents[2])}</td></tr>`;
      body += `<tr><td>4 railroads</td><td>${money(RULES.railroadRents[3])}</td></tr>`;
    } else {
      body += `<tr><td>One utility</td><td>4× dice</td></tr>`;
      body += `<tr><td>Both utilities</td><td>10× dice</td></tr>`;
    }
    body += `<tr><td>Mortgage</td><td>${money(sp.mortgage)}</td></tr>`;
    body += `<tr><td>Owner</td><td>${owner ? escapeAttr(owner.name) : "Bank"}</td></tr>`;
    if (prop) {
      if (sp.type === "street") body += `<tr><td>Buildings</td><td>${buildingLabel(sp, prop.houses)}</td></tr>`;
      body += `<tr><td>Mortgaged</td><td>${prop.mortgaged ? "Yes" : "No"}</td></tr>`;
      if (owner && !prop.mortgaged) {
        if (sp.type === "utility" && state.phase === "utilityRoll") {
          const both = GROUP_MEMBERS.utility.every((i) => state.props[i].owner === prop.owner);
          const ten = state.pending?.tenTimes || both;
          body += `<tr><td>Rent due now</td><td>${ten ? "10× dice" : "4× dice"}</td></tr>`;
        } else if (state.dice) {
          const diceTotal = state.dice[0] + state.dice[1];
          const due = rentFor(state, index, diceTotal, {
            railroadDouble: state.rentMultiplier === RULES.railroadChanceMultiplier && sp.type === "railroad",
            utilityTen: !!state.forceUtilityTen && sp.type === "utility",
          });
          body += `<tr><td>Rent due now</td><td>${money(due)}</td></tr>`;
        } else if (sp.type !== "utility") {
          body += `<tr><td>Rent due now</td><td>${money(rentFor(state, index, 0))}</td></tr>`;
        }
      }
    }
    body += `</table>`;
  } else {
    body += `<p>${spaceBlurb(sp)}</p>`;
  }
  overlayEl.hidden = false;
  overlayEl.innerHTML = `<div class="sheet sheet-sticky"><div class="sheet-body"><h2>Title deed</h2>${body}</div><button type="button" class="primary sheet-close" data-close="1">Close</button></div>`;
}

function spaceBlurb(sp) {
  if (sp.type === "go") return "Collect $200 when you pass or land here.";
  if (sp.type === "tax") return `Pay ${money(sp.tax)} to the Bank.`;
  if (sp.type === "chance") return "Draw a Chance card.";
  if (sp.type === "chest") return "Draw a Community Chest card.";
  if (sp.type === "jail") return "Just Visiting, unless you were sent to Jail.";
  if (sp.type === "gotojail") return "Go directly to Jail. Do not collect $200.";
  if (sp.type === "parking") {
    return state.settings.freeParkingPot
      ? `House rule: collect the pot, now ${money(state.pot)}.`
      : "Nothing happens.";
  }
  return "";
}

function showHoldings(playerId) {
  const p = state.players[playerId];
  const groups = ["brown", "lightBlue", "pink", "orange", "red", "yellow", "green", "darkBlue", "railroad", "utility"];
  let html = `<h2>${escapeAttr(p.name)}</h2><p>Cash ${money(p.cash)}</p>`;
  const cards = p.jailCards.map((id) => cardById(id));
  html += `<p>Get Out of Jail Free: ${cards.length ? cards.map((c) => c.deck === "chance" ? "Chance" : "Community Chest").join(", ") : "none"}</p>`;
  for (const g of groups) {
    const owned = (GROUP_MEMBERS[g] || []).filter((i) => state.props[i].owner === playerId);
    if (!owned.length) continue;
    html += `<div class="hold-group"><h3><span class="swatch" style="background:${GROUPS[g].color}"></span>${GROUPS[g].name}</h3>`;
    for (const i of owned) {
      const prop = state.props[i];
      const b = buildingLabel(SPACES[i], prop.houses);
      html += `<div class="hold-item"><span>${spaceNameHtml(SPACES[i].name)}</span><span>${b}${prop.mortgaged ? ` <span class="tag mort">Mortgaged</span>` : ""}</span></div>`;
    }
    html += `</div>`;
  }
  overlayEl.hidden = false;
  overlayEl.innerHTML = `<div class="sheet sheet-sticky"><div class="sheet-body"><h2>Holdings</h2>${html}</div><button type="button" class="primary sheet-close" data-close="1">Close</button></div>`;
  fitWholeWords();
}

function showManage() {
  const p = state.debt ? state.players.find((x) => x.id === state.debt.debtorId) : current();
  let html = `<h2>${escapeAttr(p.name)}: build or mortgage</h2>`;
  let any = false;
  for (const i of Object.keys(state.props)) {
    const idx = Number(i);
    if (state.props[idx].owner !== p.id) continue;
    any = true;
    const sp = SPACES[idx];
    const color = sp.group ? GROUPS[sp.group].color : "#5d6d7e";
    const count = buildingLabel(sp, state.props[idx].houses);
    const canBuild = sp.type === "street" && !buildCheck(state, p.id, idx);
    html += `<div class="hold-item manage-row${canBuild ? " can-build" : ""}" style="--strip:${color}"><span class="manage-strip" aria-hidden="true"></span><span class="manage-name">${spaceNameHtml(sp.name)}${count ? `<small>${count}</small>` : ""}</span><span>`;
    if (sp.type === "street") {
      html += state.props[idx].houses === 4
        ? `<button type="button" data-hotel="${idx}">Hotel</button> `
        : `<button type="button" data-build="${idx}" ${canBuild ? "" : "disabled"}>Build</button> `;
      html += `<button type="button" data-sell="${idx}" ${sellCheck(state, p.id, idx) ? "disabled" : ""}>Sell</button> `;
    }
    if (state.props[idx].mortgaged) html += `<button type="button" data-unmortgage="${idx}">Unmortgage</button>`;
    else html += `<button type="button" data-mortgage="${idx}">Mortgage</button>`;
    html += `</span></div>`;
  }
  if (!any) html += `<p class="owned-empty-sheet">No properties yet</p>`;
  overlayEl.hidden = false;
  overlayEl.innerHTML = `<div class="sheet sheet-sticky"><div class="sheet-body">${html}</div><button type="button" class="primary sheet-close" data-close="1">Close</button></div>`;
  fitWholeWords();
}

function readTradeCash() {
  if (!tradeDraft) return;
  const give = overlayEl.querySelector("#give-cash");
  const want = overlayEl.querySelector("#want-cash");
  if (give) tradeDraft.giveCash = Number(give.value || 0);
  if (want) tradeDraft.wantCash = Number(want.value || 0);
}

function showTrade() {
  const from = current();
  const others = state.players.filter((p) => !p.bankrupt && p.id !== from.id);
  if (!tradeDraft) {
    tradeDraft = { toId: others[0].id, giveCash: 0, wantCash: 0, give: [], want: [] };
  } else {
    readTradeCash();
  }
  const to = state.players[tradeDraft.toId];
  const list = (playerId, key) => Object.keys(state.props).filter((i) => state.props[i].owner === playerId).map((i) => {
    const idx = Number(i);
    const on = tradeDraft[key].includes(idx);
    const group = SPACES[idx].group ? GROUPS[SPACES[idx].group] : null;
    return `<button type="button" class="trade-prop${on ? " on" : ""}" data-trade-prop="${key}:${idx}" style="--strip:${group ? group.color : "#5d6d7e"}">${spaceNameHtml(SPACES[idx].name)}</button>`;
  }).join(" ");
  overlayEl.hidden = false;
  overlayEl.innerHTML = `
    <div class="sheet sheet-sticky trade-table" data-trade-table="1">
      <div class="sheet-body">
        <h2>Trade</h2>
        <div class="setup-row">${others.map((p) => `<button type="button" data-trade-to="${p.id}" class="${p.id === to.id ? "on" : ""}">${escapeAttr(p.name)}</button>`).join("")}</div>
        <div class="trade-sides">
          <section class="trade-side" style="--pc:${from.color}">
            <h3><span class="tok" style="background:${from.color}">${tokenSvg(from.token)}</span> ${escapeAttr(from.name)} gives</h3>
            <input id="give-cash" type="number" min="0" value="${tradeDraft.giveCash}" aria-label="${escapeAttr(from.name)} cash">
            <div class="trade-props">${list(from.id, "give")}</div>
          </section>
          <section class="trade-side" style="--pc:${to.color}">
            <h3><span class="tok" style="background:${to.color}">${tokenSvg(to.token)}</span> ${escapeAttr(to.name)} gives</h3>
            <input id="want-cash" type="number" min="0" value="${tradeDraft.wantCash}" aria-label="${escapeAttr(to.name)} cash">
            <div class="trade-props">${list(to.id, "want")}</div>
          </section>
        </div>
      </div>
      <div class="sheet-foot">
        <button type="button" class="primary" id="offer-trade">Offer trade</button>
        <button type="button" data-close="1">Cancel</button>
      </div>
    </div>
  `;
  fitWholeWords();
}

setupEl.addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;
  if (btn.dataset.count) {
    setup.count = Number(btn.dataset.count);
    renderSetup();
  } else if (btn.dataset.token) {
    const [i, id] = btn.dataset.token.split(":");
    setup.players[Number(i)].token = id;
    renderSetup();
  } else if (btn.id === "pot-toggle") {
    setup.freeParkingPot = !setup.freeParkingPot;
    renderSetup();
  } else if (btn.id === "start") {
    const players = setup.players.slice(0, setup.count).map((p, i) => ({
      name: (setupEl.querySelector(`input[data-name="${i}"]`)?.value || p.name).trim() || `Player ${i + 1}`,
      token: p.token,
      color: PLAYER_COLORS[i],
    }));
    const seedParam = Number(new URLSearchParams(location.search).get("seed"));
    const seed = Number.isFinite(seedParam) && seedParam > 0 ? seedParam >>> 0 : Date.now() >>> 0;
    state = createGame({ players, freeParkingPot: setup.freeParkingPot, seed });
    seedHistory(state);
    save();
    render();
  } else if (btn.id === "resume") {
    state = load();
    render();
  }
});

setupEl.addEventListener("input", (e) => {
  const input = e.target.closest("input[data-name]");
  if (!input) return;
  setup.players[Number(input.dataset.name)].name = input.value;
});

function followCamera(index) {
  const slot = document.getElementById("stage") || boardEl.parentElement;
  if (slot) slot.style.overflow = "hidden";
  if (index == null || prefs.fewer || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    boardEl.style.translate = "";
    boardEl.classList.remove("cam-follow");
    return;
  }
  const space = boardEl.querySelector(`[data-space="${index}"]`);
  if (!space) return;
  const board = boardEl.getBoundingClientRect();
  const spot = space.getBoundingClientRect();
  const dx = Math.max(-16, Math.min(16, (board.left + board.width / 2) - (spot.left + spot.width / 2))) * 0.18;
  const dy = Math.max(-16, Math.min(16, (board.top + board.height / 2) - (spot.top + spot.height / 2))) * 0.18;
  boardEl.classList.add("cam-follow");
  boardEl.style.translate = `${dx}px ${dy}px`;
}

function bounceLanding() {
  if (!landing || prefs.fewer || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const piece = document.querySelector(`[data-piece="${landing.playerId}"]`);
  if (!piece) return;
  piece.classList.remove("land-bounce");
  void piece.offsetWidth;
  piece.classList.add("land-bounce");
}

function zoomToLanding(index) {
  if (prefs.fewer || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const space = boardEl.querySelector(`[data-space="${index}"]`);
  if (!space) return;
  const board = boardEl.getBoundingClientRect();
  const spot = space.getBoundingClientRect();
  const x = ((spot.left + spot.width / 2) - board.left) / board.width * 100;
  const y = ((spot.top + spot.height / 2) - board.top) / board.height * 100;
  boardEl.style.transformOrigin = `${x}% ${y}%`;
  boardEl.classList.add("land-zoom");
  window.clearTimeout(zoomTimer);
  zoomTimer = window.setTimeout(() => boardEl.classList.remove("land-zoom"), 900);
}

function skipBoardMoment() {
  const zooming = boardEl.classList.contains("land-zoom");
  boardEl.classList.remove("land-zoom");
  window.clearTimeout(zoomTimer);
  if (fxLayerBusy() || boardFxBusy()) {
    clearFx();
    hideShort(true);
    cardHold = false;
    render();
    return true;
  }
  return zooming;
}

function boardSkipRunning() {
  return boardEl.classList.contains("land-zoom")
    || !!document.querySelector("#fx-layer .fx-house, #fx-layer .fx-hotel, #fx-layer .fx-stamp");
}

let swallowSkipGesture = false;

document.addEventListener("pointerdown", (event) => {
  if (!state || event.button) return;
  if (!boardSkipRunning()) return;
  skipBoardMoment();
  swallowSkipGesture = true;
  event.preventDefault();
  event.stopPropagation();
}, true);

document.addEventListener("click", (event) => {
  if (!swallowSkipGesture) return;
  swallowSkipGesture = false;
  event.preventDefault();
  event.stopPropagation();
}, true);

boardEl.addEventListener("click", (e) => {
  if (moveAnim) {
    skipMove();
    return;
  }
  if (skipBoardMoment()) return;
  const space = e.target.closest("[data-space]");
  if (!space || !state) return;
  showDeed(Number(space.dataset.space));
});

playersEl.addEventListener("click", (e) => {
  const row = e.target.closest("[data-player]");
  if (!row || !state) return;
  showHoldings(Number(row.dataset.player));
});

actionsEl.addEventListener("click", onAction);
overlayEl.addEventListener("click", (e) => {
  if (e.target.closest("#resume-continue")) {
    resumePrompt = false;
    const turn = state?.historyMeta?.turn || 1;
    handoffSeenTurn = turn;
    recapTurnShown = turn;
    if (state?.historyMeta) {
      state.historyMeta.handoffSeenTurn = turn;
      state.historyMeta.recapSeenTurn = turn;
    }
    save();
    overlayEl.hidden = true;
    overlayEl.innerHTML = "";
    render();
    return;
  }
  if (e.target.closest("#resume-new")) {
    askNewGame();
    return;
  }
  if (e.target === overlayEl || e.target.closest("[data-close]")) {
    overlayEl.hidden = true;
    overlayEl.innerHTML = "";
    delete overlayEl.dataset.buy;
    if (state?.phase === "buy" || state?.phase === "gameover") render();
    return;
  }
  if (e.target.closest("#winner-rematch") || e.target.closest("#winner-new")) {
    askNewGame(!!e.target.closest("#winner-rematch"));
    return;
  }
  if (e.target.closest("#offer-trade")) {
    readTradeCash();
    const giveCash = tradeDraft.giveCash;
    const wantCash = tradeDraft.wantCash;
    overlayEl.hidden = true;
    dispatch({
      type: "proposeTrade",
      fromId: current().id,
      toId: tradeDraft.toId,
      give: { cash: giveCash, properties: tradeDraft.give, cards: [] },
      want: { cash: wantCash, properties: tradeDraft.want, cards: [] },
    });
    tradeDraft = null;
    return;
  }
  const toBtn = e.target.closest("[data-trade-to]");
  if (toBtn) {
    tradeDraft.toId = Number(toBtn.dataset.tradeTo);
    tradeDraft.want = [];
    showTrade();
    return;
  }
  const propBtn = e.target.closest("[data-trade-prop]");
  if (propBtn) {
    const [key, idx] = propBtn.dataset.tradeProp.split(":");
    const n = Number(idx);
    const arr = tradeDraft[key];
    tradeDraft[key] = arr.includes(n) ? arr.filter((x) => x !== n) : arr.concat(n);
    showTrade();
    return;
  }
  const build = e.target.closest("[data-build]");
  if (build) {
    const pid = state.debt ? state.debt.debtorId : current().id;
    dispatch({ type: "build", playerId: pid, spaceIndex: Number(build.dataset.build) });
    showManage();
    return;
  }
  const hotel = e.target.closest("[data-hotel]");
  if (hotel) {
    const pid = state.debt ? state.debt.debtorId : current().id;
    dispatch({ type: "buildHotel", playerId: pid, spaceIndex: Number(hotel.dataset.hotel) });
    showManage();
    return;
  }
  const sell = e.target.closest("[data-sell]");
  if (sell) {
    const pid = state.debt ? state.debt.debtorId : current().id;
    dispatch({ type: "sellBuilding", playerId: pid, spaceIndex: Number(sell.dataset.sell) });
    showManage();
    return;
  }
  const mort = e.target.closest("[data-mortgage]");
  if (mort) {
    const pid = state.debt ? state.debt.debtorId : current().id;
    dispatch({ type: "mortgage", playerId: pid, spaceIndex: Number(mort.dataset.mortgage) });
    showManage();
    return;
  }
  const unmort = e.target.closest("[data-unmortgage]");
  if (unmort) {
    dispatch({ type: "unmortgage", playerId: current().id, spaceIndex: Number(unmort.dataset.unmortgage) });
    showManage();
    return;
  }
  onAction(e);
});

function onAction(e) {
  const btn = e.target.closest("[data-act]");
  if (!btn || !state) return;
  const act = btn.dataset.act;
  if (act === "manage" || act === "raise" || act === "raiseBuy") {
    showManage();
    return;
  }
  if (act === "trade") {
    tradeDraft = null;
    showTrade();
    return;
  }
  if (act === "ackCard") {
    overlayEl.hidden = true;
    overlayEl.innerHTML = "";
  }
  if (act === "bid") {
    dispatch({ type: "auctionBid", amount: Number(btn.dataset.amount) });
    return;
  }
  if (act === "confirmTrade") {
    dispatch({ type: "confirmTrade", playerId: Number(btn.dataset.player) });
    return;
  }
  if (act === "jailCard") {
    dispatch({ type: "jailCard", cardId: current().jailCards[0] });
    return;
  }
  dispatch({ type: act === "bid" ? "auctionBid" : act });
}

let rematchPending = false;

function askNewGame(rematch = false) {
  rematchPending = !!rematch && !!state;
  pauseCelebration(true);
  if (rematchPending) stopCelebration();
  overlayEl.hidden = false;
  overlayEl.classList.remove("victory-layer");
  overlayEl.innerHTML = `
    <div class="sheet sheet-sticky" data-new-game="1">
      <div class="sheet-body">
        <h2>Start a new game?</h2>
        <p>Start a new game? The current game will be lost.</p>
      </div>
      <div class="sheet-foot">
        <button type="button" class="primary" id="cancel-new" data-close="1">Cancel</button>
        <button type="button" class="danger" id="confirm-new">Start new game</button>
      </div>
    </div>
  `;
  overlayEl.querySelector("#cancel-new").focus();
  overlayEl.querySelector("#confirm-new").onclick = () => {
    const roster = rematchPending && state
      ? state.players.map((p) => ({ name: p.name, token: p.token, color: p.color }))
      : null;
    const pot = rematchPending && state ? !!state.settings.freeParkingPot : setup.freeParkingPot;
    localStorage.removeItem(SAVE_KEY);
    landing = null;
    turnNotices = [];
    moveAnim = null;
    overlayEl.hidden = true;
    overlayEl.innerHTML = "";
    overlayEl.classList.remove("victory-layer");
    document.body.classList.remove("game-over", "celebrate", "celebrating");
    delete document.body.dataset.confetti;
    stopCelebration();
    resumePrompt = false;
    if (roster) {
      setup.count = roster.length;
      roster.forEach((p, i) => {
        setup.players[i].name = p.name;
        setup.players[i].token = p.token;
      });
      setup.freeParkingPot = pot;
      state = createGame({ players: roster, freeParkingPot: pot, seed: Date.now() >>> 0 });
      seedHistory(state);
      save();
    } else {
      state = null;
    }
    rematchPending = false;
    render();
  };
}

document.getElementById("new-game").addEventListener("click", askNewGame);
document.getElementById("owned-strip")?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-space-jump]");
  if (btn) showDeed(Number(btn.dataset.spaceJump));
});
document.getElementById("dice-mount")?.addEventListener("click", () => {
  if (!state || moveAnim) return;
  if (state.phase === "roll") dispatch({ type: "roll" });
  else if (state.phase === "utilityRoll") dispatch({ type: "utilityRoll" });
  else if (state.phase === "jail") dispatch({ type: "jailRoll" });
});
document.getElementById("settings")?.addEventListener("click", showSettings);
document.getElementById("history-btn")?.addEventListener("click", () => {
  if (!state) return;
  showHistoryLog();
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || !historyOpen) return;
  closeHistoryLayer();
  render();
});
document.getElementById("short-layer")?.addEventListener("click", hideShort);
document.addEventListener("pointerdown", (e) => {
  unlockAudio();
  if (e.target.closest("button")) tapFeel(e.target.closest("[data-act=roll], #dice-roll") ? "roll" : "tap");
}, { once: false });

function showSettings() {
  overlayEl.hidden = false;
  overlayEl.innerHTML = `<div class="sheet" data-settings="1">
    <h2>Settings</h2>
    <div class="toggle"><span>Sound</span><button type="button" id="mute-toggle">${prefs.mute ? "Muted" : "On"}</button></div>
    <div class="toggle"><span>Music</span><button type="button" id="music-toggle">${prefs.music ? "On" : "Off"}</button></div>
    <div class="toggle"><span>Fewer animations</span><button type="button" id="fewer-toggle">${prefs.fewer ? "On" : "Off"}</button></div>
    <div class="toggle"><span>Night lighting</span><button type="button" id="night-toggle">${prefs.night !== false ? "On" : "Off"}</button></div>
    <p>Fewer animations skips the short scenes and shortens movement. The system reduced-motion setting does the same.</p>
    <p>${state?.settings.freeParkingPot ? "House rule on: Free Parking pot. Taxes, bank fees, and the jail fine go to the pot." : "Official rules: Free Parking does nothing."}</p>
    <button type="button" class="primary" data-close="1">Done</button>
  </div>`;
}

overlayEl.addEventListener("click", (e) => {
  if (e.target.id === "mute-toggle") {
    prefs = savePrefs({ ...prefs, mute: !prefs.mute });
    e.target.textContent = prefs.mute ? "Muted" : "On";
    unlockAudio();
  } else if (e.target.id === "music-toggle") {
    prefs = savePrefs({ ...prefs, music: !prefs.music });
    e.target.textContent = prefs.music ? "On" : "Off";
    unlockAudio();
  } else if (e.target.id === "fewer-toggle") {
    prefs = savePrefs({ ...prefs, fewer: !prefs.fewer });
    document.body.classList.toggle("fewer-motion", !!prefs.fewer);
    e.target.textContent = prefs.fewer ? "On" : "Off";
    applyTableMood();
  } else if (e.target.id === "night-toggle") {
    prefs = savePrefs({ ...prefs, night: prefs.night === false });
    e.target.textContent = prefs.night !== false ? "On" : "Off";
    applyTableMood();
  }
});

window.__landlord = {
  getState: () => state,
  dispatch,
  load,
  saveKey: SAVE_KEY,
  forceDice(pair) {
    if (!state) return;
    state.forcedDice = [pair];
  },
  skipMove,
  isMoving: () => !!moveAnim || !!tumbleTimer || !!pendingMove || performance.now() < tumbleUntil || cardFlipPending() || boardFxBusy(),
  notices: () => turnNotices.slice(),
  history: () => (state?.history || []).slice(),
  recap: () => recapGroups(state),
  redraw() {
    if (state) render();
  },
  prefs: () => getPrefs(),
  demo(kind) {
    if (!state) return;
    const a = state.players[0].name;
    const b = state.players[1].name;
    const lines = kind === "rent" ? [`${a} paid ${b} $50 rent for Baltic Avenue.`] : [];
    playFx({ kind, sound: kind, lines, before: state, after: state }, false);
  },
  async measureFrames(ms = 1000) {
    const samples = [];
    let last = performance.now();
    const end = last + ms;
    await new Promise((resolve) => {
      const step = (now) => {
        samples.push(now - last);
        last = now;
        if (now < end) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
    samples.sort((a, b) => a - b);
    const mid = samples[Math.floor(samples.length / 2)] || 0;
    return { frames: samples.length, medianMs: Math.round(mid * 10) / 10, p95Ms: Math.round((samples[Math.floor(samples.length * 0.95)] || 0) * 10) / 10 };
  },
};

syncAppHeight();
window.visualViewport?.addEventListener("resize", syncAppHeight);
window.visualViewport?.addEventListener("scroll", syncAppHeight);
window.addEventListener("resize", () => {
  syncAppHeight();
  fitBoard();
});
window.addEventListener("orientationchange", () => {
  syncAppHeight();
  fitBoard();
});

const savedRaw = localStorage.getItem(SAVE_KEY);
const saved = load();
if (saved && saved.phase !== "gameover") {
  state = saved;
  resumePrompt = true;
}
try {
  render();
} catch {
  if (savedRaw) backupRawSave(savedRaw);
  state = null;
  saveNotice = "The saved game could not be shown. A backup was kept.";
  renderSetup();
}

if (!PREVIEW && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

window.addEventListener("landlord-card-revealed", () => {
  cardHold = false;
  if (state) render();
});

if (new URLSearchParams(location.search).get("showcase") === "1") {
  import("./showcase.js?v=polish9y").then((mod) => mod.runShowcase());
}
