import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";
const sizes = [[1024, 768], [1133, 670], [1180, 746], [1180, 820], [1376, 958]];
const browser = await webkit.launch();

function overlaps(a, b) {
  return a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
}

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
  await page.click('[data-count="4"]');
  await page.click("#start");
  await page.waitForSelector("[data-space='0']");
  const empty = await page.evaluate(() => {
    const read = (i) => {
      const space = document.querySelector(`[data-space="${i}"]`);
      const nm = space.querySelector(".nm");
      const pr = space.querySelector(".pr");
      return {
        font: parseFloat(getComputedStyle(nm).fontSize),
        rentW: pr ? Math.round(pr.getBoundingClientRect().width) : 0,
        nameW: Math.round(nm.getBoundingClientRect().width),
      };
    };
    return { water: read(28), baltic: read(3), bo: read(25) };
  });
  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    s.props[28].owner = 0;
    s.props[3].owner = 0;
    s.props[25].owner = 1;
    s.players[0].position = 28;
    s.players[1].position = 3;
    s.players[2].position = 25;
    s.players[3].position = 1;
    api.redraw();
  });
  await page.waitForTimeout(80);
  const occupied = await page.evaluate(() => {
    const read = (i) => {
      const space = document.querySelector(`[data-space="${i}"]`);
      const nm = space.querySelector(".nm");
      const pr = space.querySelector(".pr");
      const scale = pr ? getComputedStyle(pr).transform : "none";
      return {
        font: parseFloat(getComputedStyle(nm).fontSize),
        rentW: pr ? Math.round(pr.getBoundingClientRect().width) : 0,
        nameW: Math.round(nm.getBoundingClientRect().width),
        scale,
        tokens: space.querySelectorAll(".piece").length,
      };
    };
    return { water: read(28), baltic: read(3), bo: read(25) };
  });
  for (const key of ["water", "baltic", "bo"]) {
    if (occupied[key].tokens < 1) throw new Error(`${width}x${height} ${key} missing token`);
    if (occupied[key].font + 0.1 < empty[key].font) throw new Error(`${width}x${height} ${key} font shrank ${JSON.stringify({ empty: empty[key], occupied: occupied[key] })}`);
    if (Math.abs(occupied[key].rentW - empty[key].rentW) > 2) throw new Error(`${width}x${height} ${key} rent width changed ${JSON.stringify({ empty: empty[key], occupied: occupied[key] })}`);
    if (occupied[key].scale && occupied[key].scale !== "none") throw new Error(`${width}x${height} ${key} rent scaled ${occupied[key].scale}`);
  }

  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    s.players[0].position = 1;
    s.players[1].position = 11;
    s.players[2].position = 21;
    s.players[3].position = 31;
    api.redraw();
  });
  await page.waitForTimeout(80);
  const sides = await page.evaluate(() => {
    const hits = [];
    const tokens = [];
    for (const space of document.querySelectorAll(".space")) {
      const labels = [...space.querySelectorAll(".nm, .pr")].filter((el) => el.textContent.trim());
      for (const piece of space.querySelectorAll(".piece")) {
        const pr = piece.getBoundingClientRect();
        tokens.push({ space: space.dataset.space, side: space.dataset.side, w: pr.width, h: pr.height });
        for (const el of labels) {
          const er = el.getBoundingClientRect();
          if (pr.left < er.right - 0.5 && pr.right > er.left + 0.5 && pr.top < er.bottom - 0.5 && pr.bottom > er.top + 0.5) {
            hits.push({ space: space.dataset.space, side: space.dataset.side, text: el.textContent.trim(), token: { w: pr.width, h: pr.height } });
          }
        }
      }
    }
    return { hits, tokens };
  });
  if (sides.hits.length) throw new Error(`${width}x${height} token covers name/price ${JSON.stringify(sides.hits)}`);
  for (const token of sides.tokens) {
    if (token.side !== "corner" && (token.w < 29.5 || token.w > 34.5 || token.h < 29.5 || token.h > 34.5)) {
      throw new Error(`${width}x${height} token size ${JSON.stringify(token)}`);
    }
  }
  const coveredSides = new Set(sides.tokens.filter((t) => t.side !== "corner").map((t) => t.side));
  for (const side of ["bottom", "left", "top", "right"]) {
    if (!coveredSides.has(side)) throw new Error(`${width}x${height} missing token on ${side}`);
  }

  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    for (const p of s.players) p.position = 5;
    api.redraw();
  });
  await page.waitForTimeout(80);
  const stacked = await page.evaluate(() => {
    const space = document.querySelector('[data-space="5"]');
    const labels = [...space.querySelectorAll(".nm, .pr")];
    const pieces = [...space.querySelectorAll(".piece")].map((piece) => piece.getBoundingClientRect());
    const hits = [];
    for (const pr of pieces) {
      for (const el of labels) {
        const er = el.getBoundingClientRect();
        if (pr.left < er.right - 0.5 && pr.right > er.left + 0.5 && pr.top < er.bottom - 0.5 && pr.bottom > er.top + 0.5) {
          hits.push(el.textContent.trim());
        }
      }
    }
    return { count: pieces.length, hits };
  });
  if (stacked.count !== 4) throw new Error(`${width}x${height} stacked tokens ${stacked.count}`);
  if (stacked.hits.length) throw new Error(`${width}x${height} stacked token covers text ${stacked.hits.join(", ")}`);

  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    s.players[0].position = 0;
    s.players[1].position = 10;
    s.players[2].position = 20;
    s.players[3].position = 30;
    api.redraw();
  });
  await page.waitForTimeout(80);
  const corners = await page.evaluate(() => {
    const hits = [];
    for (const i of [0, 10, 20, 30]) {
      const space = document.querySelector(`[data-space="${i}"]`);
      const labels = [...space.querySelectorAll(".nm, .pr, .jail-in-label, .jail-visit-label")].filter((el) => el.textContent.trim());
      for (const piece of space.querySelectorAll(".piece")) {
        const pr = piece.getBoundingClientRect();
        for (const el of labels) {
          const er = el.getBoundingClientRect();
          if (pr.left < er.right - 0.5 && pr.right > er.left + 0.5 && pr.top < er.bottom - 0.5 && pr.bottom > er.top + 0.5) {
            hits.push({ space: i, text: el.textContent.trim() });
          }
        }
      }
    }
    return hits;
  });
  if (corners.length) throw new Error(`${width}x${height} corner token covers text ${JSON.stringify(corners)}`);
  if (errors.length) throw new Error(errors.join("\n"));
  console.log("PASS r12 tokens", `${width}x${height}`, occupied);
  await page.close();
}
await browser.close();
