import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord/";
const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: 1180, height: 820 }, hasTouch: true });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});

async function fresh() {
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.removeItem("landlord-save-v1"));
  await page.reload({ waitUntil: "networkidle" });
  await page.click("#start");
  await page.waitForSelector("[data-act=roll]");
}

await fresh();
await page.evaluate(() => window.__landlord.forceDice([1, 2]));
await page.click("[data-act=roll]");
await page.waitForSelector("[data-buy-deed]");
const deed = await page.locator("[data-buy-deed]").innerText();
if (!deed.includes("Buy $60") || !deed.includes("Auction")) {
  throw new Error("Item 1 failed: deed did not show Buy $60 and Auction\n" + deed);
}
console.log("PASS 1 landing shows the deed with Buy $60 and Auction");

await page.locator("[data-buy-deed] [data-act=buy]").click();
await page.waitForFunction(() => window.__landlord.getState().props[3].owner === 0);
const border = await page.locator("[data-space='3'] .own").evaluate((el) => el.style.borderColor);
await page.click("[data-player='0']");
const holdings = await page.locator(".sheet").innerText();
if (!holdings.includes("Baltic Avenue")) throw new Error("Item 5 failed: Baltic Avenue missing from holdings");
if (!border) throw new Error("Item 5 failed: owner marker missing on Baltic");
console.log("PASS 5 board marker and player holdings show Baltic Avenue");

// Short cash: buy until the next unowned landing cannot be paid, then Buy must not be offered.
await fresh();
let sawShort = false;
for (let i = 0; i < 50; i++) {
  const s = await page.evaluate(() => window.__landlord.getState());
  if (s.phase === "buy") {
    const cash = s.players[s.currentIndex].cash;
    const price = await page.evaluate(() => {
      const st = window.__landlord.getState();
      return st.pending.spaceIndex;
    });
    void price;
    const buyCount = await page.locator("[data-buy-deed] [data-act=buy]").count();
    const raiseCount = await page.locator("[data-act=raiseBuy]").count();
    const printed = await page.locator("[data-buy-deed]").innerText();
    const match = printed.match(/Printed price \$(\d+)/);
    const cost = match ? Number(match[1]) : 9999;
    if (cash < cost) {
      if (buyCount) throw new Error("Item 3 failed: Buy was offered while cash was short");
      if (!raiseCount) throw new Error("Item 3 failed: Raise cash was not offered");
      console.log("PASS 3 Buy is not offered while cash is short; Raise cash is offered");
      sawShort = true;
      break;
    }
    await page.locator("[data-buy-deed] [data-act=buy]").click();
  } else if (s.phase === "roll") {
    await page.evaluate(() => window.__landlord.forceDice([2, 4]));
    await page.click("[data-act=roll]");
  } else if (s.phase === "card") {
    await page.locator(".overlay [data-act=ackCard]").click();
  } else if (s.phase === "auction") {
    await page.click("[data-act=auctionPass]");
  } else if (s.phase === "manage") {
    await page.click("[data-act=endTurn]");
  } else if (s.phase === "jail") {
    await page.click("[data-act=jailRoll]");
  } else if (s.phase === "utilityRoll") {
    await page.evaluate(() => window.__landlord.forceDice([1, 2]));
    await page.click("[data-act=utilityRoll]");
  } else {
    break;
  }
}
if (!sawShort) throw new Error("Item 3 failed: never reached a short-cash landing");

if (errors.length) {
  console.error(errors);
  process.exit(2);
}
await browser.close();
