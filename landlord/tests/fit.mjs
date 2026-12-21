import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord/";
const sizes = [
  [1180, 820],
  [1024, 768],
  [1366, 1024],
];

const browser = await webkit.launch();
let failed = false;

for (const [width, height] of sizes) {
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await page.goto(url, { waitUntil: "networkidle" });
  await page.click("#start");
  await page.waitForSelector("[data-space='39']");
  const bad = await page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    return [...document.querySelectorAll("[data-space]")].flatMap((el) => {
      const r = el.getBoundingClientRect();
      const inside = r.width > 0 && r.height > 0 && r.left >= 0 && r.top >= 0 && r.right <= vw && r.bottom <= vh;
      return inside ? [] : [{ index: el.dataset.space, left: r.left, top: r.top, right: r.right, bottom: r.bottom }];
    });
  });
  const count = await page.locator("[data-space]").count();
  if (count !== 40 || bad.length) {
    failed = true;
    console.error(`Board does not fit at ${width}x${height}`, { count, bad });
  } else {
    console.log(`All 40 spaces fit at ${width}x${height}`);
  }
  await context.close();
}

await browser.close();
if (failed) process.exit(1);
