import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { SPACES, PROPERTY_INDEXES } from "../js/data.js";
import { createGame, apply } from "../js/engine.js";
import { landingMessage } from "../js/landing.js";

function game(pot = false) {
  return createGame({
    seed: 3,
    freeParkingPot: pot,
    players: [
      { name: "Player 1", token: "scottie", color: "#c0392b" },
      { name: "Player 2", token: "tophat", color: "#1f6feb" },
    ],
  });
}

function land(state, index, dice = [1, 2]) {
  const step = dice[0] + dice[1];
  state.players[0].position = (index - step + 40) % 40;
  state.players[0].inJail = false;
  state.currentIndex = 0;
  state.phase = "roll";
  state.dice = null;
  state.pending = null;
  state.forcedDice = [dice];
  return apply(state, { type: "roll" });
}

describe("landing messages", () => {
  it("gives every space a non-empty message in each relevant state", () => {
    for (const sp of SPACES) {
      const fresh = land(game(), sp.index);
      const msg = landingMessage(fresh, 0);
      assert.ok(msg && msg.trim(), `empty message for ${sp.name} unowned/default: ${fresh.phase}`);

      if (!PROPERTY_INDEXES.includes(sp.index)) continue;

      let own = game();
      own.props[sp.index].owner = 0;
      own = land(own, sp.index);
      assert.equal(landingMessage(own, 0), "Your own property: no rent");

      let other = game();
      other.props[sp.index].owner = 1;
      other = land(other, sp.index);
      const rentMsg = landingMessage(other, 0);
      assert.ok(rentMsg && rentMsg.trim(), `empty rent message for ${sp.name}`);
      if (sp.type === "utility") assert.match(rentMsg, /×|throw dice/);
      if (sp.type === "railroad") assert.match(rentMsg, /railroad/);

      let mort = game();
      mort.props[sp.index].owner = 1;
      mort.props[sp.index].mortgaged = true;
      mort = land(mort, sp.index);
      assert.equal(landingMessage(mort, 0), "Mortgaged: no rent due");

      let jailedOwner = game();
      jailedOwner.props[sp.index].owner = 1;
      jailedOwner.players[1].inJail = true;
      jailedOwner.players[1].position = 10;
      jailedOwner = land(jailedOwner, sp.index);
      assert.match(landingMessage(jailedOwner, 0), /owner is in Jail/);
    }
  });

  it("uses the official silent-space wording", () => {
    assert.equal(landingMessage(land(game(), 0), 0), "Landed on GO: collect $200");
    assert.equal(landingMessage(land(game(), 10), 0), "Just Visiting Jail");
    assert.equal(landingMessage(land(game(), 20), 0), "Free Parking: nothing happens");
    const pot = game(true);
    pot.pot = 150;
    assert.equal(landingMessage(land(pot, 20), 0), "Free Parking: collected $150");
    const jailTurn = game();
    jailTurn.players[0].inJail = true;
    jailTurn.players[0].position = 10;
    jailTurn.phase = "jail";
    jailTurn.dice = null;
    assert.equal(landingMessage(jailTurn, 0), "In Jail: roll doubles, pay $50, or use a card");
  });
});
