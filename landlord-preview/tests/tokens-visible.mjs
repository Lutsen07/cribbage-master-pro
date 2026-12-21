import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";
const sizes = [[1133, 670], [1180, 746], [1194, 760], [1376, 958]];
const browser = await webkit.launch();
let failed = false;

for (const [width, height] of sizes) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.removeItem("landlord-preview-save-v1"));
  await page.reload({ waitUntil: "networkidle" });
  await page.click("#start");
  await page.waitForSelector("[data-space='0'] .piece");
  const report = await page.evaluate(() => {
    const state = window.__landlord.getState();
    const bad = [];
    for (const p of state.players.filter((x) => !x.bankrupt)) {
      const space = document.querySelector(`[data-space="${p.position}"]`);
      const piece = space?.querySelector(`[data-piece="${p.id}"]`);
      if (!space || !piece) { bad.push({ id: p.id, reason: "missing" }); continue; }
      const sr = space.getBoundingClientRect();
      const pr = piece.getBoundingClientRect();
      const cs = getComputedStyle(piece);
      if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) bad.push({ id: p.id, reason: "hidden" });
      if (pr.width < 8 || pr.height < 8) bad.push({ id: p.id, reason: "tiny", w: pr.width, h: pr.height });
      if (pr.left < sr.left - 1 || pr.right > sr.right + 1 || pr.top < sr.top - 1 || pr.bottom > sr.bottom + 1) {
        bad.push({ id: p.id, reason: "outside", pr, sr });
      }
    }
    return { bad, count: document.querySelectorAll("[data-space='0'] .piece").length };
  });
  if (report.bad.length || report.count < 3 || errors.length) {
    failed = true;
    console.error("FAIL", width, height, report, errors);
  } else {
    console.log("PASS tokens", `${width}x${height}`, "on GO", report.count);
  }
  await page.close();
}
await browser.close();
if (failed) process.exit(1);
