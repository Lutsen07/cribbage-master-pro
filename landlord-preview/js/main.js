import {
  SPACES,
  GROUPS,
  GROUP_MEMBERS,
  TOKENS,
  PLAYER_COLORS,
  RULES,
  cardById,
} from "./data.js";
import {
  createGame,
  apply,
  serialize,
  deserialize,
  auctionActorId,
  rentFor,
  buildCheck,
  sellCheck,
  netWorthRaise,
} from "./engine.js";
import { tokenSvg } from "./tokens.js";

const SAVE_KEY = window.LANDLORD_SAVE_KEY || "landlord-save-v1";
const PREVIEW = !!window.LANDLORD_PREVIEW;

const setupEl = document.getElementById("setup");
const gameEl = document.getElementById("game");
const boardEl = document.getElementById("board");
const playersEl = document.getElementById("players");
const bannerEl = document.getElementById("banner");
const promptEl = document.getElementById("prompt");
const actionsEl = document.getElementById("actions");
const overlayEl = document.getElementById("overlay");
const rulesFlag = document.getElementById("rules-flag");

let state = null;
let setup = freshSetup();
let tradeDraft = null;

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
  localStorage.setItem(SAVE_KEY, serialize(state));
}

function load() {
  const raw = localStorage.getItem(SAVE_KEY);
  if (!raw) return null;
  try {
    return deserialize(raw);
  } catch {
    return null;
  }
}

function dispatch(action) {
  try {
    state = apply(state, action);
    save();
    render();
  } catch (err) {
    promptEl.textContent = err.message || "That move is not allowed.";
  }
}

function money(n) {
  return `$${n}`;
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
    ${PREVIEW ? `<div class="preview-label">Preview build</div>` : ""}
    <h1>Landlord</h1>
    <p>Pass-and-play for 2 to 6 players on one iPad. Official rules, with one optional house rule.</p>
    <div class="setup-row" id="count-row">
      ${[2, 3, 4, 5, 6].map((n) => `<button type="button" data-count="${n}" class="${setup.count === n ? "on" : ""}">${n} players</button>`).join("")}
    </div>
    ${setup.players.slice(0, setup.count).map((p, i) => `
      <div class="player-setup">
        <label>Name</label>
        <input data-name="${i}" maxlength="16" value="${escapeAttr(p.name)}">
        <div class="token-picks">
          ${TOKENS.map((t) => {
            const mine = p.token === t.id;
            const used = taken.has(t.id) && !mine;
            return `<button type="button" data-token="${i}:${t.id}" class="${mine ? "on" : ""}" ${used ? "disabled" : ""} title="${t.name}">${tokenSvg(t.id)}</button>`;
          }).join("")}
        </div>
      </div>
    `).join("")}
    <div class="toggle">
      <span>Free Parking pot (house rule)</span>
      <button type="button" id="pot-toggle">${setup.freeParkingPot ? "On" : "Off"}</button>
    </div>
    <p>Off is the official rule: Free Parking does nothing. On sends taxes, bank card fees, and the $50 jail fine into a pot.</p>
    <button type="button" class="primary" id="start">Start game</button>
    ${load() ? `<button type="button" id="resume" style="margin-left:8px">Resume saved game</button>` : ""}
  `;
}

function escapeAttr(s) {
  return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function renderBoard() {
  const cells = [];
  for (let i = 0; i < 40; i++) {
    const sp = SPACES[i];
    const pos = gridPos(i);
    const prop = state.props[i];
    const owner = ownerOf(i);
    const group = sp.group ? GROUPS[sp.group] : null;
    const here = state.players.filter((p) => !p.bankrupt && p.position === i);
    const houses = prop?.houses || 0;
    let marks = "";
    if (houses === 5) marks = `<span class="hotel"></span>`;
    else marks = Array.from({ length: houses }, () => `<span class="house"></span>`).join("");
    cells.push(`
      <button type="button" class="space ${prop?.mortgaged ? "mortgaged" : ""}" data-space="${i}" style="grid-column:${pos.col};grid-row:${pos.row}">
        ${group && sp.type === "street" ? `<span class="bar" style="background:${group.color}"></span>` : ""}
        <span class="nm">${sp.shortName}</span>
        ${sp.price ? `<span class="pr">${money(sp.price)}</span>` : ""}
        ${i === RULES.freeParkingIndex && state.settings.freeParkingPot ? `<span class="pr">Pot ${money(state.pot)}</span>` : ""}
        <span class="houses">${marks}</span>
        <span class="tokens">${here.map((p) => `<span class="tok" style="background:${p.color}">${tokenSvg(p.token)}</span>`).join("")}</span>
        <span class="own" style="border-color:${owner ? owner.color : "transparent"}"></span>
      </button>
    `);
  }
  boardEl.innerHTML = cells.join("") + `
    <div class="center">
      <h2>LANDLORD</h2>
      <p>${state.settings.freeParkingPot ? `Free Parking pot ${money(state.pot)}` : "Free Parking pays nothing"}</p>
      <p>Bank houses ${state.housesLeft} · hotels ${state.hotelsLeft}</p>
    </div>
  `;
}

function renderPlayers() {
  playersEl.innerHTML = state.players.map((p, i) => `
    <button type="button" class="prow ${i === state.currentIndex && !p.bankrupt ? "current" : ""} ${p.bankrupt ? "out" : ""}" data-player="${p.id}">
      <span class="tok" style="background:${p.color}">${tokenSvg(p.token)}</span>
      <span>${escapeAttr(p.name)}${p.bankrupt ? " · out" : ""}${p.inJail ? " · Jail" : ""}</span>
      <span class="cash">${p.bankrupt ? "—" : money(p.cash)}</span>
      <span class="badge" title="Get Out of Jail Free cards">${p.jailCards.length || ""}</span>
    </button>
  `).join("");
}

function current() {
  return state.players[state.currentIndex];
}

function promptText() {
  if (state.phase === "gameover") return `${state.players.find((p) => p.id === state.winnerId)?.name || "Someone"} wins.`;
  const p = current();
  if (state.phase === "debt") {
    const d = state.debt;
    const who = state.players.find((x) => x.id === d.debtorId);
    return `${who.name} owes ${money(d.amount)}. Sell buildings or mortgage, then pay.`;
  }
  if (state.phase === "auction") {
    const actor = state.players.find((x) => x.id === auctionActorId(state));
    return `Auction: ${actor.name}, bid or pass. High bid ${money(state.auction.highBid)}.`;
  }
  if (state.phase === "trade") return `Both players confirm this trade, or cancel.`;
  if (state.phase === "buy") return `${p.name}, buy ${SPACES[state.pending.spaceIndex].name} or decline so it goes to auction.`;
  if (state.phase === "card") return `${p.name} drew a card. Read it, then continue.`;
  if (state.phase === "utilityRoll") return `Throw the dice. Rent is 10 times the roll.`;
  if (state.phase === "jail") return `${p.name} is in Jail. Pay $50, use a card, or roll for doubles.`;
  if (state.phase === "roll") return `Pass the iPad to ${p.name}. Roll the dice.`;
  if (state.phase === "manage") return `${p.name}, build, mortgage, or trade, then end the turn.`;
  return state.message || "";
}

function renderActions() {
  const bits = [];
  const p = current();
  if (state.phase === "roll") {
    bits.push(`<button type="button" class="primary" data-act="roll">Roll</button>`);
  }
  if (state.phase === "jail") {
    bits.push(`<button type="button" class="primary" data-act="jailRoll">Roll for doubles</button>`);
    bits.push(`<div class="row"><button type="button" data-act="jailPay">Pay $50</button>${p.jailCards.length ? `<button type="button" data-act="jailCard">Use jail card</button>` : ""}</div>`);
  }
  if (state.phase === "buy") {
    const price = SPACES[state.pending.spaceIndex].price;
    bits.push(`<button type="button" class="primary" data-act="buy" ${p.cash < price ? "disabled" : ""}>Buy ${money(price)}</button>`);
    bits.push(`<button type="button" data-act="declineBuy">Decline and auction</button>`);
  }
  if (state.phase === "card") {
    const card = cardById(state.pending.cardId);
    bits.push(`<p>${escapeAttr(card.text)}</p>`);
    bits.push(`<button type="button" class="primary" data-act="ackCard">Continue</button>`);
  }
  if (state.phase === "utilityRoll") {
    bits.push(`<button type="button" class="primary" data-act="utilityRoll">Throw dice</button>`);
  }
  if (state.phase === "auction") {
    const actor = state.players.find((x) => x.id === auctionActorId(state));
    const min = state.auction.highBid === 0 ? RULES.auctionMinBid : state.auction.highBid + RULES.auctionMinIncrement;
    bits.push(`<button type="button" class="primary" data-act="bid" data-amount="${min}" ${actor.cash < min ? "disabled" : ""}>Bid ${money(min)}</button>`);
    bits.push(`<div class="row"><button type="button" data-act="bid" data-amount="${min + 9}" ${actor.cash < min + 9 ? "disabled" : ""}>Bid ${money(min + 9)}</button><button type="button" data-act="auctionPass">Pass</button></div>`);
  }
  if (state.phase === "debt") {
    const d = state.debt;
    const who = state.players.find((x) => x.id === d.debtorId);
    bits.push(`<button type="button" class="primary" data-act="payDebt" ${who.cash < d.amount ? "disabled" : ""}>Pay ${money(d.amount)}</button>`);
    bits.push(`<button type="button" data-act="raise">Sell or mortgage</button>`);
    const canRaise = netWorthRaise(state, who.id) >= d.amount;
    bits.push(`<button type="button" class="danger" data-act="bankrupt" ${canRaise ? "disabled" : ""}>Declare bankruptcy</button>`);
  }
  if (state.phase === "manage" || state.phase === "roll" || state.phase === "jail") {
    bits.push(`<div class="row"><button type="button" data-act="manage">Build / mortgage</button><button type="button" data-act="trade">Trade</button></div>`);
  }
  if (state.phase === "manage") {
    bits.push(`<button type="button" class="primary" data-act="endTurn">End turn</button>`);
  }
  if (state.phase === "trade") {
    bits.push(`<button type="button" class="primary" data-act="confirmTrade" data-player="${state.trade.fromId}">${state.players[state.trade.fromId].name} confirms</button>`);
    bits.push(`<button type="button" class="primary" data-act="confirmTrade" data-player="${state.trade.toId}">${state.players[state.trade.toId].name} confirms</button>`);
    bits.push(`<button type="button" data-act="cancelTrade">Cancel trade</button>`);
  }
  actionsEl.innerHTML = bits.join("");
}

function render() {
  if (!state) {
    renderSetup();
    return;
  }
  setupEl.hidden = true;
  gameEl.hidden = false;
  const p = current();
  bannerEl.innerHTML = `
    <span class="tok" style="background:${p.color};width:40px;height:40px">${tokenSvg(p.token)}</span>
    <div>
      <div class="who">${state.phase === "gameover" ? "Game over" : `Pass the iPad to ${escapeAttr(p.name)}`}</div>
      <div>${state.dice ? `Dice ${state.dice[0]} + ${state.dice[1]}` : "Waiting"}</div>
    </div>
    <div class="cash">${money(p.cash)}</div>
  `;
  bannerEl.style.boxShadow = `inset 0 -6px 0 ${p.color}`;
  renderBoard();
  renderPlayers();
  promptEl.textContent = promptText();
  renderActions();
  rulesFlag.textContent = state.settings.freeParkingPot
    ? "House rule on: Free Parking pot. Taxes, bank fees, and the jail fine go to the pot."
    : "Official rules: Free Parking does nothing.";
  if (state.phase === "card" && state.pending?.cardId) showCard(state.pending.cardId);
  if (state.phase === "gameover") showWinner();
}

function showCard(cardId) {
  const card = cardById(cardId);
  overlayEl.hidden = false;
  overlayEl.innerHTML = `
    <div class="sheet" data-card="${card.deck}">
      <h2>${card.deck === "chance" ? "Chance" : "Community Chest"}</h2>
      <p>${escapeAttr(card.text)}</p>
      <button type="button" class="primary" data-act="ackCard">Continue</button>
    </div>
  `;
}

function showWinner() {
  const w = state.players.find((p) => p.id === state.winnerId);
  overlayEl.hidden = false;
  overlayEl.innerHTML = `
    <div class="sheet winner">
      <h2>${escapeAttr(w.name)} wins</h2>
      <p>Last player left in the game.</p>
      <button type="button" class="primary" id="winner-new">New game</button>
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
      body += `<tr><td>Rent</td><td>${money(sp.rents[0])}</td></tr>`;
      body += `<tr><td>Rent with color set</td><td>${money(sp.rents[0] * 2)}</td></tr>`;
      for (let h = 1; h <= 4; h++) body += `<tr><td>Rent with ${h} house${h > 1 ? "s" : ""}</td><td>${money(sp.rents[h])}</td></tr>`;
      body += `<tr><td>Rent with hotel</td><td>${money(sp.rents[5])}</td></tr>`;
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
      body += `<tr><td>Buildings</td><td>${prop.houses === 5 ? "Hotel" : prop.houses + " houses"}</td></tr>`;
      body += `<tr><td>Mortgaged</td><td>${prop.mortgaged ? "Yes" : "No"}</td></tr>`;
      if (owner && !prop.mortgaged && state.dice) {
        body += `<tr><td>Rent due now</td><td>${money(rentFor(state, index, state.dice[0] + state.dice[1]))}</td></tr>`;
      }
    }
    body += `</table>`;
  } else {
    body += `<p>${spaceBlurb(sp)}</p>`;
  }
  overlayEl.hidden = false;
  overlayEl.innerHTML = `<div class="sheet"><h2>Title deed</h2>${body}<button type="button" class="primary" data-close="1">Close</button></div>`;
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
    html += `<div class="hold-group"><h3>${GROUPS[g].name}</h3>`;
    for (const i of owned) {
      const prop = state.props[i];
      const b = prop.houses === 5 ? "Hotel" : prop.houses ? `${prop.houses} houses` : "No buildings";
      html += `<div class="hold-item"><span>${SPACES[i].name}</span><span>${b}${prop.mortgaged ? ` <span class="tag mort">Mortgaged</span>` : ""}</span></div>`;
    }
    html += `</div>`;
  }
  overlayEl.hidden = false;
  overlayEl.innerHTML = `<div class="sheet"><h2>Holdings</h2>${html}<button type="button" class="primary" data-close="1">Close</button></div>`;
}

function showManage() {
  const p = state.debt ? state.players.find((x) => x.id === state.debt.debtorId) : current();
  let html = `<h2>${escapeAttr(p.name)}: build or mortgage</h2>`;
  for (const i of Object.keys(state.props)) {
    const idx = Number(i);
    if (state.props[idx].owner !== p.id) continue;
    const sp = SPACES[idx];
    html += `<div class="hold-item"><span>${sp.name}</span><span>`;
    if (sp.type === "street") {
      html += `<button type="button" data-build="${idx}" ${buildCheck(state, p.id, idx) ? "disabled" : ""}>Build</button> `;
      html += `<button type="button" data-sell="${idx}" ${sellCheck(state, p.id, idx) ? "disabled" : ""}>Sell</button> `;
    }
    if (state.props[idx].mortgaged) html += `<button type="button" data-unmortgage="${idx}">Unmortgage</button>`;
    else html += `<button type="button" data-mortgage="${idx}">Mortgage</button>`;
    html += `</span></div>`;
  }
  overlayEl.hidden = false;
  overlayEl.innerHTML = `<div class="sheet">${html}<button type="button" class="primary" data-close="1">Close</button></div>`;
}

function showTrade() {
  const from = current();
  const others = state.players.filter((p) => !p.bankrupt && p.id !== from.id);
  if (!tradeDraft) {
    tradeDraft = { toId: others[0].id, giveCash: 0, wantCash: 0, give: [], want: [] };
  }
  const to = state.players[tradeDraft.toId];
  const list = (playerId, key) => Object.keys(state.props).filter((i) => state.props[i].owner === playerId).map((i) => {
    const idx = Number(i);
    const on = tradeDraft[key].includes(idx);
    return `<button type="button" data-trade-prop="${key}:${idx}" class="${on ? "primary" : ""}">${SPACES[idx].shortName}</button>`;
  }).join(" ");
  overlayEl.hidden = false;
  overlayEl.innerHTML = `
    <div class="sheet">
      <h2>Trade</h2>
      <p>${escapeAttr(from.name)} trades with</p>
      <div class="setup-row">${others.map((p) => `<button type="button" data-trade-to="${p.id}" class="${p.id === to.id ? "on" : ""}">${escapeAttr(p.name)}</button>`).join("")}</div>
      <p>${escapeAttr(from.name)} gives cash</p>
      <input id="give-cash" type="number" min="0" value="${tradeDraft.giveCash}" style="min-height:48px;width:100%">
      <p>Properties</p>
      <div class="token-picks">${list(from.id, "give")}</div>
      <p>${escapeAttr(to.name)} gives cash</p>
      <input id="want-cash" type="number" min="0" value="${tradeDraft.wantCash}" style="min-height:48px;width:100%">
      <p>Properties</p>
      <div class="token-picks">${list(to.id, "want")}</div>
      <button type="button" class="primary" id="offer-trade">Offer trade</button>
      <button type="button" data-close="1">Cancel</button>
    </div>
  `;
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
    state = createGame({ players, freeParkingPot: setup.freeParkingPot, seed: Date.now() >>> 0 });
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

boardEl.addEventListener("click", (e) => {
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
  if (e.target === overlayEl || e.target.closest("[data-close]")) {
    overlayEl.hidden = true;
    overlayEl.innerHTML = "";
    return;
  }
  if (e.target.closest("#winner-new")) {
    askNewGame();
    return;
  }
  if (e.target.closest("#offer-trade")) {
    const giveCash = Number(overlayEl.querySelector("#give-cash").value || 0);
    const wantCash = Number(overlayEl.querySelector("#want-cash").value || 0);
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
  if (act === "manage" || act === "raise") {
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

function askNewGame() {
  overlayEl.hidden = false;
  overlayEl.innerHTML = `
    <div class="sheet">
      <h2>Start a new game?</h2>
      <p>This clears the saved game on this iPad.</p>
      <button type="button" class="danger" id="confirm-new">Yes, new game</button>
      <button type="button" data-close="1">Keep playing</button>
    </div>
  `;
  overlayEl.querySelector("#confirm-new").onclick = () => {
    localStorage.removeItem(SAVE_KEY);
    state = null;
    overlayEl.hidden = true;
    render();
  };
}

document.getElementById("new-game").addEventListener("click", askNewGame);

window.__landlord = {
  getState: () => state,
  dispatch,
  load,
  saveKey: SAVE_KEY,
};

const saved = load();
if (saved && saved.phase !== "gameover") {
  state = saved;
}
render();

if (!PREVIEW && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
