import { webkit, chromium } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";

async function open(engine, width, height) {
  const browser = await engine.launch();
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await page.click("#start");
  await page.waitForSelector("[data-act=roll]");
  return { browser, page, errors };
}

async function run(engine, name) {
  {
    const { browser, page, errors } = await open(engine, 1024, 768);
    const layout = await page.evaluate(() => {
      const corners = [20, 30].map((i) => {
        const g = document.querySelector(`[data-space="${i}"] .glyph`);
        const r = g.getBoundingClientRect();
        return { i, w: Math.round(r.width), h: Math.round(r.height) };
      });
      const space = document.querySelector('[data-space="25"]');
      const box = space.getBoundingClientRect();
      const price = space.querySelector(".pr").getBoundingClientRect();
      return {
        corners,
        boGap: Math.round(box.bottom - price.bottom),
        pageScroll: document.documentElement.scrollHeight > document.documentElement.clientHeight + 1,
      };
    });
    if (layout.corners.some((c) => c.w < 36 || c.h < 36)) throw new Error(name + " empty corner icon " + JSON.stringify(layout.corners));
    if (layout.boGap > 8) throw new Error(name + " B&O price gap " + layout.boGap);
    await page.evaluate(() => {
      window.__landlord.getState().players[0].position = 25;
      window.__landlord.redraw();
    });
    const clear = await page.evaluate(() => {
      const space = document.querySelector('[data-space="25"]');
      const price = space.querySelector(".pr").getBoundingClientRect();
      const token = space.querySelector(".piece").getBoundingClientRect();
      return token.top - price.bottom;
    });
    if (clear < 4) throw new Error(name + " B&O token clearance " + clear);
    await page.evaluate(() => {
      const api = window.__landlord;
      const s = api.getState();
      s.players[0].position = 0;
      s.phase = "manage";
      api.redraw();
      api.dispatch({ type: "proposeTrade", fromId: 0, toId: 1, give: { cash: 10, properties: [], cards: [] }, want: { cash: 0, properties: [], cards: [] } });
    });
    const diceText = await page.evaluate(() => document.getElementById("dice-readout")?.textContent || "");
    if (/Tap the dice to roll/.test(diceText)) throw new Error(name + " dice still invite a roll during trade: " + diceText);
    if (layout.pageScroll) throw new Error(name + " page scrolled");
    if (errors.length) throw new Error(name + " console " + errors.join(" | "));
    await browser.close();
  }

  {
    const { browser, page, errors } = await open(engine, 1180, 820);
    await page.evaluate(() => {
      const api = window.__landlord;
      api.forceDice([1, 2]);
      api.dispatch({ type: "roll" });
      if (api.getState().phase === "buy") api.dispatch({ type: "buy" });
      api.dispatch({ type: "endTurn" });
      api.redraw();
    });
    await page.waitForSelector("#history-recap");
    const focused = await page.evaluate(() => document.activeElement?.id || "");
    if (focused !== "history-continue") throw new Error(name + " continue not focused " + focused);
    await page.click("#history-continue");
    await page.reload({ waitUntil: "networkidle" });
    if (await page.locator("#resume-continue").count()) await page.click("#resume-continue");
    await page.waitForSelector("[data-act=roll]");
    await page.waitForTimeout(200);
    if (await page.locator("#history-recap").count()) throw new Error(name + " dismissed recap returned after reload");
    const seen = await page.evaluate(() => window.__landlord.getState().historyMeta.recapSeenTurn);
    if (seen !== 2) throw new Error(name + " recapSeenTurn " + seen);

    await page.click("#history-btn");
    await page.waitForSelector("[data-history-log]");
    await page.keyboard.press("Escape");
    if (await page.locator("[data-history-log]").count()) throw new Error(name + " Escape did not close History");
    const scroll = await page.evaluate(() => document.documentElement.scrollHeight > document.documentElement.clientHeight + 1);
    if (scroll) throw new Error(name + " page scrolled at 1180");
    if (errors.length) throw new Error(name + " console " + errors.join(" | "));
    await browser.close();
  }
}

await run(webkit, "webkit");
await run(chromium, "chromium");
console.log("b1-improvements ok");
