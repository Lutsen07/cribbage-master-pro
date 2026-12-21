import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createGame, apply, cashTotal, auctionActorId, canRaiseCash } from "../js/engine.js";
import { SPACES, PROPERTY_INDEXES, GROUP_MEMBERS, GROUPS } from "../js/data.js";

const STREET_GROUPS = ["brown", "lightBlue", "pink", "orange", "red", "yellow", "green", "darkBlue"];

function ownedBy(state, playerId) {
  return PROPERTY_INDEXES.filter((i) => state.props[i].owner === playerId);
}

function groupBuildings(state, group) {
  return GROUP_MEMBERS[group].reduce((sum, i) => sum + state.props[i].houses, 0);
}

/** Complete a color set by trading. The earlier harness never traded, so sets never formed and nobody went bankrupt. */
function tryCompleteSet(state) {
  if (state.phase !== "manage" && state.phase !== "roll" && state.phase !== "jail") return state;
  const me = state.players[state.currentIndex];
  if (me.bankrupt) return state;
  for (const group of STREET_GROUPS) {
    const members = GROUP_MEMBERS[group];
    const mine = members.filter((i) => state.props[i].owner === me.id);
    if (!mine.length || mine.length === members.length) continue;
    if (groupBuildings(state, group) > 0) continue;
    const missing = members.filter((i) => state.props[i].owner !== me.id);
    const owners = new Set(missing.map((i) => state.props[i].owner));
    if (owners.size !== 1 || owners.has(null)) continue;
    const otherId = missing.map((i) => state.props[i].owner)[0];
    const other = state.players.find((p) => p.id === otherId);
    if (!other || other.bankrupt) continue;
    const price = missing.reduce((sum, i) => sum + SPACES[i].price, 0) + 50;
    if (me.cash < price + 100) continue;
    try {
      let next = apply(state, {
        type: "proposeTrade",
        fromId: me.id,
        toId: otherId,
        give: { cash: price, properties: [], cards: [] },
        want: { cash: 0, properties: missing, cards: [] },
      });
      next = apply(next, { type: "confirmTrade", playerId: me.id });
      next = apply(next, { type: "confirmTrade", playerId: otherId });
      return next;
    } catch {
      /* trade not legal right now */
    }
  }
  return state;
}

function tryBuild(state) {
  const me = state.players[state.currentIndex];
  if (!me || me.bankrupt) return state;
  let guard = 0;
  let built = true;
  while (built && guard++ < 24) {
    built = false;
    for (const i of PROPERTY_INDEXES) {
      if (SPACES[i].type !== "street") continue;
      try {
        const action = state.props[i].houses === 4 ? "buildHotel" : "build";
        state = apply(state, { type: action, playerId: me.id, spaceIndex: i });
        built = true;
      } catch {
        /* not a legal build */
      }
    }
  }
  return state;
}

function raiseOrPay(state) {
  const d = state.debt;
  const p = state.players.find((x) => x.id === d.debtorId);
  if (p.cash >= d.amount) return apply(state, { type: "payDebt" });
  for (const i of PROPERTY_INDEXES) {
    try {
      return apply(state, { type: "sellBuilding", playerId: p.id, spaceIndex: i });
    } catch {
      /* keep looking */
    }
  }
  for (const i of PROPERTY_INDEXES) {
    try {
      return apply(state, { type: "mortgage", playerId: p.id, spaceIndex: i });
    } catch {
      /* keep looking */
    }
  }
  if (canRaiseCash(state, p.id)) throw new Error("Bot could not find a legal raise for " + p.name);
  return apply(state, { type: "bankrupt" });
}

function botAct(state) {
  const phase = state.phase;
  if (phase === "gameover") return state;
  if (phase === "debt") return raiseOrPay(state);
  if (phase === "buy") {
    const me = state.players[state.currentIndex];
    const price = SPACES[state.pending.spaceIndex].price;
    if (me.cash >= price) return apply(state, { type: "buy" });
    return apply(state, { type: "declineBuy" });
  }
  if (phase === "auction") {
    const actorId = auctionActorId(state);
    const actor = state.players.find((p) => p.id === actorId);
    const auction = state.auction;
    const min = auction.highBid === 0 ? 10 : auction.highBid + 1;
    const worth = SPACES[auction.spaceIndex].price;
    if (actor && actor.cash >= min && min <= worth) return apply(state, { type: "auctionBid", amount: min });
    return apply(state, { type: "auctionPass" });
  }
  if (phase === "card") return apply(state, { type: "ackCard" });
  if (phase === "utilityRoll") return apply(state, { type: "utilityRoll" });
  if (phase === "trade") return apply(state, { type: "cancelTrade" });
  if (phase === "jail") {
    const p = state.players[state.currentIndex];
    if (p.jailCards.length) return apply(state, { type: "jailCard", cardId: p.jailCards[0] });
    if (p.cash > 250) return apply(state, { type: "jailPay" });
    return apply(state, { type: "jailRoll" });
  }
  if (phase === "roll" || phase === "manage") {
    const traded = tryCompleteSet(state);
    if (traded !== state) return traded;
    const built = tryBuild(state);
    if (built !== state) return built;
    if (state.phase === "roll") return apply(state, { type: "roll" });
    return apply(state, { type: "endTurn" });
  }
  throw new Error("Unhandled phase " + phase);
}

/** Harness-only tie-break. Official play has no turn limit. */
function netWorth(state, player) {
  let worth = player.cash;
  for (const i of PROPERTY_INDEXES) {
    if (state.props[i].owner !== player.id) continue;
    worth += SPACES[i].price;
    const houses = state.props[i].houses;
    if (houses === 5) worth += SPACES[i].houseCost * 5;
    else worth += houses * (SPACES[i].houseCost || 0);
  }
  return worth;
}

function play(seed, pot) {
  let state = createGame({
    seed,
    freeParkingPot: pot,
    players: [
      { name: "A", token: "scottie", color: "#c0392b" },
      { name: "B", token: "tophat", color: "#1f6feb" },
      { name: "C", token: "cat", color: "#1e8449" },
      { name: "D", token: "boot", color: "#8e44ad" },
    ],
  });
  const start = cashTotal(state);
  const maxSteps = 20000;
  for (let step = 0; step < maxSteps; step++) {
    if (state.phase === "gameover") {
      assert.equal(cashTotal(state), start);
      assert.ok(state.winnerId != null);
      return { winner: state.winnerId, steps: step };
    }
    const beforePhase = state.phase;
    state = botAct(state);
    assert.equal(cashTotal(state), start, `money not conserved at step ${step} from ${beforePhase}`);
  }
  const alive = state.players.filter((p) => !p.bankrupt);
  alive.sort((a, b) => netWorth(state, b) - netWorth(state, a) || a.id - b.id);
  return { winner: alive[0].id, steps: maxSteps, tieBreak: true, cash: state.players.map((p) => p.cash) };
}

describe("seeded simulation", () => {
  it("plays thousands of random games to a winner with conserved money", () => {
    const games = 1000;
    let finished = 0;
    let tieBreaks = 0;
    const stalls = [];
    for (let i = 1; i <= games; i++) {
      const result = play(i * 97, i % 2 === 0);
      if (result.winner != null) finished += 1;
      else stalls.push({ seed: i * 97, ...result });
      if (result.tieBreak) tieBreaks += 1;
    }
    assert.equal(stalls.length, 0, stalls.length ? JSON.stringify(stalls.slice(0, 3)) : "");
    assert.equal(finished, games);
    console.log(`simulation tie-breaks: ${tieBreaks} of ${games}`);
  });
});
