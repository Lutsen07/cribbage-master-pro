import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord/";
const width = 1180;
const height = 820 - 74;

const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, isMobile: true });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });

await page.goto(url, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.removeItem("landlord-save-v1"));
await page.reload({ waitUntil: "networkidle" });
await page.click("#start");
await page.waitForSelector("[data-space='39']");
await page.click("[data-space='39']");
await page.waitForSelector("[data-close]");
await page.click("[data-close]");

const scroll = await page.evaluate(() => ({
  scrollHeight: document.documentElement.scrollHeight,
  scrollWidth: document.documentElement.scrollWidth,
  innerHeight: window.innerHeight,
  innerWidth: window.innerWidth,
}));
const spaces = await page.locator("[data-space]").count();
await browser.close();

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
if (scroll.scrollHeight > scroll.innerHeight || scroll.scrollWidth > scroll.innerWidth) {
  console.error("page scrolls", scroll);
  process.exit(1);
}
if (spaces !== 40) {
  console.error("expected 40 spaces, got", spaces);
  process.exit(1);
}
console.log(`PASS landscape ${width}x${height} no scroll, 40 spaces, 0 console errors`);
