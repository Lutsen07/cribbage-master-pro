import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";
const sizes = [[1133, 670], [1180, 746], [1376, 958]];
const browser = await webkit.launch();
let failed = false;

for (const [width, height] of sizes) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.removeItem("landlord-preview-save-v1"));
  await page.reload({ waitUntil: "networkidle" });
  await page.click("#start");
  await page.waitForSelector("[data-space='0']");
  await page.evaluate(() => {
    const state = window.__landlord.getState();
    state.props[5].owner = 0;
    state.players[0].position = 5;
    window.__landlord.redraw();
  });
  const bad = await page.evaluate(() => {
    const out = [];
    for (const space of document.querySelectorAll(".space")) {
      const sr = space.getBoundingClientRect();
      const walker = document.createTreeWalker(space, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        if (node.textContent.trim() && !node.parentElement.closest(".piece")) {
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const r of range.getClientRects()) {
            if (r.width < 0.5 || r.height < 0.5) continue;
            if (r.left < sr.left - 0.75 || r.right > sr.right + 0.75 || r.top < sr.top - 0.75 || r.bottom > sr.bottom + 0.75) {
              out.push({ space: space.dataset.space, text: node.textContent.trim() });
            }
          }
        }
        node = walker.nextNode();
      }
    }
    return out;
  });
  if (bad.length || errors.length) {
    failed = true;
    console.error("FAIL text", `${width}x${height}`, bad, errors);
  } else {
    console.log("PASS text inside", `${width}x${height}`);
  }
  await page.close();
}
await browser.close();
if (failed) process.exit(1);
