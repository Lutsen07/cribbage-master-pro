import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createGame, applyAction, snapshot } from "./adapter.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const pack = JSON.parse(fs.readFileSync(path.join(dir, "scenarios.json"), "utf8"));

const fields = [
  "ownership",
  "buildings",
  "mortgages",
  "bankHouses",
  "bankHotels",
  "pot",
  "freeParkingRule",
  "winner",
  "currentPlayer",
  "doublesCount",
  "pendingBuy",
  "pendingAuction",
];

function same(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

let pass = 0;
const failures = [];

for (const sc of pack.scenarios) {
  try {
    let state = createGame(sc.setup);
    for (const action of sc.actions) state = applyAction(state, action);
    const got = snapshot(state);
    const problems = [];
    for (const exp of sc.expected.players) {
      const g = got.players.find((p) => p.id === exp.id);
      for (const key of ["cash", "position", "inJail", "jailTurns", "bankrupt"]) {
        if (g[key] !== exp[key]) problems.push(`${exp.id}.${key} got ${g[key]} expected ${exp[key]}`);
      }
      if (!same(g.heldCards, exp.heldCards || [])) problems.push(`${exp.id}.heldCards got ${g.heldCards} expected ${exp.heldCards}`);
    }
    for (const key of fields) {
      if (key in sc.expected && !same(got[key], sc.expected[key])) {
        problems.push(`${key} got ${JSON.stringify(got[key])} expected ${JSON.stringify(sc.expected[key])}`);
      }
    }
    if (problems.length) failures.push({ id: sc.id, problems });
    else pass += 1;
  } catch (err) {
    failures.push({ id: sc.id, problems: [err.message] });
  }
}

console.log(`audit scenarios: ${pass} passed, ${failures.length} failed, ${pack.scenarios.length} total`);
for (const f of failures.slice(0, 25)) {
  console.log(f.id + ": " + f.problems.join(" | "));
}
if (failures.length) process.exit(1);
