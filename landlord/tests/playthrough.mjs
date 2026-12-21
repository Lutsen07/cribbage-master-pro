import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";
import fs from "node:fs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord/";
const out = "/opt/cursor/artifacts";
fs.mkdirSync(out, { recursive: true });

const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: 1180, height: 820 }, hasTouch: true });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });

const st = () => page.evaluate(() => window.__landlord.getState());
const force = (dice) => page.evaluate((d) => window.__landlord.forceDice(d), dice);
const shot = (name) => page.screenshot({ path: `${out}/${name}` });

await page.goto(url, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.removeItem("landlord-save-v1"));
await page.reload({ waitUntil: "networkidle" });
await page.click("#start");
await shot("landlord-final-setup-1180.png");

// Buy Baltic, then Player 2 pays rent.
await force([1, 2]);
await page.click("[data-act=roll]");
await page.locator("[data-buy-deed] [data-act=buy]").click();
await page.click("[data-act=endTurn]");
await force([1, 2]);
await page.click("[data-act=roll]");
const rentLog = await page.locator(".pay-log").innerText();
if (!rentLog.includes("rent for Baltic Avenue")) throw new Error("rent log missing: " + rentLog);

// Auction: Player 2 declines the next unowned landing if one appears; otherwise force a decline on this turn's buy.
await page.click("[data-act=endTurn]");
await force([1, 4]);
await page.click("[data-act=roll]");
let s = await st();
if (s.phase === "buy") {
  await page.locator("[data-buy-deed] [data-act=declineBuy]").click();
  await page.waitForSelector("[data-act=auctionPass]");
  await shot("landlord-final-auction-1180.png");
  while ((await st()).phase === "auction") await page.click("[data-act=auctionPass]");
}

// Card, jail, mortgage, trade, build as the script reaches them.
let sawCard = false;
let sawJail = false;
let sawMortgage = false;
let sawTrade = false;
let sawBuild = false;
for (let i = 0; i < 80; i++) {
  s = await st();
  if (s.phase === "card") {
    sawCard = true;
    if (i < 40) await shot("landlord-final-card-1180.png");
    await page.locator(".overlay [data-act=ackCard]").click();
  } else if (s.phase === "jail") {
    sawJail = true;
    await page.click("[data-act=jailRoll]");
  } else if (s.phase === "roll") {
    await force(i % 2 ? [2, 3] : [1, 4]);
    await page.click("[data-act=roll]");
  } else if (s.phase === "buy") {
    const buy = page.locator("[data-buy-deed] [data-act=buy]");
    if (await buy.count()) await buy.click();
    else await page.locator("[data-buy-deed] [data-act=declineBuy]").click();
  } else if (s.phase === "auction") {
    await page.click("[data-act=auctionPass]");
  } else if (s.phase === "utilityRoll") {
    await force([1, 2]);
    await page.click("[data-act=utilityRoll]");
  } else if (s.phase === "manage") {
    if (!sawMortgage && await page.locator("[data-act=manage]").count()) {
      await page.click("[data-act=manage]");
      const mort = page.locator("[data-mortgage]").first();
      if (await mort.count()) {
        await mort.click();
        sawMortgage = true;
      }
      const build = page.locator("[data-build]:not([disabled])").first();
      if (await build.count()) {
        await build.click();
        sawBuild = true;
      }
      await page.click("[data-close]");
    }
    if (!sawTrade && await page.locator("[data-act=trade]").count()) {
      await page.click("[data-act=trade]");
      await shot("landlord-final-trade-1180.png");
      await page.click("[data-close]");
      sawTrade = true;
    }
    if ((await st()).phase === "manage") await page.click("[data-act=endTurn]");
  } else if (s.phase === "debt" || s.phase === "gameover") {
    break;
  } else break;
}

// Reload mid-game.
const before = await st();
await page.reload({ waitUntil: "networkidle" });
const after = await st();
if (after.players[0].cash !== before.players[0].cash || after.players[1].position !== before.players[1].position) {
  throw new Error("reload did not resume");
}

// Finish to a winner through the UI.
for (let i = 0; i < 500; i++) {
  s = await st();
  if (s.phase === "gameover") break;
  if (s.phase === "roll") {
    await force([3, 4]);
    await page.click("[data-act=roll]");
  } else if (s.phase === "buy") {
    const buy = page.locator("[data-buy-deed] [data-act=buy]");
    if (await buy.count()) await buy.click();
    else await page.locator("[data-buy-deed] [data-act=declineBuy]").click();
  } else if (s.phase === "auction") {
    const bid = page.locator("[data-act=bid]").first();
    if (await bid.count() && await bid.isEnabled()) await bid.click();
    else await page.click("[data-act=auctionPass]");
  } else if (s.phase === "card") await page.locator(".overlay [data-act=ackCard]").click();
  else if (s.phase === "jail") await page.click("[data-act=jailRoll]");
  else if (s.phase === "utilityRoll") {
    await force([2, 3]);
    await page.click("[data-act=utilityRoll]");
  } else if (s.phase === "manage") {
    await page.click("[data-act=endTurn]");
  } else if (s.phase === "debt") {
    if (await page.locator("[data-act=raise]").count()) {
      await page.click("[data-act=raise]");
      const sell = page.locator("[data-sell]:not([disabled])").first();
      if (await sell.count()) await sell.click();
      const mort = page.locator("[data-mortgage]").first();
      if (await mort.count()) await mort.click();
      await page.click("[data-close]");
    }
    const pay = page.locator("[data-act=payDebt]");
    if (await pay.count() && await pay.isEnabled()) await pay.click();
    else if (await page.locator("[data-act=bankrupt]").count() && await page.locator("[data-act=bankrupt]").isEnabled()) {
      await page.click("[data-act=bankrupt]");
    } else break;
  } else break;
}

s = await st();
if (s.phase === "gameover") await shot("landlord-final-winner-1180.png");
await shot("landlord-final-board-1180.png");
console.log(JSON.stringify({
  errors,
  phase: s.phase,
  winner: s.winnerId,
  sawCard,
  sawJail,
  sawMortgage,
  sawTrade,
  sawBuild,
}, null, 2));
await browser.close();
if (errors.length) process.exit(2);
if (s.phase !== "gameover") process.exit(3);
