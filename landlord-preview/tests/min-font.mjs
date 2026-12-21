import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";
const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: 1133, height: 670 }, hasTouch: true });
await page.goto(url, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.removeItem("landlord-preview-save-v1"));
await page.reload({ waitUntil: "networkidle" });
await page.click("#start");
await page.waitForSelector("[data-space='0']");
const bad = await page.evaluate(() => {
  const out = [];
  for (const space of document.querySelectorAll(".space")) {
    const labels = [...space.querySelectorAll(".nm, .pr, .jail-in-label, .jail-visit-label, .corner-copy")];
    for (const el of labels) {
      if (!el.textContent.trim()) continue;
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size < 11) out.push({ space: space.dataset.space, text: el.textContent.trim().slice(0, 24), size });
    }
  }
  return out;
});
await browser.close();
if (bad.length) {
  console.error("FAIL min font", bad);
  process.exit(1);
}
console.log("PASS min font 1133x670");
