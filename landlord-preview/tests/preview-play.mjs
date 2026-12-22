import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";
const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: 1180, height: 746 }, hasTouch: true });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.goto(url, { waitUntil: "networkidle" });
await page.evaluate(() => {
  localStorage.removeItem("landlord-preview-save-v1");
  localStorage.removeItem("landlord-preview-prefs");
});
await page.reload({ waitUntil: "networkidle" });
await page.click("#start");
await page.waitForSelector("[data-act=roll]");

const flags = await page.evaluate(() => ({
  preview: window.LANDLORD_PREVIEW === true,
  key: window.__landlord.saveKey,
  side: !!document.querySelector("aside.side"),
  boardH: document.getElementById("board").getBoundingClientRect().height,
  ih: innerHeight,
}));
if (!flags.preview || flags.key !== "landlord-preview-save-v1") throw new Error("preview flags " + JSON.stringify(flags));
if (flags.side) throw new Error("side panel still present");
if (Math.abs(flags.boardH - flags.ih) > 2) throw new Error("board does not fill height " + JSON.stringify(flags));

await page.click("[data-space='39']");
await page.waitForSelector(".sheet");
const deed = await page.locator(".sheet").innerText();
if (!deed.includes("Boardwalk")) throw new Error("deed missing Boardwalk");
await page.click("[data-close]");

await page.click("[data-player='0']");
await page.waitForSelector(".sheet");
const holdings = await page.locator(".sheet").innerText();
if (!/Get Out of Jail Free/.test(holdings)) throw new Error("holdings missing jail cards line");
await page.click("[data-close]");

await page.evaluate(() => window.__landlord.forceDice([1, 2]));
await page.click("[data-act=roll]");
await page.evaluate(() => window.__landlord.skipMove && window.__landlord.skipMove());
await page.waitForFunction(() => !window.__landlord.isMoving || !window.__landlord.isMoving());
const dice = await page.evaluate(() => window.__landlord.getState().dice);
const faces = await page.locator(".die").evaluateAll((els) => els.map((el) => Number(el.dataset.value)));
if (faces[0] !== dice[0] || faces[1] !== dice[1]) throw new Error(`dice faces ${faces} != ${dice}`);
if (await page.locator("[data-buy-deed] [data-act=declineBuy]").count()) {
  await page.locator("[data-buy-deed] [data-act=declineBuy]").click();
  while (await page.locator("[data-act=auctionPass]").count()) {
    const popupPass = page.locator("#overlay [data-act=auctionPass]");
    if (await popupPass.count()) await popupPass.click();
    else await page.click("[data-act=auctionPass]");
  }
}

await page.click("#settings");
await page.waitForSelector("#fewer-toggle");
await page.click("#fewer-toggle");
const prefs = await page.evaluate(() => window.__landlord.prefs());
if (!prefs.fewer) throw new Error("fewer animations did not turn on");
await page.click("[data-close]");

const frames = await page.evaluate(() => window.__landlord.measureFrames(800));
if (errors.length) throw new Error(errors.join(" | "));
console.log("PASS preview play", { dice, frames });
await browser.close();
