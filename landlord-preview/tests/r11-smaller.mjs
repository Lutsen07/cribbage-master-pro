import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";
const browser = await webkit.launch();
const errors = [];

async function open(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => {
    localStorage.removeItem("landlord-preview-save-v1");
    localStorage.removeItem("landlord-preview-prefs");
  });
  await page.reload({ waitUntil: "networkidle" });
  return page;
}

{
  const page = await open(1133, 670);
  const taps = await page.evaluate(() => {
    const box = (el) => {
      const r = el.getBoundingClientRect();
      return { w: r.width, h: r.height };
    };
    return {
      tokens: [...document.querySelectorAll(".title-screen .token-picks button")].map(box),
      icons: [...document.querySelectorAll(".title-screen .token-picks svg")].map(box),
      counts: [...document.querySelectorAll(".count-row button")].map(box),
      names: [...document.querySelectorAll(".player-card input")].map(box),
    };
  });
  if (taps.tokens.some((t) => t.w < 44 || t.h < 44)) throw new Error("token hit area " + JSON.stringify(taps.tokens));
  if (taps.icons.some((t) => t.w > 26 || t.h > 26)) throw new Error("token icon grew " + JSON.stringify(taps.icons));
  if (taps.counts.some((t) => t.h < 44)) throw new Error("count buttons " + JSON.stringify(taps.counts));
  if (taps.names.some((t) => t.h < 44)) throw new Error("name inputs " + JSON.stringify(taps.names));
  await page.click("#start");
  await page.waitForSelector("#settings");
  const gameTaps = await page.evaluate(() => {
    const box = (el) => {
      const r = el.getBoundingClientRect();
      return { w: r.width, h: r.height };
    };
    return { settings: box(document.getElementById("settings")), neu: box(document.getElementById("new-game")) };
  });
  if (gameTaps.settings.h < 44 || gameTaps.neu.h < 44) throw new Error("settings taps " + JSON.stringify(gameTaps));
  await page.close();
}

{
  const page = await open(1180, 820);
  await page.click("#start");
  await page.waitForSelector("[data-act=roll]");
  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    const debtor = s.players[s.currentIndex];
    debtor.cash = 0;
    s.phase = "debt";
    s.debt = { debtorId: debtor.id, creditorId: "bank", amount: 200, reason: "Income Tax", potFee: true, paid: 0 };
    api.redraw();
    api.dispatch({ type: "bankrupt" });
  });
  await page.waitForTimeout(250);
  const bust = await page.evaluate(() => ({
    phase: window.__landlord.getState().phase,
    current: window.__landlord.getState().players[window.__landlord.getState().currentIndex].name,
    bankrupt: window.__landlord.getState().players[window.__landlord.getState().currentIndex].bankrupt,
    banner: document.querySelector(".banner .who")?.textContent || "",
    prompt: document.getElementById("prompt")?.textContent || "",
    end: !!document.querySelector("[data-act=endTurn]"),
    build: !!document.querySelector("[data-act=manage]"),
  }));
  if (!bust.bankrupt) throw new Error("bankruptcy did not leave the out player current " + JSON.stringify(bust));
  if (bust.banner !== "Player 1 is out. Tap End turn.") throw new Error("bankruptcy banner " + JSON.stringify(bust));
  if (!/Player 1 is out\. Tap End turn\./.test(bust.prompt)) throw new Error("bankruptcy prompt " + JSON.stringify(bust));
  if (!bust.end || bust.build) throw new Error("bankruptcy actions " + JSON.stringify(bust));
  await page.click("[data-act=endTurn]");
  await page.waitForTimeout(150);
  const next = await page.evaluate(() => ({
    current: window.__landlord.getState().currentIndex,
    banner: document.querySelector(".banner .who")?.textContent || "",
  }));
  if (next.current === 0) throw new Error("End turn did not advance after bankruptcy " + JSON.stringify(next));
  if (!/Pass the iPad to Player 2/.test(next.banner)) throw new Error("next banner " + JSON.stringify(next));
  await page.close();
}

{
  const page = await open(1180, 820);
  await page.click("#start");
  await page.waitForSelector("[data-act=roll]");
  await page.waitForFunction(() => !window.__landlord.isMoving());
  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    s.phase = "roll";
    s.extraRoll = true;
    api.redraw();
  });
  await page.waitForFunction(() => !window.__landlord.isMoving());
  const doubles = await page.evaluate(() => document.getElementById("prompt")?.textContent || "");
  if (doubles !== "Player 1 rolled doubles. Roll again.") throw new Error("doubles prompt " + doubles);
  await page.close();
}

{
  const page = await open(1180, 820);
  await page.click("#start");
  await page.waitForSelector("[data-act=roll]");
  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    s.props[1].owner = 0;
    s.props[1].houses = 1;
    s.props[3].owner = 0;
    s.props[3].houses = 2;
    s.props[5].owner = 0;
    s.props[12].owner = 0;
    s.phase = "manage";
    api.redraw();
  });
  await page.click('.prow[data-player="0"]');
  const holdings = await page.evaluate(() => document.getElementById("overlay")?.innerText || "");
  if (!/1 house/.test(holdings) || /1 houses/.test(holdings)) throw new Error("singular house " + holdings);
  if (!/2 houses/.test(holdings)) throw new Error("plural houses " + holdings);
  if (/Reading Railroad[\s\S]*No buildings/.test(holdings) || /Electric Company[\s\S]*No buildings/.test(holdings)) {
    throw new Error("railroad or utility said No buildings " + holdings);
  }
  await page.click("[data-close]");
  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    for (const i of Object.keys(s.props)) s.props[i].owner = null;
    api.redraw();
  });
  await page.click("[data-act=manage]");
  const empty = await page.evaluate(() => document.getElementById("overlay")?.innerText || "");
  if (!/No properties yet/.test(empty)) throw new Error("empty manage sheet " + empty);
  await page.click("[data-close]");
  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    s.props[1].owner = 0;
    s.props[1].houses = 2;
    api.redraw();
  });
  await page.click("[data-act=manage]");
  const row = await page.evaluate(() => {
    const item = document.querySelector(".manage-row");
    return {
      text: item?.innerText || "",
      strip: !!item?.querySelector(".manage-strip"),
      color: item ? getComputedStyle(item.querySelector(".manage-strip")).backgroundColor : "",
    };
  });
  if (!/2 houses/.test(row.text) || !row.strip) throw new Error("manage row " + JSON.stringify(row));
  await page.close();
}

{
  const page = await open(1180, 820);
  await page.click("#start");
  await page.waitForSelector("[data-act=roll]");
  await page.evaluate(() => {
    const api = window.__landlord;
    api.getState().players[0].position = 1;
    api.getState().phase = "roll";
    api.forceDice([1, 0]);
    api.redraw();
  });
  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    s.phase = "auction";
    s.auction = {
      spaceIndex: 1,
      reason: "declined",
      highBid: 0,
      highBidder: null,
      passed: [],
      order: s.players.map((p) => p.id),
      turn: 0,
      minBid: 10,
    };
    api.redraw();
  });
  const auction = await page.evaluate(() => [...document.querySelectorAll("#actions button")].map((b) => b.textContent.trim()));
  if (auction.some((t) => /Bid \$19/.test(t))) throw new Error("auction still offers $19 " + JSON.stringify(auction));
  if (!auction.includes("Bid $10") || !auction.includes("+$10") || !auction.includes("+$50")) {
    throw new Error("auction round steps " + JSON.stringify(auction));
  }
  await page.close();
}

await browser.close();
if (errors.length) throw new Error(errors.join("\n"));
console.log("r11 smaller ok");
