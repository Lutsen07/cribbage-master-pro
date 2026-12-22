import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";
const sizes = [[1133, 670], [1180, 746], [1194, 760], [1376, 958]];
const CORNERS = new Set([0, 10, 20, 30]);
const browser = await webkit.launch();
let failed = false;

function overlaps(a, b) {
  return a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
}

async function inspect(page) {
  return page.evaluate((corners) => {
    const cornerSet = new Set(corners);
    const state = window.__landlord.getState();
    const bad = [];
    const textRects = (space) => {
      const rects = [];
      const walker = document.createTreeWalker(space, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        if (node.textContent.trim()) {
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const r of range.getClientRects()) {
            if (r.width > 0.5 && r.height > 0.5) rects.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, text: node.textContent.trim() });
          }
        }
        node = walker.nextNode();
      }
      return rects;
    };
    for (const p of state.players.filter((x) => !x.bankrupt)) {
      const space = document.querySelector(`[data-space="${p.position}"]`);
      const piece = space?.querySelector(`[data-piece="${p.id}"]`);
      if (!space || !piece) { bad.push({ id: p.id, reason: "missing", pos: p.position }); continue; }
      const sr = space.getBoundingClientRect();
      const pr = piece.getBoundingClientRect();
      const cs = getComputedStyle(piece);
      if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) bad.push({ id: p.id, reason: "hidden" });
      if (pr.width < 8 || pr.height < 8) bad.push({ id: p.id, reason: "tiny", w: pr.width, h: pr.height });
      const insideW = Math.min(pr.right, sr.right) - Math.max(pr.left, sr.left);
      const insideH = Math.min(pr.bottom, sr.bottom) - Math.max(pr.top, sr.top);
      const tokenArea = Math.max(1, pr.width * pr.height);
      const overlapArea = Math.max(0, insideW) * Math.max(0, insideH);
      if (overlapArea / tokenArea < 0.92) {
        bad.push({ id: p.id, reason: "bbox-outside-space", pos: p.position, ratio: overlapArea / tokenArea, pr: { w: pr.width, h: pr.height }, sr: { w: sr.width, h: sr.height } });
      }
      const count = state.players.filter((x) => !x.bankrupt && x.position === p.position).length;
      const short = Math.min(sr.width, sr.height);
      const corner = cornerSet.has(p.position);
      const need = count <= 1 ? (corner ? 0.40 : 0.60) : count <= 4 ? (corner ? 0.40 : 0.45) : 0.34;
      if (pr.width < short * need - 0.75 || pr.height < short * need - 0.75) {
        bad.push({ id: p.id, reason: "under-size", pos: p.position, count, w: pr.width, h: pr.height, short, need: short * need });
      }
      if (corner && pr.height < 33.5) {
        bad.push({ id: p.id, reason: "corner-under-34", pos: p.position, h: pr.height });
      }
      if (corner) {
        for (const tr of textRects(space)) {
          if (pr.left < tr.right - 1 && pr.right > tr.left + 1 && pr.top < tr.bottom - 1 && pr.bottom > tr.top + 1) {
            bad.push({ id: p.id, reason: "text-overlap", pos: p.position, text: tr.text });
          }
        }
      } else {
        const nm = space.querySelector(".nm");
        const font = nm ? parseFloat(getComputedStyle(nm).fontSize) : 0;
        if (font < 15.5) bad.push({ id: p.id, reason: "occupied-font", pos: p.position, font });
        if (nm && Math.abs(nm.getBoundingClientRect().width - space.getBoundingClientRect().width) > 6) {
          bad.push({ id: p.id, reason: "name-not-full-width", pos: p.position });
        }
      }
    }
    return { bad, go: document.querySelectorAll("[data-space='0'] .piece").length };
  }, [...CORNERS]);
}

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
  const start = await inspect(page);
  if (start.bad.length || start.go < 3 || errors.length) {
    failed = true;
    console.error("FAIL start", width, height, start, errors);
  } else {
    console.log("PASS tokens GO", `${width}x${height}`, start.go);
  }

  await page.evaluate(() => {
    const state = window.__landlord.getState();
    state.players[0].position = 10;
    state.players[0].inJail = true;
    state.players[1].position = 10;
    state.players[1].inJail = false;
    state.players[2].position = 20;
    window.__landlord.redraw();
  });
  const jail = await inspect(page);
  if (jail.bad.length) {
    failed = true;
    console.error("FAIL jail/parking", width, height, jail);
  } else {
    console.log("PASS tokens jail+parking", `${width}x${height}`);
  }

  await page.evaluate(() => {
    const state = window.__landlord.getState();
    state.players[0].inJail = false;
    state.players[0].position = 3;
    state.players[1].position = 30;
    state.players[2].position = 0;
    window.__landlord.redraw();
  });
  const corners = await inspect(page);
  if (corners.bad.length) {
    failed = true;
    console.error("FAIL other corners", width, height, corners);
  } else {
    console.log("PASS tokens corners", `${width}x${height}`);
  }
  await page.close();
}
await browser.close();
if (failed) process.exit(1);
