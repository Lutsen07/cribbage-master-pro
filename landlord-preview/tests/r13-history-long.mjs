import { webkit, chromium } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";

async function run(engine, name, width, height) {
  const browser = await engine.launch();
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await page.click('[data-count="6"]');
  await page.click("#start");
  await page.waitForSelector("[data-act=roll]");
  await page.evaluate(() => {
    const api = window.__landlord;
    for (let turn = 0; turn < 5; turn++) {
      api.forceDice([1, 2]);
      api.dispatch({ type: "roll" });
      const s = api.getState();
      if (s.phase === "buy") api.dispatch({ type: "buy" });
      if (api.getState().phase === "card") api.dispatch({ type: "ackCard" });
      if (api.getState().phase === "auction") {
        while (api.getState().phase === "auction") api.dispatch({ type: "auctionPass" });
      }
      if (api.getState().extraRoll && api.getState().phase === "roll") {
        api.forceDice([1, 3]);
        api.dispatch({ type: "roll" });
        if (api.getState().phase === "buy") api.dispatch({ type: "buy" });
        if (api.getState().phase === "card") api.dispatch({ type: "ackCard" });
      }
      if (api.getState().phase === "manage") api.dispatch({ type: "endTurn" });
    }
    const s = api.getState();
    for (let i = 0; i < 24; i++) {
      s.history.push({
        seq: 1000 + i,
        turn: s.historyMeta.turn,
        turnPlayerId: 4,
        actorId: 4,
        actorName: "Player 5",
        kind: "note",
        text: `Extra recap line ${i + 1} so the list has to scroll`,
        amount: null,
      });
    }
    s.historyMeta.seq = 1024;
    api.redraw();
  });
  await page.waitForSelector("#history-continue");
  const view = await page.evaluate(() => {
    const card = document.getElementById("history-recap").getBoundingClientRect();
    const cont = document.getElementById("history-continue").getBoundingClientRect();
    const list = document.querySelector(".history-recap-list");
    return {
      players: window.__landlord.getState().players.length,
      continueInside: cont.top >= 0 && cont.bottom <= window.innerHeight && cont.height >= 44,
      cardInside: card.top >= 0 && card.bottom <= window.innerHeight + 1,
      listScrolls: list.scrollHeight > list.clientHeight + 1,
      overflow: getComputedStyle(list).overflowY,
      pageScroll: document.documentElement.scrollHeight > document.documentElement.clientHeight + 1
        || document.body.scrollHeight > document.body.clientHeight + 1,
    };
  });
  if (view.players !== 6) throw new Error(name + " not 6 players " + JSON.stringify(view));
  if (!view.continueInside || !view.cardInside) throw new Error(name + " continue off screen " + JSON.stringify(view));
  if (!view.listScrolls || (view.overflow !== "auto" && view.overflow !== "scroll")) throw new Error(name + " list does not scroll " + JSON.stringify(view));
  if (view.pageScroll) throw new Error(name + " page scrolled " + JSON.stringify(view));

  const list = page.locator(".history-recap-list");
  await list.evaluate((el) => { el.scrollTop = 40; });
  await page.waitForTimeout(50);
  if (!(await page.locator("#history-continue").count())) throw new Error(name + " scroll dismissed the recap");
  await page.click("#history-continue");
  if (await page.locator("#history-recap").count()) throw new Error(name + " continue did not dismiss");

  await page.click("#history-btn");
  await page.waitForSelector("[data-history-log]");
  const sheet = await page.evaluate(() => {
    const log = document.querySelector("[data-history-log]");
    const scroll = log.querySelector(".history-scroll");
    const box = log.getBoundingClientRect();
    return {
      inside: box.top >= 0 && box.bottom <= window.innerHeight + 1,
      turns: log.querySelectorAll("[data-turn]").length,
      pageScroll: document.documentElement.scrollHeight > document.documentElement.clientHeight + 1,
      canScroll: getComputedStyle(scroll).overflowY,
    };
  });
  if (!sheet.inside || sheet.turns < 1) throw new Error(name + " history sheet " + JSON.stringify(sheet));
  if (sheet.pageScroll) throw new Error(name + " history sheet scrolled the page");
  if (sheet.canScroll !== "auto" && sheet.canScroll !== "scroll") throw new Error(name + " history overflow " + sheet.canScroll);
  if (errors.length) throw new Error(name + " console " + errors.join(" | "));
  await browser.close();
}

for (const [w, h] of [[1024, 768], [1133, 670]]) {
  await run(webkit, "webkit " + w, w, h);
  await run(chromium, "chromium " + w, w, h);
}
console.log("r13-history-long ok");
