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
await page.evaluate(() => window.__landlord.forceDice([1, 2]));
await page.click("[data-act=roll]");
await page.evaluate(() => window.__landlord.skipMove && window.__landlord.skipMove());
await page.waitForFunction(() => {
  const text = document.getElementById("land-label")?.textContent || "";
  return /Baltic/.test(text);
});
const landed = await page.locator("#land-label").innerText();
if (!/buy/i.test(landed) || !/\$60/.test(landed) || /own property/i.test(landed)) {
  throw new Error("landing banner before buy: " + landed);
}
await page.waitForFunction(() => !document.getElementById("board").classList.contains("land-zoom"));
await page.locator("[data-buy-deed] [data-act=buy]").click();
await page.waitForFunction(() => /Bought Baltic Avenue for \$60/.test(document.getElementById("land-label")?.textContent || ""));
const bought = await page.locator("#land-label").innerText();
if (bought.trim() !== "Bought Baltic Avenue for $60") {
  throw new Error("landing banner after buy: " + bought);
}
if (errors.length) throw new Error(errors.join(" | "));
console.log("PASS landing buy", { landed, bought });
await browser.close();
