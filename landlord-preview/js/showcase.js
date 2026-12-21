/** Scripted animation showcase. Loaded only when the URL has ?showcase=1. */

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

function startGame() {
  const start = document.getElementById("start");
  if (start) start.click();
}

async function scene(title, kind, setup) {
  caption(title);
  const api = window.__landlord;
  const state = api.getState();
  if (state) {
    state.phase = "manage";
    state.pending = null;
    state.auction = null;
  }
  const overlay = document.getElementById("overlay");
  if (overlay) {
    overlay.hidden = true;
    overlay.innerHTML = "";
  }
  if (setup) setup(api.getState());
  api.redraw();
  api.demo(kind);
  await wait(1800);
  await wait(1100);
  const short = document.getElementById("short-layer");
  if (short && !short.hidden) {
    await wait(2000);
    short.click();
  } else {
    await wait(1800);
  }
  await wait(900);
}

export async function runShowcase() {
  document.body.classList.add("showcase");
  if (!window.__landlord.getState()) startGame();
  await wait(500);
  if (!window.__landlord.getState()) startGame();
  await wait(400);

  await scene("Buy: the deed flies to the buyer", "buy", (state) => {
    state.players[0].position = 3;
    state.props[3].owner = 0;
    state.players[0].cash = 1440;
  });
  await scene("Rent: coins move to the owner", "rent", (state) => {
    state.props[3].owner = 1;
    state.players[0].position = 3;
  });
  await scene("Passing GO", "go", (state) => {
    state.players[0].position = 0;
    state.players[0].cash = 1640;
  });
  await scene("Tax", "tax", (state) => {
    state.players[0].position = 4;
  });
  await scene("Chance card flip", "chance", (state) => {
    state.phase = "card";
    state.pending = { type: "card", deck: "chance", cardId: "chance-01" };
  });
  await scene("Community Chest card flip", "chest", (state) => {
    state.phase = "card";
    state.pending = { type: "card", deck: "chest", cardId: "cc-01" };
  });
  await scene("Go to Jail", "jail", (state) => {
    state.players[0].position = 10;
    state.players[0].inJail = true;
  });
  await scene("Leaving Jail", "leave", (state) => {
    state.players[0].inJail = false;
    state.players[0].position = 10;
  });
  await scene("House drop", "build", (state) => {
    state.props[1].owner = 0;
    state.props[3].owner = 0;
    state.props[1].houses = 1;
    state.log.push("Player 1 built a house on Mediterranean Avenue.");
  });
  await scene("Hotel drop", "hotel", (state) => {
    state.props[1].houses = 5;
    state.log.push("Player 1 built a hotel on Mediterranean Avenue.");
  });
  await scene("Mortgage", "mortgage", (state) => {
    state.props[3].mortgaged = true;
  });
  await scene("Auction", "auction", (state) => {
    state.phase = "auction";
    state.auction = {
      spaceIndex: 6,
      reason: "declined",
      highBid: 0,
      highBidder: null,
      passed: [],
      order: state.players.map((p) => p.id),
      turn: 0,
      minBid: 10,
    };
  });
  await scene("Trade", "trade");
  await scene("Bankruptcy", "bust", (state) => {
    state.players[1].bankrupt = true;
  });
  await scene("Winner", "win", (state) => {
    state.phase = "gameover";
    state.winnerId = 0;
    state.players[1].bankrupt = true;
    state.players[2].bankrupt = true;
  });
  caption("Showcase complete");
}
