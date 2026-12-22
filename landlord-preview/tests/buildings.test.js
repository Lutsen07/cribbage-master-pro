import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createGame, apply, rentFor } from "../js/engine.js";
import { SPACES, GROUP_MEMBERS } from "../js/data.js";

function game() {
  const s = createGame({
    seed: 2,
    players: [
      { name: "Ada", token: "scottie", color: "#c0392b" },
      { name: "Bea", token: "tophat", color: "#1f6feb" },
    ],
  });
  s.phase = "manage";
  s.players[0].cash = 10000;
  return s;
}

function ownGroup(state, group) {
  for (const i of GROUP_MEMBERS[group]) state.props[i].owner = 0;
}

const SAMPLE = {
  brown: 1,
  lightBlue: 6,
  pink: 11,
  orange: 16,
  red: 21,
  yellow: 26,
  green: 31,
  darkBlue: 39,
};

describe("houses and hotels", () => {
  it("H1 house and hotel rent equals the deed and is not doubled", () => {
    for (const [group, index] of Object.entries(SAMPLE)) {
      const s = game();
      ownGroup(s, group);
      const sp = SPACES[index];
      for (let houses = 1; houses <= 5; houses++) {
        s.props[index].houses = houses;
        assert.equal(rentFor(s, index, 7), sp.rents[houses], `${sp.name} level ${houses}`);
        assert.notEqual(rentFor(s, index, 7), sp.rents[houses] * 2);
      }
    }
  });

  it("H2 even building and even selling", () => {
    let s = game();
    ownGroup(s, "brown");
    s = apply(s, { type: "build", playerId: 0, spaceIndex: 1 });
    assert.throws(() => apply(s, { type: "build", playerId: 0, spaceIndex: 1 }));
    s = apply(s, { type: "build", playerId: 0, spaceIndex: 3 });
    s = apply(s, { type: "build", playerId: 0, spaceIndex: 1 });
    assert.throws(() => apply(s, { type: "sellBuilding", playerId: 0, spaceIndex: 3 }));
    s = apply(s, { type: "sellBuilding", playerId: 0, spaceIndex: 1 });
    assert.equal(s.props[1].houses, 1);
    assert.equal(s.props[3].houses, 1);
  });

  it("H3 bank limits, hotel returns 4 houses, and a short bank blocks breaking a hotel", () => {
    let s = game();
    ownGroup(s, "brown");
    s.housesLeft = 0;
    assert.throws(() => apply(s, { type: "build", playerId: 0, spaceIndex: 1 }));
    s.housesLeft = 8;
    for (let n = 0; n < 4; n++) {
      s = apply(s, { type: "build", playerId: 0, spaceIndex: 1 });
      s = apply(s, { type: "build", playerId: 0, spaceIndex: 3 });
    }
    const housesBefore = s.housesLeft;
    const hotelsBefore = s.hotelsLeft;
    s = apply(s, { type: "buildHotel", playerId: 0, spaceIndex: 1 });
    assert.equal(s.props[1].houses, 5);
    assert.equal(s.housesLeft, housesBefore + 4);
    assert.equal(s.hotelsLeft, hotelsBefore - 1);

    s.hotelsLeft = 0;
    s.props[1].houses = 4;
    s.props[3].houses = 4;
    assert.throws(() => apply(s, { type: "buildHotel", playerId: 0, spaceIndex: 1 }));

    // Bank has only 3 houses, so the hotel cannot be broken into 4 houses.
    // Even selling also blocks selling Baltic while Mediterranean still has the hotel.
    // The player must sell a house in another group first, which returns a house to the bank.
    s.props[1].houses = 5;
    s.props[3].houses = 4;
    ownGroup(s, "lightBlue");
    s.props[6].houses = 1;
    s.hotelsLeft = 11;
    s.housesLeft = 3;
    assert.throws(() => apply(s, { type: "sellBuilding", playerId: 0, spaceIndex: 1 }), /4 houses/);
    assert.throws(() => apply(s, { type: "sellBuilding", playerId: 0, spaceIndex: 3 }), /evenly|more buildings/);
    s = apply(s, { type: "sellBuilding", playerId: 0, spaceIndex: 6 });
    assert.equal(s.housesLeft, 4);
    s = apply(s, { type: "sellBuilding", playerId: 0, spaceIndex: 1 });
    assert.equal(s.props[1].houses, 4);
    assert.equal(s.housesLeft, 0);
  });

  it("H4 selling refunds half the house cost and half the hotel cost", () => {
    let s = game();
    ownGroup(s, "brown");
    s = apply(s, { type: "build", playerId: 0, spaceIndex: 1 });
    s = apply(s, { type: "build", playerId: 0, spaceIndex: 3 });
    const cash = s.players[0].cash;
    s = apply(s, { type: "sellBuilding", playerId: 0, spaceIndex: 1 });
    assert.equal(s.players[0].cash, cash + 25);

    s.props[1].houses = 4;
    s.props[3].houses = 4;
    s.housesLeft = 24;
    s = apply(s, { type: "buildHotel", playerId: 0, spaceIndex: 1 });
    const afterHotel = s.players[0].cash;
    s = apply(s, { type: "sellBuilding", playerId: 0, spaceIndex: 1 });
    assert.equal(s.players[0].cash, afterHotel + 25);
    assert.equal(s.props[1].houses, 4);
  });

  it("H5 cannot build while any property in the set is mortgaged", () => {
    let s = game();
    ownGroup(s, "lightBlue");
    s.props[8].mortgaged = true;
    assert.throws(() => apply(s, { type: "build", playerId: 0, spaceIndex: 6 }));
  });

  it("H7 a full set can take a hotel on every street", () => {
    for (const group of ["brown", "darkBlue", "lightBlue"]) {
      let s = game();
      ownGroup(s, group);
      const members = GROUP_MEMBERS[group];
      for (const i of members) s.props[i].houses = 4;
      s.housesLeft = 32 - members.length * 4;
      const cash = s.players[0].cash;
      const hotelsBefore = s.hotelsLeft;
      let spent = 0;
      for (const i of members) {
        s = apply(s, { type: "buildHotel", playerId: 0, spaceIndex: i });
        spent += SPACES[i].hotelCost;
        assert.equal(s.props[i].houses, 5);
        assert.equal(rentFor(s, i, 7), SPACES[i].rents[5], `${SPACES[i].name} hotel rent`);
      }
      assert.equal(s.players[0].cash, cash - spent);
      assert.equal(s.hotelsLeft, hotelsBefore - members.length);
      assert.equal(s.housesLeft, 32);
      for (const i of members) assert.equal(s.props[i].houses, 5);
    }

    let s = game();
    ownGroup(s, "brown");
    s.props[1].houses = 5;
    s.props[3].houses = 4;
    s.housesLeft = 28;
    s.hotelsLeft = 11;
    assert.throws(() => apply(s, { type: "build", playerId: 0, spaceIndex: 3 }), /hotel|evenly|4 houses/);
    assert.throws(() => apply(s, { type: "sellBuilding", playerId: 0, spaceIndex: 3 }), /evenly|more buildings/);
    s = apply(s, { type: "sellBuilding", playerId: 0, spaceIndex: 1 });
    assert.equal(s.props[1].houses, 4);
    assert.equal(s.props[3].houses, 4);
    assert.equal(s.housesLeft, 24);
    assert.equal(s.hotelsLeft, 12);
    s = apply(s, { type: "sellBuilding", playerId: 0, spaceIndex: 3 });
    assert.equal(s.props[3].houses, 3);
  });

  it("H6 repair cards count hotels separately from houses", () => {
    let s = game();
    s.props[1].owner = 0;
    s.props[3].owner = 0;
    s.props[1].houses = 2;
    s.props[3].houses = 5;
    s.phase = "card";
    s.pending = { type: "card", cardId: "chance-12", playerId: 0, deck: "chance" };
    const cash = s.players[0].cash;
    s = apply(s, { type: "ackCard" });
    assert.equal(s.players[0].cash, cash - (2 * 25 + 100));

    s = game();
    s.props[1].owner = 0;
    s.props[3].owner = 0;
    s.props[1].houses = 2;
    s.props[3].houses = 5;
    s.phase = "card";
    s.pending = { type: "card", cardId: "cc-14", playerId: 0, deck: "chest" };
    const cash2 = s.players[0].cash;
    s = apply(s, { type: "ackCard" });
    assert.equal(s.players[0].cash, cash2 - (2 * 40 + 115));
  });
});
