import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deserialize, migrate, serialize, SCHEMA_VERSION } from "../js/engine.js";

const dir = path.dirname(fileURLToPath(import.meta.url));
const fixture = fs.readFileSync(path.join(dir, "fixtures/save-v1-current.json"), "utf8");
const liveFixture = fs.readFileSync(path.join(dir, "fixtures/save-2274cf2.json"), "utf8");

describe("save migration", () => {
  it("loads a save from the current build and keeps the in-progress game", () => {
    const state = deserialize(fixture);
    assert.equal(state.phase, "manage");
    assert.equal(state.players[0].cash, 1440);
    assert.equal(state.players[0].position, 3);
    assert.equal(state.props[3].owner, 0);
    assert.equal(state.schemaVersion, SCHEMA_VERSION);
    const again = deserialize(serialize(state));
    assert.equal(again.players[0].cash, 1440);
    assert.equal(again.props[3].owner, 0);
  });

  it("loads a save written by the 2274cf2 build", () => {
    const state = deserialize(liveFixture);
    assert.equal(state.schemaVersion, SCHEMA_VERSION);
    assert.equal(state.players[0].name, "Player 1");
    assert.equal(state.players.length, 2);
    assert.ok(state.phase);
    const again = deserialize(serialize(state));
    assert.equal(again.players[0].cash, state.players[0].cash);
    assert.equal(again.players[0].position, state.players[0].position);
  });

  it("fills defaults for a save with missing fields and resumes", () => {
    const partial = JSON.parse(fixture);
    delete partial.rollNote;
    delete partial.pot;
    delete partial.schemaVersion;
    delete partial.players[1].jailCards;
    delete partial.settings;
    const state = migrate(partial);
    assert.equal(state.rollNote, "");
    assert.equal(state.pot, 0);
    assert.deepEqual(state.players[1].jailCards, []);
    assert.equal(state.settings.freeParkingPot, false);
    assert.equal(state.phase, "manage");
    assert.equal(state.players[0].cash, 1440);
    assert.equal(state.schemaVersion, SCHEMA_VERSION);
  });
});
