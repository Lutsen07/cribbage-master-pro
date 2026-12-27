import { webkit, chromium } from "/tmp/pw/node_modules/playwright/index.mjs";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const liveRoot = join(tmpdir(), "landlord-live-save");
rmSync(liveRoot, { recursive: true, force: true });
mkdirSync(liveRoot, { recursive: true });
const archive = execFileSync("git", ["archive", "origin/main", "landlord"], { cwd: new URL("../..", import.meta.url).pathname });
execFileSync("tar", ["-x", "-C", liveRoot], { input: archive });

const liveServer = spawn("python3", ["-m", "http.server", "8791", "--directory", liveRoot], { stdio: "ignore" });
const newUrl = "http://127.0.0.1:8765/landlord/";

async function waitFor(url) {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("server did not start " + url);
}

function snapshot(state) {
  return {
    cash: state.players.map((p) => p.cash),
    positions: state.players.map((p) => p.position),
    owners: Object.fromEntries(Object.entries(state.props).map(([i, p]) => [i, p.owner])),
    houses: Object.fromEntries(Object.entries(state.props).map(([i, p]) => [i, p.houses])),
    turn: state.currentIndex,
    phase: state.phase,
  };
}

async function run(engine, name) {
  const browser = await engine.launch();
  const page = await browser.newPage({ viewport: { width: 1180, height: 820 }, hasTouch: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });

  await page.goto("http://127.0.0.1:8791/landlord/", { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await page.click("#start");
  await page.waitForFunction(() => window.__landlord?.getState);
  await page.evaluate(() => {
    const api = window.__landlord;
    api.getState().forcedDice = [[1, 2]];
    api.dispatch({ type: "roll" });
    if (api.getState().phase === "buy") api.dispatch({ type: "buy" });
    if (api.getState().phase === "manage") api.dispatch({ type: "endTurn" });
  });
  const saved = await page.evaluate(() => localStorage.getItem("landlord-save-v1"));
  if (!saved) throw new Error(name + " live landlord did not write landlord-save-v1");
  const before = snapshot(JSON.parse(saved));
  if (JSON.parse(saved).history) throw new Error(name + " live save unexpectedly already has history");

  await page.goto(newUrl, { waitUntil: "networkidle" });
  await page.evaluate((raw) => {
    localStorage.clear();
    localStorage.setItem("landlord-save-v1", raw);
  }, saved);
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__landlord?.getState()?.players?.length);
  const afterState = await page.evaluate(() => window.__landlord.getState());
  const after = snapshot(afterState);
  if (JSON.stringify(before) !== JSON.stringify(after)) {
    throw new Error(name + " migrated save changed the game " + JSON.stringify({ before, after }));
  }
  if (!Array.isArray(afterState.history) || afterState.history.length) {
    throw new Error(name + " migrated history " + JSON.stringify(afterState.history));
  }
  const key = await page.evaluate(() => window.__landlord.saveKey);
  if (key !== "landlord-save-v1") throw new Error(name + " save key " + key);
  if (errors.length) throw new Error(name + " console " + errors.join(" | "));
  await browser.close();
}

try {
  await waitFor("http://127.0.0.1:8791/landlord/");
  await run(webkit, "webkit");
  await run(chromium, "chromium");
  console.log("promote-save ok");
} finally {
  liveServer.kill();
}
