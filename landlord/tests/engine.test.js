import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { SPACES, CHANCE_CARDS, CHEST_CARDS, RULES } from "../js/data.js";
import {
  createGame,
  apply,
  rentFor,
  cashTotal,
  serialize,
  deserialize,
  netWorthRaise,
} from "../js/engine.js";
import { REFERENCE_SPACES, REFERENCE_STREETS, REFERENCE_CHANCE, REFERENCE_CHEST } from "./reference.js";

function game(opts = {}) {
  return createGame({
    seed: opts.seed ?? 1,
    freeParkingPot: !!opts.pot,
    players: [
      { name: "Ada", token: "scottie", color: "#c0392b" },
      { name: "Bea", token: "tophat", color: "#1f6feb" },
      { name: "Cy", token: "cat", color: "#1e8449" },
    ],
  });
}

function give(state, playerId, indexes) {
  for (const i of indexes) state.props[i].owner = playerId;
}

function act(state, action) {
  return apply(state, action);
}

describe("reference data", () => {
  it("has all 40 spaces in order", () => {
    assert.equal(SPACES.length, 40);
    assert.deepEqual(SPACES.map((s) => s.name), REFERENCE_SPACES);
  });

  it("matches every street deed value", () => {
    for (const [name, group, price, rents, houseCost, mortgage] of REFERENCE_STREETS) {
      const sp = SPACES.find((s) => s.name === name);
      assert.ok(sp, name);
      assert.equal(sp.group, group, name);
      assert.equal(sp.price, price, name);
      assert.deepEqual(sp.rents, rents, name);
      assert.equal(sp.houseCost, houseCost, name);
      assert.equal(sp.hotelCost, houseCost, name);
      assert.equal(sp.mortgage, mortgage, name);
    }
  });

  it("matches railroads, utilities, taxes, and bank limits", () => {
    for (const name of ["Reading Railroad", "Pennsylvania Railroad", "B. & O. Railroad", "Short Line"]) {
      const sp = SPACES.find((s) => s.name === name);
      assert.equal(sp.price, 200);
      assert.deepEqual(sp.rents, [25, 50, 100, 200]);
      assert.equal(sp.mortgage, 100);
    }
    for (const name of ["Electric Company", "Water Works"]) {
      const sp = SPACES.find((s) => s.name === name);
      assert.equal(sp.price, 150);
      assert.equal(sp.mortgage, 75);
    }
    assert.equal(SPACES[4].tax, 200);
    assert.equal(SPACES[38].tax, 100);
    assert.equal(RULES.housesInBank, 32);
    assert.equal(RULES.hotelsInBank, 12);
    assert.equal(RULES.startCash, 1500);
    assert.equal(RULES.goSalary, 200);
    assert.equal(RULES.utilityMultiplierOne, 4);
    assert.equal(RULES.utilityMultiplierBoth, 10);
  });

  it("matches all 32 card texts", () => {
    assert.equal(CHANCE_CARDS.length, 16);
    assert.equal(CHEST_CARDS.length, 16);
    assert.deepEqual(CHANCE_CARDS.map((c) => c.text), REFERENCE_CHANCE);
    assert.deepEqual(CHEST_CARDS.map((c) => c.text), REFERENCE_CHEST);
  });
});

describe("rent", () => {
  it("doubles unimproved rent on a full color set, and uses house and hotel rents", () => {
    const s = game();
    give(s, 0, [1]);
    assert.equal(rentFor(s, 1, 7), 2);
    give(s, 0, [3]);
    assert.equal(rentFor(s, 1, 7), 4);
    s.props[1].houses = 1;
    assert.equal(rentFor(s, 1, 7), 10);
    s.props[1].houses = 3;
    assert.equal(rentFor(s, 1, 7), 90);
    s.props[1].houses = 5;
    assert.equal(rentFor(s, 1, 7), 250);
  });

  it("charges no rent on a mortgaged property, and still doubles the other unimproved lot", () => {
    const s = game();
    give(s, 0, [1, 3]);
    s.props[3].mortgaged = true;
    assert.equal(rentFor(s, 3, 7), 0);
    assert.equal(rentFor(s, 1, 7), 4);
  });

  it("charges railroad rent by count and utility rent by dice", () => {
    const s = game();
    give(s, 0, [5]);
    assert.equal(rentFor(s, 5, 8), 25);
    give(s, 0, [15, 25, 35]);
    assert.equal(rentFor(s, 5, 8), 200);
    give(s, 1, [12]);
    assert.equal(rentFor(s, 12, 9), 36);
    give(s, 1, [28]);
    assert.equal(rentFor(s, 12, 9), 90);
  });
});

describe("movement, doubles, jail", () => {
  it("pays $200 for passing GO", () => {
    let s = game();
    s.players[0].position = 39;
    s = act(s, { type: "roll", dice: [1, 2] });
    assert.equal(s.players[0].position, 2);
    assert.equal(s.players[0].cash, 1500 + 200);
  });

  it("sends the player to jail on the third double without completing that move", () => {
    let s = game();
    s = act(s, { type: "roll", dice: [1, 1] });
    if (s.phase === "buy") s = act(s, { type: "declineBuy" });
    while (s.phase === "auction") s = act(s, { type: "auctionPass" });
    if (s.phase === "card") s = act(s, { type: "ackCard" });
    // Force a clean path: put player on GO and roll doubles that land on unowned or tax carefully.
    s = game();
    s.players[0].position = 0;
    s.phase = "roll";
    s.doublesCount = 2;
    s = act(s, { type: "roll", dice: [2, 2] });
    assert.equal(s.players[0].inJail, true);
    assert.equal(s.players[0].position, 10);
  });

  it("lets a jailed player leave by paying $50, by card, or by doubles, and forces $50 on the third failed try", () => {
    let s = game();
    s.players[0].inJail = true;
    s.players[0].position = 10;
    s.phase = "jail";
    const cash = s.players[0].cash;
    s = act(s, { type: "jailPay" });
    assert.equal(s.players[0].inJail, false);
    assert.equal(s.players[0].cash, cash - 50);
    assert.equal(s.phase, "roll");

    s = game();
    s.players[0].inJail = true;
    s.players[0].position = 10;
    s.players[0].jailCards = ["chance-09"];
    s.phase = "jail";
    s = act(s, { type: "jailCard", cardId: "chance-09" });
    assert.equal(s.players[0].inJail, false);
    assert.equal(s.players[0].jailCards.length, 0);
    assert.equal(s.chance[s.chance.length - 1], "chance-09");

    s = game();
    s.players[0].inJail = true;
    s.players[0].position = 10;
    s.phase = "jail";
    s = act(s, { type: "jailRoll", dice: [3, 3] });
    assert.equal(s.players[0].inJail, false);
    assert.equal(s.players[0].position, 16);
    assert.equal(s.extraRoll, false);

    s = game();
    s.players[0].inJail = true;
    s.players[0].position = 10;
    s.players[0].jailTurns = 2;
    s.phase = "jail";
    const before = s.players[0].cash;
    s = act(s, { type: "jailRoll", dice: [1, 2] });
    assert.equal(s.players[0].inJail, false);
    assert.equal(s.players[0].cash, before - 50);
    assert.equal(s.players[0].position, 13);
  });
});

describe("building, shortage, mortgage", () => {
  it("requires even building and even selling, and hotels return four houses", () => {
    let s = game();
    give(s, 0, [1, 3]);
    s.phase = "manage";
    s = act(s, { type: "build", playerId: 0, spaceIndex: 1 });
    assert.equal(s.props[1].houses, 1);
    assert.throws(() => act(s, { type: "build", playerId: 0, spaceIndex: 1 }));
    s = act(s, { type: "build", playerId: 0, spaceIndex: 3 });
    for (let n = 0; n < 3; n++) {
      s = act(s, { type: "build", playerId: 0, spaceIndex: 1 });
      s = act(s, { type: "build", playerId: 0, spaceIndex: 3 });
    }
    assert.equal(s.props[1].houses, 4);
    s = act(s, { type: "buildHotel", playerId: 0, spaceIndex: 1 });
    assert.equal(s.props[1].houses, 5);
    assert.equal(s.hotelsLeft, 11);
    assert.equal(s.housesLeft, 32 - 4); // 4 houses on Baltic remain; Mediterranean's 4 returned then hotel
    s = act(s, { type: "sellBuilding", playerId: 0, spaceIndex: 1 });
    assert.equal(s.props[1].houses, 4);
    s = act(s, { type: "sellBuilding", playerId: 0, spaceIndex: 1 });
    assert.equal(s.props[1].houses, 3);
    assert.throws(() => act(s, { type: "sellBuilding", playerId: 0, spaceIndex: 1 }));
    s = act(s, { type: "sellBuilding", playerId: 0, spaceIndex: 3 });
    assert.equal(s.props[3].houses, 3);
  });

  it("stops building when the bank has no houses", () => {
    let s = game();
    give(s, 0, [1, 3]);
    s.phase = "manage";
    s.housesLeft = 0;
    assert.throws(() => act(s, { type: "build", playerId: 0, spaceIndex: 1 }));
  });

  it("mortgages for the deed value and charges 10% to lift", () => {
    let s = game();
    give(s, 0, [1]);
    s.phase = "manage";
    const cash = s.players[0].cash;
    s = act(s, { type: "mortgage", playerId: 0, spaceIndex: 1 });
    assert.equal(s.players[0].cash, cash + 30);
    assert.equal(s.props[1].mortgaged, true);
    s = act(s, { type: "unmortgage", playerId: 0, spaceIndex: 1 });
    assert.equal(s.players[0].cash, cash + 30 - 33);
    assert.equal(s.props[1].mortgaged, false);
  });
});

describe("trade, auction, bankruptcy", () => {
  it("transfers a mortgaged property and charges the new owner 10% immediately", () => {
    let s = game();
    give(s, 0, [1]);
    s.props[1].mortgaged = true;
    s.phase = "manage";
    s = act(s, {
      type: "proposeTrade",
      fromId: 0,
      toId: 1,
      give: { cash: 0, properties: [1], cards: [] },
      want: { cash: 10, properties: [], cards: [] },
    });
    s = act(s, { type: "confirmTrade", playerId: 0 });
    s = act(s, { type: "confirmTrade", playerId: 1 });
    assert.equal(s.props[1].owner, 1);
    assert.equal(s.props[1].mortgaged, true);
    assert.equal(s.players[1].cash, 1500 - 10 - 3);
  });

  it("auctions a declined property to the highest bidder", () => {
    let s = game();
    s.players[0].position = 0;
    s.phase = "roll";
    s = act(s, { type: "roll", dice: [1, 0 + 1] });
    // roll 1+1 is doubles to Baltic? 0+2=2 chest. Use 1+2=3 Baltic.
    s = game();
    s = act(s, { type: "roll", dice: [1, 2] });
    assert.equal(s.players[0].position, 3);
    assert.equal(s.phase, "buy");
    s = act(s, { type: "declineBuy" });
    assert.equal(s.phase, "auction");
    s = act(s, { type: "auctionBid", amount: 10 });
    s = act(s, { type: "auctionPass" });
    s = act(s, { type: "auctionPass" });
    assert.equal(s.props[3].owner, 0);
    assert.equal(s.players[0].cash, 1490);
  });

  it("bankrupts to a player and to the bank, then ends with a winner", () => {
    let s = game();
    give(s, 1, [39]);
    s.props[39].houses = 5;
    s.players[0].cash = 5;
    s.players[0].position = 37;
    s.phase = "roll";
    s.players[2].bankrupt = true;
    s = act(s, { type: "roll", dice: [1, 1] });
    // landed on boardwalk? 37+2=39. doubles.
    assert.equal(s.phase, "debt");
    assert.ok(netWorthRaise(s, 0) < 2000);
    s = act(s, { type: "bankrupt" });
    assert.equal(s.players[0].bankrupt, true);
    assert.equal(s.props[39].owner, 1);
    assert.equal(s.phase, "gameover");
    assert.equal(s.winnerId, 1);

    s = game();
    s.players[2].bankrupt = true;
    s.players[0].cash = 10;
    s.players[0].position = 2;
    s.phase = "roll";
    s = act(s, { type: "roll", dice: [1, 1] });
    assert.equal(s.players[0].position, 4);
    assert.equal(s.phase, "debt");
    s = act(s, { type: "bankrupt" });
    assert.equal(s.players[0].bankrupt, true);
    assert.equal(s.phase, "gameover");
    assert.equal(s.winnerId, 1);
  });
});

describe("cards", () => {
  it("resolves every chance and chest effect type at least once", () => {
    const ids = [...CHANCE_CARDS, ...CHEST_CARDS].map((c) => c.id);
    assert.equal(ids.length, 32);
    for (const card of [...CHANCE_CARDS, ...CHEST_CARDS]) {
      let s = game();
      s.phase = "card";
      s.pending = { type: "card", cardId: card.id, playerId: 0, deck: card.deck };
      s.players[0].position = card.deck === "chance" ? 7 : 2;
      const before = cashTotal(s);
      s = act(s, { type: "ackCard" });
      if (s.phase === "buy") s = act(s, { type: "buy" });
      if (s.phase === "utilityRoll") s = act(s, { type: "utilityRoll", dice: [2, 3] });
      if (s.phase === "card") s = act(s, { type: "ackCard" });
      if (s.phase === "buy") s = act(s, { type: "declineBuy" });
      while (s.phase === "auction") s = act(s, { type: "auctionPass" });
      if (s.phase === "debt") {
        // repairs or fees can exceed cash only if we stripped cash; starting cash covers these cards
        throw new Error(`unexpected debt on ${card.id}`);
      }
      assert.equal(cashTotal(s), before, card.id);
    }
  });
});

describe("free parking pot", () => {
  it("official rules: taxes go to the bank and Free Parking pays nothing", () => {
    let s = game({ pot: false });
    s.players[0].position = 2;
    s.phase = "roll";
    const bank = s.bankCash;
    s = act(s, { type: "roll", dice: [1, 1] });
    assert.equal(s.players[0].position, 4);
    assert.equal(s.players[0].cash, 1500 - 200);
    assert.equal(s.bankCash, bank + 200);
    assert.equal(s.pot, 0);
    s.players[0].position = 18;
    s.phase = "roll";
    s.extraRoll = false;
    s.doublesCount = 0;
    const cash = s.players[0].cash;
    s.pot = 40;
    s = act(s, { type: "roll", dice: [1, 1] });
    assert.equal(s.players[0].position, 20);
    assert.equal(s.players[0].cash, cash);
    assert.equal(s.pot, 40);
  });

  it("house rule: each fee type feeds the pot, landing collects and resets, other payments do not", () => {
    let s = game({ pot: true });
    s.players[0].position = 2;
    s.phase = "roll";
    s = act(s, { type: "roll", dice: [1, 1] });
    assert.equal(s.pot, 200);

    s = game({ pot: true });
    s.players[0].position = 36;
    s.phase = "roll";
    s = act(s, { type: "roll", dice: [1, 1] });
    assert.equal(s.players[0].position, 38);
    assert.equal(s.pot, 100);

    s = game({ pot: true });
    s.players[0].inJail = true;
    s.players[0].position = 10;
    s.phase = "jail";
    s = act(s, { type: "jailPay" });
    assert.equal(s.pot, 50);

    const fees = [
      ["chance-13", 15],
      ["cc-03", 50],
      ["cc-11", 100],
      ["cc-12", 50],
    ];
    for (const [id, amount] of fees) {
      s = game({ pot: true });
      s.phase = "card";
      s.pending = { type: "card", cardId: id, playerId: 0, deck: id.startsWith("ch") ? "chance" : "chest" };
      s = act(s, { type: "ackCard" });
      assert.equal(s.pot, amount, id);
    }

    s = game({ pot: true });
    give(s, 0, [1, 3]);
    s.props[1].houses = 1;
    s.props[3].houses = 1;
    s.phase = "card";
    s.pending = { type: "card", cardId: "chance-12", playerId: 0, deck: "chance" };
    s = act(s, { type: "ackCard" });
    assert.equal(s.pot, 50);

    s = game({ pot: true });
    give(s, 0, [1]);
    s.props[1].houses = 1;
    s.phase = "card";
    s.pending = { type: "card", cardId: "cc-14", playerId: 0, deck: "chest" };
    s = act(s, { type: "ackCard" });
    assert.equal(s.pot, 40);

    // buying, building, mortgage, rent do not feed the pot
    s = game({ pot: true });
    s = act(s, { type: "roll", dice: [1, 2] });
    s = act(s, { type: "buy" });
    assert.equal(s.pot, 0);
    give(s, 0, [1, 3]);
    s.phase = "manage";
    s = act(s, { type: "build", playerId: 0, spaceIndex: 1 });
    assert.equal(s.pot, 0);
    s.pot = 75;
    s.players[0].position = 18;
    s.phase = "roll";
    s.extraRoll = false;
    const cash = s.players[0].cash;
    s = act(s, { type: "roll", dice: [1, 1] });
    assert.equal(s.players[0].position, 20);
    assert.equal(s.players[0].cash, cash + 75);
    assert.equal(s.pot, 0);

    const saved = deserialize(serialize(game({ pot: true })));
    assert.equal(saved.settings.freeParkingPot, true);
    assert.equal(saved.pot, 0);
  });

  it("does not put bankruptcy cash owed to the bank into the pot", () => {
    let s = game({ pot: true });
    s.players[1].bankrupt = true;
    s.players[2].bankrupt = true;
    s.players[0].cash = 10;
    s.players[0].position = 2;
    s.phase = "roll";
    s = act(s, { type: "roll", dice: [1, 1] });
    assert.equal(s.phase, "debt");
    s = act(s, { type: "bankrupt" });
    assert.equal(s.pot, 0);
  });
});

describe("save", () => {
  it("round-trips a mid-auction state", () => {
    let s = game();
    s = act(s, { type: "roll", dice: [1, 2] });
    s = act(s, { type: "declineBuy" });
    const again = deserialize(serialize(s));
    assert.equal(again.phase, "auction");
    assert.equal(again.auction.spaceIndex, 3);
  });
});
