import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createGame, apply, rentFor } from "../js/engine.js";
import { SPACES } from "../js/data.js";

function game() {
  return createGame({
    seed: 1,
    players: [
      { name: "Ada", token: "scottie", color: "#c0392b" },
      { name: "Bea", token: "tophat", color: "#1f6feb" },
      { name: "Cy", token: "cat", color: "#1e8449" },
    ],
  });
}

describe("buying rules", () => {
  it("1+2 decline starts an auction the decliner may win below the printed price, minimum $10", () => {
    let s = game();
    s = apply(s, { type: "roll", dice: [1, 2] });
    assert.equal(s.phase, "buy");
    assert.equal(s.pending.spaceIndex, 3);
    assert.equal(SPACES[3].price, 60);
    s = apply(s, { type: "declineBuy" });
    assert.equal(s.phase, "auction");
    assert.equal(s.auction.minBid, 10);
    assert.throws(() => apply(s, { type: "auctionBid", amount: 9 }));
    s = apply(s, { type: "auctionBid", amount: 10 });
    s = apply(s, { type: "auctionPass" });
    s = apply(s, { type: "auctionPass" });
    assert.equal(s.props[3].owner, 0);
    assert.equal(s.players[0].cash, 1490);
  });

  it("2 no bids leaves the deed with the Bank", () => {
    let s = game();
    s = apply(s, { type: "roll", dice: [1, 2] });
    s = apply(s, { type: "declineBuy" });
    s = apply(s, { type: "auctionPass" });
    s = apply(s, { type: "auctionPass" });
    s = apply(s, { type: "auctionPass" });
    assert.equal(s.props[3].owner, null);
    assert.equal(s.players[0].cash, 1500);
  });

  it("3 cannot buy without cash, but can mortgage first and then buy", () => {
    let s = game();
    s.props[5].owner = 0;
    s.players[0].cash = 20;
    s = apply(s, { type: "roll", dice: [1, 2] });
    assert.equal(s.phase, "buy");
    assert.throws(() => apply(s, { type: "buy" }), /Not enough cash/);
    s = apply(s, { type: "mortgage", playerId: 0, spaceIndex: 5 });
    assert.equal(s.players[0].cash, 120);
    s = apply(s, { type: "buy" });
    assert.equal(s.props[3].owner, 0);
  });

  it("4 buy is refused unless the player landed on that unowned property", () => {
    const s = game();
    assert.throws(() => apply(s, { type: "buy" }));
    assert.equal(s.props[3].owner, null);
  });

  it("4 a card that moves you onto an unowned property offers the buy", () => {
    let s = game();
    s.phase = "card";
    s.pending = { type: "card", cardId: "chance-01", playerId: 0, deck: "chance" };
    s.players[0].position = 7;
    s = apply(s, { type: "ackCard" });
    assert.equal(s.players[0].position, 39);
    assert.equal(s.phase, "buy");
    s = apply(s, { type: "buy" });
    assert.equal(s.props[39].owner, 0);
  });

  it("6 monopoly rent doubles even if another street in the set is mortgaged", () => {
    const s = game();
    s.props[1].owner = 0;
    s.props[3].owner = 0;
    s.props[3].mortgaged = true;
    assert.equal(rentFor(s, 1, 7), 4);
  });

  it("7 no rent on a mortgaged property", () => {
    const s = game();
    s.props[1].owner = 0;
    s.props[1].mortgaged = true;
    assert.equal(rentFor(s, 1, 7), 0);
  });

  it("8 houses need the full set with none mortgaged, and building stays even", () => {
    let s = game();
    s.props[1].owner = 0;
    s.phase = "manage";
    assert.throws(() => apply(s, { type: "build", playerId: 0, spaceIndex: 1 }));
    s.props[3].owner = 0;
    s.props[3].mortgaged = true;
    assert.throws(() => apply(s, { type: "build", playerId: 0, spaceIndex: 1 }));
    s.props[3].mortgaged = false;
    s = apply(s, { type: "build", playerId: 0, spaceIndex: 1 });
    assert.equal(s.props[1].houses, 1);
    assert.throws(() => apply(s, { type: "build", playerId: 0, spaceIndex: 1 }));
  });
});
