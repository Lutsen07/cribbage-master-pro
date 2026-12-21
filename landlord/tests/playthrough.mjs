import { webkit } from "playwright";
import fs from "node:fs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord/";
const out = "/opt/cursor/artifacts";
fs.mkdirSync(out, { recursive: true });

const browser = await webkit.launch();
const context = await browser.newContext({
  viewport: { width: 1180, height: 820 },
  hasTouch: true,
  isMobile: true,
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (err) => errors.push(String(err)));
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});

async function shot(name) {
  await page.screenshot({ path: `${out}/${name}.png` });
}

async function state() {
  return page.evaluate(() => window.__landlord.getState());
}

async function force(pair) {
  await page.evaluate((dice) => window.__landlord.forceDice(dice), pair);
}

async function settleSoft() {
  for (let i = 0; i < 8; i++) {
    const s = await state();
    if (s.phase === "card") await page.locator(".overlay [data-act=ackCard]").click();
    else if (s.phase === "utilityRoll") {
      await force([2, 3]);
      await page.locator("[data-act=utilityRoll]").click();
    } else break;
  }
}

await page.goto(url, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.removeItem("landlord-save-v1"));
await page.reload({ waitUntil: "networkidle" });
await page.waitForSelector("#start");
await shot("landlord-setup-1180");

await page.click("#start");
await page.waitForSelector("[data-act=roll]");
await shot("landlord-board-turn-roll-1180");

// Player 1 buys Baltic.
await force([1, 2]);
await page.click("[data-act=roll]");
await page.waitForSelector("[data-act=buy]");
await page.click("[data-act=buy]");
await page.click("[data-act=endTurn]");

// Player 2 declines Mediterranean so it goes to auction.
await force([1, 0 + 0]);
// 1+? need sum 1. Use 1 and... dice must be 1-6. From GO, sum 1 is impossible with two dice.
// Player 2 is on GO. Roll 1+2 to Baltic, which player 1 owns, to pay rent.
await force([1, 2]);
await page.click("[data-act=roll]");
await settleSoft();
let s = await state();
if (s.players[1].cash >= 1500) throw new Error("rent was not collected");
if (s.phase === "manage" || s.phase === "roll") {
  if (s.phase === "roll") {
    /* doubles */
  } else await page.click("[data-act=endTurn]");
}

// Continue until someone can decline an unowned property, or force player 3 onto an unowned space.
s = await state();
if (s.phase === "roll" && s.currentIndex === 2) {
  await force([1, 2]);
  await page.click("[data-act=roll]");
  await settleSoft();
}
s = await state();
if (s.phase === "buy") {
  await page.click("[data-act=declineBuy]");
  await page.waitForSelector("[data-act=auctionPass]");
  await shot("landlord-auction-1180");
  while ((await state()).phase === "auction") await page.locator("[data-act=auctionPass]").click();
}

// Card popup: keep rolling until a card appears, with a step cap.
for (let i = 0; i < 30; i++) {
  s = await state();
  if (s.phase === "card") break;
  if (s.phase === "roll") {
    await force([2, 3]);
    await page.click("[data-act=roll]");
  } else if (s.phase === "buy") await page.click("[data-act=buy]");
  else if (s.phase === "auction") await page.click("[data-act=auctionPass]");
  else if (s.phase === "manage") await page.click("[data-act=endTurn]");
  else if (s.phase === "jail") await page.click("[data-act=jailRoll]");
  else if (s.phase === "utilityRoll") {
    await force([1, 2]);
    await page.click("[data-act=utilityRoll]");
  } else if (s.phase === "debt") break;
  else break;
}
if ((await state()).phase === "card") {
  await shot("landlord-card-1180");
  await page.locator(".overlay [data-act=ackCard]").click();
}

// Title deed and holdings.
await page.click("[data-space='1']");
await page.waitForSelector("text=Title deed");
await shot("landlord-deed-1180");
await page.click("[data-close]");
await page.click("[data-player='0']");
await page.waitForSelector("text=Holdings");
await shot("landlord-holdings-1180");
await page.click("[data-close]");
await shot("landlord-player-panel-1180");

// Mortgage through the manage sheet if the current player owns something.
s = await state();
if (s.phase === "manage" || s.phase === "roll") {
  await page.click("[data-act=manage]");
  const mort = page.locator("[data-mortgage]").first();
  if (await mort.count()) await mort.click();
  await page.click("[data-close]");
}

// Trade screen.
s = await state();
if (await page.locator("[data-act=trade]").count()) {
  await page.click("[data-act=trade]");
  await page.waitForSelector("#offer-trade");
  await shot("landlord-trade-1180");
  await page.click("[data-close]");
}

// Reload mid-game and confirm cash and positions resume.
const before = await state();
await page.reload({ waitUntil: "networkidle" });
await page.waitForSelector("#board");
const after = await state();
if (after.players[0].cash !== before.players[0].cash || after.players[0].position !== before.players[0].position) {
  throw new Error("reload did not resume the game");
}

// Drive to a winner by bankrupting players through the engine hook only after the UI path above,
// then show the winner screen from real state. Prefer UI if a debt appears.
for (let i = 0; i < 400; i++) {
  s = await state();
  if (s.phase === "gameover") break;
  if (s.phase === "roll") {
    await force([3, 4]);
    await page.click("[data-act=roll]");
  } else if (s.phase === "buy") {
    const buy = page.locator("[data-act=buy]");
    if (await buy.isEnabled()) await buy.click();
    else await page.click("[data-act=declineBuy]");
  } else if (s.phase === "auction") {
    const bid = page.locator("[data-act=bid]").first();
    if (await bid.isEnabled()) await bid.click();
    else await page.click("[data-act=auctionPass]");
  } else if (s.phase === "card") await page.locator(".overlay [data-act=ackCard]").click();
  else if (s.phase === "jail") await page.click("[data-act=jailRoll]");
  else if (s.phase === "utilityRoll") {
    await force([2, 2]);
    await page.click("[data-act=utilityRoll]");
  } else if (s.phase === "manage") {
    await page.click("[data-act=manage]");
    const build = page.locator("[data-build]:not([disabled])").first();
    if (await build.count()) await build.click();
    await page.click("[data-close]");
    if ((await state()).phase === "manage") await page.click("[data-act=endTurn]");
  } else if (s.phase === "debt") {
    await page.click("[data-act=raise]");
    const sell = page.locator("[data-sell]:not([disabled])").first();
    if (await sell.count()) await sell.click();
    const mort = page.locator("[data-mortgage]").first();
    if (await mort.count()) await mort.click();
    await page.click("[data-close]");
    const pay = page.locator("[data-act=payDebt]");
    if (await pay.isEnabled()) await pay.click();
    else if (await page.locator("[data-act=bankrupt]").isEnabled()) await page.click("[data-act=bankrupt]");
    else break;
  } else break;
}

s = await state();
if (s.phase !== "gameover") {
  // The UI loop did not finish a full bankruptcy. Record that honestly.
  console.log("playthrough stopped before winner", s.phase, s.players.map((p) => p.cash));
} else {
  await shot("landlord-winner-1180");
}

// Houses screenshot: if any houses exist, capture the board.
await shot("landlord-board-midgame-1180");

console.log(JSON.stringify({ errors, phase: (await state()).phase, winner: (await state()).winnerId }, null, 2));
await browser.close();
if (errors.length) process.exit(2);
if ((await Promise.resolve(s)).phase !== "gameover") process.exit(3);
