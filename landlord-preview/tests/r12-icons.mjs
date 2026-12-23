import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";
const sizes = [[1024, 768], [1133, 670], [1180, 746], [1180, 820], [1376, 958]];
const iconKinds = new Set(["chance", "chest", "railroad", "utility", "tax"]);
const browser = await webkit.launch();

for (const [width, height] of sizes) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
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
  await page.waitForSelector("[data-space='0']");
  const bad = await page.evaluate((kinds) => {
    const need = new Set(kinds);
    const out = [];
    for (const space of document.querySelectorAll(".space")) {
      const labels = [...space.querySelectorAll(".nm, .pr, .jail-in-label, .jail-visit-label")];
      for (const el of labels) {
        if (!el.textContent.trim()) continue;
        const size = parseFloat(getComputedStyle(el).fontSize);
        if (size < 12) out.push({ space: space.dataset.space, text: el.textContent.trim(), size, reason: "font" });
      }
      if (!need.has(space.dataset.kind)) continue;
      const glyph = space.querySelector(".glyph");
      const rect = glyph?.getBoundingClientRect();
      const style = glyph ? getComputedStyle(glyph) : null;
      const shown = !!(glyph && style.display !== "none" && style.visibility !== "hidden" && rect.width >= 16 && rect.height >= 16);
      if (!shown) {
        out.push({
          space: space.dataset.space,
          kind: space.dataset.kind,
          reason: "icon",
          display: style?.display || "missing",
          w: rect ? Math.round(rect.width) : 0,
          h: rect ? Math.round(rect.height) : 0,
        });
      }
    }
    return out;
  }, [...iconKinds]);
  await page.close();
  if (bad.length || errors.length) {
    throw new Error(`${width}x${height} ${JSON.stringify(bad.slice(0, 8))} ${errors.join(" | ")}`);
  }
  console.log("PASS r12 icons", `${width}x${height}`);
}
await browser.close();
