import { webkit, chromium } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";

async function run(engine, name, width, height) {
  const browser = await engine.launch();
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await page.click("#start");
  await page.waitForSelector("[data-space='0']");

  const board = await page.evaluate(() => {
    const streets = [...document.querySelectorAll('.space[data-kind="street"]')];
    const specials = [...document.querySelectorAll('.space[data-kind="railroad"], .space[data-kind="utility"], .space[data-kind="tax"], .space[data-kind="chance"], .space[data-kind="chest"]')];
    const corners = [0, 10, 20, 30].map((i) => !!document.querySelector(`[data-space="${i}"] .corner-cast svg`));
    const labels = [];
    for (const space of document.querySelectorAll(".space")) {
      const sr = space.getBoundingClientRect();
      for (const el of space.querySelectorAll(".nm, .pr, .jail-in-label, .jail-visit-label")) {
        if (!el.textContent.trim()) continue;
        const r = el.getBoundingClientRect();
        const size = parseFloat(getComputedStyle(el).fontSize);
        if (size < 12 || r.left < sr.left - 1 || r.right > sr.right + 1 || r.top < sr.top - 1 || r.bottom > sr.bottom + 1) {
          labels.push({ space: space.dataset.space, text: el.textContent.trim(), size });
        }
      }
    }
    return {
      streetArt: streets.every((el) => el.querySelector(".art")),
      specialArt: specials.every((el) => el.querySelector(".glyph")),
      corners: corners.every(Boolean),
      labels,
      night: document.body.classList.contains("night-table"),
      mood: document.body.dataset.mood,
      shadow: !!document.querySelector(".piece-shadow"),
      scroll: document.documentElement.scrollHeight > document.documentElement.clientHeight + 1,
    };
  });
  if (!board.streetArt || !board.specialArt || !board.corners) throw new Error(name + " board art " + JSON.stringify(board));
  if (board.labels.length) throw new Error(name + " labels unreadable " + JSON.stringify(board.labels.slice(0, 6)));
  if (!board.night || !board.mood) throw new Error(name + " night lighting " + JSON.stringify(board));
  if (!board.shadow) throw new Error(name + " token shadow missing");
  if (board.scroll) throw new Error(name + " page scrolled");

  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    s.props[1].owner = 0;
    s.props[3].owner = 0;
    api.redraw();
  });
  const glow = await page.evaluate(() => ({
    owned: document.querySelector('[data-space="1"]')?.classList.contains("owned"),
    set: document.querySelector('[data-space="1"]')?.classList.contains("set"),
  }));
  if (!glow.owned || !glow.set) throw new Error(name + " owned glow " + JSON.stringify(glow));

  await page.click("#settings");
  await page.waitForSelector("#night-toggle");
  const nightLabel = await page.locator("#night-toggle").innerText();
  if (nightLabel !== "On") throw new Error(name + " night lighting not on by default " + nightLabel);
  await page.click("#night-toggle");
  const nightOff = await page.evaluate(() => document.body.classList.contains("night-table"));
  if (nightOff) throw new Error(name + " night toggle did not turn off");
  await page.click("[data-close]");

  await page.evaluate(() => {
    const api = window.__landlord;
    api.forceDice([1, 2]);
    api.dispatch({ type: "roll" });
  });
  await page.waitForTimeout(120);
  const moving = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
      || document.documentElement.scrollHeight > document.documentElement.clientHeight + 1,
    cam: document.getElementById("board")?.classList.contains("cam-follow") || document.getElementById("board")?.classList.contains("land-zoom"),
  }));
  if (moving.scroll) throw new Error(name + " camera caused scroll " + JSON.stringify(moving));
  await page.waitForFunction(() => !window.__landlord.isMoving());
  await page.waitForFunction(() => !document.querySelector(".board.land-zoom, .fx-stamp, .fx-house, .fx-hotel"));

  await page.click("#settings");
  await page.click("#fewer-toggle");
  await page.click("[data-close]");
  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    s.phase = "roll";
    s.pending = null;
    s.currentIndex = 0;
    s.players[0].position = 0;
    api.redraw();
    api.forceDice([2, 3]);
    api.dispatch({ type: "roll" });
  });
  const snapped = await page.evaluate(() => ({
    translate: document.getElementById("board")?.style.translate || "",
    fewer: window.__landlord.prefs().fewer,
  }));
  if (!snapped.fewer || snapped.translate) throw new Error(name + " camera did not snap " + JSON.stringify(snapped));
  if (errors.length) throw new Error(name + " console " + errors.join(" | "));
  await browser.close();
}

for (const [w, h] of [[1024, 768], [1180, 820]]) {
  await run(webkit, "webkit " + w, w, h);
  await run(chromium, "chromium " + w, w, h);
}
console.log("b6-board ok");
