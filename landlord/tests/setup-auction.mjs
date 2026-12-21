import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord/";
const browser = await webkit.launch();

async function open(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.removeItem("landlord-save-v1"));
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector("#start");
  return page;
}

for (const [width, height] of [[1024, 768], [1180, 820]]) {
  for (const count of [2, 6]) {
    const page = await open(width, height);
    await page.click(`[data-count="${count}"]`);
    const box = await page.locator("#start").boundingBox();
    const visible = box && box.y >= 0 && box.y + box.height <= height && box.height >= 44;
    if (!visible) throw new Error(`T1 Start not visible at ${width}x${height} with ${count} players: ${JSON.stringify(box)}`);
    console.log(`PASS T1 Start visible at ${width}x${height} with ${count} players`);
    await page.close();
  }
}

const page = await open(1180, 820);
await page.click("#start");
await page.evaluate(() => {
  const s = window.__landlord.getState();
  s.players[0].cash = 0;
  s.props[1].owner = 0;
  s.props[3].owner = 0;
  s.props[1].mortgaged = true;
  s.props[3].mortgaged = true;
  s.phase = "debt";
  s.debt = { debtorId: 0, amount: 200, creditorId: "bank", reason: "Income Tax", potFee: true, paid: 0 };
  s.currentIndex = 0;
});
await page.evaluate(() => window.__landlord.dispatch({ type: "bankrupt" }));
const banner = await page.locator("#banner").innerText();
const prompt = await page.locator("#prompt").innerText();
const state = await page.evaluate(() => window.__landlord.getState());
if (state.phase !== "auction") throw new Error("T2 expected auction, got " + state.phase);
if (banner.includes("Player 1") || !banner.includes("Player 2")) {
  throw new Error("T2 banner named the wrong player: " + banner);
}
if (!prompt.includes("Player 2")) throw new Error("T2 prompt missing bidder: " + prompt);
console.log("PASS T2 bank auction banner names the bidder:", banner.split("\n")[0]);
await browser.close();
