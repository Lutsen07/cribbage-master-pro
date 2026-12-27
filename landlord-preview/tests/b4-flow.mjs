import { webkit, chromium } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";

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
  });
  await page.waitForFunction(() => !window.__landlord.isMoving());
  await page.waitForFunction(() => !document.querySelector(".board.land-zoom, .fx-stamp, .fx-deed"));
  await page.click("#overlay [data-act=declineBuy]");
  await page.waitForFunction(() => !window.__landlord.isMoving());
  await page.waitForSelector("[data-auction-deed]");
  const auctionUi = await page.evaluate(() => ({
    stage: !!document.querySelector(".auction-stage"),
    chips: document.querySelectorAll(".bid-chip").length,
    bidButtons: document.querySelectorAll("[data-act=bid]").length,
    passButtons: document.querySelectorAll("[data-act=auctionPass]").length,
  }));
  if (!auctionUi.stage || auctionUi.chips < 1) throw new Error(name + " auction stage " + JSON.stringify(auctionUi));
  if (auctionUi.passButtons !== 1) throw new Error(name + " duplicate auction buttons " + JSON.stringify(auctionUi));
  const actionBids = await page.locator("#actions [data-act=bid], #actions [data-act=auctionPass]").count();
  if (actionBids) throw new Error(name + " auction buttons still in the action column");

  const beforeBid = await page.evaluate(() => window.__landlord.getState().players.map((p) => p.cash));
  await page.click("#overlay [data-act=bid]");
  await page.waitForFunction(() => window.__landlord.getState().auction?.highBid === 10);
  await page.waitForFunction(() => !window.__landlord.isMoving());
  while (await page.evaluate(() => window.__landlord.getState().phase === "auction")) {
    await page.waitForSelector("#overlay [data-act=auctionPass]");
    await page.click("#overlay [data-act=auctionPass]");
    await page.waitForFunction(() => !window.__landlord.isMoving());
  }
  const won = await page.evaluate(() => {
    const s = window.__landlord.getState();
    const owner = s.props[3].owner;
    return { owner, cash: s.players.map((p) => p.cash), phase: s.phase };
  });
  if (won.owner == null) throw new Error(name + " auction had no winner " + JSON.stringify(won));
  if (won.cash[won.owner] !== beforeBid[won.owner] - 10) throw new Error(name + " winner did not pay the bid " + JSON.stringify({ beforeBid, won }));

  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    s.props[12].owner = 0;
    s.players[0].cash = 1400;
    s.players[1].cash = 1500;
    s.currentIndex = 0;
    s.phase = "manage";
    s.pending = null;
    s.auction = null;
    api.redraw();
  });
  await page.click("[data-act=trade]");
  await page.waitForSelector("[data-trade-table]");
  const sides = await page.locator(".trade-side").count();
  if (sides !== 2) throw new Error(name + " trade table sides " + sides);
  await page.fill("#give-cash", "100");
  await page.click('[data-trade-prop="give:12"]');
  await page.click("#offer-trade");
  await page.waitForSelector("[data-trade-confirm]");
  const tokens = await page.locator("[data-trade-confirm] .pass-token").count();
  if (tokens !== 2) throw new Error(name + " trade confirm tokens " + tokens);
  await page.click('[data-act=confirmTrade][data-player="0"]');
  await page.click('[data-act=confirmTrade][data-player="1"]');
  await page.waitForFunction(() => window.__landlord.getState().phase !== "trade");
  const traded = await page.evaluate(() => {
    const s = window.__landlord.getState();
    return { owner: s.props[12].owner, cash0: s.players[0].cash, cash1: s.players[1].cash, phase: s.phase };
  });
  if (traded.owner !== 1 || traded.cash0 !== 1300 || traded.cash1 !== 1600) {
    throw new Error(name + " trade outcome " + JSON.stringify(traded));
  }

  await page.evaluate(() => {
    const api = window.__landlord;
    api.getState().phase = "manage";
    api.redraw();
    api.dispatch({ type: "endTurn" });
  });
  await page.waitForSelector("#pass-screen");
  const pass = await page.evaluate(() => ({
    text: document.getElementById("pass-screen")?.innerText || "",
    token: !!document.querySelector("#pass-screen .pass-token"),
    recap: document.getElementById("history-recap")?.innerText || "",
    color: getComputedStyle(document.getElementById("pass-screen")).boxShadow,
  }));
  if (!/Pass the iPad to Player 2/.test(pass.text) || !pass.token) throw new Error(name + " pass screen " + JSON.stringify(pass));
  if (!/Since your last turn/.test(pass.recap)) throw new Error(name + " recap hidden by pass screen " + JSON.stringify(pass));
  await page.click("#history-continue");
  if (await page.locator("#pass-screen").count()) throw new Error(name + " pass screen did not dismiss");

  await page.evaluate(() => {
    const api = window.__landlord;
    api.getState().phase = "manage";
    api.redraw();
  });
  await page.click("#settings");
  await page.click("#fewer-toggle");
  await page.click("[data-close]");
  await page.waitForFunction(() => window.__landlord.prefs().fewer);
  await page.evaluate(() => {
    const api = window.__landlord;
    api.getState().phase = "manage";
    api.redraw();
    api.dispatch({ type: "endTurn" });
  });
  await page.waitForSelector("#pass-screen");
  const quiet = await page.evaluate(() => {
    const layer = document.getElementById("history-layer");
    const screen = document.getElementById("pass-screen");
    return {
      still: layer?.classList.contains("still"),
      animation: getComputedStyle(screen).animationName,
      text: screen?.innerText || "",
    };
  });
  if (!quiet.still || (quiet.animation && quiet.animation !== "none")) {
    throw new Error(name + " pass screen ignored fewer animations " + JSON.stringify(quiet));
  }
  if (!/Pass the iPad to Player 3/.test(quiet.text)) throw new Error(name + " second pass " + JSON.stringify(quiet));
  await page.click("#pass-screen .pass-head");
  if (await page.locator("#pass-screen").count()) throw new Error(name + " one tap did not dismiss the pass screen");

  const scroll = await page.evaluate(() => document.documentElement.scrollHeight > document.documentElement.clientHeight + 1);
  if (scroll) throw new Error(name + " page scrolled");
  if (errors.length) throw new Error(name + " console " + errors.join(" | "));
  await browser.close();
}

await run(webkit, "webkit");
await run(chromium, "chromium");
console.log("b4-flow ok");
