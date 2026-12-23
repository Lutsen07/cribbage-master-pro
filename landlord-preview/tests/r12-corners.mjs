import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";
const sizes = [[1024, 768], [1133, 670], [1180, 746], [1180, 820], [1376, 958]];
const corners = [0, 10, 20, 30];
const browser = await webkit.launch();

for (const [width, height] of sizes) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await page.click('[data-count="4"]');
  await page.click("#start");
  await page.waitForSelector("[data-space='0']");

  for (const corner of corners) {
    for (let n = 1; n <= 4; n++) {
      await page.evaluate(({ corner, n }) => {
        const api = window.__landlord;
        const s = api.getState();
        s.players.forEach((p, i) => {
          p.position = i < n ? corner : 1 + i;
          p.inJail = corner === 10 && i < n;
        });
        api.redraw();
      }, { corner, n });
      const bad = await page.evaluate((corner) => {
        const space = document.querySelector(`[data-space="${corner}"]`);
        const label = space.querySelector(".corner-copy") || space.querySelector(".jail-layout");
        const out = [];
        if (!label) out.push({ corner, reason: "missing-label" });
        else if (label.scrollHeight > label.clientHeight + 0.5) {
          out.push({ corner, reason: "clipped", scrollH: label.scrollHeight, clientH: label.clientHeight, text: label.innerText.trim() });
        }
        const texts = [];
        const walker = document.createTreeWalker(label || space, NodeFilter.SHOW_TEXT);
        let node = walker.nextNode();
        while (node) {
          if (node.textContent.trim() && !node.parentElement.closest(".piece")) {
            const range = document.createRange();
            range.selectNodeContents(node);
            for (const r of range.getClientRects()) {
              if (r.width > 0.5 && r.height > 0.5) texts.push({ text: node.textContent.trim(), r });
            }
          }
          node = walker.nextNode();
        }
        for (const piece of space.querySelectorAll(".piece")) {
          const tok = piece.getBoundingClientRect();
          for (const item of texts) {
            const r = item.r;
            if (tok.left < r.right - 0.5 && tok.right > r.left + 0.5 && tok.top < r.bottom - 0.5 && tok.bottom > r.top + 0.5) {
              out.push({ corner, reason: "text-hit", text: item.text });
            }
          }
        }
        return out;
      }, corner);
      if (bad.length) throw new Error(`${width}x${height} corner ${corner} x${n} ${JSON.stringify(bad.slice(0, 4))}`);
    }
  }
  if (errors.length) throw new Error(errors.join(" | "));
  console.log("PASS r12 corners", `${width}x${height}`);
  await page.close();
}
await browser.close();
