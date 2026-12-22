import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createGame, apply } from "../js/engine.js";

function game(pot) {
  return createGame({
    seed: 1,
    freeParkingPot: !!pot,
    players: [
      { name: "Ada", token: "scottie", color: "#c0392b" },
      { name: "Bea", token: "tophat", color: "#1f6feb" },
      { name: "Cy", token: "cat", color: "#1e8449" },
    ],
  });
}

describe("preview free parking pot", () => {
  it("sends the $50 jail fine to the pot when the house rule is on", () => {
    let s = game(true);
    s.players[0].inJail = true;
    s.players[0].position = 10;
    s.phase = "jail";
    const cash = s.players[0].cash;
    s = apply(s, { type: "jailPay" });
    assert.equal(s.players[0].cash, cash - 50);
    assert.equal(s.pot, 50);
    assert.equal(s.players[0].inJail, false);
  });

  it("sends the $50 jail fine to the Bank when the house rule is off", () => {
    let s = game(false);
    s.players[0].inJail = true;
    s.players[0].position = 10;
    s.phase = "jail";
    const bank = s.bankCash;
    s = apply(s, { type: "jailPay" });
    assert.equal(s.pot, 0);
    assert.equal(s.bankCash, bank + 50);
  });
});
