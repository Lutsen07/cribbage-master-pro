#!/usr/bin/env node
/**
 * Tiny self-check for the Landlord audit suite.
 * No dependencies. Exit 0 on success, 1 on failure.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const errors = [];

function load(name) {
  const raw = fs.readFileSync(path.join(dir, name), "utf8");
  try {
    return JSON.parse(raw);
  } catch (err) {
    errors.push(`${name} does not parse: ${err.message}`);
    return null;
  }
}

const ref = load("reference-data.json");
const pack = load("scenarios.json");

if (ref) {
  if (!Array.isArray(ref.spaces) || ref.spaces.length !== 40) {
    errors.push(`board must have 40 spaces, found ${ref.spaces?.length}`);
  } else {
    ref.spaces.forEach((sp, i) => {
      if (sp.index !== i) errors.push(`space index mismatch at ${i}`);
    });
    if (ref.spaces[0].name !== "GO") errors.push("space 0 must be GO");
    if (ref.spaces[39].name !== "Boardwalk") errors.push("space 39 must be Boardwalk");
  }
  if (!Array.isArray(ref.chance) || ref.chance.length !== 16) {
    errors.push(`Chance deck must have 16 cards, found ${ref.chance?.length}`);
  }
  if (!Array.isArray(ref.communityChest) || ref.communityChest.length !== 16) {
    errors.push(`Community Chest deck must have 16 cards, found ${ref.communityChest?.length}`);
  }
  if (ref.bank?.houses !== 32 || ref.bank?.hotels !== 12) {
    errors.push("bank must hold 32 houses and 12 hotels");
  }
  if (ref.bank?.startingCash !== 1500 || ref.bank?.goSalary !== 200) {
    errors.push("starting cash must be 1500 and GO salary 200");
  }
}

if (pack) {
  const scenarios = pack.scenarios;
  if (!Array.isArray(scenarios) || scenarios.length < 150) {
    errors.push(`need 150+ scenarios, found ${scenarios?.length}`);
  }
  const ids = new Set();
  const cardIds = new Set([
    ...(ref?.chance || []).map((c) => c.id),
    ...(ref?.communityChest || []).map((c) => c.id),
  ]);
  const drawn = new Set();

  for (const sc of scenarios || []) {
    if (!sc.id || ids.has(sc.id)) errors.push(`duplicate or missing scenario id: ${sc.id}`);
    ids.add(sc.id);
    if (!sc.rule) errors.push(`${sc.id} missing rule citation`);
    if (!sc.setup || !sc.expected) errors.push(`${sc.id} missing setup or expected`);

    for (const action of sc.actions || []) {
      if (action.type === "drawCard") drawn.add(action.cardId);
      if (action.dice) {
        if (action.dice.length !== 2 || action.dice.some((d) => d < 1 || d > 6)) {
          errors.push(`${sc.id} has invalid dice ${JSON.stringify(action.dice)}`);
        }
      }
    }

    if (sc.moneyComputable) {
      const start = Object.fromEntries((sc.setup.players || []).map((p) => [p.id, p.cash]));
      const end = Object.fromEntries((sc.expected.players || []).map((p) => [p.id, p.cash]));
      const delta = Object.fromEntries(Object.keys(start).map((id) => [id, 0]));
      for (const row of sc.ledger || []) {
        if (!(row.player in delta)) {
          errors.push(`${sc.id} ledger mentions unknown player ${row.player}`);
          continue;
        }
        delta[row.player] += row.delta;
      }
      for (const id of Object.keys(start)) {
        const computed = start[id] + delta[id];
        if (computed !== end[id]) {
          errors.push(`${sc.id} cash mismatch for ${id}: start ${start[id]} + ledger ${delta[id]} = ${computed}, expected ${end[id]}`);
        }
        if (end[id] < 0) errors.push(`${sc.id} expected negative cash for ${id}`);
      }
    }
  }

  for (const id of cardIds) {
    if (!drawn.has(id)) errors.push(`no scenario draws card ${id}`);
  }
}

if (errors.length) {
  console.error(`FAIL (${errors.length})`);
  for (const e of errors) console.error(" -", e);
  process.exit(1);
}

console.log("PASS");
console.log(`spaces=${ref.spaces.length} chance=${ref.chance.length} communityChest=${ref.communityChest.length} scenarios=${pack.scenarios.length}`);
