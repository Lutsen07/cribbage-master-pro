/**
 * Adapter from the audit scenario API to the Landlord engine.
 * Player ids in scenarios are strings ("A"); the engine uses numeric ids.
 */
import { PROPERTY_INDEXES, cardById } from "../../js/data.js";
import { createGame as engineCreate, apply } from "../../js/engine.js";

const COLORS = ["#c0392b", "#1f6feb", "#1e8449", "#8e44ad"];

function idMap(players) {
  const toNum = new Map();
  const toLabel = new Map();
  players.forEach((p, i) => {
    toNum.set(p.id, i);
    toLabel.set(i, p.id);
  });
  return { toNum, toLabel };
}

export function createGame(setup) {
  const players = setup.players.map((p, i) => ({
    name: p.id,
    token: "scottie",
    color: COLORS[i % COLORS.length],
  }));
  const state = engineCreate({
    players,
    seed: 1,
    freeParkingPot: !!setup.freeParkingRule,
  });
  const { toNum } = idMap(setup.players);
  state.players.forEach((p, i) => {
    const src = setup.players[i];
    p.cash = src.cash;
    p.position = src.position;
    p.inJail = !!src.inJail;
    p.jailTurns = src.jailTurns || 0;
    p.bankrupt = !!src.bankrupt;
    p.jailCards = (src.heldCards || []).slice();
  });
  for (const i of PROPERTY_INDEXES) {
    state.props[i] = { owner: null, houses: 0, mortgaged: false };
  }
  for (const [space, owner] of Object.entries(setup.ownership || {})) {
    state.props[space].owner = toNum.get(owner);
  }
  for (const [space, houses] of Object.entries(setup.buildings || {})) {
    state.props[space].houses = houses;
  }
  for (const space of setup.mortgages || []) {
    state.props[space].mortgaged = true;
  }
  state.housesLeft = setup.bankHouses ?? 32;
  state.hotelsLeft = setup.bankHotels ?? 12;
  state.pot = setup.pot || 0;
  state.doublesCount = setup.doublesCount || 0;
  state.currentIndex = toNum.get(setup.currentPlayer) ?? 0;
  state.winnerId = setup.winner == null ? null : toNum.get(setup.winner);
  const current = state.players[state.currentIndex];
  if (setup.pendingBuy != null) {
    state.phase = "buy";
    state.pending = { type: "buy", spaceIndex: setup.pendingBuy, playerId: current.id };
  } else if (setup.pendingAuction != null) {
    state.phase = "auction";
    state.auction = {
      spaceIndex: setup.pendingAuction,
      reason: "declined",
      highBid: 0,
      highBidder: null,
      passed: [],
      order: state.players.filter((p) => !p.bankrupt).map((p) => p.id),
      turn: 0,
      minBid: 10,
    };
  } else if (current.inJail) {
    state.phase = "jail";
  } else {
    state.phase = "roll";
  }
  state.auditIds = { toNum: Object.fromEntries(toNum), toLabel: Object.fromEntries([...toLabel(setup.players)]) };
  return state;
}

function toLabel(players) {
  return players.map((p, i) => [i, p.id]);
}

function labelOf(state, num) {
  if (num == null) return null;
  return state.players[num]?.name ?? null;
}

function numOf(state, label) {
  const p = state.players.find((x) => x.name === label);
  if (!p) throw new Error("Unknown player " + label);
  return p.id;
}

function forceCard(state, cardId) {
  const card = cardById(cardId);
  if (!card) throw new Error("Unknown card " + cardId);
  const deck = card.deck === "chance" ? state.chance : state.chest;
  const at = deck.indexOf(cardId);
  if (at >= 0) deck.splice(at, 1);
  // The landing already drew some card. Put that one back and use the requested card.
  if (state.pending?.type === "card" && state.pending.cardId !== cardId) {
    const drawn = state.pending.cardId;
    if (!deck.includes(drawn)) deck.unshift(drawn);
  }
  state.pending = { type: "card", cardId, playerId: state.players[state.currentIndex].id, deck: card.deck };
  state.phase = "card";
}

function awardAuction(state, playerLabel, amount, space) {
  if (!state.auction) throw new Error("No auction is pending.");
  if (space != null && state.auction.spaceIndex !== space) {
    // Bank bankruptcy auctions one property at a time. Skip ahead only if the named space is next.
    if (state.auction.spaceIndex !== space) throw new Error("Auction is for a different space.");
  }
  const winner = numOf(state, playerLabel);
  const idx = state.auction.spaceIndex;
  state.players[winner].cash -= amount;
  state.bankCash += amount;
  state.props[idx].owner = winner;
  state.props[idx].mortgaged = false;
  state.auction = null;
  if (state.bankAuctionQueue) {
    const q = state.bankAuctionQueue;
    if (!q.length) {
      state.bankAuctionQueue = null;
      state.phase = "manage";
    } else {
      const next = q.shift();
      state.bankAuctionQueue = q;
      state.phase = "auction";
      state.auction = {
        spaceIndex: next,
        reason: "bankruptcy",
        highBid: 0,
        highBidder: null,
        passed: [],
        order: state.players.filter((p) => !p.bankrupt).map((p) => p.id),
        turn: 0,
        minBid: 1,
      };
    }
  } else {
    state.phase = state.extraRoll ? "roll" : "manage";
  }
  const alive = state.players.filter((p) => !p.bankrupt);
  if (alive.length === 1 && state.players.length > 1) {
    state.phase = "gameover";
    state.winnerId = alive[0].id;
  }
  return state;
}

function runTrade(state, action) {
  const a = numOf(state, action.playerA);
  const b = numOf(state, action.playerB);
  let cashA = 0;
  let cashB = 0;
  if (action.cash) {
    if (action.cashFrom === action.playerA) cashA = action.cash;
    else if (action.cashFrom === action.playerB) cashB = action.cash;
    else if (action.cashTo === action.playerA) cashB = action.cash;
    else cashA = action.cash;
  }
  const phase = state.phase;
  if (phase !== "manage" && phase !== "roll" && phase !== "jail") state.phase = "manage";
  let next = apply(state, {
    type: "proposeTrade",
    fromId: a,
    toId: b,
    give: { cash: cashA, properties: action.propertiesFromA || [], cards: action.cardsFromA || [] },
    want: { cash: cashB, properties: action.propertiesFromB || [], cards: action.cardsFromB || [] },
    liftNow: action.liftNow || [],
  });
  next = apply(next, { type: "confirmTrade", playerId: a });
  next = apply(next, { type: "confirmTrade", playerId: b });
  next.auditIds = state.auditIds;
  return next;
}

function engineAction(state, action) {
  const current = state.players[state.currentIndex];
  switch (action.type) {
    case "roll":
      if (current.inJail || state.phase === "jail") return apply(state, { type: "jailRoll", dice: action.dice });
      if (state.phase === "manage") state.phase = "roll";
      return apply(state, { type: "roll", dice: action.dice });
    case "buy":
      return apply(state, { type: "buy" });
    case "declineBuy":
      return apply(state, { type: "declineBuy" });
    case "utilityRoll":
      return apply(state, { type: "utilityRoll", dice: action.dice });
    case "payJailFine":
      return apply(state, { type: "jailPay" });
    case "useJailCard":
      return apply(state, { type: "jailCard", cardId: action.cardId });
    case "drawCard": {
      forceCard(state, action.cardId);
      return apply(state, { type: "ackCard" });
    }
    case "build":
    case "buildHotel": {
      const pid = action.player ? numOf(state, action.player) : current.id;
      if (!["manage", "roll", "jail"].includes(state.phase)) state.phase = "manage";
      return apply(state, { type: action.type === "buildHotel" ? "buildHotel" : "build", playerId: pid, spaceIndex: action.space });
    }
    case "sellHouse":
    case "sellHotel": {
      const pid = action.player ? numOf(state, action.player) : current.id;
      if (!state.debt) state.phase = "manage";
      return apply(state, { type: "sellBuilding", playerId: pid, spaceIndex: action.space });
    }
    case "mortgage": {
      const pid = action.player ? numOf(state, action.player) : current.id;
      if (!state.debt) state.phase = "manage";
      return apply(state, { type: "mortgage", playerId: pid, spaceIndex: action.space });
    }
    case "unmortgage": {
      const pid = action.player ? numOf(state, action.player) : current.id;
      state.phase = "manage";
      return apply(state, { type: "unmortgage", playerId: pid, spaceIndex: action.space });
    }
    case "trade":
      return runTrade(state, action);
    case "auctionWin":
      return awardAuction(structuredClone(state), action.player, action.amount, action.space);
    case "auctionNoBids": {
      const next = structuredClone(state);
      const idx = next.auction.spaceIndex;
      next.props[idx].owner = null;
      next.auction = null;
      next.phase = next.extraRoll ? "roll" : "manage";
      return next;
    }
    case "declareBankruptcy":
      return apply(state, { type: "bankrupt" });
    case "endTurn":
      return apply(state, { type: "endTurn" });
    default:
      throw new Error("Unsupported action " + action.type);
  }
}

export function applyAction(state, action) {
  if (action.type === "rejectIllegal") {
    const before = JSON.stringify(snapshot(state));
    try {
      const next = engineAction(structuredClone(state), action.attempt);
      if (JSON.stringify(snapshot(next)) !== before) {
        throw new Error("Illegal action was accepted");
      }
      return state;
    } catch (err) {
      if (String(err.message).includes("Illegal action was accepted")) throw err;
      return state;
    }
  }
  const next = engineAction(state, action);
  next.auditIds = state.auditIds;
  return next;
}

export function snapshot(state) {
  const ownership = {};
  const buildings = {};
  const mortgages = [];
  for (const i of PROPERTY_INDEXES) {
    const prop = state.props[i];
    if (prop.owner != null) ownership[i] = labelOf(state, prop.owner);
    if (prop.houses) buildings[i] = prop.houses;
    if (prop.mortgaged) mortgages.push(Number(i));
  }
  mortgages.sort((a, b) => a - b);
  return {
    players: state.players.map((p) => ({
      id: p.name,
      cash: p.cash,
      position: p.position,
      inJail: !!p.inJail,
      jailTurns: p.jailTurns || 0,
      heldCards: (p.jailCards || []).slice(),
      bankrupt: !!p.bankrupt,
    })),
    ownership,
    buildings,
    mortgages,
    bankHouses: state.housesLeft,
    bankHotels: state.hotelsLeft,
    pot: state.pot,
    freeParkingRule: !!state.settings.freeParkingPot,
    winner: state.winnerId == null ? null : labelOf(state, state.winnerId),
    currentPlayer: state.players[state.currentIndex].name,
    doublesCount: state.doublesCount || 0,
    pendingBuy: state.phase === "buy" ? state.pending?.spaceIndex ?? null : null,
    pendingAuction: state.phase === "auction" ? state.auction?.spaceIndex ?? null : null,
  };
}
