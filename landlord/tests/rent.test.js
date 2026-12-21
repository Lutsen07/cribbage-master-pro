import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  SPACES,
  PROPERTY_INDEXES,
  GROUP_MEMBERS,
  RAILROAD_INDEXES,
  UTILITY_INDEXES,
  RULES,
} from "../js/data.js";
import { createGame, applyAction, rentFor } from "../js/engine.js";
import { boardTileLabel } from "../js/board-label.js";
import { noticesFromLog, rentAmountFromNotices, rentAmountFromLog } from "../js/notices.js";

const STREETS = PROPERTY_INDEXES.filter((i) => SPACES[i].type === "street");
const LANDER = 0;
const OWNER = 1;
const UTILITY_DICE = [3, 4];
const UTILITY_TOTAL = 7;

function game() {
  const state = createGame({
    seed: 11,
    players: [
      { name: "Ada", token: "scottie", color: "#c0392b" },
      { name: "Bea", token: "tophat", color: "#1f6feb" },
    ],
  });
  state.players[LANDER].cash = 8000;
  state.players[OWNER].cash = 8000;
  return state;
}

function give(state, playerId, indexes) {
  for (const i of indexes) {
    state.props[i].owner = playerId;
    state.props[i].houses = 0;
    state.props[i].mortgaged = false;
  }
}

function freshLog(before, after) {
  return after.log.slice(before.log.length);
}

function placeToLand(state, index, step) {
  const start = (index - step + 40) % 40;
  state.players[LANDER].position = start;
  state.players[LANDER].inJail = false;
  state.currentIndex = LANDER;
  state.phase = "roll";
  state.dice = null;
  state.pending = null;
  state.debt = null;
  state.rentMultiplier = 1;
  state.forceUtilityTen = false;
  return start;
}

function land(state, index, dice = [1, 2]) {
  const step = dice[0] + dice[1];
  const start = placeToLand(state, index, step);
  const before = state;
  let after = applyAction(state, { type: "roll", dice });
  const passedGo = start + step >= 40;
  return { before, after, passedGo, log: freshLog(before, after) };
}

function assertMoney(label, before, after, official, logLines, passedGo) {
  const notices = noticesFromLog(logLines);
  const noticeAmt = rentAmountFromNotices(notices);
  const logAmt = rentAmountFromLog(logLines);
  const ownerDelta = after.players[OWNER].cash - before.players[OWNER].cash;
  const landerPaid = before.players[LANDER].cash - after.players[LANDER].cash + (passedGo ? RULES.goSalary : 0);
  assert.equal(logAmt, official, `${label} log amount`);
  assert.equal(noticeAmt, official, `${label} notice amount`);
  assert.equal(ownerDelta, official, `${label} owner cash delta`);
  assert.equal(landerPaid, official, `${label} lander cash delta`);
  assert.equal(noticeAmt, ownerDelta, `${label} notice == owner delta`);
  assert.equal(noticeAmt, landerPaid, `${label} notice == lander delta`);
  assert.ok(logLines.some((line) => line.includes(`$${official} rent`)), `${label} turn log missing rent`);
}

function assertDisplayed(state, index, official, label) {
  const sp = SPACES[index];
  const tile = boardTileLabel(state, index);
  if (sp.type === "utility") {
    const expected = official === "both" || official === 10 ? "10× dice" : "4× dice";
    assert.equal(tile.text, expected, `${label} displayed utility`);
    assert.equal(tile.color, state.players[OWNER].color, `${label} owner color`);
    return;
  }
  assert.equal(tile.text, `Rent $${official}`, `${label} displayed rent`);
  assert.equal(tile.rent, official, `${label} displayed rent value`);
  assert.equal(tile.color, state.players[OWNER].color, `${label} owner color`);
  if (official !== sp.price) {
    assert.notEqual(tile.text, `$${sp.price}`, `${label} tile still shows price`);
    assert.notEqual(tile.rent, sp.price, `${label} displayed rent equals price`);
  }
}

function assertUnownedShowsPrice(index) {
  const state = game();
  const tile = boardTileLabel(state, index);
  assert.equal(tile.text, `$${SPACES[index].price}`);
  assert.equal(tile.kind, "price");
}

describe("rent charges and board labels", () => {
  it("covers all 28 properties", () => {
    assert.equal(PROPERTY_INDEXES.length, 28);
    assert.equal(STREETS.length, 22);
    assert.equal(RAILROAD_INDEXES.length, 4);
    assert.equal(UTILITY_INDEXES.length, 2);
  });

  for (const index of PROPERTY_INDEXES) {
    it(`${SPACES[index].name} unowned tile shows the printed price`, () => {
      assertUnownedShowsPrice(index);
    });
  }

  for (const index of STREETS) {
    const sp = SPACES[index];
    const members = GROUP_MEMBERS[sp.group];

    it(`${sp.name} alone charges and shows base rent`, () => {
      const state = game();
      give(state, OWNER, [index]);
      const official = sp.rents[0];
      assert.equal(rentFor(state, index, 0), official);
      assertDisplayed(state, index, official, `${sp.name} alone`);
      const { before, after, passedGo, log } = land(state, index);
      assert.equal(after.players[LANDER].position, index);
      assertMoney(`${sp.name} alone`, before, after, official, log, passedGo);
    });

    it(`${sp.name} full set doubles rent, including with a sibling mortgaged`, () => {
      const doubled = sp.rents[0] * 2;
      for (const mortgageSibling of [false, true]) {
        const state = game();
        give(state, OWNER, members);
        if (mortgageSibling) {
          const sibling = members.find((i) => i !== index);
          state.props[sibling].mortgaged = true;
        }
        const tag = mortgageSibling ? "set+mortgage" : "set";
        assert.equal(rentFor(state, index, 0), doubled, `${sp.name} ${tag}`);
        assertDisplayed(state, index, doubled, `${sp.name} ${tag}`);
        const { before, after, passedGo, log } = land(state, index);
        assertMoney(`${sp.name} ${tag}`, before, after, doubled, log, passedGo);
      }
    });

    for (let houses = 1; houses <= 5; houses++) {
      const name = houses === 5 ? "hotel" : `${houses} house${houses > 1 ? "s" : ""}`;
      it(`${sp.name} with ${name} charges and shows official rent`, () => {
        const state = game();
        give(state, OWNER, members);
        state.props[index].houses = houses;
        const official = sp.rents[houses];
        assert.equal(rentFor(state, index, 0), official);
        assertDisplayed(state, index, official, `${sp.name} ${name}`);
        const { before, after, passedGo, log } = land(state, index);
        assertMoney(`${sp.name} ${name}`, before, after, official, log, passedGo);
      });
    }

    it(`${sp.name} mortgaged tile shows Mortgaged and charges nothing`, () => {
      const state = game();
      give(state, OWNER, [index]);
      state.props[index].mortgaged = true;
      const tile = boardTileLabel(state, index);
      assert.equal(tile.text, "Mortgaged");
      assert.equal(tile.color, state.players[OWNER].color);
      const beforeCash = state.players[LANDER].cash;
      const { after } = land(state, index, index >= 3 ? [1, 2] : [1, 2]);
      const paid = beforeCash - after.players[LANDER].cash;
      assert.ok(paid <= 0 || after.players[OWNER].cash === 8000);
      assert.equal(after.players[OWNER].cash, 8000);
    });
  }

  for (const index of RAILROAD_INDEXES) {
    const sp = SPACES[index];
    for (let count = 1; count <= 4; count++) {
      it(`${sp.name} with ${count} railroad${count > 1 ? "s" : ""} charges official rent`, () => {
        const state = game();
        give(state, OWNER, RAILROAD_INDEXES.slice(0, count).includes(index)
          ? RAILROAD_INDEXES.slice(0, count)
          : [index, ...RAILROAD_INDEXES.filter((i) => i !== index).slice(0, count - 1)]);
        const official = RULES.railroadRents[count - 1];
        assert.equal(rentFor(state, index, 0), official);
        assertDisplayed(state, index, official, `${sp.name} x${count}`);
        const { before, after, passedGo, log } = land(state, index);
        assertMoney(`${sp.name} x${count}`, before, after, official, log, passedGo);
      });

      it(`${sp.name} Chance double with ${count} railroad${count > 1 ? "s" : ""}`, () => {
        const state = game();
        const owned = [index, ...RAILROAD_INDEXES.filter((i) => i !== index)].slice(0, count);
        give(state, OWNER, owned);
        const official = RULES.railroadRents[count - 1] * RULES.railroadChanceMultiplier;
        assert.equal(rentFor(state, index, 0, { railroadDouble: true }), official);
        assertDisplayed(state, index, RULES.railroadRents[count - 1], `${sp.name} tile before Chance`);
        // Nearest-railroad Chance lands on Reading (from 36), Pennsylvania (from 7), or B. & O. (from 22).
        // Short Line is never the nearest railroad, so its Chance double is charged on the railroad the card reaches,
        // using the same owned count that includes Short Line.
        const chanceFrom = index === 5 ? 36 : index === 25 ? 22 : 7;
        const dest = RAILROAD_INDEXES.find((i) => i > chanceFrom) ?? RAILROAD_INDEXES[0];
        if (!owned.includes(dest)) give(state, OWNER, [dest]);
        const charged = rentFor(state, dest, 0, { railroadDouble: true });
        const dice = [1, 2];
        const step = 3;
        const start = placeToLand(state, chanceFrom, step);
        state.chance = ["chance-05", ...state.chance.filter((id) => id !== "chance-05")];
        const before = state;
        let after = applyAction(state, { type: "roll", dice });
        assert.equal(after.phase, "card");
        after = applyAction(after, { type: "ackCard" });
        assert.equal(after.players[LANDER].position, dest);
        const passedGo = start + step >= 40 || dest < chanceFrom;
        assertMoney(`${sp.name} Chance x${count}`, before, after, charged, freshLog(before, after), passedGo);
        if (dest === index) assert.equal(charged, official);
      });
    }
  }

  for (const index of UTILITY_INDEXES) {
    const sp = SPACES[index];

    it(`${sp.name} one utility charges 4× dice`, () => {
      const state = game();
      give(state, OWNER, [index]);
      assertDisplayed(state, index, 4, `${sp.name} one`);
      const landed = land(state, index);
      assert.equal(landed.after.phase, "utilityRoll");
      const before = landed.after;
      const after = applyAction(before, { type: "utilityRoll", dice: UTILITY_DICE });
      const official = UTILITY_TOTAL * RULES.utilityMultiplierOne;
      assertMoney(`${sp.name} 4x`, before, after, official, freshLog(before, after), false);
    });

    it(`${sp.name} both utilities charge 10× dice`, () => {
      const state = game();
      give(state, OWNER, UTILITY_INDEXES);
      assertDisplayed(state, index, 10, `${sp.name} both`);
      const landed = land(state, index);
      assert.equal(landed.after.phase, "utilityRoll");
      const before = landed.after;
      const after = applyAction(before, { type: "utilityRoll", dice: UTILITY_DICE });
      const official = UTILITY_TOTAL * RULES.utilityMultiplierBoth;
      assertMoney(`${sp.name} 10x`, before, after, official, freshLog(before, after), false);
    });

    it(`${sp.name} Chance utility charges 10× dice`, () => {
      const state = game();
      give(state, OWNER, [index]);
      const chanceFrom = index === 12 ? 7 : 22;
      const dice = [1, 2];
      const step = 3;
      const start = placeToLand(state, chanceFrom, step);
      state.chance = ["chance-07", ...state.chance.filter((id) => id !== "chance-07")];
      let after = applyAction(state, { type: "roll", dice });
      assert.equal(after.phase, "card");
      after = applyAction(after, { type: "ackCard" });
      assert.equal(after.phase, "utilityRoll");
      assert.equal(after.players[LANDER].position, index === 12 ? 12 : 28);
      const dest = after.players[LANDER].position;
      const beforeRoll = after;
      after = applyAction(after, { type: "utilityRoll", dice: UTILITY_DICE });
      const official = UTILITY_TOTAL * RULES.utilityChanceMultiplier;
      const passedGo = start + step >= 40;
      if (dest !== index) {
        assertMoney(`${sp.name} Chance dest ${dest}`, beforeRoll, after, official, freshLog(beforeRoll, after), false);
        return;
      }
      assertMoney(`${sp.name} Chance 10x`, beforeRoll, after, official, freshLog(beforeRoll, after), false);
      void passedGo;
    });
  }
});
