/** Real-play animation showcase. Loaded only when the URL has ?showcase=1. */

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function caption(text) {
  let el = document.getElementById("showcase-caption");
  if (!el) {
    el = document.createElement("div");
    el.id = "showcase-caption";
    el.className = "showcase-caption";
    document.body.appendChild(el);
  }
  el.textContent = text;
}

function overlayOpen() {
  const overlay = document.getElementById("overlay");
  return !!(overlay && !overlay.hidden);
}

function shortOpen() {
  const short = document.getElementById("short-layer");
  return !!(short && !short.hidden);
}

async function waitMotion() {
  const start = Date.now();
  while (Date.now() - start < 9000) {
    if (!window.__landlord.isMoving() && !document.querySelector(".fx-flip, .fx-deed, .fx-coin, .fx-note, .fx-go, .fx-house, .fx-hotel, .fx-auction, .fx-bars, .fx-stamp, .fx-spark, .fx-spark-ring, .fx-puff, .fx-hop")) break;
    await wait(40);
  }
  await wait(80);
}

async function waitShort(hold = 2200) {
  const start = Date.now();
  while (!shortOpen() && Date.now() - start < 4800) await wait(40);
  if (!shortOpen()) return;
  await wait(hold);
  if (shortOpen()) document.getElementById("skip-short")?.click();
  const end = Date.now();
  while (shortOpen() && Date.now() - end < 2800) await wait(40);
  if (shortOpen()) document.getElementById("short-layer")?.click();
  const end2 = Date.now();
  while (shortOpen() && Date.now() - end2 < 1200) await wait(40);
  await wait(220);
}

async function ackCard() {
  await waitMotion();
  if (window.__landlord.getState()?.phase === "card") {
    await wait(200);
    document.querySelector("[data-act=ackCard]")?.click();
    await waitMotion();
  }
}

async function settleBuy(buy) {
  await waitMotion();
  const phase = window.__landlord.getState()?.phase;
  if (phase === "buy") {
    document.querySelector(buy ? "[data-buy-deed] [data-act=buy]" : "#overlay [data-act=declineBuy], [data-act=declineBuy]")?.click();
    await waitMotion();
  }
  if (window.__landlord.getState()?.phase === "auction") {
    document.querySelector("[data-act=bid]")?.click();
    await wait(700);
    while (window.__landlord.getState()?.phase === "auction") {
      document.querySelector("[data-act=auctionPass]")?.click();
      await wait(160);
    }
  }
  await ackCard();
}

async function endTurnIfNeeded() {
  await waitMotion();
  if (shortOpen()) await waitShort(900);
  if (window.__landlord.getState()?.phase === "manage") {
    document.querySelector("[data-act=endTurn]")?.click();
    await waitMotion();
  }
}

async function finishBeat(hold = 1400, expectShort = true) {
  await waitMotion();
  await wait(280);
  await ackCard();
  if (window.__landlord.getState()?.phase === "buy") await settleBuy(false);
  if (expectShort || shortOpen()) await waitShort(hold);
}

async function roll(pair) {
  window.__landlord.forceDice(pair);
  document.querySelector("[data-act=roll], #dice-roll")?.click();
  await waitMotion();
}

function stageApproach(target, steps) {
  const api = window.__landlord;
  const state = api.getState();
  const player = state.players[state.currentIndex];
  player.position = (target - steps + 40) % 40;
  player.inJail = false;
  state.phase = "roll";
  state.pending = null;
  state.extraRoll = false;
  api.redraw();
}

async function landOn(target, a, b) {
  stageApproach(target, a + b);
  await wait(280);
  await roll([a, b]);
}

export async function runShowcase() {
  document.body.classList.add("showcase");
  if (window.__landlord.getState()) {
    document.getElementById("new-game")?.click();
    await wait(200);
    document.getElementById("confirm-new")?.click();
    await wait(200);
  }
  if (!window.__landlord.getState()) document.getElementById("start")?.click();
  await wait(500);
  if (!window.__landlord.getState()) document.getElementById("start")?.click();
  await wait(400);

  caption("Dice tumble and token hops");
  await roll([1, 2]);
  await wait(400);
  caption("Buy: deed card flies to the buyer");
  await wait(400);
  document.querySelector("[data-buy-deed] [data-act=buy]")?.click();
  await waitMotion();
  await wait(420);
  await waitShort(2000);

  caption("Rent: coins stream to the owner");
  await endTurnIfNeeded();
  await roll([1, 2]);
  await wait(1200);
  await endTurnIfNeeded();

  caption("Passing GO");
  await landOn(0, 1, 3);
  await wait(1200);
  await finishBeat(1600);
  await endTurnIfNeeded();

  caption("Tax");
  await landOn(4, 1, 2);
  await wait(1200);
  await finishBeat(1400);
  await endTurnIfNeeded();

  caption("Chance card flip");
  await landOn(7, 2, 3);
  await wait(1400);
  await finishBeat(800, false);
  if (window.__landlord.getState()?.players.some((p) => p.inJail) || shortOpen()) await waitShort(3200);
  await endTurnIfNeeded();

  caption("Community Chest card flip");
  await landOn(17, 2, 3);
  await wait(1400);
  await finishBeat(800, false);
  await endTurnIfNeeded();

  caption("Go to Jail");
  await landOn(30, 3, 4);
  await wait(1200);
  await finishBeat(3800);

  caption("Leaving Jail");
  if (shortOpen()) await waitShort(400);
  const jailed = window.__landlord.getState();
  const jailedIndex = jailed.players.findIndex((p) => p.inJail);
  const seat = jailedIndex >= 0 ? jailedIndex : jailed.currentIndex;
  jailed.currentIndex = seat;
  jailed.players[seat].inJail = true;
  jailed.players[seat].position = 10;
  jailed.players[seat].jailTurns = Math.max(1, jailed.players[seat].jailTurns || 0);
  jailed.phase = "jail";
  jailed.pending = null;
  window.__landlord.redraw();
  await wait(240);
  const payWait = Date.now();
  while (!document.querySelector("[data-act=jailPay]") && Date.now() - payWait < 3000) await wait(40);
  document.querySelector("[data-act=jailPay]")?.click();
  await wait(800);
  await waitMotion();
  if (window.__landlord.getState().phase === "roll") {
    caption("Roll after leaving jail");
    await roll([1, 2]);
  }
  if (window.__landlord.getState().phase === "auction") caption("Auction");
  else if (window.__landlord.getState().phase === "buy") caption("Landing after jail");
  await settleBuy(false);
  await waitMotion();
  if (shortOpen()) await waitShort(1200);
  await endTurnIfNeeded();

  caption("House drop");
  const api = window.__landlord;
  const state = api.getState();
  const pid = state.players[state.currentIndex].id;
  state.props[1].owner = pid;
  state.props[3].owner = pid;
  state.props[1].houses = 0;
  state.props[3].houses = 0;
  state.props[1].mortgaged = false;
  state.props[3].mortgaged = false;
  state.players[state.currentIndex].cash = Math.max(state.players[state.currentIndex].cash, 800);
  state.phase = "manage";
  api.redraw();
  api.dispatch({ type: "build", playerId: pid, spaceIndex: 1 });
  await waitMotion();
  await wait(420);
  await waitShort(1600);

  caption("Hotel drop");
  const s2 = api.getState();
  s2.props[1].houses = 4;
  s2.props[3].houses = 4;
  api.redraw();
  api.dispatch({ type: "buildHotel", playerId: s2.players[s2.currentIndex].id, spaceIndex: 1 });
  await waitMotion();
  await wait(420);
  await waitShort(1600);

  caption("Mortgage");
  const mort = api.getState();
  mort.props[11].owner = mort.players[mort.currentIndex].id;
  mort.props[11].mortgaged = false;
  mort.props[11].houses = 0;
  mort.phase = "manage";
  api.redraw();
  api.dispatch({ type: "mortgage", playerId: mort.players[mort.currentIndex].id, spaceIndex: 11 });
  await waitMotion();
  await wait(360);
  await waitShort(1500);

  caption("Auction");
  const s3 = api.getState();
  s3.phase = "buy";
  s3.pending = { type: "buy", spaceIndex: 6 };
  s3.players[s3.currentIndex].position = 6;
  api.redraw();
  await wait(300);
  document.querySelector("#overlay [data-act=declineBuy]")?.click();
  await wait(800);
  document.querySelector("[data-act=bid]")?.click();
  await wait(900);
  await waitShort(1400);
  while (api.getState().phase === "auction") {
    document.querySelector("[data-act=auctionPass]")?.click();
    await wait(180);
  }

  caption("Trade");
  const s4 = api.getState();
  s4.props[1].owner = 0;
  s4.props[3].owner = 1;
  s4.props[1].houses = 0;
  s4.props[1].mortgaged = false;
  s4.props[3].mortgaged = false;
  s4.props[3].houses = 0;
  s4.phase = "manage";
  api.redraw();
  api.dispatch({
    type: "proposeTrade",
    fromId: 0,
    toId: 1,
    give: { cash: 0, properties: [1], cards: [] },
    want: { cash: 0, properties: [3], cards: [] },
  });
  await wait(300);
  for (let i = 0; i < 3; i++) {
    const btn = document.querySelector("[data-act=confirmTrade]");
    if (!btn) break;
    btn.click();
    await wait(280);
  }
  await waitMotion();
  await waitShort(1600);
  while (shortOpen()) {
    document.getElementById("skip-short")?.click();
    await wait(80);
  }

  caption("Bankruptcy");
  const s5 = api.getState();
  const debtor = s5.players[s5.currentIndex];
  debtor.cash = 0;
  for (const prop of Object.values(s5.props)) {
    prop.houses = 0;
    if (prop.owner === debtor.id) prop.mortgaged = true;
  }
  s5.phase = "debt";
  s5.debt = { debtorId: debtor.id, creditorId: s5.players.find((p) => p.id !== debtor.id).id, amount: 500, resume: "manage" };
  api.redraw();
  api.dispatch({ type: "bankrupt" });
  await waitMotion();
  await wait(420);
  await waitShort(1500);

  caption("Winner");
  const s6 = api.getState();
  s6.players.forEach((p, i) => { if (i > 0) p.bankrupt = true; });
  s6.phase = "gameover";
  s6.winnerId = s6.players[0].id;
  api.redraw();
  api.demo("win");
  await wait(1800);
  caption("Showcase complete");
}
