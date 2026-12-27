import { webkit, chromium } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";

async function start(page) {
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await page.click("#start");
  await page.waitForSelector("[data-act=roll]");
  await page.waitForFunction(() => !window.__landlord.isMoving());
}

async function run(engine, name) {
  const browser = await engine.launch();
  const page = await browser.newPage({ viewport: { width: 1180, height: 820 }, hasTouch: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await start(page);

  await page.evaluate(() => {
    const api = window.__landlord;
    api.getState().players[0].position = 0;
    api.forceDice([1, 2]);
    api.dispatch({ type: "roll" });
  });
  await page.waitForSelector(".fx-deed, .board.land-zoom", { timeout: 4000 }).catch(() => {});
  await page.waitForFunction(() => !window.__landlord.isMoving());
  if (await page.locator("#overlay [data-act=buy]").count()) {
    await page.click("#overlay [data-act=buy]");
    await page.waitForSelector(".fx-stamp, .fx-deed", { timeout: 2000 });
  }

  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    s.props[1].owner = 0;
    s.props[3].owner = 0;
    s.props[1].houses = 0;
    s.props[3].houses = 0;
    s.phase = "manage";
    s.pending = null;
    api.redraw();
    api.dispatch({ type: "build", playerId: 0, spaceIndex: 1 });
  });
  await page.waitForSelector(".fx-house", { timeout: 2000 });
  await page.click("#history-btn");
  await page.waitForSelector("[data-history-log]");
  const stack = await page.evaluate(() => {
    const sheet = document.querySelector("[data-history-log]").getBoundingClientRect();
    const hit = document.elementFromPoint(sheet.left + sheet.width / 2, sheet.top + sheet.height / 2);
    return {
      historyZ: Number(getComputedStyle(document.getElementById("history-layer")).zIndex),
      fxZ: Number(getComputedStyle(document.getElementById("fx-layer")).zIndex),
      hitHistory: !!hit?.closest("#history-layer"),
    };
  });
  if (!(stack.historyZ > stack.fxZ) || !stack.hitHistory) throw new Error(name + " history under animation " + JSON.stringify(stack));
  await page.keyboard.press("Escape");

  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    s.players[1].position = 1;
    s.props[1].owner = 0;
    s.currentIndex = 1;
    s.phase = "roll";
    s.pending = null;
    s.dice = null;
    api.redraw();
    api.forceDice([1, 2]);
    api.dispatch({ type: "roll" });
  });
  const rentSeen = await page.waitForSelector(".fx-rent-amount, .fx-coin", { timeout: 4000 }).then(() => true).catch(() => false);
  if (!rentSeen) throw new Error(name + " rent moment missing");

  await page.waitForFunction(() => !document.querySelector("#fx-layer .fx-coin, #fx-layer .fx-deed, #fx-layer .fx-house, .board.land-zoom"));
  await page.click("#settings");
  await page.click("#fewer-toggle");
  await page.click("[data-close]");
  await page.waitForFunction(() => window.__landlord.prefs().fewer);
  await page.evaluate(() => {
    window.__landlord.forceDice([1, 2]);
    window.__landlord.dispatch({ type: "roll" });
  });
  await page.waitForTimeout(200);
  const quiet = await page.evaluate(() => !document.querySelector(".fx-deed, .board.land-zoom"));
  if (!quiet) throw new Error(name + " fewer animations still played a landing moment");

  const scroll = await page.evaluate(() => document.documentElement.scrollHeight > document.documentElement.clientHeight + 1);
  if (scroll) throw new Error(name + " page scrolled");
  if (errors.length) throw new Error(name + " console " + errors.join(" | "));
  await browser.close();
}

await run(webkit, "webkit");
await run(chromium, "chromium");
console.log("b3-moments ok");
