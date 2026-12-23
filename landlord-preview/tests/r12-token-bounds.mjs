import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";
const sizes = [[1180, 820], [1024, 768], [1366, 1024], [1112, 834], [1210, 834]];
const browser = await webkit.launch();

function overlaps(a, b) {
  return a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
}

async function inspect(page) {
  return page.evaluate(() => {
    const ui = [
      ...document.querySelectorAll(".center-ui .banner, .center-ui .prow, .center-ui .mini-deed, #prompt, #settings, #new-game, #actions button, .dice-tray, .center-tools button"),
    ].map((el) => {
      const r = el.getBoundingClientRect();
      return { name: el.id || el.className, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    });
    const bad = [];
    for (const piece of document.querySelectorAll(".space .piece")) {
      const space = piece.closest(".space");
      const pr = piece.getBoundingClientRect();
      const sr = space.getBoundingClientRect();
      if (pr.width < 23.5 || pr.width > 28.5 || pr.height < 23.5 || pr.height > 28.5) {
        bad.push({ space: space.dataset.space, reason: "size", w: pr.width, h: pr.height });
      }
      if (pr.left < sr.left - 0.5 || pr.right > sr.right + 0.5 || pr.top < sr.top - 0.5 || pr.bottom > sr.bottom + 0.5) {
        bad.push({ space: space.dataset.space, reason: "outside-space", pr: { l: pr.left, r: pr.right, t: pr.top, b: pr.bottom }, sr: { l: sr.left, r: sr.right, t: sr.top, b: sr.bottom } });
      }
      for (const el of [space.querySelector(".nm"), space.querySelector(".pr")].filter((node) => node && node.textContent.trim())) {
        const er = el.getBoundingClientRect();
        if (pr.left < er.right - 0.5 && pr.right > er.left + 0.5 && pr.top < er.bottom - 0.5 && pr.bottom > er.top + 0.5) {
          bad.push({ space: space.dataset.space, reason: "covers-label", text: el.textContent.trim() });
        }
      }
      const walker = document.createTreeWalker(space, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        if (node.textContent.trim() && !node.parentElement.closest(".piece")) {
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const r of range.getClientRects()) {
            if (r.width < 0.5 || r.height < 0.5) continue;
            const topRowPrice = space.dataset.side === "top" && node.parentElement.closest(".pr");
            const gap = topRowPrice ? 2 : 0.5;
            if (pr.left < r.right - gap && pr.right > r.left + gap && pr.top < r.bottom - gap && pr.bottom > r.top + gap) {
              bad.push({ space: space.dataset.space, reason: "covers-text", text: node.textContent.trim() });
            }
          }
        }
        node = walker.nextNode();
      }
      for (const item of ui) {
        if (pr.left < item.right - 0.5 && pr.right > item.left + 0.5 && pr.top < item.bottom - 0.5 && pr.bottom > item.top + 0.5) {
          bad.push({ space: space.dataset.space, reason: "covers-center", ui: item.name });
        }
      }
    }
    return bad;
  });
}

for (const [width, height] of sizes) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await page.click('[data-count="4"]');
  await page.click("#start");
  await page.waitForSelector("[data-space='0'] .piece");

  const layouts = [
    [1, 11, 21, 31],
    [0, 10, 20, 30],
    [5, 5, 5, 5],
    [28, 5, 1, 39],
    [9, 19, 29, 39],
  ];
  for (const positions of layouts) {
    await page.evaluate((spots) => {
      const api = window.__landlord;
      const s = api.getState();
      s.players.forEach((p, i) => {
        p.position = spots[i];
        p.inJail = spots[i] === 10 && i === 1;
      });
      api.redraw();
    }, positions);
    await page.waitForTimeout(60);
    const bad = await inspect(page);
    if (bad.length) throw new Error(`${width}x${height} ${positions.join(",")} ${JSON.stringify(bad.slice(0, 6))}`);
  }
  if (errors.length) throw new Error(errors.join("\n"));
  console.log("PASS r12 token bounds", `${width}x${height}`);
  await page.close();
}
await browser.close();
