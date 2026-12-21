#!/usr/bin/env node
/**
 * Builds scenarios.json from reference-data.json.
 * Run: node generate-scenarios.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const ref = JSON.parse(fs.readFileSync(path.join(dir, "reference-data.json"), "utf8"));
const spaceByIndex = Object.fromEntries(ref.spaces.map((s) => [s.index, s]));

function clone(x) {
  return JSON.parse(JSON.stringify(x));
}

function player(id, extra = {}) {
  return {
    id,
    cash: 1500,
    position: 0,
    inJail: false,
    jailTurns: 0,
    heldCards: [],
    bankrupt: false,
    ...extra,
  };
}

function baseSetup(extra = {}) {
  return {
    players: [player("A"), player("B")],
    currentPlayer: "A",
    ownership: {},
    buildings: {},
    mortgages: [],
    bankHouses: 32,
    bankHotels: 12,
    freeParkingRule: false,
    pot: 0,
    doublesCount: 0,
    pendingBuy: null,
    pendingAuction: null,
    winner: null,
    ...extra,
  };
}

function snapshotFrom(setup) {
  return {
    players: clone(setup.players),
    ownership: clone(setup.ownership),
    buildings: clone(setup.buildings),
    mortgages: clone(setup.mortgages).sort((a, b) => a - b),
    bankHouses: setup.bankHouses,
    bankHotels: setup.bankHotels,
    pot: setup.pot,
    freeParkingRule: setup.freeParkingRule,
    winner: setup.winner,
    currentPlayer: setup.currentPlayer,
    doublesCount: setup.doublesCount,
    pendingBuy: setup.pendingBuy,
    pendingAuction: setup.pendingAuction,
  };
}

function findPlayer(state, id) {
  return state.players.find((p) => p.id === id);
}

function living(state) {
  return state.players.filter((p) => !p.bankrupt);
}

function addCash(state, id, delta, ledger, reason) {
  findPlayer(state, id).cash += delta;
  ledger.push({ player: id, delta, reason });
}

function payBank(state, id, amount, ledger, reason, feedsPot) {
  addCash(state, id, -amount, ledger, reason);
  if (state.freeParkingRule && feedsPot) state.pot += amount;
}

function collectBank(state, id, amount, ledger, reason) {
  addCash(state, id, amount, ledger, reason);
}

function transfer(state, from, to, amount, ledger, reason) {
  addCash(state, from, -amount, ledger, reason);
  addCash(state, to, amount, ledger, reason);
}

function ownedCount(state, owner, type) {
  return ref.spaces.filter((s) => s.type === type && state.ownership[s.index] === owner).length;
}

function groupSpaces(group) {
  return ref.colorGroups[group].spaces;
}

function hasMonopoly(state, owner, group) {
  return groupSpaces(group).every((i) => state.ownership[i] === owner);
}

function streetRent(state, idx) {
  const sp = spaceByIndex[idx];
  const owner = state.ownership[idx];
  if (!owner || state.mortgages.includes(idx)) return 0;
  const b = state.buildings[idx] || 0;
  if (b === 5) return sp.rent[5];
  if (b >= 1) return sp.rent[b];
  return hasMonopoly(state, owner, sp.group) ? sp.rentMonopoly : sp.rent[0];
}

function railroadRent(state, idx, multiplier = 1) {
  const owner = state.ownership[idx];
  if (!owner || state.mortgages.includes(idx)) return 0;
  const n = ownedCount(state, owner, "railroad");
  return spaceByIndex[idx].rentByOwned[n - 1] * multiplier;
}

function passGo(state, from, to, ledger, mover) {
  if (to < from) collectBank(state, mover, 200, ledger, "pass or land on GO");
}

function sendToJail(state, id) {
  const p = findPlayer(state, id);
  p.position = 10;
  p.inJail = true;
  p.jailTurns = 0;
  state.doublesCount = 0;
}

function resolveLanding(state, id, actionsQueue, ledger, opts = {}) {
  const p = findPlayer(state, id);
  const idx = p.position;
  const sp = spaceByIndex[idx];
  if (sp.type === "go") return;
  if (sp.type === "jail" || sp.type === "freeParking") {
    if (sp.type === "freeParking" && state.freeParkingRule && state.pot > 0) {
      collectBank(state, id, state.pot, ledger, "collect Free Parking pot");
      // pot cash is paid from the pot, not newly created; reverse the bank-collect bookkeeping
      findPlayer(state, id).cash -= state.pot;
      ledger.pop();
      addCash(state, id, state.pot, ledger, "collect Free Parking pot");
      state.pot = 0;
    }
    return;
  }
  if (sp.type === "goToJail") {
    sendToJail(state, id);
    return;
  }
  if (sp.type === "tax") {
    payBank(state, id, sp.amount, ledger, sp.name, true);
    return;
  }
  if (sp.type === "chance" || sp.type === "communityChest") {
    const draw = actionsQueue.find((a) => a.type === "drawCard" && !a._used);
    if (!draw) throw new Error(`Missing drawCard for ${id} on ${sp.name}`);
    draw._used = true;
    applyCard(state, id, draw, actionsQueue, ledger);
    return;
  }
  const owner = state.ownership[idx];
  if (!owner) {
    state.pendingBuy = idx;
    return;
  }
  if (owner === id) return;
  let rent = 0;
  if (sp.type === "street") rent = streetRent(state, idx);
  else if (sp.type === "railroad") rent = railroadRent(state, idx, opts.railroadMultiplier || 1);
  else if (sp.type === "utility") {
    if (state.mortgages.includes(idx)) rent = 0;
    else {
      const roll = actionsQueue.find((a) => a.type === "utilityRoll" && !a._used);
      if (!roll) throw new Error(`Missing utilityRoll for ${id} on ${sp.name}`);
      roll._used = true;
      const total = roll.dice[0] + roll.dice[1];
      const both = ownedCount(state, owner, "utility") === 2;
      const mult = opts.utilityMultiplier || (both ? 10 : 4);
      rent = total * mult;
    }
  }
  if (rent > 0) transfer(state, id, owner, rent, ledger, `rent on ${sp.name}`);
}

function applyCard(state, id, draw, actionsQueue, ledger) {
  const deck = draw.deck === "chance" ? ref.chance : ref.communityChest;
  const card = deck.find((c) => c.id === draw.cardId);
  if (!card) throw new Error(`Unknown card ${draw.cardId}`);
  const e = card.effect;
  const p = findPlayer(state, id);
  if (e.type === "advance") {
    const from = p.position;
    p.position = e.to;
    if (e.to === 0) collectBank(state, id, 200, ledger, "Advance to GO");
    else if (e.collectGoIfPassed) passGo(state, from, e.to, ledger, id);
    resolveLanding(state, id, actionsQueue, ledger);
    return;
  }
  if (e.type === "nearestRailroad") {
    const from = p.position;
    const dest = [5, 15, 25, 35].find((i) => i > from) ?? 5;
    p.position = dest;
    passGo(state, from, dest, ledger, id);
    resolveLanding(state, id, actionsQueue, ledger, { railroadMultiplier: 2 });
    return;
  }
  if (e.type === "nearestUtility") {
    const from = p.position;
    const dest = [12, 28].find((i) => i > from) ?? 12;
    p.position = dest;
    passGo(state, from, dest, ledger, id);
    resolveLanding(state, id, actionsQueue, ledger, { utilityMultiplier: 10 });
    return;
  }
  if (e.type === "moveRelative") {
    p.position = (p.position + e.spaces + 40) % 40;
    resolveLanding(state, id, actionsQueue, ledger);
    return;
  }
  if (e.type === "goToJail") {
    sendToJail(state, id);
    return;
  }
  if (e.type === "collect") {
    collectBank(state, id, e.amount, ledger, card.id);
    return;
  }
  if (e.type === "pay") {
    payBank(state, id, e.amount, ledger, card.id, true);
    return;
  }
  if (e.type === "payEach") {
    for (const o of living(state)) {
      if (o.id !== id) transfer(state, id, o.id, e.amount, ledger, card.id);
    }
    return;
  }
  if (e.type === "collectFromEach") {
    for (const o of living(state)) {
      if (o.id !== id) transfer(state, o.id, id, e.amount, ledger, card.id);
    }
    return;
  }
  if (e.type === "repairs") {
    let houses = 0;
    let hotels = 0;
    for (const [k, v] of Object.entries(state.buildings)) {
      if (state.ownership[k] !== id) continue;
      if (v === 5) hotels += 1;
      else houses += v;
    }
    payBank(state, id, houses * e.perHouse + hotels * e.perHotel, ledger, card.id, true);
    return;
  }
  if (e.type === "getOutOfJailFree") {
    p.heldCards.push(card.id);
  }
}

function applyAction(state, action, actions, ledger) {
  const id = action.player || state.currentPlayer;
  const p = findPlayer(state, id);
  if (action.type === "roll") {
    const [d1, d2] = action.dice;
    const doubles = d1 === d2;
    if (p.inJail) {
      if (doubles) {
        p.inJail = false;
        p.jailTurns = 0;
        const from = p.position;
        p.position = (p.position + d1 + d2) % 40;
        passGo(state, from, p.position, ledger, id);
        resolveLanding(state, id, actions, ledger);
        state.doublesCount = 0;
        return;
      }
      p.jailTurns += 1;
      if (p.jailTurns >= 3) {
        payBank(state, id, 50, ledger, "forced jail fine", true);
        p.inJail = false;
        p.jailTurns = 0;
        const from = p.position;
        p.position = (p.position + d1 + d2) % 40;
        passGo(state, from, p.position, ledger, id);
        resolveLanding(state, id, actions, ledger);
      }
      return;
    }
    if (doubles) state.doublesCount += 1;
    else state.doublesCount = 0;
    if (state.doublesCount >= 3) {
      sendToJail(state, id);
      return;
    }
    const from = p.position;
    p.position = (p.position + d1 + d2) % 40;
    passGo(state, from, p.position, ledger, id);
    resolveLanding(state, id, actions, ledger);
    return;
  }
  if (action.type === "buy") {
    const idx = state.pendingBuy;
    const price = spaceByIndex[idx].price;
    payBank(state, id, price, ledger, `buy ${spaceByIndex[idx].name}`, false);
    state.ownership[idx] = id;
    state.pendingBuy = null;
    return;
  }
  if (action.type === "declineBuy") {
    state.pendingAuction = state.pendingBuy;
    state.pendingBuy = null;
    return;
  }
  if (action.type === "auctionWin") {
    const idx = state.pendingAuction;
    payBank(state, action.player, action.amount, ledger, `auction ${spaceByIndex[idx].name}`, false);
    state.ownership[idx] = action.player;
    state.pendingAuction = null;
    return;
  }
  if (action.type === "auctionNoBids") {
    state.pendingAuction = null;
    return;
  }
  if (action.type === "payJailFine") {
    payBank(state, id, 50, ledger, "jail fine", true);
    p.inJail = false;
    p.jailTurns = 0;
    return;
  }
  if (action.type === "useJailCard") {
    const cardId = action.cardId || p.heldCards[0];
    p.heldCards = p.heldCards.filter((c) => c !== cardId);
    p.inJail = false;
    p.jailTurns = 0;
    return;
  }
  if (action.type === "build") {
    const sp = spaceByIndex[action.space];
    payBank(state, id, sp.houseCost, ledger, `build house ${sp.name}`, false);
    state.buildings[action.space] = (state.buildings[action.space] || 0) + 1;
    state.bankHouses -= 1;
    return;
  }
  if (action.type === "buildHotel") {
    const sp = spaceByIndex[action.space];
    payBank(state, id, sp.hotelCost, ledger, `build hotel ${sp.name}`, false);
    state.buildings[action.space] = 5;
    state.bankHouses += 4;
    state.bankHotels -= 1;
    return;
  }
  if (action.type === "sellHouse") {
    const sp = spaceByIndex[action.space];
    collectBank(state, id, sp.houseCost / 2, ledger, `sell house ${sp.name}`);
    state.buildings[action.space] -= 1;
    state.bankHouses += 1;
    return;
  }
  if (action.type === "sellHotel") {
    const sp = spaceByIndex[action.space];
    collectBank(state, id, sp.hotelCost / 2, ledger, `sell hotel ${sp.name}`);
    state.buildings[action.space] = 4;
    state.bankHotels += 1;
    state.bankHouses -= 4;
    return;
  }
  if (action.type === "mortgage") {
    const sp = spaceByIndex[action.space];
    collectBank(state, id, sp.mortgage, ledger, `mortgage ${sp.name}`);
    if (!state.mortgages.includes(action.space)) state.mortgages.push(action.space);
    return;
  }
  if (action.type === "unmortgage") {
    const sp = spaceByIndex[action.space];
    payBank(state, id, sp.unmortgage, ledger, `unmortgage ${sp.name}`, false);
    state.mortgages = state.mortgages.filter((m) => m !== action.space);
    return;
  }
  if (action.type === "trade") {
    const t = action;
    if (t.cashFrom && t.cashTo && t.cash) transfer(state, t.cashFrom, t.cashTo, t.cash, ledger, "trade cash");
    for (const idx of t.propertiesFromA || []) {
      state.ownership[idx] = t.playerB;
      if (state.mortgages.includes(idx)) {
        const interest = Math.ceil(spaceByIndex[idx].mortgage * 0.1);
        payBank(state, t.playerB, interest, ledger, `transfer interest ${spaceByIndex[idx].name}`, false);
        if (t.liftNow?.includes(idx)) {
          payBank(state, t.playerB, spaceByIndex[idx].mortgage, ledger, `lift transferred ${spaceByIndex[idx].name}`, false);
          state.mortgages = state.mortgages.filter((m) => m !== idx);
        }
      }
    }
    for (const idx of t.propertiesFromB || []) {
      state.ownership[idx] = t.playerA;
      if (state.mortgages.includes(idx)) {
        const interest = Math.ceil(spaceByIndex[idx].mortgage * 0.1);
        payBank(state, t.playerA, interest, ledger, `transfer interest ${spaceByIndex[idx].name}`, false);
        if (t.liftNow?.includes(idx)) {
          payBank(state, t.playerA, spaceByIndex[idx].mortgage, ledger, `lift transferred ${spaceByIndex[idx].name}`, false);
          state.mortgages = state.mortgages.filter((m) => m !== idx);
        }
      }
    }
    for (const cardId of t.cardsFromA || []) {
      findPlayer(state, t.playerA).heldCards = findPlayer(state, t.playerA).heldCards.filter((c) => c !== cardId);
      findPlayer(state, t.playerB).heldCards.push(cardId);
    }
    for (const cardId of t.cardsFromB || []) {
      findPlayer(state, t.playerB).heldCards = findPlayer(state, t.playerB).heldCards.filter((c) => c !== cardId);
      findPlayer(state, t.playerA).heldCards.push(cardId);
    }
    return;
  }
  if (action.type === "endTurn") {
    const order = state.players.filter((x) => !x.bankrupt).map((x) => x.id);
    const i = order.indexOf(state.currentPlayer);
    state.currentPlayer = order[(i + 1) % order.length];
    state.doublesCount = 0;
    return;
  }
  if (action.type === "drawCard" || action.type === "utilityRoll") return;
  if (action.type === "rejectIllegal") return;
  throw new Error(`Unknown action ${action.type}`);
}

function run(setup, actions) {
  const state = clone(setup);
  const ledger = [];
  const q = actions.map((a) => ({ ...a }));
  for (const action of q) applyAction(state, action, q, ledger);
  return { state, ledger };
}

const scenarios = [];

function add(s) {
  const setup = s.setup;
  const actions = s.actions || [];
  let expected;
  let ledger = [];
  if (s.expectIllegal) {
    expected = snapshotFrom(setup);
    expected.illegalRejected = true;
  } else {
    let result;
  try {
    result = run(setup, actions);
  } catch (err) {
    err.message = `${s.id}: ${err.message}`;
    throw err;
  }
    expected = snapshotFrom(result.state);
    ledger = result.ledger;
  }
  scenarios.push({
    id: s.id,
    area: s.area,
    rule: s.rule,
    setup,
    actions,
    expected,
    ledger,
    moneyComputable: s.expectIllegal ? false : true,
    notes: s.notes || "",
  });
}

// ---------- GO ----------
add({
  id: "GO-001",
  area: "go",
  rule: "Each time a player's token lands on or passes over GO, whether by throwing the dice or drawing a card, the Banker pays him/her a $200 salary.",
  setup: baseSetup({ players: [player("A", { position: 38 }), player("B")] }),
  actions: [{ type: "roll", dice: [2, 3] }, { type: "buy" }],
});
add({
  id: "GO-002",
  area: "go",
  rule: "Each time a player's token lands on or passes over GO, the Banker pays a $200 salary.",
  setup: baseSetup({ players: [player("A", { position: 36 }), player("B")] }),
  actions: [{ type: "roll", dice: [2, 2] }, { type: "roll", dice: [1, 2] }, { type: "buy" }],
});
add({
  id: "GO-003",
  area: "go",
  rule: "If a player passing GO on the throw of the dice lands on Community Chest and draws Advance to GO, he/she collects $200 for passing GO and another $200 for reaching it by the card.",
  setup: baseSetup({ players: [player("A", { position: 39 }), player("B")] }),
  actions: [
    { type: "roll", dice: [1, 2] },
    { type: "drawCard", deck: "communityChest", cardId: "cc-01" },
  ],
});
add({
  id: "GO-004",
  area: "go",
  rule: "When you are sent to Jail you cannot collect your $200 salary in that move since you must move directly into Jail.",
  setup: baseSetup({ players: [player("A", { position: 28 }), player("B")] }),
  actions: [{ type: "roll", dice: [1, 1] }],
});

// ---------- RENT streets ----------
function rentSetup(ownerProps, buildings = {}, mortgages = [], posA = 0) {
  const ownership = {};
  for (const i of ownerProps) ownership[i] = "B";
  return baseSetup({
    players: [player("A", { position: posA, cash: 5000 }), player("B")],
    ownership,
    buildings,
    mortgages,
  });
}

add({
  id: "RENT-001",
  area: "rent",
  rule: "When you land on property owned by another player, the owner collects rent in accordance with the Title Deed. Mediterranean Avenue unimproved rent is $2.",
  setup: rentSetup([1], {}, [], 38),
  actions: [{ type: "roll", dice: [1, 2] }],
});

const streetRentCases = [
  ["RENT-002", 3, [1, 3], {}, "Baltic Avenue monopoly unimproved rent is $8."],
  ["RENT-003", 1, [1, 3], {}, "Mediterranean Avenue monopoly unimproved rent is $4."],
  ["RENT-004", 39, [37, 39], { 39: 1 }, "Boardwalk with 1 house rents for $200."],
  ["RENT-005", 39, [37, 39], { 39: 2 }, "Boardwalk with 2 houses rents for $600."],
  ["RENT-006", 39, [37, 39], { 39: 3 }, "Boardwalk with 3 houses rents for $1400."],
  ["RENT-007", 39, [37, 39], { 39: 4 }, "Boardwalk with 4 houses rents for $1700."],
  ["RENT-008", 39, [37, 39], { 39: 5 }, "Boardwalk with a hotel rents for $2000."],
  ["RENT-009", 1, [1, 3], { 1: 1 }, "Mediterranean Avenue with 1 house rents for $10."],
  ["RENT-010", 1, [1, 3], { 1: 2 }, "Mediterranean Avenue with 2 houses rents for $30."],
  ["RENT-011", 1, [1, 3], { 1: 3 }, "Mediterranean Avenue with 3 houses rents for $90."],
  ["RENT-012", 1, [1, 3], { 1: 4 }, "Mediterranean Avenue with 4 houses rents for $160."],
  ["RENT-013", 1, [1, 3], { 1: 5 }, "Mediterranean Avenue with a hotel rents for $250."],
  ["RENT-014", 37, [37, 39], {}, "Park Place monopoly unimproved rent is $70."],
  ["RENT-015", 24, [21, 23, 24], { 24: 5 }, "Illinois Avenue hotel rent is $1100."],
  ["RENT-016", 6, [6], {}, "Oriental Avenue unimproved rent without the set is $6."],
  ["RENT-017", 6, [6, 8, 9], {}, "Oriental Avenue monopoly unimproved rent is $12."],
];

for (const [id, dest, owned, buildings, rule] of streetRentCases) {
  const start = (dest - 5 + 40) % 40;
  add({
    id,
    area: "rent",
    rule: `When you land on property owned by another player, the owner collects rent from the Title Deed. ${rule}`,
    setup: rentSetup(owned, buildings, [], start),
    actions: [{ type: "roll", dice: [2, 3] }],
  });
}

add({
  id: "RENT-018",
  area: "rent",
  rule: "Double rent for unimproved properties applies even if another property in that color-group is mortgaged.",
  setup: rentSetup([1, 3], {}, [3], 38),
  actions: [{ type: "roll", dice: [1, 2] }],
});
add({
  id: "RENT-019",
  area: "rent",
  rule: "If the property is mortgaged, no rent can be collected.",
  setup: rentSetup([1], {}, [1], 38),
  actions: [{ type: "roll", dice: [1, 2] }],
});
add({
  id: "RENT-020",
  area: "rent",
  rule: "Landing on your own property collects no rent.",
  setup: baseSetup({
    players: [player("A", { position: 38 }), player("B")],
    ownership: { 1: "A" },
  }),
  actions: [{ type: "roll", dice: [1, 2] }],
});
add({
  id: "RENT-021",
  area: "rent",
  rule: "Even though you are in Jail, you may collect rents.",
  setup: baseSetup({
    players: [player("A", { position: 38 }), player("B", { position: 10, inJail: true, jailTurns: 1 })],
    ownership: { 1: "B" },
  }),
  actions: [{ type: "roll", dice: [1, 2] }],
});

// more house rents across groups
const moreRents = [
  [9, [6, 8, 9], { 9: 3 }, "Connecticut Avenue 3-house rent is $300."],
  [11, [11, 13, 14], { 11: 4 }, "St. Charles Place 4-house rent is $625."],
  [16, [16, 18, 19], { 16: 2 }, "St. James Place 2-house rent is $200."],
  [21, [21, 23, 24], { 21: 1 }, "Kentucky Avenue 1-house rent is $90."],
  [26, [26, 27, 29], { 26: 5 }, "Atlantic Avenue hotel rent is $1150."],
  [31, [31, 32, 34], { 31: 4 }, "Pacific Avenue 4-house rent is $1100."],
  [34, [31, 32, 34], {}, "Pennsylvania Avenue monopoly unimproved rent is $56."],
];
moreRents.forEach((row, i) => {
  const [dest, owned, buildings, rule] = row;
  add({
    id: `RENT-${String(22 + i).padStart(3, "0")}`,
    area: "rent",
    rule: `Title Deed rent. ${rule}`,
    setup: rentSetup(owned, buildings, [], (dest - 6 + 40) % 40),
    actions: [{ type: "roll", dice: [2, 4] }],
  });
});

// ---------- railroads ----------
for (let n = 1; n <= 4; n++) {
  const owned = [5, 15, 25, 35].slice(0, n);
  add({
    id: `RR-00${n}`,
    area: "railroads",
    rule: `If you own ${n} railroad(s), the rent is $${[25, 50, 100, 200][n - 1]}.`,
    setup: rentSetup(owned, {}, [], 3),
    actions: [{ type: "roll", dice: [1, 1] }, { type: "roll", dice: [2, 3] }],
  });
}
add({
  id: "RR-005",
  area: "railroads",
  rule: "If the property is mortgaged, no rent can be collected.",
  setup: rentSetup([5], {}, [5], 3),
  actions: [{ type: "roll", dice: [1, 1] }],
});
add({
  id: "RR-006",
  area: "railroads",
  rule: "The increased rent on unmortgaged railroads may be collected even if another owned railroad is mortgaged.",
  setup: rentSetup([5, 15], {}, [15], 3),
  actions: [{ type: "roll", dice: [1, 1] }],
});

// ---------- utilities ----------
add({
  id: "UTIL-001",
  area: "utilities",
  rule: "If the owner has 1 utility, rent is 4 times the dice roll. Ordinary landings use a new throw.",
  setup: rentSetup([12], {}, [], 10),
  actions: [
    { type: "roll", dice: [1, 1] },
    { type: "utilityRoll", dice: [3, 4] },
    { type: "roll", dice: [1, 2] },
    { type: "buy" },
  ],
});
add({
  id: "UTIL-002",
  area: "utilities",
  rule: "If the owner has 2 utilities, rent is 10 times the dice roll.",
  setup: rentSetup([12, 28], {}, [], 10),
  actions: [
    { type: "roll", dice: [1, 1] },
    { type: "utilityRoll", dice: [3, 4] },
    { type: "roll", dice: [1, 2] },
    { type: "buy" },
  ],
});
add({
  id: "UTIL-003",
  area: "utilities",
  rule: "No rent can be collected on mortgaged utilities.",
  setup: rentSetup([12], {}, [12], 10),
  actions: [{ type: "roll", dice: [1, 1] }],
});
add({
  id: "UTIL-004",
  area: "utilities",
  rule: "The increased rent on unmortgaged utilities may be collected even if the other utility is mortgaged.",
  setup: rentSetup([12, 28], {}, [28], 10),
  actions: [
    { type: "roll", dice: [1, 1] },
    { type: "utilityRoll", dice: [5, 5] },
    { type: "roll", dice: [1, 2] },
    { type: "buy" },
  ],
});
add({
  id: "UTIL-005",
  area: "utilities",
  rule: "Water Works uses the same 4x / 10x utility rent schedule.",
  setup: rentSetup([28], {}, [], 26),
  actions: [
    { type: "roll", dice: [1, 1] },
    { type: "utilityRoll", dice: [1, 2] },
    { type: "roll", dice: [1, 2] },
    { type: "buy" },
  ],
});

// ---------- taxes ----------
add({
  id: "TAX-001",
  area: "taxes",
  rule: "Income Tax: pay the Bank the amount shown on the space, $200.",
  setup: baseSetup({ players: [player("A", { position: 2 }), player("B")] }),
  actions: [{ type: "roll", dice: [1, 1] }],
});
add({
  id: "TAX-002",
  area: "taxes",
  rule: "Luxury Tax: pay the Bank the amount shown on the space, $100.",
  setup: baseSetup({ players: [player("A", { position: 36 }), player("B")] }),
  actions: [{ type: "roll", dice: [1, 1] }, { type: "roll", dice: [2, 3] }, { type: "buy" }],
});

// ---------- doubles / jail ----------
add({
  id: "DBL-001",
  area: "doubles",
  rule: "If you throw doubles, you move as usual and throw again.",
  setup: baseSetup({ players: [player("A", { position: 0 }), player("B")] }),
  actions: [
    { type: "roll", dice: [1, 1] },
    { type: "drawCard", deck: "communityChest", cardId: "cc-02" },
    { type: "roll", dice: [1, 2] },
    { type: "buy" },
  ],
});
add({
  id: "DBL-002",
  area: "doubles",
  rule: "If you throw doubles three times in succession, move your token immediately to Jail. Do not complete your third turn.",
  setup: baseSetup({ players: [player("A", { position: 0 }), player("B")] }),
  actions: [
    { type: "roll", dice: [1, 1] },
    { type: "drawCard", deck: "communityChest", cardId: "cc-15" },
    { type: "roll", dice: [2, 2] },
    { type: "buy" },
    { type: "roll", dice: [3, 3] },
  ],
});
add({
  id: "JAIL-001",
  area: "jail",
  rule: "You land in Jail when your token lands on Go to Jail. Do not pass GO, do not collect $200.",
  setup: baseSetup({ players: [player("A", { position: 29 }), player("B")] }),
  actions: [{ type: "roll", dice: [1, 0 + 1] }],
});
// 1+1 doubles from 29 -> 31, not 30. Use 1+0 invalid. From 28 roll 1+1=2 -> 30.
scenarios.pop();
add({
  id: "JAIL-001",
  area: "jail",
  rule: "You land in Jail when your token lands on Go to Jail. Do not pass GO, do not collect $200. Your turn ends.",
  setup: baseSetup({ players: [player("A", { position: 28 }), player("B")] }),
  actions: [{ type: "roll", dice: [1, 1] }],
});
add({
  id: "JAIL-002",
  area: "jail",
  rule: "If you land on Jail in the ordinary course of play, you are Just Visiting and incur no penalty.",
  setup: baseSetup({ players: [player("A", { position: 8 }), player("B")] }),
  actions: [{ type: "roll", dice: [1, 1] }, { type: "roll", dice: [2, 3] }, { type: "buy" }],
});
add({
  id: "JAIL-003",
  area: "jail",
  rule: "You get out of Jail by paying a fine of $50 before you roll the dice.",
  setup: baseSetup({
    players: [player("A", { position: 10, inJail: true, jailTurns: 0 }), player("B")],
  }),
  actions: [
    { type: "payJailFine" },
    { type: "roll", dice: [2, 3] },
    { type: "buy" },
  ],
});
add({
  id: "JAIL-004",
  area: "jail",
  rule: "Using a Get Out of Jail Free card: put the card at the bottom of the appropriate deck, then roll and move.",
  setup: baseSetup({
    players: [player("A", { position: 10, inJail: true, heldCards: ["chance-09"] }), player("B")],
  }),
  actions: [
    { type: "useJailCard", cardId: "chance-09" },
    { type: "roll", dice: [2, 3] },
    { type: "buy" },
  ],
});
add({
  id: "JAIL-005",
  area: "jail",
  rule: "A Community Chest Get Out of Jail Free card is returned to the Community Chest deck when used.",
  setup: baseSetup({
    players: [player("A", { position: 10, inJail: true, heldCards: ["cc-05"] }), player("B")],
  }),
  actions: [
    { type: "useJailCard", cardId: "cc-05" },
    { type: "roll", dice: [2, 3] },
    { type: "buy" },
  ],
});
add({
  id: "JAIL-006",
  area: "jail",
  rule: "If you throw doubles in Jail you immediately move forward the number of spaces shown; even though you threw doubles, you do not take another turn.",
  setup: baseSetup({
    players: [player("A", { position: 10, inJail: true }), player("B")],
  }),
  actions: [{ type: "roll", dice: [2, 2] }, { type: "buy" }],
});
add({
  id: "JAIL-007",
  area: "jail",
  rule: "You may try for doubles on each of three turns in Jail. A failed first try leaves you in Jail.",
  setup: baseSetup({
    players: [player("A", { position: 10, inJail: true, jailTurns: 0 }), player("B")],
  }),
  actions: [{ type: "roll", dice: [2, 3] }],
});
add({
  id: "JAIL-008",
  area: "jail",
  rule: "A failed second try for doubles leaves you in Jail.",
  setup: baseSetup({
    players: [player("A", { position: 10, inJail: true, jailTurns: 1 }), player("B")],
  }),
  actions: [{ type: "roll", dice: [1, 4] }],
});
add({
  id: "JAIL-009",
  area: "jail",
  rule: "If you do not throw doubles by your third turn, you must pay the $50 fine, then get out and move forward the number of spaces shown.",
  setup: baseSetup({
    players: [player("A", { position: 10, inJail: true, jailTurns: 2 }), player("B")],
  }),
  actions: [{ type: "roll", dice: [2, 3] }, { type: "buy" }],
});
add({
  id: "JAIL-010",
  area: "jail",
  rule: "After paying $50 to leave Jail, the player rolls and moves as normal; a subsequent doubles roll grants another turn.",
  setup: baseSetup({
    players: [player("A", { position: 10, inJail: true }), player("B")],
  }),
  actions: [
    { type: "payJailFine" },
    { type: "roll", dice: [1, 1] },
    { type: "utilityRoll", dice: [2, 2] },
    { type: "roll", dice: [1, 2] },
    { type: "buy" },
  ],
});
add({
  id: "JAIL-011",
  area: "jail",
  rule: "Even though you are in Jail, you may buy houses and hotels.",
  setup: baseSetup({
    players: [player("A", { position: 10, inJail: true }), player("B")],
    ownership: { 1: "A", 3: "A" },
  }),
  actions: [{ type: "build", space: 1 }],
});

// ---------- cards ----------
function cardScenario(id, deck, cardId, start, extraSetup, extraActions, rule) {
  const space = deck === "chance" ? 7 : 2;
  const from = (space - 5 + 40) % 40;
  add({
    id,
    area: "cards",
    rule,
    setup: baseSetup({
      players: [player("A", { position: start ?? from }), player("B"), player("C")],
      ...extraSetup,
    }),
    actions: [
      { type: "roll", dice: [2, 3] },
      { type: "drawCard", deck, cardId },
      ...(extraActions || []),
    ],
  });
}

cardScenario("CARD-CH-01", "chance", "chance-01", 2, { ownership: { 39: "B" } }, [], "Chance: Advance to Boardwalk, then pay Boardwalk rent if owned.");
cardScenario("CARD-CH-02", "chance", "chance-02", 2, {}, [], "Chance: Advance to Go. Collect $200.");
cardScenario("CARD-CH-03", "chance", "chance-03", 2, {}, [{ type: "buy" }], "Chance: Advance to Illinois Avenue. If you pass Go, collect $200.");
cardScenario("CARD-CH-04", "chance", "chance-04", 2, {}, [{ type: "buy" }], "Chance: Advance to St. Charles Place. If you pass Go, collect $200.");
cardScenario("CARD-CH-05", "chance", "chance-05", 2, {}, [{ type: "buy" }], "Chance: Advance to the nearest Railroad. If unowned, you may buy it.");
cardScenario("CARD-CH-06", "chance", "chance-06", 2, { ownership: { 15: "B" } }, [], "Chance: Advance to the nearest Railroad. If owned, pay twice the rental.");
cardScenario("CARD-CH-07", "chance", "chance-07", 2, { ownership: { 12: "B" } }, [{ type: "utilityRoll", dice: [4, 5] }], "Chance: Advance to the nearest Utility. If owned, throw dice and pay 10 times the amount thrown.");
cardScenario("CARD-CH-08", "chance", "chance-08", 2, {}, [], "Chance: Bank pays you dividend of $50.");
cardScenario("CARD-CH-09", "chance", "chance-09", 2, {}, [], "Chance: Get Out of Jail Free is held until needed.");
cardScenario("CARD-CH-10", "chance", "chance-10", 2, {}, [], "Chance: Go Back 3 Spaces. From Chance 7 this lands on Income Tax.");
cardScenario("CARD-CH-11", "chance", "chance-11", 2, {}, [], "Chance: Go to Jail. Do not pass GO, do not collect $200.");
cardScenario("CARD-CH-12", "chance", "chance-12", 2, { ownership: { 1: "A", 3: "A", 39: "A" }, buildings: { 1: 3, 3: 3, 39: 5 } }, [], "Chance: general repairs, $25 per house and $100 per hotel.");
cardScenario("CARD-CH-13", "chance", "chance-13", 2, {}, [], "Chance: Speeding fine $15.");
cardScenario("CARD-CH-14", "chance", "chance-14", 2, {}, [{ type: "buy" }], "Chance: Take a trip to Reading Railroad. If you pass Go, collect $200.");
cardScenario("CARD-CH-15", "chance", "chance-15", 2, {}, [], "Chance: Chairman of the Board. Pay each player $50.");
cardScenario("CARD-CH-16", "chance", "chance-16", 2, {}, [], "Chance: Your building loan matures. Collect $150.");

cardScenario("CARD-CC-01", "communityChest", "cc-01", 37, {}, [], "Community Chest: Advance to Go. Collect $200.");
cardScenario("CARD-CC-02", "communityChest", "cc-02", 37, {}, [], "Community Chest: Bank error in your favor. Collect $200.");
cardScenario("CARD-CC-03", "communityChest", "cc-03", 37, {}, [], "Community Chest: Doctor's fee. Pay $50.");
cardScenario("CARD-CC-04", "communityChest", "cc-04", 37, {}, [], "Community Chest: From sale of stock you get $50.");
cardScenario("CARD-CC-05", "communityChest", "cc-05", 37, {}, [], "Community Chest: Get Out of Jail Free is held until needed.");
cardScenario("CARD-CC-06", "communityChest", "cc-06", 37, {}, [], "Community Chest: Go to Jail. Do not pass Go, do not collect $200.");
cardScenario("CARD-CC-07", "communityChest", "cc-07", 37, {}, [], "Community Chest: Holiday Fund matures. Receive $100.");
cardScenario("CARD-CC-08", "communityChest", "cc-08", 37, {}, [], "Community Chest: Income tax refund. Collect $20.");
cardScenario("CARD-CC-09", "communityChest", "cc-09", 37, {}, [], "Community Chest: It is your birthday. Collect $10 from every player.");
cardScenario("CARD-CC-10", "communityChest", "cc-10", 37, {}, [], "Community Chest: Life insurance matures. Collect $100.");
cardScenario("CARD-CC-11", "communityChest", "cc-11", 37, {}, [], "Community Chest: Pay hospital fees of $100.");
cardScenario("CARD-CC-12", "communityChest", "cc-12", 37, {}, [], "Community Chest: Pay school fees of $50.");
cardScenario("CARD-CC-13", "communityChest", "cc-13", 37, {}, [], "Community Chest: Receive $25 consultancy fee.");
cardScenario("CARD-CC-14", "communityChest", "cc-14", 37, { ownership: { 1: "A", 3: "A" }, buildings: { 1: 2, 3: 2 } }, [], "Community Chest: street repairs, $40 per house and $115 per hotel.");
cardScenario("CARD-CC-15", "communityChest", "cc-15", 37, {}, [], "Community Chest: second prize in a beauty contest. Collect $10.");
cardScenario("CARD-CC-16", "communityChest", "cc-16", 37, {}, [], "Community Chest: You inherit $100.");

add({
  id: "CARD-CH-17",
  area: "cards",
  rule: "Advance to the nearest Railroad from Chance 22 sends the token to B. & O. Railroad.",
  setup: baseSetup({ players: [player("A", { position: 20 }), player("B")] }),
  actions: [
    { type: "roll", dice: [1, 1] },
    { type: "drawCard", deck: "chance", cardId: "chance-05" },
    { type: "buy" },
    { type: "roll", dice: [1, 2] },
    { type: "buy" },
  ],
});
add({
  id: "CARD-CH-18",
  area: "cards",
  rule: "Advance to the nearest Railroad from Chance 36 wraps to Reading Railroad and pays $200 for passing GO.",
  setup: baseSetup({ players: [player("A", { position: 34 }), player("B")] }),
  actions: [
    { type: "roll", dice: [1, 1] },
    { type: "drawCard", deck: "chance", cardId: "chance-06" },
    { type: "buy" },
    { type: "roll", dice: [1, 2] },
    { type: "buy" },
  ],
});
add({
  id: "CARD-CH-19",
  area: "cards",
  rule: "Advance to the nearest Utility from Chance 22 sends the token to Water Works.",
  setup: baseSetup({ players: [player("A", { position: 20 }), player("B")] }),
  actions: [
    { type: "roll", dice: [1, 1] },
    { type: "drawCard", deck: "chance", cardId: "chance-07" },
    { type: "buy" },
    { type: "roll", dice: [1, 2] },
    { type: "buy" },
  ],
});
add({
  id: "CARD-CH-20",
  area: "cards",
  rule: "Advance to the nearest Utility from Chance 36 wraps to Electric Company and pays $200 for passing GO.",
  setup: baseSetup({ players: [player("A", { position: 34 }), player("B")] }),
  actions: [
    { type: "roll", dice: [1, 1] },
    { type: "drawCard", deck: "chance", cardId: "chance-07" },
    { type: "buy" },
    { type: "roll", dice: [1, 2] },
    { type: "buy" },
  ],
});
add({
  id: "CARD-CH-21",
  area: "cards",
  rule: "Go Back 3 Spaces from Chance 22 lands on New York Avenue.",
  setup: baseSetup({ players: [player("A", { position: 20 }), player("B")], ownership: { 19: "B" } }),
  actions: [
    { type: "roll", dice: [1, 1] },
    { type: "drawCard", deck: "chance", cardId: "chance-10" },
    { type: "roll", dice: [2, 3] },
    { type: "buy" },
  ],
});
add({
  id: "CARD-CH-22",
  area: "cards",
  rule: "Go Back 3 Spaces from Chance 36 lands on Community Chest, which is then resolved.",
  setup: baseSetup({ players: [player("A", { position: 34 }), player("B")] }),
  actions: [
    { type: "roll", dice: [1, 1] },
    { type: "drawCard", deck: "chance", cardId: "chance-10" },
    { type: "drawCard", deck: "communityChest", cardId: "cc-02" },
    { type: "roll", dice: [1, 1] },
    { type: "buy" },
  ],
});
add({
  id: "CARD-CH-23",
  area: "cards",
  rule: "Nearest Railroad double rent uses the owner's current railroad count. Two railroads otherwise rent $50, so the card charges $100.",
  setup: baseSetup({
    players: [player("A", { position: 2 }), player("B")],
    ownership: { 15: "B", 25: "B" },
  }),
  actions: [
    { type: "roll", dice: [2, 3] },
    { type: "drawCard", deck: "chance", cardId: "chance-05" },
  ],
});
add({
  id: "CARD-CC-17",
  area: "cards",
  rule: "Street repairs charge $115 per hotel.",
  setup: baseSetup({
    players: [player("A", { position: 37 }), player("B")],
    ownership: { 37: "A", 39: "A" },
    buildings: { 37: 5, 39: 5 },
  }),
  actions: [
    { type: "roll", dice: [2, 3] },
    { type: "drawCard", deck: "communityChest", cardId: "cc-14" },
  ],
});

// ---------- building ----------
add({
  id: "BLD-001",
  area: "building",
  rule: "When you own all the properties in a color-group you may buy houses. If you buy one house, you may put it on any one of those properties.",
  setup: baseSetup({ ownership: { 1: "A", 3: "A" } }),
  actions: [{ type: "build", space: 3 }],
});
add({
  id: "BLD-002",
  area: "building",
  rule: "You must build evenly: you cannot erect more than one house on any one property until you have built one house on every property of that group.",
  setup: baseSetup({ ownership: { 1: "A", 3: "A" }, buildings: { 1: 1 } }),
  actions: [{ type: "rejectIllegal", attempt: { type: "build", space: 1 } }],
  expectIllegal: true,
});
add({
  id: "BLD-003",
  area: "building",
  rule: "After one house stands on every property of the group, the second row may begin.",
  setup: baseSetup({ ownership: { 1: "A", 3: "A" }, buildings: { 1: 1, 3: 1 } }),
  actions: [{ type: "build", space: 1 }],
});
add({
  id: "BLD-004",
  area: "building",
  rule: "Houses must be sold evenly, in reverse of the manner in which they were erected.",
  setup: baseSetup({
    ownership: { 1: "A", 3: "A" },
    buildings: { 1: 2, 3: 1 },
    bankHouses: 29,
  }),
  actions: [{ type: "rejectIllegal", attempt: { type: "sellHouse", space: 3 } }],
  expectIllegal: true,
});
add({
  id: "BLD-005",
  area: "building",
  rule: "Houses may be sold back to the Bank for one-half the price paid.",
  setup: baseSetup({
    ownership: { 1: "A", 3: "A" },
    buildings: { 1: 2, 3: 1 },
    bankHouses: 29,
  }),
  actions: [{ type: "sellHouse", space: 1 }],
});
add({
  id: "BLD-006",
  area: "building",
  rule: "You cannot build on a street if any street in its color set is mortgaged.",
  setup: baseSetup({ ownership: { 1: "A", 3: "A" }, mortgages: [3] }),
  actions: [{ type: "rejectIllegal", attempt: { type: "build", space: 1 } }],
  expectIllegal: true,
});
add({
  id: "BLD-007",
  area: "building",
  rule: "When a player has four houses on each property, they may buy a hotel, return the four houses to the Bank, and pay the hotel price.",
  setup: baseSetup({
    ownership: { 1: "A", 3: "A" },
    buildings: { 1: 4, 3: 4 },
    bankHouses: 24,
  }),
  actions: [{ type: "buildHotel", space: 1 }],
});
add({
  id: "BLD-008",
  area: "building",
  rule: "When the Bank has no houses to sell, players wishing to build must wait.",
  setup: baseSetup({
    ownership: { 1: "A", 3: "A" },
    bankHouses: 0,
  }),
  actions: [{ type: "rejectIllegal", attempt: { type: "build", space: 1 } }],
  expectIllegal: true,
});
add({
  id: "BLD-009",
  area: "building",
  rule: "When the Bank has no hotels to sell, a player cannot upgrade four houses to a hotel.",
  setup: baseSetup({
    ownership: { 1: "A", 3: "A" },
    buildings: { 1: 4, 3: 4 },
    bankHouses: 24,
    bankHotels: 0,
  }),
  actions: [{ type: "rejectIllegal", attempt: { type: "buildHotel", space: 1 } }],
  expectIllegal: true,
});
add({
  id: "BLD-010",
  area: "building",
  rule: "A hotel is sold back by exchanging it immediately for 4 houses. If the Bank has fewer than 4 houses, the hotel cannot be broken down.",
  setup: baseSetup({
    ownership: { 1: "A", 3: "A" },
    buildings: { 1: 5, 3: 4 },
    bankHouses: 3,
    bankHotels: 11,
  }),
  actions: [{ type: "rejectIllegal", attempt: { type: "sellHotel", space: 1 } }],
  expectIllegal: true,
});
add({
  id: "BLD-011",
  area: "building",
  rule: "Sell a hotel to the Bank for half the cost and exchange it immediately for 4 houses.",
  setup: baseSetup({
    ownership: { 1: "A", 3: "A" },
    buildings: { 1: 5, 3: 4 },
    bankHouses: 23,
    bankHotels: 11,
  }),
  actions: [{ type: "sellHotel", space: 1 }],
});
add({
  id: "BLD-012",
  area: "building",
  rule: "Only one hotel may be erected on any one property.",
  setup: baseSetup({
    ownership: { 1: "A", 3: "A" },
    buildings: { 1: 5, 3: 4 },
    bankHouses: 23,
    bankHotels: 11,
  }),
  actions: [{ type: "rejectIllegal", attempt: { type: "build", space: 1 } }],
  expectIllegal: true,
});
add({
  id: "BLD-013",
  area: "building",
  rule: "The house limit is four houses to a property before a hotel.",
  setup: baseSetup({
    ownership: { 1: "A", 3: "A" },
    buildings: { 1: 4, 3: 4 },
    bankHouses: 24,
  }),
  actions: [{ type: "rejectIllegal", attempt: { type: "build", space: 1 } }],
  expectIllegal: true,
});
add({
  id: "BLD-014",
  area: "building",
  rule: "Light-blue houses cost $50; pink/orange houses cost $100; red/yellow $150; green/dark-blue $200.",
  setup: baseSetup({ ownership: { 37: "A", 39: "A" } }),
  actions: [{ type: "build", space: 39 }],
});
add({
  id: "BLD-015",
  area: "building",
  rule: "As soon as you get a color set, you can start buying houses; you do not have to wait for your turn.",
  setup: baseSetup({
    currentPlayer: "B",
    ownership: { 16: "A", 18: "A", 19: "A" },
  }),
  actions: [{ type: "build", player: "A", space: 16 }],
});

// even building on a 3-property group
add({
  id: "BLD-016",
  area: "building",
  rule: "On a three-street group, a second house cannot be built until each street has one house.",
  setup: baseSetup({
    ownership: { 6: "A", 8: "A", 9: "A" },
    buildings: { 6: 1, 8: 1 },
    bankHouses: 30,
  }),
  actions: [{ type: "rejectIllegal", attempt: { type: "build", space: 6 } }],
  expectIllegal: true,
});
add({
  id: "BLD-017",
  area: "building",
  rule: "Even selling: the owner must sell from a street that is ahead of the others.",
  setup: baseSetup({
    ownership: { 6: "A", 8: "A", 9: "A" },
    buildings: { 6: 2, 8: 2, 9: 1 },
    bankHouses: 27,
  }),
  actions: [{ type: "sellHouse", space: 6 }],
});

// ---------- mortgage ----------
add({
  id: "MTG-001",
  area: "mortgage",
  rule: "Unimproved properties can be mortgaged through the Bank. The mortgage value is printed on the Title Deed. Mediterranean mortgage is $30.",
  setup: baseSetup({ ownership: { 1: "A" } }),
  actions: [{ type: "mortgage", space: 1 }],
});
add({
  id: "MTG-002",
  area: "mortgage",
  rule: "To lift the mortgage, the owner pays the Bank the mortgage plus 10% interest. Mediterranean unmortgage is $33.",
  setup: baseSetup({ ownership: { 1: "A" }, mortgages: [1] }),
  actions: [{ type: "unmortgage", space: 1 }],
});
add({
  id: "MTG-003",
  area: "mortgage",
  rule: "Before an improved property can be mortgaged, all buildings on all properties of its color-group must be sold back.",
  setup: baseSetup({
    ownership: { 1: "A", 3: "A" },
    buildings: { 1: 1, 3: 1 },
    bankHouses: 30,
  }),
  actions: [{ type: "rejectIllegal", attempt: { type: "mortgage", space: 1 } }],
  expectIllegal: true,
});
add({
  id: "MTG-004",
  area: "mortgage",
  rule: "Park Place mortgage $175; lifting costs $193 after rounding 10% half-up.",
  setup: baseSetup({ ownership: { 37: "A" }, mortgages: [37] }),
  actions: [{ type: "unmortgage", space: 37 }],
});
add({
  id: "MTG-005",
  area: "mortgage",
  rule: "Utility mortgage $75; lifting costs $83 after rounding 10% half-up.",
  setup: baseSetup({ ownership: { 12: "A" }, mortgages: [12] }),
  actions: [{ type: "unmortgage", space: 12 }],
});
add({
  id: "MTG-006",
  area: "mortgage",
  rule: "Railroad mortgage value is $100; lifting costs $110.",
  setup: baseSetup({ ownership: { 5: "A" } }),
  actions: [{ type: "mortgage", space: 5 }, { type: "unmortgage", space: 5 }],
});
add({
  id: "MTG-007",
  area: "mortgage",
  rule: "If a transferred mortgage is not lifted at once, the new owner pays 10% interest when receiving the property.",
  setup: baseSetup({ ownership: { 5: "A" }, mortgages: [5] }),
  actions: [
    {
      type: "trade",
      playerA: "A",
      playerB: "B",
      propertiesFromA: [5],
      cashFrom: "B",
      cashTo: "A",
      cash: 50,
    },
  ],
});
add({
  id: "MTG-008",
  area: "mortgage",
  rule: "The new owner may lift a transferred mortgage at once by paying mortgage plus 10%.",
  setup: baseSetup({ ownership: { 5: "A" }, mortgages: [5] }),
  actions: [
    {
      type: "trade",
      playerA: "A",
      playerB: "B",
      propertiesFromA: [5],
      liftNow: [5],
    },
  ],
});
add({
  id: "MTG-009",
  area: "mortgage",
  rule: "If the new owner holds a transferred mortgage until later, lifting later costs the mortgage plus another 10%.",
  setup: baseSetup({ ownership: { 5: "A" }, mortgages: [5] }),
  actions: [
    {
      type: "trade",
      playerA: "A",
      playerB: "B",
      propertiesFromA: [5],
    },
    { type: "unmortgage", player: "B", space: 5 },
  ],
});
add({
  id: "MTG-010",
  area: "mortgage",
  rule: "Boardwalk mortgage is $200; unmortgage is $220.",
  setup: baseSetup({ ownership: { 39: "A" } }),
  actions: [{ type: "mortgage", space: 39 }, { type: "unmortgage", space: 39 }],
});

// ---------- auction / buy ----------
add({
  id: "BUY-001",
  area: "buy",
  rule: "Whenever you land on an unowned property you may buy it from the Bank at its printed price.",
  setup: baseSetup({ players: [player("A", { position: 38 }), player("B")] }),
  actions: [{ type: "roll", dice: [1, 2] }, { type: "buy" }],
});
add({
  id: "AUC-001",
  area: "auction",
  rule: "If you do not wish to buy the property, the Banker sells it at auction to the highest bidder.",
  setup: baseSetup({ players: [player("A", { position: 38 }), player("B")] }),
  actions: [
    { type: "roll", dice: [1, 2] },
    { type: "declineBuy" },
    { type: "auctionWin", player: "B", amount: 40 },
  ],
});
add({
  id: "AUC-002",
  area: "auction",
  rule: "Any player, including the one who declined the option to buy it at the printed price, may bid.",
  setup: baseSetup({ players: [player("A", { position: 38 }), player("B")] }),
  actions: [
    { type: "roll", dice: [1, 2] },
    { type: "declineBuy" },
    { type: "auctionWin", player: "A", amount: 25 },
  ],
});
add({
  id: "AUC-003",
  area: "auction",
  rule: "If no one wants to bid, no one pays anything and the Title Deed stays with the Bank.",
  setup: baseSetup({ players: [player("A", { position: 38 }), player("B")] }),
  actions: [{ type: "roll", dice: [1, 2] }, { type: "declineBuy" }, { type: "auctionNoBids" }],
});
add({
  id: "BUY-002",
  area: "buy",
  rule: "Reading Railroad printed price is $200.",
  setup: baseSetup({ players: [player("A", { position: 3 }), player("B")] }),
  actions: [{ type: "roll", dice: [1, 1] }, { type: "buy" }],
});
add({
  id: "BUY-003",
  area: "buy",
  rule: "Electric Company printed price is $150.",
  setup: baseSetup({ players: [player("A", { position: 10 }), player("B")] }),
  actions: [{ type: "roll", dice: [1, 1] }, { type: "buy" }],
});

// ---------- trades ----------
add({
  id: "TRD-001",
  area: "trade",
  rule: "Property can be traded for cash. The amount is decided by the players making the deal.",
  setup: baseSetup({ ownership: { 39: "A" } }),
  actions: [
    {
      type: "trade",
      playerA: "A",
      playerB: "B",
      propertiesFromA: [39],
      cashFrom: "B",
      cashTo: "A",
      cash: 500,
    },
  ],
});
add({
  id: "TRD-002",
  area: "trade",
  rule: "A Get Out of Jail Free card may be sold or traded to another player at a price agreeable to both.",
  setup: baseSetup({
    players: [player("A", { heldCards: ["chance-09"] }), player("B")],
  }),
  actions: [
    {
      type: "trade",
      playerA: "A",
      playerB: "B",
      cardsFromA: ["chance-09"],
      cashFrom: "B",
      cashTo: "A",
      cash: 75,
    },
  ],
});
add({
  id: "TRD-003",
  area: "trade",
  rule: "Players may swap property. Buildings cannot be traded and must be sold first.",
  setup: baseSetup({ ownership: { 1: "A", 39: "B" } }),
  actions: [
    {
      type: "trade",
      playerA: "A",
      playerB: "B",
      propertiesFromA: [1],
      propertiesFromB: [39],
    },
  ],
});
add({
  id: "TRD-004",
  area: "trade",
  rule: "No property can be sold to another player if buildings are standing on any properties of that color-group.",
  setup: baseSetup({
    ownership: { 1: "A", 3: "A" },
    buildings: { 1: 1, 3: 1 },
    bankHouses: 30,
  }),
  actions: [
    {
      type: "rejectIllegal",
      attempt: { type: "trade", playerA: "A", playerB: "B", propertiesFromA: [1] },
    },
  ],
  expectIllegal: true,
});

// ---------- bankruptcy / win ----------
add({
  id: "BNK-001",
  area: "bankruptcy",
  rule: "If your debt is to another player, you must turn over all that you have of value and retire. Houses are returned to the Bank for half price; that cash goes to the creditor.",
  setup: baseSetup({
    players: [player("A", { cash: 10, position: 38 }), player("B", { cash: 1500 })],
    ownership: { 1: "A", 3: "A", 39: "B" },
    buildings: { 1: 1, 3: 1 },
    bankHouses: 30,
  }),
  actions: [{ type: "roll", dice: [1, 2] }],
  notes: "Generator does not auto-bankrupt; expected state is authored below.",
});
// The simulator does not implement bankruptcy. Author these expected states manually after generation.
scenarios.pop();

function authored(s) {
  scenarios.push({
    moneyComputable: true,
    notes: "",
    ledger: s.ledger || [],
    ...s,
  });
}

authored({
  id: "BNK-001",
  area: "bankruptcy",
  rule: "If your debt is to another player, you turn over all that you have of value and retire. Houses are sold to the Bank at half price and that cash is given to the creditor.",
  setup: baseSetup({
    players: [player("A", { cash: 10, position: 38 }), player("B", { cash: 1500 })],
    ownership: { 1: "A", 3: "A", 37: "B", 39: "B" },
    buildings: { 1: 1, 3: 1, 39: 5 },
    bankHouses: 28,
    bankHotels: 11,
  }),
  actions: [{ type: "roll", dice: [1, 2] }, { type: "declareBankruptcy", debtor: "A", creditor: "B" }],
  expected: {
    players: [
      player("A", { cash: 0, position: 39, bankrupt: true }),
      player("B", { cash: 1560, position: 0 }),
    ],
    ownership: { 1: "B", 3: "B", 37: "B", 39: "B" },
    buildings: { 39: 5 },
    mortgages: [],
    bankHouses: 30,
    bankHotels: 11,
    pot: 0,
    freeParkingRule: false,
    winner: "B",
    currentPlayer: "A",
    doublesCount: 0,
    pendingBuy: null,
    pendingAuction: null,
  },
  ledger: [
    { player: "A", delta: -10, reason: "remaining cash to creditor" },
    { player: "B", delta: 10, reason: "receive bankrupt cash" },
    { player: "B", delta: 50, reason: "half-price houses from bank" },
  ],
});
authored({
  id: "BNK-002",
  area: "bankruptcy",
  rule: "A player-creditor also receives Get Out of Jail Free cards. Mortgaged property transfers; the new owner pays 10% interest at once.",
  setup: baseSetup({
    players: [
      player("A", { cash: 0, position: 38, heldCards: ["cc-05"] }),
      player("B", { cash: 1500 }),
    ],
    ownership: { 5: "A", 39: "B" },
    mortgages: [5],
  }),
  actions: [{ type: "roll", dice: [1, 2] }, { type: "declareBankruptcy", debtor: "A", creditor: "B" }],
  expected: {
    players: [
      player("A", { cash: 0, position: 39, bankrupt: true, heldCards: [] }),
      player("B", { cash: 1490, position: 0, heldCards: ["cc-05"] }),
    ],
    ownership: { 5: "B", 39: "B" },
    buildings: {},
    mortgages: [5],
    bankHouses: 32,
    bankHotels: 12,
    pot: 0,
    freeParkingRule: false,
    winner: "B",
    currentPlayer: "A",
    doublesCount: 0,
    pendingBuy: null,
    pendingAuction: null,
  },
  ledger: [{ player: "B", delta: -10, reason: "10% interest on transferred Reading Railroad mortgage" }],
});
authored({
  id: "BNK-003",
  area: "bankruptcy",
  rule: "Should you owe the Bank more than you can pay, turn over all assets to the Bank. The Bank auctions all property so taken, except buildings. GOOJF cards return to the bottom of their decks.",
  setup: baseSetup({
    players: [player("A", { cash: 20, position: 2, heldCards: ["chance-09"] }), player("B")],
    ownership: { 1: "A", 5: "A" },
    mortgages: [5],
  }),
  actions: [
    { type: "roll", dice: [1, 1] },
    { type: "declareBankruptcy", debtor: "A", creditor: "bank" },
    { type: "auctionWin", player: "B", amount: 30, space: 1 },
    { type: "auctionWin", player: "B", amount: 80, space: 5 },
  ],
  expected: {
    players: [
      player("A", { cash: 0, position: 4, bankrupt: true, heldCards: [] }),
      player("B", { cash: 1390, position: 0 }),
    ],
    ownership: { 1: "B", 5: "B" },
    buildings: {},
    mortgages: [],
    bankHouses: 32,
    bankHotels: 12,
    pot: 0,
    freeParkingRule: false,
    winner: "B",
    currentPlayer: "A",
    doublesCount: 0,
    pendingBuy: null,
    pendingAuction: null,
  },
  ledger: [
    { player: "A", delta: -20, reason: "remaining cash to Bank on bankruptcy" },
    { player: "B", delta: -30, reason: "auction Mediterranean" },
    { player: "B", delta: -80, reason: "auction Reading Railroad" },
  ],
});
authored({
  id: "BNK-004",
  area: "bankruptcy",
  rule: "The last player left in the game wins.",
  setup: baseSetup({
    players: [
      player("A", { cash: 0, position: 38 }),
      player("B", { cash: 2000 }),
      player("C", { cash: 0, bankrupt: true }),
    ],
    ownership: { 39: "B" },
  }),
  actions: [{ type: "roll", dice: [1, 2] }, { type: "declareBankruptcy", debtor: "A", creditor: "B" }],
  expected: {
    players: [
      player("A", { cash: 0, position: 39, bankrupt: true }),
      player("B", { cash: 2000, position: 0 }),
      player("C", { cash: 0, bankrupt: true }),
    ],
    ownership: { 39: "B" },
    buildings: {},
    mortgages: [],
    bankHouses: 32,
    bankHotels: 12,
    pot: 0,
    freeParkingRule: false,
    winner: "B",
    currentPlayer: "A",
    doublesCount: 0,
    pendingBuy: null,
    pendingAuction: null,
  },
  ledger: [],
});

// ---------- Free Parking ----------
add({
  id: "FP-001",
  area: "freeParking",
  rule: "Official rule: a player landing on Free Parking does not receive any money, property, or reward of any kind.",
  setup: baseSetup({ players: [player("A", { position: 18 }), player("B")], pot: 0 }),
  actions: [{ type: "roll", dice: [1, 1] }],
});
add({
  id: "FP-002",
  area: "freeParking",
  rule: "Official rule: Income Tax is paid to the Bank. Nothing is placed on Free Parking.",
  setup: baseSetup({ players: [player("A", { position: 2 }), player("B")], freeParkingRule: false, pot: 0 }),
  actions: [{ type: "roll", dice: [1, 1] }],
});
add({
  id: "FP-003",
  area: "freeParking",
  rule: "Official rule: Luxury Tax is paid to the Bank.",
  setup: baseSetup({ players: [player("A", { position: 36 }), player("B")], freeParkingRule: false }),
  actions: [{ type: "roll", dice: [1, 1] }],
});
add({
  id: "FP-ON-001",
  area: "freeParking",
  rule: "House rule ON: Income Tax feeds the Free Parking pot.",
  setup: baseSetup({
    players: [player("A", { position: 2 }), player("B")],
    freeParkingRule: true,
    pot: 0,
  }),
  actions: [{ type: "roll", dice: [1, 1] }],
});
add({
  id: "FP-ON-002",
  area: "freeParking",
  rule: "House rule ON: Luxury Tax feeds the Free Parking pot.",
  setup: baseSetup({
    players: [player("A", { position: 36 }), player("B")],
    freeParkingRule: true,
    pot: 0,
  }),
  actions: [{ type: "roll", dice: [1, 1] }],
});
add({
  id: "FP-ON-003",
  area: "freeParking",
  rule: "House rule ON: card fines and payments to the Bank feed the pot.",
  setup: baseSetup({
    players: [player("A", { position: 2 }), player("B")],
    freeParkingRule: true,
    pot: 0,
  }),
  actions: [
    { type: "roll", dice: [2, 3] },
    { type: "drawCard", deck: "chance", cardId: "chance-13" },
  ],
});
add({
  id: "FP-ON-004",
  area: "freeParking",
  rule: "House rule ON: the $50 Jail fine feeds the pot.",
  setup: baseSetup({
    players: [player("A", { position: 10, inJail: true }), player("B")],
    freeParkingRule: true,
    pot: 0,
  }),
  actions: [{ type: "payJailFine" }, { type: "roll", dice: [2, 3] }, { type: "buy" }],
});
add({
  id: "FP-ON-005",
  area: "freeParking",
  rule: "House rule ON: landing on Free Parking collects the entire pot and resets it to $0. There is no $500 seed.",
  setup: baseSetup({
    players: [player("A", { position: 18 }), player("B")],
    freeParkingRule: true,
    pot: 350,
  }),
  actions: [{ type: "roll", dice: [1, 1] }],
});
add({
  id: "FP-ON-006",
  area: "freeParking",
  rule: "House rule ON: an empty pot pays nothing; Free Parking is not seeded with $500.",
  setup: baseSetup({
    players: [player("A", { position: 18 }), player("B")],
    freeParkingRule: true,
    pot: 0,
  }),
  actions: [{ type: "roll", dice: [1, 1] }],
});
add({
  id: "FP-ON-007",
  area: "freeParking",
  rule: "House rule ON: buying property does not feed the pot.",
  setup: baseSetup({
    players: [player("A", { position: 38 }), player("B")],
    freeParkingRule: true,
    pot: 0,
  }),
  actions: [{ type: "roll", dice: [1, 2] }, { type: "buy" }],
});
add({
  id: "FP-ON-008",
  area: "freeParking",
  rule: "House rule ON: buying houses does not feed the pot.",
  setup: baseSetup({
    ownership: { 1: "A", 3: "A" },
    freeParkingRule: true,
    pot: 0,
  }),
  actions: [{ type: "build", space: 1 }],
});
add({
  id: "FP-ON-009",
  area: "freeParking",
  rule: "House rule ON: auction bids do not feed the pot.",
  setup: baseSetup({
    players: [player("A", { position: 38 }), player("B")],
    freeParkingRule: true,
    pot: 0,
  }),
  actions: [
    { type: "roll", dice: [1, 2] },
    { type: "declineBuy" },
    { type: "auctionWin", player: "B", amount: 45 },
  ],
});
add({
  id: "FP-ON-010",
  area: "freeParking",
  rule: "House rule ON: mortgage interest / unmortgage payments do not feed the pot.",
  setup: baseSetup({
    ownership: { 1: "A" },
    mortgages: [1],
    freeParkingRule: true,
    pot: 0,
  }),
  actions: [{ type: "unmortgage", space: 1 }],
});
add({
  id: "FP-ON-011",
  area: "freeParking",
  rule: "House rule ON: payments to other players, including rent, do not feed the pot.",
  setup: rentSetup([1], {}, [], 38),
  actions: [{ type: "roll", dice: [1, 2] }],
});
scenarios[scenarios.length - 1].setup.freeParkingRule = true;
// recompute last scenario after flipping the flag
{
  const s = scenarios[scenarios.length - 1];
  const result = run(s.setup, s.actions);
  s.expected = snapshotFrom(result.state);
  s.ledger = result.ledger;
}
add({
  id: "FP-ON-012",
  area: "freeParking",
  rule: "House rule ON: Chairman of the Board payments go to players, not the pot.",
  setup: baseSetup({
    players: [player("A", { position: 2 }), player("B"), player("C")],
    freeParkingRule: true,
    pot: 0,
  }),
  actions: [
    { type: "roll", dice: [2, 3] },
    { type: "drawCard", deck: "chance", cardId: "chance-15" },
  ],
});
add({
  id: "FP-ON-013",
  area: "freeParking",
  rule: "House rule ON: street/general repair assessments paid to the Bank feed the pot.",
  setup: baseSetup({
    players: [player("A", { position: 37 }), player("B")],
    ownership: { 1: "A", 3: "A" },
    buildings: { 1: 1, 3: 1 },
    bankHouses: 30,
    freeParkingRule: true,
    pot: 0,
  }),
  actions: [
    { type: "roll", dice: [2, 3] },
    { type: "drawCard", deck: "communityChest", cardId: "cc-14" },
  ],
});
add({
  id: "FP-ON-014",
  area: "freeParking",
  rule: "House rule ON: forced $50 Jail fine after a third failed doubles try feeds the pot.",
  setup: baseSetup({
    players: [player("A", { position: 10, inJail: true, jailTurns: 2 }), player("B")],
    freeParkingRule: true,
    pot: 0,
  }),
  actions: [{ type: "roll", dice: [2, 3] }, { type: "buy" }],
});

// ---------- extra coverage to exceed 150 ----------
add({
  id: "GO-005",
  area: "go",
  rule: "Advance to Illinois from Chance 7 does not pass GO, so no salary is paid.",
  setup: baseSetup({ players: [player("A", { position: 2 }), player("B")] }),
  actions: [
    { type: "roll", dice: [2, 3] },
    { type: "drawCard", deck: "chance", cardId: "chance-03" },
    { type: "buy" },
  ],
});
add({
  id: "GO-006",
  area: "go",
  rule: "Take a trip to Reading Railroad from Chance 36 passes GO and collects $200.",
  setup: baseSetup({ players: [player("A", { position: 34 }), player("B")] }),
  actions: [
    { type: "roll", dice: [1, 1] },
    { type: "drawCard", deck: "chance", cardId: "chance-14" },
    { type: "buy" },
  ],
});
add({
  id: "MOVE-001",
  area: "movement",
  rule: "Tokens move clockwise the number of spaces indicated by the dice. Two tokens may rest on the same space.",
  setup: baseSetup({
    players: [player("A", { position: 5 }), player("B", { position: 10 })],
    ownership: { 10: undefined },
  }),
  actions: [{ type: "roll", dice: [2, 3] }],
});
add({
  id: "MOVE-002",
  area: "movement",
  rule: "Landing on an unowned street offers the printed purchase. Boardwalk costs $400.",
  setup: baseSetup({ players: [player("A", { position: 37 }), player("B")] }),
  actions: [{ type: "roll", dice: [1, 1] }, { type: "buy" }],
});
add({
  id: "RENT-029",
  area: "rent",
  rule: "Short Line rent with four railroads owned is $200.",
  setup: rentSetup([5, 15, 25, 35], {}, [], 33),
  actions: [{ type: "roll", dice: [1, 1] }],
});
add({
  id: "RENT-030",
  area: "rent",
  rule: "Marvin Gardens hotel rent is $1200.",
  setup: rentSetup([26, 27, 29], { 29: 5 }, [], 27),
  actions: [{ type: "roll", dice: [1, 1] }],
});
add({
  id: "RENT-031",
  area: "rent",
  rule: "North Carolina Avenue 2-house rent is $390.",
  setup: rentSetup([31, 32, 34], { 32: 2 }, [], 30),
  actions: [{ type: "roll", dice: [1, 1] }],
});
add({
  id: "RENT-032",
  area: "rent",
  rule: "States Avenue monopoly unimproved rent is $20.",
  setup: rentSetup([11, 13, 14], {}, [], 11),
  actions: [{ type: "roll", dice: [1, 1] }],
});
add({
  id: "JAIL-012",
  area: "jail",
  rule: "Drawing Go to Jail sends the token directly to Jail and ends the turn, including after doubles.",
  setup: baseSetup({ players: [player("A", { position: 2 }), player("B")] }),
  actions: [
    { type: "roll", dice: [2, 3] },
    { type: "drawCard", deck: "chance", cardId: "chance-11" },
  ],
});
add({
  id: "CARD-CH-24",
  area: "cards",
  rule: "Nearest unowned Utility may be bought at the printed $150 price.",
  setup: baseSetup({ players: [player("A", { position: 2 }), player("B")] }),
  actions: [
    { type: "roll", dice: [2, 3] },
    { type: "drawCard", deck: "chance", cardId: "chance-07" },
    { type: "buy" },
  ],
});
add({
  id: "CARD-CC-18",
  area: "cards",
  rule: "Community Chest Advance to GO from space 2 also pays the GO salary.",
  setup: baseSetup({ players: [player("A", { position: 0 }), player("B")] }),
  actions: [
    { type: "roll", dice: [1, 1] },
    { type: "drawCard", deck: "communityChest", cardId: "cc-01" },
  ],
});
add({
  id: "BLD-018",
  area: "building",
  rule: "Hotel cost equals the house cost for the color group. Brown hotel costs $50 plus the four returned houses.",
  setup: baseSetup({
    ownership: { 1: "A", 3: "A" },
    buildings: { 1: 4, 3: 4 },
    bankHouses: 24,
  }),
  actions: [{ type: "buildHotel", space: 3 }],
});
add({
  id: "MTG-011",
  area: "mortgage",
  rule: "Illinois Avenue mortgage value is $120.",
  setup: baseSetup({ ownership: { 24: "A" } }),
  actions: [{ type: "mortgage", space: 24 }],
});
add({
  id: "START-001",
  area: "setup",
  rule: "Each player is given $1,500. The Bank holds 32 houses and 12 hotels.",
  setup: baseSetup(),
  actions: [],
});
add({
  id: "FP-004",
  area: "freeParking",
  rule: "Official Free Parking rule remains off unless the house rule is enabled; taxes still go to the Bank.",
  setup: baseSetup({
    players: [player("A", { position: 36 }), player("B")],
    freeParkingRule: false,
    pot: 0,
  }),
  actions: [{ type: "roll", dice: [1, 1] }, { type: "roll", dice: [1, 2] }, { type: "buy" }],
});

// Clean helper leftovers and write
for (const s of scenarios) {
  for (const a of s.actions) delete a._used;
}

const out = {
  meta: {
    rulesetId: ref.meta.rulesetId,
    count: scenarios.length,
    generatedBy: "generate-scenarios.mjs",
  },
  scenarios,
};

fs.writeFileSync(path.join(dir, "scenarios.json"), JSON.stringify(out, null, 2));
console.log(`Wrote ${scenarios.length} scenarios`);
