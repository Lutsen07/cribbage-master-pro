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

async function land(space, a, b) {
  await page.evaluate(({ space, a, b }) => {
    const api = window.__landlord;
    const s = api.getState();
    s.players[s.currentIndex].position = (space - (a + b) + 40) % 40;
    s.players[s.currentIndex].inJail = false;
    s.phase = "roll";
    s.pending = null;
    api.redraw();
    api.forceDice([a, b]);
  }, { space, a, b });
  await page.click("[data-act=roll]");
}

await land(7, 2, 3);
const samples = [];
const start = Date.now();
while (Date.now() - start < 8000) {
  const snap = await page.evaluate(() => ({
    flip: !!document.querySelector(".fx-flip"),
    overlay: !document.getElementById("overlay")?.hidden,
    card: !!document.querySelector("[data-card]"),
    short: !document.getElementById("short-layer")?.hidden,
    buy: !!document.querySelector("[data-buy-deed]"),
  }));
  samples.push(snap);
  if (snap.flip && (snap.overlay || snap.card || snap.short || snap.buy)) {
    throw new Error("card flip overlapped another modal " + JSON.stringify(snap));
  }
  if (snap.card && snap.short) throw new Error("card modal overlapped a short " + JSON.stringify(snap));
  if (snap.card && !snap.flip) break;
  await page.waitForTimeout(40);
}
if (!samples.some((s) => s.flip)) throw new Error("Chance flip never appeared");
if (!samples.some((s) => s.card)) throw new Error("Chance modal never appeared");
const firstFlip = samples.findIndex((s) => s.flip);
const firstCard = samples.findIndex((s) => s.card);
if (firstCard < firstFlip) throw new Error("Chance modal appeared before the flip");

await page.click("[data-act=ackCard]");
await page.waitForTimeout(400);
if (await page.locator("[data-act=endTurn]").count()) await page.click("[data-act=endTurn]");
await page.waitForTimeout(400);
if (await page.locator("#history-continue").count()) await page.click("#history-continue");
else if (await page.locator("#history-recap").count()) await page.click("#history-recap");

await land(2, 1, 1);
const chestStart = Date.now();
let sawChestFlip = false;
let sawChestCard = false;
while (Date.now() - chestStart < 8000) {
  const snap = await page.evaluate(() => ({
    flip: !!document.querySelector(".fx-flip.chest, .fx-flip"),
    overlay: !document.getElementById("overlay")?.hidden,
    card: !!document.querySelector("[data-card=chest], [data-card]"),
    short: !document.getElementById("short-layer")?.hidden,
  }));
  if (snap.flip) sawChestFlip = true;
  if (snap.flip && (snap.overlay || snap.card || snap.short)) {
    throw new Error("Chest flip overlapped another modal " + JSON.stringify(snap));
  }
  if (snap.card) {
    sawChestCard = true;
    break;
  }
  await page.waitForTimeout(40);
}
if (!sawChestFlip) throw new Error("Chest flip never appeared");
if (!sawChestCard) throw new Error("Chest modal never appeared");
if (errors.length) throw new Error(errors.join(" | "));
await browser.close();
console.log("PASS card queue");
