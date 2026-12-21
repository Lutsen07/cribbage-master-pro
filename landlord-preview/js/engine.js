/**
 * Landlord rules engine. No DOM. All prices, rents, and card text come from data.js.
 */
import {
  SPACES,
  RULES,
  GROUPS,
  GROUP_MEMBERS,
  RAILROAD_INDEXES,
  UTILITY_INDEXES,
  CHANCE_CARDS,
  CHEST_CARDS,
  PROPERTY_INDEXES,
  cardById,
  SAVE_VERSION,
  SCHEMA_VERSION,
} from "./data.js?v=live3-rent";

export { SAVE_VERSION, SCHEMA_VERSION };

const STREET_GROUPS = ["brown", "lightBlue", "pink", "orange", "red", "yellow", "green", "darkBlue"];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, rng) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function clone(state) {
  return structuredClone(state);
}

function spaceAt(i) {
  return SPACES[i];
}

function isOwnable(i) {
  const t = spaceAt(i).type;
  return t === "street" || t === "railroad" || t === "utility";
}

function living(state) {
  return state.players.filter((p) => !p.bankrupt);
}

function playerById(state, id) {
  return state.players.find((p) => p.id === id);
}

function current(state) {
  return state.players[state.currentIndex];
}

function log(state, text) {
  state.log.push(text);
  if (state.log.length > 80) state.log.shift();
  state.message = text;
}

function interestOn(mortgage) {
  return Math.round(mortgage * RULES.mortgageInterestRate);
}

function unmortgageCost(mortgage) {
  return mortgage + interestOn(mortgage);
}

function sellBack(cost) {
  return Math.floor(cost * RULES.sellBackRate);
}

/** Move cash. potFee: when the house rule is on, a real tax/fee/jail fine feeds the pot instead of the Bank. */
function payBank(state, player, amount, potFee) {
  if (amount <= 0) return;
  player.cash -= amount;
  if (state.settings.freeParkingPot && potFee) state.pot += amount;
  else state.bankCash += amount;
}

function collectBank(state, player, amount) {
  if (amount <= 0) return;
  player.cash += amount;
  state.bankCash -= amount;
}

function transfer(state, from, to, amount) {
  if (amount <= 0) return;
  from.cash -= amount;
  to.cash += amount;
}

export function cashTotal(state) {
  return state.players.reduce((s, p) => s + p.cash, 0) + state.bankCash + state.pot;
}

function ownedIndexes(state, playerId) {
  return PROPERTY_INDEXES.filter((i) => state.props[i].owner === playerId);
}

function groupOwnedBy(state, group, playerId) {
  const members = GROUP_MEMBERS[group] || [];
  return members.length > 0 && members.every((i) => state.props[i].owner === playerId);
}

function groupHasMortgage(state, group) {
  return (GROUP_MEMBERS[group] || []).some((i) => state.props[i].mortgaged);
}

function groupBuildings(state, group) {
  return (GROUP_MEMBERS[group] || []).reduce((s, i) => s + state.props[i].houses, 0);
}

function countKind(state, playerId, indexes) {
  return indexes.filter((i) => state.props[i].owner === playerId).length;
}

function housesAndHotels(state, playerId) {
  let houses = 0;
  let hotels = 0;
  for (const i of PROPERTY_INDEXES) {
    const p = state.props[i];
    if (p.owner !== playerId) continue;
    if (p.houses === RULES.hotelLevel) hotels += 1;
    else houses += p.houses;
  }
  return { houses, hotels };
}

export function netWorthRaise(state, playerId) {
  const player = playerById(state, playerId);
  let total = player.cash;
  for (const i of ownedIndexes(state, playerId)) {
    const sp = spaceAt(i);
    const p = state.props[i];
    if (p.houses === RULES.hotelLevel) {
      if (state.housesLeft >= RULES.housesBeforeHotel) total += sellBack(sp.hotelCost) + RULES.housesBeforeHotel * sellBack(sp.houseCost);
    }
    else total += p.houses * sellBack(sp.houseCost);
    if (!p.mortgaged) total += sp.mortgage;
  }
  return total;
}

function nextAliveIndex(state, from) {
  const n = state.players.length;
  for (let k = 1; k <= n; k++) {
    const idx = (from + k) % n;
    if (!state.players[idx].bankrupt) return idx;
  }
  return from;
}

function checkWinner(state) {
  const alive = living(state);
  if (alive.length === 1 && state.players.length > 1) {
    state.phase = "gameover";
    state.winnerId = alive[0].id;
    state.pending = null;
    state.debt = null;
    log(state, `${alive[0].name} wins. Last player left in the game.`);
    return true;
  }
  return false;
}

function beginTurn(state) {
  const p = current(state);
  state.doublesCount = 0;
  state.extraRoll = false;
  state.dice = null;
  state.utilityDice = null;
  state.rentMultiplier = 1;
  state.pending = null;
  state.turnLogStart = state.log.length;
  if (p.inJail) {
    state.phase = "jail";
    log(state, `${p.name} is in Jail. Pay $${RULES.jailFine}, use a Get Out of Jail Free card, or roll for doubles.`);
  } else {
    state.phase = "roll";
    log(state, `${p.name}'s turn. Roll the dice.`);
  }
}

function endTurnOrExtra(state) {
  if (checkWinner(state)) return;
  const p = current(state);
  if (state.extraRoll && !p.inJail && !p.bankrupt) {
    state.phase = "roll";
    state.pending = null;
    log(state, `${p.name} rolled doubles. Roll again.`);
    return;
  }
  state.currentIndex = nextAliveIndex(state, state.currentIndex);
  beginTurn(state);
}

function sendToJail(state, player) {
  player.position = RULES.jailIndex;
  player.inJail = true;
  player.jailTurns = 0;
  state.extraRoll = false;
  state.doublesCount = 0;
  log(state, `${player.name} goes to Jail. No $200 for passing GO.`);
}

function collectGoIfPassed(state, player, from, to, collect) {
  if (!collect) return;
  if (to === RULES.goIndex || to < from) {
    collectBank(state, player, RULES.goSalary);
    log(state, `${player.name} collected $${RULES.goSalary} for GO.`);
  }
}

function moveForward(state, player, steps) {
  const from = player.position;
  const to = (from + steps) % RULES.boardSize;
  player.position = to;
  if (to < from || (from !== RULES.goIndex && to === RULES.goIndex)) {
    collectBank(state, player, RULES.goSalary);
    log(state, `${player.name} passed GO and collected $${RULES.goSalary}.`);
  } else if (to === RULES.goIndex) {
    collectBank(state, player, RULES.goSalary);
    log(state, `${player.name} landed on GO and collected $${RULES.goSalary}.`);
  }
  return to;
}

function railroadRent(state, ownerId, doubled) {
  const n = countKind(state, ownerId, RAILROAD_INDEXES);
  const base = RULES.railroadRents[Math.max(0, n - 1)] || 0;
  return doubled ? base * RULES.railroadChanceMultiplier : base;
}

function utilityRent(state, ownerId, diceTotal, forceTen) {
  const both = countKind(state, ownerId, UTILITY_INDEXES) === UTILITY_INDEXES.length;
  const mult = forceTen ? RULES.utilityChanceMultiplier : both ? RULES.utilityMultiplierBoth : RULES.utilityMultiplierOne;
  return diceTotal * mult;
}

export function rentFor(state, spaceIndex, diceTotal, opts = {}) {
  const sp = spaceAt(spaceIndex);
  const prop = state.props[spaceIndex];
  if (!prop || prop.owner == null || prop.mortgaged) return 0;
  if (sp.type === "railroad") return railroadRent(state, prop.owner, !!opts.railroadDouble);
  if (sp.type === "utility") return utilityRent(state, prop.owner, diceTotal || 0, !!opts.utilityTen);
  if (sp.type !== "street") return 0;
  if (prop.houses > 0) return sp.rents[prop.houses];
  const monopoly = groupOwnedBy(state, sp.group, prop.owner);
  return monopoly ? sp.rents[0] * 2 : sp.rents[0];
}

function queueDebt(state, debtorId, amount, creditorId, reason, potFee) {
  state.debt = { debtorId, amount, creditorId, reason, potFee: !!potFee, paid: 0 };
  state.phase = "debt";
  const debtor = playerById(state, debtorId);
  log(state, `${debtor.name} owes $${amount}. Raise money by selling buildings or mortgaging, then pay.`);
}

function rentSpaceName(state, debt) {
  if (debt.reason && debt.reason.startsWith("Rent for ")) return debt.reason.slice("Rent for ".length);
  const debtor = playerById(state, debt.debtorId);
  return spaceAt(debtor.position).name;
}

function logRentPaid(state, payer, owner, rent, spaceName) {
  log(state, `${payer.name} paid ${owner.name} $${rent} rent for ${spaceName}.`);
}

function settleDebtIfPossible(state) {
  if (!state.debt) return false;
  const d = state.debt;
  const debtor = playerById(state, d.debtorId);
  if (debtor.cash < d.amount) return false;
  if (d.creditorId === "bank") payBank(state, debtor, d.amount, d.potFee);
  else transfer(state, debtor, playerById(state, d.creditorId), d.amount);
  log(state, `${debtor.name} paid $${d.amount}.`);
  if (d.creditorId !== "bank" && d.creditorId !== "players" && /rent/i.test(d.reason || "")) {
    logRentPaid(state, debtor, playerById(state, d.creditorId), d.amount, rentSpaceName(state, d));
  }
  state.debt = null;
  return true;
}

function afterDebtCleared(state) {
  if (state.pending && state.pending.resume) {
    const resume = state.pending.resume;
    state.pending = null;
    resumeAfter(state, resume);
    return;
  }
  finishLanding(state);
}

function resumeAfter(state, resume) {
  if (resume === "landing") finishLanding(state);
  else if (resume === "card") finishCard(state);
  else if (resume === "turn") endTurnOrExtra(state);
  else if (resume === "auction-next") continueBankAuctions(state);
  else finishLanding(state);
}

function requireCashOrDebt(state, player, amount, creditorId, reason, potFee, resume) {
  if (player.cash >= amount) {
    if (creditorId === "bank") payBank(state, player, amount, potFee);
    else transfer(state, player, playerById(state, creditorId), amount);
    return true;
  }
  state.pending = { resume };
  queueDebt(state, player.id, amount, creditorId, reason, potFee);
  return false;
}

function finishLanding(state) {
  if (checkWinner(state)) return;
  if (state.debt) return;
  const p = current(state);
  if (p.bankrupt) {
    endTurnOrExtra(state);
    return;
  }
  if (state.auction) return;
  if (state.pending && (state.pending.type === "buy" || state.pending.type === "card" || state.pending.type === "utilityRoll")) return;
  if (p.inJail) {
    state.phase = "manage";
    state.extraRoll = false;
    log(state, `${p.name} is in Jail. Turn over.`);
    return;
  }
  if (state.extraRoll) {
    state.phase = "roll";
    log(state, `${p.name} rolled doubles. Roll again, or manage property first.`);
    return;
  }
  state.phase = "manage";
  log(state, `${p.name} may build, mortgage, or trade, then end the turn.`);
}

function offerBuy(state, player, spaceIndex) {
  state.phase = "buy";
  state.pending = { type: "buy", spaceIndex, playerId: player.id };
  const sp = spaceAt(spaceIndex);
  log(state, `${sp.name} is unowned. Buy it for $${sp.price}, or decline and the Bank auctions it.`);
}

function resolveSpace(state, player, spaceIndex, moveDiceTotal) {
  const sp = spaceAt(spaceIndex);
  state.rentMultiplier = 1;
  if (sp.type === "go" || sp.type === "jail" || sp.type === "parking") {
    if (sp.type === "parking" && state.settings.freeParkingPot && state.pot > 0) {
      const won = state.pot;
      state.pot = 0;
      player.cash += won;
      log(state, `${player.name} landed on Free Parking and collected the $${won} pot.`);
    } else if (sp.type === "parking") {
      log(state, `${player.name} landed on Free Parking. Nothing happens.`);
    } else if (sp.type === "jail") {
      log(state, `${player.name} is Just Visiting.`);
    }
    finishLanding(state);
    return;
  }
  if (sp.type === "gotojail") {
    sendToJail(state, player);
    finishLanding(state);
    return;
  }
  if (sp.type === "tax") {
    const potFee = true;
    if (!requireCashOrDebt(state, player, sp.tax, "bank", sp.name, potFee, "landing")) return;
    log(state, `${player.name} paid $${sp.tax} ${sp.name} to the Bank.`);
    finishLanding(state);
    return;
  }
  if (sp.type === "chance" || sp.type === "chest") {
    drawCard(state, player, sp.type);
    return;
  }
  if (isOwnable(spaceIndex)) {
    const prop = state.props[spaceIndex];
    if (prop.owner == null) {
      offerBuy(state, player, spaceIndex);
      return;
    }
    if (prop.owner === player.id) {
      log(state, `${player.name} landed on their own ${sp.name}.`);
      finishLanding(state);
      return;
    }
    if (prop.mortgaged) {
      log(state, `${sp.name} is mortgaged. No rent.`);
      finishLanding(state);
      return;
    }
    if (sp.type === "utility" && !state.forceUtilityTen) {
      state.phase = "utilityRoll";
      state.pending = { type: "utilityRoll", spaceIndex, playerId: player.id, tenTimes: false };
      log(state, `${player.name} landed on ${sp.name}. Throw the dice to determine the rent.`);
      return;
    }
    const diceTotal = state.utilityDice || moveDiceTotal || 0;
    const rent = rentFor(state, spaceIndex, diceTotal, {
      railroadDouble: state.rentMultiplier === RULES.railroadChanceMultiplier && sp.type === "railroad",
      utilityTen: state.forceUtilityTen && sp.type === "utility",
    });
    state.forceUtilityTen = false;
    const owner = playerById(state, prop.owner);
    if (!requireCashOrDebt(state, player, rent, owner.id, `Rent for ${sp.name}`, false, "landing")) return;
    logRentPaid(state, player, owner, rent, sp.name);
    finishLanding(state);
  }
}

function drawCard(state, player, deckName) {
  const deck = deckName === "chance" ? state.chance : state.chest;
  const id = deck.shift();
  const card = cardById(id);
  state.phase = "card";
  state.pending = { type: "card", cardId: id, playerId: player.id, deck: deckName };
  log(state, `${player.name} drew: ${card.text}`);
}

function putCardBottom(state, card) {
  if (card.deck === "chance") state.chance.push(card.id);
  else state.chest.push(card.id);
}

function finishCard(state) {
  state.pending = null;
  finishLanding(state);
}

function applyCard(state, player, card) {
  const fx = card.effect;
  if (fx.type !== "jailFree") putCardBottom(state, card);

  if (fx.type === "collect") {
    collectBank(state, player, fx.amount);
    log(state, `${player.name} collected $${fx.amount}.`);
    finishCard(state);
    return;
  }
  if (fx.type === "pay") {
    if (!requireCashOrDebt(state, player, fx.amount, "bank", card.text, true, "card")) return;
    log(state, `${player.name} paid $${fx.amount} to the Bank.`);
    finishCard(state);
    return;
  }
  if (fx.type === "payEach") {
    const others = living(state).filter((p) => p.id !== player.id);
    const total = fx.amount * others.length;
    if (player.cash < total) {
      state.pending = { resume: "card-payeach", cardId: card.id, amountEach: fx.amount };
      queueDebt(state, player.id, total, "bank", card.text, false);
      // pay-each is owed to players, not the bank; handle specially below if cash covers after raise
      state.debt.creditorId = "players";
      state.debt.payEach = fx.amount;
      return;
    }
    for (const o of others) transfer(state, player, o, fx.amount);
    log(state, `${player.name} paid $${fx.amount} to each other player.`);
    finishCard(state);
    return;
  }
  if (fx.type === "collectEach") {
    state.collectQueue = living(state)
      .filter((p) => p.id !== player.id)
      .map((p) => p.id);
    state.collectEach = { toId: player.id, amount: fx.amount };
    collectNext(state);
    return;
  }
  if (fx.type === "repairs") {
    const { houses, hotels } = housesAndHotels(state, player.id);
    const amount = houses * fx.perHouse + hotels * fx.perHotel;
    log(state, `${player.name} owes $${amount} for repairs (${houses} houses, ${hotels} hotels).`);
    if (amount === 0) {
      finishCard(state);
      return;
    }
    if (!requireCashOrDebt(state, player, amount, "bank", card.text, true, "card")) return;
    finishCard(state);
    return;
  }
  if (fx.type === "jailFree") {
    player.jailCards.push(card.id);
    log(state, `${player.name} keeps a Get Out of Jail Free card (${card.deck === "chance" ? "Chance" : "Community Chest"}).`);
    finishCard(state);
    return;
  }
  if (fx.type === "gotoJail") {
    sendToJail(state, player);
    finishCard(state);
    return;
  }
  if (fx.type === "advance") {
    const from = player.position;
    player.position = fx.to;
    if (fx.collectGo) collectGoIfPassed(state, player, from, fx.to, true);
    if (fx.to === RULES.goIndex) {
      // collectGoIfPassed already paid when landing on GO via to < from or to === 0.
    }
    log(state, `${player.name} advanced to ${spaceAt(fx.to).name}.`);
    state.pending = null;
    resolveSpace(state, player, fx.to, state.dice ? state.dice[0] + state.dice[1] : 0);
    return;
  }
  if (fx.type === "back") {
    const from = player.position;
    player.position = (from - fx.spaces + RULES.boardSize) % RULES.boardSize;
    log(state, `${player.name} moved back ${fx.spaces} spaces to ${spaceAt(player.position).name}.`);
    state.pending = null;
    resolveSpace(state, player, player.position, state.dice ? state.dice[0] + state.dice[1] : 0);
    return;
  }
  if (fx.type === "nearestRailroad") {
    const from = player.position;
    const dest = RAILROAD_INDEXES.find((i) => i > from) ?? RAILROAD_INDEXES[0];
    player.position = dest;
    collectGoIfPassed(state, player, from, dest, true);
    state.rentMultiplier = RULES.railroadChanceMultiplier;
    log(state, `${player.name} advanced to ${spaceAt(dest).name}.`);
    state.pending = null;
    const prop = state.props[dest];
    if (prop.owner != null && prop.owner !== player.id && !prop.mortgaged) {
      const rent = rentFor(state, dest, 0, { railroadDouble: true });
      const owner = playerById(state, prop.owner);
      if (!requireCashOrDebt(state, player, rent, owner.id, "Chance railroad rent", false, "landing")) return;
      logRentPaid(state, player, owner, rent, spaceAt(dest).name);
      finishLanding(state);
      return;
    }
    resolveSpace(state, player, dest, 0);
    return;
  }
  if (fx.type === "nearestUtility") {
    const from = player.position;
    const dest = UTILITY_INDEXES.find((i) => i > from) ?? UTILITY_INDEXES[0];
    player.position = dest;
    collectGoIfPassed(state, player, from, dest, true);
    log(state, `${player.name} advanced to ${spaceAt(dest).name}.`);
    state.pending = null;
    const prop = state.props[dest];
    if (prop.owner != null && prop.owner !== player.id && !prop.mortgaged) {
      state.phase = "utilityRoll";
      state.pending = { type: "utilityRoll", spaceIndex: dest, playerId: player.id, tenTimes: true };
      log(state, `Throw the dice and pay ${playerById(state, prop.owner).name} 10 times the amount thrown.`);
      return;
    }
    resolveSpace(state, player, dest, 0);
    return;
  }
  finishCard(state);
}

function collectNext(state) {
  const q = state.collectQueue || [];
  if (!q.length) {
    state.collectQueue = null;
    state.collectEach = null;
    finishCard(state);
    return;
  }
  const payerId = q[0];
  const payer = playerById(state, payerId);
  const amount = state.collectEach.amount;
  const to = playerById(state, state.collectEach.toId);
  if (payer.cash >= amount) {
    transfer(state, payer, to, amount);
    q.shift();
    collectNext(state);
    return;
  }
  state.pending = { resume: "collect-each" };
  queueDebt(state, payer.id, amount, to.id, "Birthday payment", false);
}

function rollDice(state, forced) {
  if (forced && forced.length === 2) return [forced[0], forced[1]];
  if (state.forcedDice && state.forcedDice.length) return state.forcedDice.shift();
  const rng = mulberry32(state.rngState);
  const d1 = 1 + Math.floor(rng() * 6);
  state.rngState = (state.rngState + 0x9e3779b9) >>> 0;
  const rng2 = mulberry32(state.rngState);
  const d2 = 1 + Math.floor(rng2() * 6);
  state.rngState = (state.rngState + 0x85ebca6b) >>> 0;
  return [d1, d2];
}

function doMoveRoll(state, dice) {
  const p = current(state);
  state.dice = dice;
  const total = dice[0] + dice[1];
  const doubles = dice[0] === dice[1];
  log(state, `${p.name} rolled ${dice[0]} and ${dice[1]}.`);
  if (doubles) {
    state.doublesCount += 1;
    if (state.doublesCount >= RULES.doublesToJail) {
      state.rollNote = "3rd doubles, go to Jail";
      sendToJail(state, p);
      finishLanding(state);
      return;
    }
    state.extraRoll = true;
    state.rollNote = "Doubles! Roll again";
  } else {
    state.doublesCount = 0;
    state.extraRoll = false;
    state.rollNote = "";
  }
  moveForward(state, p, total);
  state.utilityDice = total;
  resolveSpace(state, p, p.position, total);
}

export function createGame(setup) {
  const rngSeed = (setup.seed ?? Date.now()) >>> 0;
  const rng = mulberry32(rngSeed);
  const players = setup.players.map((p, i) => ({
    id: i,
    name: p.name,
    token: p.token,
    color: p.color,
    cash: RULES.startCash,
    position: 0,
    inJail: false,
    jailTurns: 0,
    bankrupt: false,
    jailCards: [],
  }));
  const props = {};
  for (const i of PROPERTY_INDEXES) props[i] = { owner: null, houses: 0, mortgaged: false };
  const state = {
    saveVersion: SAVE_VERSION,
    schemaVersion: SCHEMA_VERSION,
    settings: { freeParkingPot: !!setup.freeParkingPot },
    players,
    currentIndex: 0,
    phase: "roll",
    props,
    housesLeft: RULES.housesInBank,
    hotelsLeft: RULES.hotelsInBank,
    chance: shuffle(CHANCE_CARDS.map((c) => c.id), rng),
    chest: shuffle(CHEST_CARDS.map((c) => c.id), rng),
    bankCash: 0,
    pot: RULES.freeParkingPotSeed,
    dice: null,
    doublesCount: 0,
    extraRoll: false,
    pending: null,
    debt: null,
    auction: null,
    trade: null,
    winnerId: null,
    log: [],
    message: "",
    rngState: rngSeed,
    forcedDice: setup.forcedDice ? setup.forcedDice.map((d) => d.slice()) : [],
    utilityDice: null,
    rentMultiplier: 1,
    forceUtilityTen: false,
    collectQueue: null,
    collectEach: null,
    bankAuctionQueue: null,
    startCashIssued: RULES.startCash * players.length,
  };
  state.bankCash = -state.startCashIssued;
  beginTurn(state);
  return state;
}

function assertPhase(state, phases) {
  if (!phases.includes(state.phase)) throw new Error(`That action is not allowed right now.`);
}

function canManage(state, playerId) {
  const p = playerById(state, playerId);
  if (!p || p.bankrupt) return false;
  if (state.phase === "gameover" || state.phase === "setup") return false;
  if (state.debt) return state.debt.debtorId === playerId;
  if (state.phase === "auction" || state.phase === "card" || state.phase === "utilityRoll") {
    return false;
  }
  if (state.phase === "buy") return playerId === state.players[state.currentIndex].id;
  return true;
}

export function buildCheck(state, playerId, spaceIndex) {
  const sp = spaceAt(spaceIndex);
  const prop = state.props[spaceIndex];
  if (!sp || sp.type !== "street") return "Only streets can have houses.";
  if (!prop || prop.owner !== playerId) return "You do not own that street.";
  if (!groupOwnedBy(state, sp.group, playerId)) return "You need the whole color set to build.";
  if (groupHasMortgage(state, sp.group)) return "Unmortgage every street in this set before building.";
  if (prop.houses >= RULES.hotelLevel) return "That street already has a hotel.";
  const members = GROUP_MEMBERS[sp.group];
  const min = Math.min(...members.map((i) => state.props[i].houses));
  if (prop.houses > min) return "Build evenly. Put a house on the streets with fewer houses first.";
  if (prop.houses === RULES.housesBeforeHotel) {
    return "That street already has 4 houses. Buy a hotel instead.";
  }
  if (state.housesLeft < 1) return "The Bank has no houses left.";
  if (playerById(state, playerId).cash < sp.houseCost) return "Not enough cash for a house.";
  return null;
}

export function sellCheck(state, playerId, spaceIndex) {
  const sp = spaceAt(spaceIndex);
  const prop = state.props[spaceIndex];
  if (!prop || prop.owner !== playerId || sp.type !== "street") return "You cannot sell a building there.";
  if (prop.houses <= 0) return "There is no building to sell.";
  const members = GROUP_MEMBERS[sp.group];
  const max = Math.max(...members.map((i) => state.props[i].houses));
  if (prop.houses < max) return "Sell evenly. Sell from the streets with more buildings first.";
  if (prop.houses === RULES.hotelLevel && state.housesLeft < RULES.housesBeforeHotel) {
    return "The Bank needs 4 houses to break this hotel down.";
  }
  return null;
}

function doBuild(state, playerId, spaceIndex) {
  const err = buildCheck(state, playerId, spaceIndex);
  if (err) throw new Error(err);
  const sp = spaceAt(spaceIndex);
  const prop = state.props[spaceIndex];
  const player = playerById(state, playerId);
  payBank(state, player, sp.houseCost, false);
  state.housesLeft -= 1;
  prop.houses += 1;
  log(state, `${player.name} built a house on ${sp.name}.`);
}

function doBuildHotel(state, playerId, spaceIndex) {
  const sp = spaceAt(spaceIndex);
  const prop = state.props[spaceIndex];
  if (!sp || sp.type !== "street" || !prop || prop.owner !== playerId) throw new Error("You cannot buy a hotel there.");
  if (!groupOwnedBy(state, sp.group, playerId)) throw new Error("You need the whole color set to build.");
  if (groupHasMortgage(state, sp.group)) throw new Error("Unmortgage every street in this set before building.");
  const members = GROUP_MEMBERS[sp.group];
  if (!members.every((i) => state.props[i].houses === RULES.housesBeforeHotel)) {
    throw new Error("Every street in the set needs 4 houses before a hotel.");
  }
  if (prop.houses !== RULES.housesBeforeHotel) throw new Error("That street needs 4 houses before a hotel.");
  if (state.hotelsLeft < 1) throw new Error("The Bank has no hotels left.");
  const player = playerById(state, playerId);
  if (player.cash < sp.hotelCost) throw new Error("Not enough cash for a hotel.");
  payBank(state, player, sp.hotelCost, false);
  state.housesLeft += RULES.housesBeforeHotel;
  state.hotelsLeft -= 1;
  prop.houses = RULES.hotelLevel;
  log(state, `${player.name} built a hotel on ${sp.name}.`);
}

function doSell(state, playerId, spaceIndex) {
  const err = sellCheck(state, playerId, spaceIndex);
  if (err) throw new Error(err);
  const sp = spaceAt(spaceIndex);
  const prop = state.props[spaceIndex];
  const player = playerById(state, playerId);
  if (prop.houses === RULES.hotelLevel) {
    collectBank(state, player, sellBack(sp.hotelCost));
    state.hotelsLeft += 1;
    state.housesLeft -= RULES.housesBeforeHotel;
    prop.houses = RULES.housesBeforeHotel;
    log(state, `${player.name} sold the hotel on ${sp.name} for $${sellBack(sp.hotelCost)}.`);
  } else {
    collectBank(state, player, sellBack(sp.houseCost));
    state.housesLeft += 1;
    prop.houses -= 1;
    log(state, `${player.name} sold a house on ${sp.name} for $${sellBack(sp.houseCost)}.`);
  }
}

function doMortgage(state, playerId, spaceIndex) {
  const sp = spaceAt(spaceIndex);
  const prop = state.props[spaceIndex];
  const player = playerById(state, playerId);
  if (!prop || prop.owner !== playerId) throw new Error("You do not own that property.");
  if (prop.mortgaged) throw new Error("Already mortgaged.");
  if (sp.type === "street" && groupBuildings(state, sp.group) > 0) {
    throw new Error("Sell every building in this color set before mortgaging.");
  }
  prop.mortgaged = true;
  collectBank(state, player, sp.mortgage);
  log(state, `${player.name} mortgaged ${sp.name} for $${sp.mortgage}.`);
}

function doUnmortgage(state, playerId, spaceIndex) {
  const sp = spaceAt(spaceIndex);
  const prop = state.props[spaceIndex];
  const player = playerById(state, playerId);
  if (!prop || prop.owner !== playerId) throw new Error("You do not own that property.");
  if (!prop.mortgaged) throw new Error("That property is not mortgaged.");
  const cost = unmortgageCost(sp.mortgage);
  if (player.cash < cost) throw new Error("Not enough cash to lift the mortgage.");
  payBank(state, player, cost, false);
  prop.mortgaged = false;
  log(state, `${player.name} lifted the mortgage on ${sp.name} for $${cost}.`);
}

function startAuction(state, spaceIndex, reason) {
  const order = [];
  const start = state.currentIndex;
  for (let k = 0; k < state.players.length; k++) {
    const idx = (start + k) % state.players.length;
    if (!state.players[idx].bankrupt) order.push(state.players[idx].id);
  }
  state.phase = "auction";
  state.auction = {
    spaceIndex,
    reason: reason || "declined",
    highBid: 0,
    highBidder: null,
    passed: [],
    order,
    turn: 0,
    minBid: RULES.auctionMinBid,
  };
  log(state, `Auction for ${spaceAt(spaceIndex).name}. Bidding starts at $${RULES.auctionMinBid}.`);
}

function auctionActor(state) {
  const a = state.auction;
  if (!a) return null;
  for (let k = 0; k < a.order.length; k++) {
    const id = a.order[(a.turn + k) % a.order.length];
    if (!a.passed.includes(id) && !playerById(state, id).bankrupt) return id;
  }
  return null;
}

function finishAuction(state) {
  const a = state.auction;
  const sp = spaceAt(a.spaceIndex);
  if (a.highBidder == null) {
    state.props[a.spaceIndex].owner = null;
    log(state, `No bids. ${sp.name} stays with the Bank.`);
  } else {
    const winner = playerById(state, a.highBidder);
    payBank(state, winner, a.highBid, false);
    state.props[a.spaceIndex].owner = winner.id;
    state.props[a.spaceIndex].mortgaged = false;
    log(state, `${winner.name} won ${sp.name} for $${a.highBid}.`);
  }
  state.auction = null;
  if (state.bankAuctionQueue) {
    continueBankAuctions(state);
    return;
  }
  finishLanding(state);
}

function advanceAuctionTurn(state) {
  const a = state.auction;
  const stillIn = a.order.filter((id) => !a.passed.includes(id) && !playerById(state, id).bankrupt);
  if (stillIn.length === 0) {
    finishAuction(state);
    return;
  }
  if (stillIn.length === 1 && a.highBidder === stillIn[0]) {
    finishAuction(state);
    return;
  }
  if (stillIn.length === 1 && a.highBidder == null) {
    // last player may still bid or pass
  }
  a.turn = (a.turn + 1) % a.order.length;
  const actor = auctionActor(state);
  if (actor == null) finishAuction(state);
  else log(state, `${playerById(state, actor).name}, bid or pass.`);
}

function continueBankAuctions(state) {
  const q = state.bankAuctionQueue || [];
  while (q.length && state.props[q[0]].owner != null) q.shift();
  if (!q.length) {
    state.bankAuctionQueue = null;
    if (!checkWinner(state)) {
      state.phase = "manage";
    }
    return;
  }
  const idx = q.shift();
  state.bankAuctionQueue = q;
  startAuction(state, idx, "bankruptcy");
}

function transferProperty(state, spaceIndex, toId, { chargeInterest }) {
  const prop = state.props[spaceIndex];
  const sp = spaceAt(spaceIndex);
  prop.owner = toId;
  prop.houses = 0;
  if (prop.mortgaged && chargeInterest) {
    const recv = playerById(state, toId);
    const fee = interestOn(sp.mortgage);
    state.pendingInterest = state.pendingInterest || [];
    state.pendingInterest.push({ playerId: toId, spaceIndex, fee });
  }
}

function settleInterestQueue(state) {
  const q = state.pendingInterest || [];
  while (q.length) {
    const item = q[0];
    const p = playerById(state, item.playerId);
    if (p.bankrupt) {
      q.shift();
      continue;
    }
    if (p.cash >= item.fee) {
      payBank(state, p, item.fee, false);
      log(state, `${p.name} paid $${item.fee} interest on mortgaged ${spaceAt(item.spaceIndex).name}.`);
      q.shift();
      continue;
    }
    state.pending = { resume: "interest" };
    queueDebt(state, p.id, item.fee, "bank", "Mortgage interest", false);
    return false;
  }
  state.pendingInterest = null;
  return true;
}

export function canRaiseCash(state, playerId) {
  for (const i of ownedIndexes(state, playerId)) {
    if (!sellCheck(state, playerId, i)) return true;
    const sp = spaceAt(i);
    const prop = state.props[i];
    if (!prop.mortgaged && !(sp.type === "street" && groupBuildings(state, sp.group) > 0)) return true;
  }
  return false;
}

function bankrupt(state) {
  const d = state.debt;
  if (!d) throw new Error("No debt to settle.");
  const debtor = playerById(state, d.debtorId);
  if (debtor.cash < d.amount && canRaiseCash(state, debtor.id)) {
    throw new Error("You can still raise the money. Sell buildings or mortgage first.");
  }
  // Sell any remaining buildings at half price into the debtor's cash first.
  for (const i of ownedIndexes(state, debtor.id)) {
    while (state.props[i].houses > 0 && !sellCheck(state, debtor.id, i)) doSell(state, debtor.id, i);
  }
  const creditorId = d.creditorId;
  if (creditorId === "bank" || creditorId === "players") {
    // Cash goes to the Bank under official bankruptcy-to-Bank rules. It is not a fee payment, so it does not feed the pot.
    state.bankCash += debtor.cash;
    debtor.cash = 0;
    const taken = ownedIndexes(state, debtor.id);
    for (const i of taken) {
      state.props[i] = { owner: null, houses: 0, mortgaged: false };
    }
    for (const cardId of debtor.jailCards) putCardBottom(state, cardById(cardId));
    debtor.jailCards = [];
    debtor.bankrupt = true;
    debtor.inJail = false;
    state.doublesCount = 0;
    state.extraRoll = false;
    log(state, `${debtor.name} is bankrupt. The Bank auctions their properties.`);
    state.debt = null;
    state.pending = null;
    state.bankAuctionQueue = taken;
    continueBankAuctions(state);
    return;
  }
  const creditor = playerById(state, creditorId);
  creditor.cash += debtor.cash;
  debtor.cash = 0;
  for (const cardId of debtor.jailCards) creditor.jailCards.push(cardId);
  debtor.jailCards = [];
  const taken = ownedIndexes(state, debtor.id);
  for (const i of taken) transferProperty(state, i, creditor.id, { chargeInterest: true });
  debtor.bankrupt = true;
  debtor.inJail = false;
  log(state, `${debtor.name} is bankrupt. ${creditor.name} receives their cash, properties, and cards.`);
  state.debt = null;
  state.pending = null;
  if (!settleInterestQueue(state)) return;
  if (checkWinner(state)) return;
  finishLanding(state);
}

function payEachAfterRaise(state) {
  const d = state.debt;
  const player = playerById(state, d.debtorId);
  const each = d.payEach;
  const others = living(state).filter((p) => p.id !== player.id);
  const total = each * others.length;
  if (player.cash < total) return false;
  for (const o of others) transfer(state, player, o, each);
  state.debt = null;
  log(state, `${player.name} paid $${each} to each other player.`);
  finishCard(state);
  return true;
}

export function applyAction(prev, action) {
  return apply(prev, action);
}

export function snapshot(state) {
  return JSON.parse(serialize(state));
}

export function apply(prev, action) {
  const state = clone(prev);
  const type = action.type;

  if (type === "roll") {
    assertPhase(state, ["roll"]);
    doMoveRoll(state, rollDice(state, action.dice));
    return state;
  }

  if (type === "jailPay") {
    assertPhase(state, ["jail"]);
    const p = current(state);
    if (!requireCashOrDebt(state, p, RULES.jailFine, "bank", "Jail fine", true, "jail-paid")) return state;
    p.inJail = false;
    p.jailTurns = 0;
    state.phase = "roll";
    log(state, `${p.name} paid $${RULES.jailFine} and is out of Jail. Roll to move.`);
    return state;
  }

  if (type === "jailCard") {
    assertPhase(state, ["jail"]);
    const p = current(state);
    const cardId = action.cardId || p.jailCards[0];
    if (!cardId || !p.jailCards.includes(cardId)) throw new Error("No Get Out of Jail Free card.");
    p.jailCards = p.jailCards.filter((id) => id !== cardId);
    putCardBottom(state, cardById(cardId));
    p.inJail = false;
    p.jailTurns = 0;
    state.phase = "roll";
    log(state, `${p.name} used a Get Out of Jail Free card. Roll to move.`);
    return state;
  }

  if (type === "jailRoll") {
    assertPhase(state, ["jail"]);
    const p = current(state);
    const dice = rollDice(state, action.dice);
    state.dice = dice;
    log(state, `${p.name} rolled ${dice[0]} and ${dice[1]} in Jail.`);
    if (dice[0] === dice[1]) {
      p.inJail = false;
      p.jailTurns = 0;
      state.extraRoll = false;
      state.doublesCount = 0;
      moveForward(state, p, dice[0] + dice[1]);
      state.utilityDice = dice[0] + dice[1];
      state.rollNote = "Doubles! You're out";
    log(state, `Doubles! ${p.name} leaves Jail and moves. No extra roll.`);
      resolveSpace(state, p, p.position, dice[0] + dice[1]);
      return state;
    }
    p.jailTurns += 1;
    if (p.jailTurns >= RULES.maxJailTurns) {
      if (!requireCashOrDebt(state, p, RULES.jailFine, "bank", "Jail fine", true, "jail-forced")) {
        state.pending = { resume: "jail-forced", dice };
        return state;
      }
      p.inJail = false;
      p.jailTurns = 0;
      state.extraRoll = false;
      moveForward(state, p, dice[0] + dice[1]);
      state.utilityDice = dice[0] + dice[1];
      state.rollNote = "No doubles — pay $50 and move";
      log(state, `${p.name} did not roll doubles on the third try, paid $${RULES.jailFine}, and moved.`);
      resolveSpace(state, p, p.position, dice[0] + dice[1]);
      return state;
    }
    state.rollNote = `No doubles — try ${p.jailTurns} of ${RULES.maxJailTurns}`;
    log(state, `No doubles. ${p.name} stays in Jail. Turn ${p.jailTurns} of ${RULES.maxJailTurns}.`);
    state.extraRoll = false;
    state.phase = "manage";
    return state;
  }

  if (type === "utilityRoll") {
    assertPhase(state, ["utilityRoll"]);
    const dice = rollDice(state, action.dice);
    state.dice = dice;
    const total = dice[0] + dice[1];
    const dest = state.pending.spaceIndex;
    const tenTimes = state.pending.tenTimes !== false;
    const p = current(state);
    const owner = playerById(state, state.props[dest].owner);
    const rent = tenTimes
      ? total * RULES.utilityChanceMultiplier
      : rentFor(state, dest, total, {});
    log(state, `Utility dice ${dice[0]} + ${dice[1]}. Pay $${rent}.`);
    state.pending = null;
    state.phase = "manage";
    const utilityReason = tenTimes ? "Chance utility rent" : `Rent for ${spaceAt(dest).name}`;
    if (!requireCashOrDebt(state, p, rent, owner.id, utilityReason, false, "landing")) return state;
    logRentPaid(state, p, owner, rent, spaceAt(dest).name);
    finishLanding(state);
    return state;
  }

  if (type === "buy") {
    assertPhase(state, ["buy"]);
    const p = current(state);
    const idx = state.pending.spaceIndex;
    const sp = spaceAt(idx);
    if (p.cash < sp.price) throw new Error("Not enough cash to buy.");
    payBank(state, p, sp.price, false);
    state.props[idx].owner = p.id;
    state.pending = null;
    log(state, `${p.name} bought ${sp.name} for $${sp.price}.`);
    finishLanding(state);
    return state;
  }

  if (type === "declineBuy") {
    assertPhase(state, ["buy"]);
    const idx = state.pending.spaceIndex;
    state.pending = null;
    startAuction(state, idx, "declined");
    return state;
  }

  if (type === "auctionBid") {
    assertPhase(state, ["auction"]);
    const a = state.auction;
    const actor = auctionActor(state);
    if (action.playerId != null && action.playerId !== actor) throw new Error("Wait for your bid.");
    const bidder = playerById(state, actor);
    const amount = action.amount | 0;
    const min = a.highBid === 0 ? RULES.auctionMinBid : a.highBid + RULES.auctionMinIncrement;
    if (amount < min) throw new Error(`Bid at least $${min}.`);
    if (amount > bidder.cash) throw new Error("You cannot bid more cash than you have.");
    a.highBid = amount;
    a.highBidder = bidder.id;
    a.passed = a.passed.filter((id) => id !== bidder.id);
    log(state, `${bidder.name} bid $${amount}.`);
    advanceAuctionTurn(state);
    return state;
  }

  if (type === "auctionPass") {
    assertPhase(state, ["auction"]);
    const a = state.auction;
    const actor = auctionActor(state);
    if (!a.passed.includes(actor)) a.passed.push(actor);
    log(state, `${playerById(state, actor).name} passed.`);
    const still = a.order.filter((id) => !a.passed.includes(id));
    if (still.length === 0 || (still.length === 1 && a.highBidder === still[0]) || (still.length === 0)) {
      finishAuction(state);
      return state;
    }
    if (still.length === 1 && a.highBidder == null && a.passed.length >= a.order.length - 1) {
      // one player left who has not bid: they may bid or the auction ends if they already had a chance?
      // Keep going so the last player can bid.
    }
    if (a.passed.length >= a.order.length) {
      finishAuction(state);
      return state;
    }
    advanceAuctionTurn(state);
    // If everyone else passed and high bidder is set, finish.
    const left = a.order.filter((id) => !state.auction?.passed.includes(id));
    if (state.auction && left.length === 1 && state.auction.highBidder === left[0]) finishAuction(state);
    else if (state.auction && state.auction.passed.length === state.auction.order.length) finishAuction(state);
    return state;
  }

  if (type === "ackCard") {
    assertPhase(state, ["card"]);
    const card = cardById(state.pending.cardId);
    const p = playerById(state, state.pending.playerId);
    applyCard(state, p, card);
    return state;
  }

  if (type === "build") {
    if (!canManage(state, action.playerId) && !(state.debt && state.debt.debtorId === action.playerId)) {
      throw new Error("You cannot build right now.");
    }
    if (state.debt) throw new Error("Finish raising money before building.");
    doBuild(state, action.playerId, action.spaceIndex);
    return state;
  }

  if (type === "buildHotel") {
    if (!canManage(state, action.playerId) && !(state.debt && state.debt.debtorId === action.playerId)) {
      throw new Error("You cannot build right now.");
    }
    if (state.debt) throw new Error("Finish raising money before building.");
    doBuildHotel(state, action.playerId, action.spaceIndex);
    return state;
  }

  if (type === "sellBuilding") {
    if (state.debt && state.debt.debtorId !== action.playerId) throw new Error("Only the player who owes money can sell right now.");
    if (!state.debt && !canManage(state, action.playerId)) throw new Error("You cannot sell right now.");
    doSell(state, action.playerId, action.spaceIndex);
    return state;
  }

  if (type === "mortgage") {
    if (state.debt && state.debt.debtorId !== action.playerId) throw new Error("Only the player who owes money can mortgage right now.");
    if (!state.debt && !canManage(state, action.playerId)) throw new Error("You cannot mortgage right now.");
    doMortgage(state, action.playerId, action.spaceIndex);
    return state;
  }

  if (type === "unmortgage") {
    if (state.debt) throw new Error("Pay what you owe before lifting a mortgage.");
    if (!canManage(state, action.playerId)) throw new Error("You cannot unmortgage right now.");
    doUnmortgage(state, action.playerId, action.spaceIndex);
    return state;
  }

  if (type === "payDebt") {
    assertPhase(state, ["debt"]);
    if (state.debt.payEach) {
      if (!payEachAfterRaise(state)) throw new Error("Still not enough cash.");
      return state;
    }
    if (!settleDebtIfPossible(state)) throw new Error("Still not enough cash. Sell or mortgage, or declare bankruptcy.");
    if (state.pending && state.pending.resume === "jail-paid") {
      const p = current(state);
      p.inJail = false;
      p.jailTurns = 0;
      state.phase = "roll";
      state.pending = null;
      log(state, `${p.name} paid the jail fine and is out of Jail. Roll to move.`);
      return state;
    }
    if (state.pending && state.pending.resume === "jail-forced") {
      const p = current(state);
      const dice = state.pending.dice;
      p.inJail = false;
      p.jailTurns = 0;
      state.pending = null;
      state.extraRoll = false;
      moveForward(state, p, dice[0] + dice[1]);
      resolveSpace(state, p, p.position, dice[0] + dice[1]);
      return state;
    }
    if (state.pending && state.pending.resume === "collect-each") {
      state.pending = null;
      if (state.collectQueue) state.collectQueue.shift();
      collectNext(state);
      return state;
    }
    if (state.pending && state.pending.resume === "interest") {
      state.pending = null;
      if (state.pendingInterest) state.pendingInterest.shift();
      if (!settleInterestQueue(state)) return state;
      finishLanding(state);
      return state;
    }
    if (state.pending && state.pending.resume === "card") {
      state.pending = null;
      finishCard(state);
      return state;
    }
    state.pending = null;
    finishLanding(state);
    return state;
  }

  if (type === "bankrupt") {
    assertPhase(state, ["debt"]);
    bankrupt(state);
    return state;
  }

  if (type === "endTurn") {
    assertPhase(state, ["manage", "roll"]);
    if (state.phase === "roll" && state.extraRoll) {
      // Player may end without taking the extra roll? Official rules: if you throw doubles you throw again.
      // Require the extra roll.
      throw new Error("You rolled doubles. Roll again.");
    }
    if (state.phase !== "manage") throw new Error("Finish your turn first.");
    state.extraRoll = false;
    endTurnOrExtra(state);
    return state;
  }

  if (type === "proposeTrade") {
    if (state.debt || state.phase === "auction" || state.phase === "buy" || state.phase === "card" || state.phase === "gameover") {
      throw new Error("Finish the current action before trading.");
    }
    const from = playerById(state, action.fromId);
    const to = playerById(state, action.toId);
    if (!from || !to || from.bankrupt || to.bankrupt || from.id === to.id) throw new Error("Pick two players.");
    validateTradeSide(state, from, action.give);
    validateTradeSide(state, to, action.want);
    state.trade = {
      fromId: from.id,
      toId: to.id,
      give: normalizeSide(action.give),
      want: normalizeSide(action.want),
      confirmFrom: false,
      confirmTo: false,
      liftNow: (action.liftNow || []).slice(),
      resumePhase: state.phase,
    };
    state.phase = "trade";
    log(state, `${from.name} offered a trade to ${to.name}. Both players must confirm.`);
    return state;
  }

  if (type === "confirmTrade") {
    assertPhase(state, ["trade"]);
    const t = state.trade;
    if (action.playerId === t.fromId) t.confirmFrom = true;
    else if (action.playerId === t.toId) t.confirmTo = true;
    else throw new Error("Only the two traders confirm.");
    if (t.confirmFrom && t.confirmTo) executeTrade(state);
    else log(state, "Waiting for the other player to confirm the trade.");
    return state;
  }

  if (type === "cancelTrade") {
    assertPhase(state, ["trade"]);
    state.phase = state.trade.resumePhase || "manage";
    state.trade = null;
    log(state, "Trade cancelled.");
    return state;
  }

  throw new Error("Unknown action.");
}

function normalizeSide(side) {
  return {
    cash: Math.max(0, side?.cash | 0),
    properties: (side?.properties || []).slice(),
    cards: (side?.cards || []).slice(),
  };
}

function validateTradeSide(state, player, side) {
  const s = normalizeSide(side);
  if (s.cash > player.cash) throw new Error(`${player.name} does not have that much cash.`);
  for (const i of s.properties) {
    const prop = state.props[i];
    const sp = spaceAt(i);
    if (!prop || prop.owner !== player.id) throw new Error(`${player.name} does not own ${sp.name}.`);
    if (sp.type === "street" && groupBuildings(state, sp.group) > 0) {
      throw new Error(`Sell buildings on the ${GROUPS[sp.group].name} set before trading those streets.`);
    }
  }
  for (const c of s.cards) {
    if (!player.jailCards.includes(c)) throw new Error("That Get Out of Jail Free card is not held.");
  }
}

function executeTrade(state) {
  const t = state.trade;
  const from = playerById(state, t.fromId);
  const to = playerById(state, t.toId);
  validateTradeSide(state, from, t.give);
  validateTradeSide(state, to, t.want);
  from.cash -= t.give.cash;
  to.cash += t.give.cash;
  to.cash -= t.want.cash;
  from.cash += t.want.cash;
  const liftNow = new Set(t.liftNow || []);
  for (const i of t.give.properties) transferProperty(state, i, to.id, { chargeInterest: !liftNow.has(i) });
  for (const i of t.want.properties) transferProperty(state, i, from.id, { chargeInterest: !liftNow.has(i) });
  for (const i of liftNow) {
    const ownerId = state.props[i].owner;
    if (state.props[i].mortgaged) doUnmortgage(state, ownerId, i);
  }
  for (const c of t.give.cards) {
    from.jailCards = from.jailCards.filter((id) => id !== c);
    to.jailCards.push(c);
  }
  for (const c of t.want.cards) {
    to.jailCards = to.jailCards.filter((id) => id !== c);
    from.jailCards.push(c);
  }
  const resume = t.resumePhase || "manage";
  state.trade = null;
  state.phase = resume;
  log(state, `Trade completed between ${from.name} and ${to.name}.`);
  if (!settleInterestQueue(state)) return;
}

export function serialize(state) {
  const copy = clone(state);
  copy.schemaVersion = SCHEMA_VERSION;
  copy.saveVersion = copy.saveVersion ?? SAVE_VERSION;
  return JSON.stringify(copy);
}

function fill(target, key, value) {
  if (target[key] === undefined) target[key] = value;
}

export function migrate(raw) {
  const state = typeof raw === "string" ? JSON.parse(raw) : clone(raw);
  if (!state || typeof state !== "object" || Array.isArray(state)) {
    throw new Error("Save is not readable.");
  }
  if (!Array.isArray(state.players) || state.players.length < 2) {
    throw new Error("Save is missing players.");
  }
  fill(state, "saveVersion", SAVE_VERSION);
  fill(state, "schemaVersion", 1);
  if (!state.settings || typeof state.settings !== "object") state.settings = {};
  fill(state.settings, "freeParkingPot", false);
  state.players.forEach((player, i) => {
    if (!player || typeof player !== "object") throw new Error("Save has a damaged player.");
    fill(player, "id", i);
    fill(player, "name", `Player ${i + 1}`);
    fill(player, "token", "scottie");
    fill(player, "color", "#c0392b");
    fill(player, "cash", RULES.startCash);
    fill(player, "position", 0);
    fill(player, "inJail", false);
    fill(player, "jailTurns", 0);
    fill(player, "bankrupt", false);
    fill(player, "jailCards", []);
  });
  fill(state, "currentIndex", 0);
  fill(state, "phase", "roll");
  if (!state.props || typeof state.props !== "object") state.props = {};
  for (const i of PROPERTY_INDEXES) {
    if (!state.props[i] || typeof state.props[i] !== "object") {
      state.props[i] = { owner: null, houses: 0, mortgaged: false };
    } else {
      fill(state.props[i], "owner", null);
      fill(state.props[i], "houses", 0);
      fill(state.props[i], "mortgaged", false);
    }
  }
  fill(state, "housesLeft", RULES.housesInBank);
  fill(state, "hotelsLeft", RULES.hotelsInBank);
  fill(state, "chance", CHANCE_CARDS.map((c) => c.id));
  fill(state, "chest", CHEST_CARDS.map((c) => c.id));
  fill(state, "bankCash", 0);
  fill(state, "pot", 0);
  fill(state, "dice", null);
  fill(state, "doublesCount", 0);
  fill(state, "extraRoll", false);
  fill(state, "pending", null);
  fill(state, "debt", null);
  fill(state, "auction", null);
  fill(state, "trade", null);
  fill(state, "winnerId", null);
  fill(state, "log", []);
  fill(state, "message", "");
  fill(state, "rngState", 1);
  fill(state, "forcedDice", []);
  fill(state, "utilityDice", null);
  fill(state, "rentMultiplier", 1);
  fill(state, "forceUtilityTen", false);
  fill(state, "collectQueue", null);
  fill(state, "collectEach", null);
  fill(state, "bankAuctionQueue", null);
  fill(state, "startCashIssued", RULES.startCash * state.players.length);
  fill(state, "turnLogStart", 0);
  fill(state, "rollNote", "");
  state.schemaVersion = SCHEMA_VERSION;
  return state;
}

export function deserialize(raw) {
  return migrate(raw);
}

export function publicView(state) {
  return state;
}

export function auctionActorId(state) {
  return auctionActor(state);
}

export { interestOn, unmortgageCost, sellBack, STREET_GROUPS };
