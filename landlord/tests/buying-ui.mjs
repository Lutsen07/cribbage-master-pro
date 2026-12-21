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

// Short cash: land on Baltic with less cash than the printed price.
await fresh();
await page.evaluate(() => {
  const s = window.__landlord.getState();
  s.players[0].cash = 10;
  s.props[5].owner = 0;
});
await page.evaluate(() => window.__landlord.forceDice([1, 2]));
await page.click("[data-act=roll]");
await page.waitForSelector("[data-buy-deed]");
const shortDeed = await page.locator("[data-buy-deed]").innerText();
const buyCount = await page.locator("[data-buy-deed] [data-act=buy]").count();
const raiseCount = await page.locator("[data-act=raiseBuy]").count();
if (buyCount) throw new Error("Item 3 failed: Buy was offered while cash was short\n" + shortDeed);
if (!raiseCount) throw new Error("Item 3 failed: Raise cash was not offered\n" + shortDeed);
await page.locator("[data-buy-deed] [data-act=raiseBuy]").click();
await page.locator("[data-mortgage='5']").click();
await page.click("[data-close]");
await page.waitForSelector("[data-buy-deed] [data-act=buy]");
await page.locator("[data-buy-deed] [data-act=buy]").click();
const bought = await page.evaluate(() => window.__landlord.getState().props[3].owner);
if (bought !== 0) throw new Error("Item 3 failed: could not buy after raising cash");
console.log("PASS 3 Buy is hidden while cash is short, then works after mortgaging");

if (errors.length) {
  console.error(errors);
  process.exit(2);
}
await browser.close();
