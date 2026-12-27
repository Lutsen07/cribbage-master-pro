import { webkit, chromium } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";
const KEY = url.includes("/landlord-preview/") ? "landlord-preview-save-v1" : "landlord-save-v1";

async function run(engine, name) {
  const browser = await engine.launch();
  const page = await browser.newPage({ viewport: { width: 1180, height: 820 }, hasTouch: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await page.click("#start");
  await page.waitForSelector("[data-act=roll]");
  await page.evaluate(() => {
    const api = window.__landlord;
    api.forceDice([1, 2]);
    api.dispatch({ type: "roll" });
    if (api.getState().phase === "buy") api.dispatch({ type: "buy" });
    if (api.getState().phase === "manage") api.dispatch({ type: "endTurn" });
  });
  await page.waitForFunction(() => window.__landlord.getState().phase === "roll");
  const seeded = await page.evaluate((key) => {
    const raw = JSON.parse(localStorage.getItem(key));
    return { phase: raw.phase, turn: raw.historyMeta?.turn || 1 };
  }, KEY);
  if (seeded.phase !== "roll" || seeded.turn < 2) throw new Error(name + " seed was not a later roll " + JSON.stringify(seeded));

  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector("[data-resume-card]");
  const blocked = await page.evaluate(() => {
    const btn = document.getElementById("resume-continue");
    const r = btn.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const layer = document.getElementById("history-layer");
    return {
      passVisible: !layer.hidden && layer.dataset.mode === "pass",
      hitContinue: !!hit?.closest("#resume-continue"),
      hit: hit?.id || hit?.className || hit?.tagName,
    };
  });
  if (blocked.passVisible || !blocked.hitContinue) {
    throw new Error(name + " pass layer covered Continue " + JSON.stringify(blocked));
  }

  await page.click("#resume-continue");
  await page.waitForSelector("[data-act=roll]", { timeout: 2000 });
  const after = await page.evaluate(() => ({
    resume: !!document.querySelector("[data-resume-card]"),
    pass: !document.getElementById("history-layer").hidden,
    roll: !!document.querySelector("[data-act=roll]"),
    phase: window.__landlord.getState().phase,
  }));
  if (after.resume || after.pass || !after.roll || after.phase !== "roll") {
    throw new Error(name + " Continue did not reach Roll " + JSON.stringify(after));
  }
  if (errors.length) throw new Error(name + " console " + errors.join(" | "));
  await browser.close();
}

await run(webkit, "webkit");
await run(chromium, "chromium");
console.log("resume-continue ok");
