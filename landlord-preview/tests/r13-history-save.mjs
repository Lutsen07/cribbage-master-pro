import { webkit, chromium } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";
const KEY = "landlord-preview-save-v1";

async function run(engine, name) {
  const browser = await engine.launch();
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 }, hasTouch: true });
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
    api.dispatch({ type: "endTurn" });
  });
  const before = await page.evaluate((key) => {
    const raw = JSON.parse(localStorage.getItem(key));
    return { count: raw.history?.length || 0, version: raw.previewSaveVersion, buy: (raw.history || []).some((e) => e.kind === "buy") };
  }, KEY);
  if (!before.count || !before.buy) throw new Error(name + " history not saved " + JSON.stringify(before));
  if (before.version !== 2) throw new Error(name + " save version " + before.version);
  await page.reload({ waitUntil: "networkidle" });
  const after = await page.evaluate(() => window.__landlord.history().length);
  if (after !== before.count) throw new Error(name + " reload lost history " + before.count + " -> " + after);

  await page.evaluate((key) => {
    const raw = JSON.parse(localStorage.getItem(key));
    delete raw.history;
    delete raw.historyMeta;
    delete raw.previewSaveVersion;
    localStorage.setItem(key, JSON.stringify(raw));
  }, KEY);
  await page.reload({ waitUntil: "networkidle" });
  const old = await page.evaluate(() => ({
    history: window.__landlord.history(),
    phase: window.__landlord.getState()?.phase,
    players: window.__landlord.getState()?.players?.length,
  }));
  if (!Array.isArray(old.history) || old.history.length) throw new Error(name + " old save history " + JSON.stringify(old));
  if (!old.phase || old.players < 2) throw new Error(name + " old save failed " + JSON.stringify(old));
  if (errors.length) throw new Error(name + " console " + errors.join(" | "));
  await browser.close();
}

await run(webkit, "webkit");
await run(chromium, "chromium");
console.log("r13-history-save ok");
