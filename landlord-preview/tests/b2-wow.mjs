import { webkit, chromium } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";

function contrast(fg, bg) {
  const lum = (rgb) => {
    const c = rgb.map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const a = lum(fg);
  const b = lum(bg);
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return (hi + 0.05) / (lo + 0.05);
}

function parseRgb(text) {
  const m = text.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

async function run(engine, name) {
  const browser = await engine.launch();
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 }, hasTouch: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });

  const start = await page.evaluate(() => ({
    title: document.querySelector(".logo-shine")?.textContent || "",
    play: document.getElementById("start")?.textContent || "",
    cast: [...document.querySelectorAll(".cast-mini b")].map((el) => el.textContent),
    heroes: document.querySelectorAll(".token-hero svg").length,
    picks: document.querySelectorAll(".token-picks button").length,
    scroll: document.documentElement.scrollHeight > document.documentElement.clientHeight + 1,
  }));
  if (start.title !== "Landlord" || start.play !== "Play") throw new Error(name + " start screen " + JSON.stringify(start));
  if (start.cast.join() !== "Willa,Ned,Juniper") throw new Error(name + " cast " + start.cast);
  if (start.heroes < 3 || start.picks < 6) throw new Error(name + " token picking " + JSON.stringify(start));
  if (start.scroll) throw new Error(name + " start screen scrolled");

  const free = await page.evaluate(() => {
    const taken = new Set([...document.querySelectorAll(".player-card")].map((card, i) => card.querySelector(".token-picks button.on")?.dataset.token?.split(":")[1]));
    const btn = [...document.querySelectorAll('[data-token^="0:"]')].find((el) => !el.disabled && !taken.has(el.dataset.token.split(":")[1]));
    return btn?.dataset.token || "";
  });
  if (!free) throw new Error(name + " no free token");
  await page.click(`[data-token="${free}"]`);
  const picked = await page.evaluate(() => document.querySelector(".player-card .token-name")?.textContent || "");
  if (!picked) throw new Error(name + " token name missing");

  await page.click("#start");
  await page.waitForSelector("[data-act=roll]");
  await page.evaluate(() => window.__landlord.forceDice([2, 5]));
  await page.click("[data-act=roll]");
  await page.waitForSelector("#dice-total");
  const roll = await page.evaluate(() => {
    const readout = document.getElementById("dice-readout");
    const style = getComputedStyle(readout);
    return {
      total: document.getElementById("dice-total")?.textContent || "",
      color: style.color,
      bg: style.backgroundColor,
      doublesHidden: document.getElementById("doubles-call")?.hidden,
      skip: document.getElementById("skip-hint")?.hidden,
    };
  });
  if (roll.total !== "7") throw new Error(name + " dice total " + roll.total);
  const ratio = contrast(parseRgb(roll.color), parseRgb(roll.bg));
  if (ratio < 4.5) throw new Error(name + " readout contrast " + ratio);
  if (!roll.doublesHidden) throw new Error(name + " doubles shown on a plain roll");

  await page.waitForFunction(() => !window.__landlord.isMoving());
  if (await page.locator("#overlay [data-act=ackCard]").count()) await page.click("#overlay [data-act=ackCard]");
  await page.waitForFunction(() => !window.__landlord.isMoving());
  await page.waitForFunction(() => !document.getElementById("board").classList.contains("land-zoom"));
  if (await page.locator("#overlay [data-act=buy]").count()) await page.click("#overlay [data-act=buy]");
  await page.waitForFunction(() => !window.__landlord.isMoving());
  await page.waitForFunction(() => !document.querySelector(".board.land-zoom, .fx-stamp, .fx-house, .fx-hotel"));
  if (await page.locator("[data-act=endTurn]").count()) await page.click("[data-act=endTurn]");
  await page.waitForSelector("#pass-screen, #history-continue, [data-act=roll]");
  if (await page.locator("#history-continue").count()) await page.click("#history-continue");
  await page.waitForSelector("[data-act=roll]");

  await page.evaluate(() => window.__landlord.forceDice([4, 4]));
  await page.click("[data-act=roll]");
  const doubles = await page.evaluate(() => ({
    hidden: document.getElementById("doubles-call")?.hidden,
    text: document.getElementById("doubles-call")?.textContent || "",
    total: document.getElementById("dice-total")?.textContent || "",
  }));
  if (doubles.hidden || doubles.text !== "Doubles!" || doubles.total !== "8") {
    throw new Error(name + " doubles callout " + JSON.stringify(doubles));
  }

  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    s.players[s.currentIndex].position = 0;
    s.phase = "roll";
    s.pending = null;
    s.dice = null;
    s.extraRoll = false;
    api.redraw();
    api.forceDice([6, 6]);
  });
  await page.waitForFunction(() => !window.__landlord.isMoving() && !document.querySelector(".board.land-zoom, .fx-stamp, .fx-house, .fx-hotel"));
  await page.click("[data-act=roll]");
  const hint = await page.evaluate(() => document.getElementById("skip-hint")?.hidden);
  if (hint) throw new Error(name + " skip hint missing during the walk");
  await page.locator('[data-space="20"]').click({ force: true });
  await page.waitForFunction(() => !window.__landlord.isMoving());
  const afterSkip = await page.evaluate(() => document.getElementById("skip-hint")?.hidden);
  if (!afterSkip) throw new Error(name + " skip hint stayed after the walk");

  await page.reload({ waitUntil: "networkidle" });
  const resumed = await page.evaluate(() => ({
    setup: document.getElementById("setup")?.hidden,
    game: document.getElementById("game")?.hidden,
    start: !!document.getElementById("start"),
  }));
  if (!resumed.setup || resumed.game || resumed.start) throw new Error(name + " in-progress game did not resume " + JSON.stringify(resumed));
  if (errors.length) throw new Error(name + " console " + errors.join(" | "));
  await browser.close();
}

await run(webkit, "webkit");
await run(chromium, "chromium");
console.log("b2-wow ok");
