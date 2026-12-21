import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";

const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: 1180, height: 820 }, hasTouch: true });
await page.goto("http://127.0.0.1:8765/landlord/", { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.removeItem("landlord-save-v1"));
await page.reload({ waitUntil: "networkidle" });
await page.click("#start");
await page.evaluate(() => {
  const s = window.__landlord.getState();
  s.props[37].owner = 0;
  s.props[39].owner = 0;
  s.props[39].houses = 5;
});
await page.click("[data-space='39']");
await page.waitForSelector("[data-current-rent]");
const deed = await page.locator(".sheet").innerText();
const current = await page.locator("[data-current-rent]").innerText();
if (!deed.includes("$2,000")) throw new Error("Boardwalk deed missing $2,000\n" + deed);
if (!current.includes("$2,000") || !/current/i.test(current)) {
  throw new Error("Hotel rent is not marked current: " + current);
}
console.log("PASS H7 Boardwalk hotel deed shows $2,000 marked current");
await browser.close();
