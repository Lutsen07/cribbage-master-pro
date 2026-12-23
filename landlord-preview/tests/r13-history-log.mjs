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
  await page.waitForSelector("[data-act=roll]");
  await page.evaluate(() => {
    const api = window.__landlord;
    for (let i = 0; i < 8; i++) {
      api.forceDice([1, 2]);
      api.dispatch({ type: "roll" });
      const s = api.getState();
      if (s.phase === "buy") api.dispatch({ type: "buy" });
      if (api.getState().phase === "manage" || api.getState().phase === "end") api.dispatch({ type: "endTurn" });
    }
    api.redraw();
  });
  if (await page.locator("#history-recap").count()) await page.click("#history-recap");
  const btn = await page.locator("#history-btn").boundingBox();
  if (!btn || btn.width < 44 || btn.height < 44) throw new Error(name + " history button " + JSON.stringify(btn));
  await page.click("#history-btn");
  await page.waitForSelector("[data-history-log]");
  const view = await page.evaluate(() => {
    const sheet = document.querySelector("[data-history-log]");
    const scroll = sheet.querySelector(".history-scroll");
    const turns = [...sheet.querySelectorAll("[data-turn]")].map((el) => el.dataset.turn);
    return {
      headings: [...sheet.querySelectorAll(".history-turn h3")].map((el) => el.textContent.replace(/\s+/g, " ").trim()),
      turns,
      pageScroll: document.documentElement.scrollHeight > document.documentElement.clientHeight + 1 || document.body.scrollHeight > document.body.clientHeight + 1,
      sheetScroll: scroll.scrollHeight > scroll.clientHeight + 1,
      overflow: getComputedStyle(scroll).overflowY,
    };
  });
  if (!view.headings.length || !/^Turn \d+ - /.test(view.headings[0].replace(/^.*?Turn/, "Turn"))) {
    const ok = view.headings.some((h) => /Turn \d+ - /.test(h));
    if (!ok) throw new Error(name + " headings " + JSON.stringify(view.headings));
  }
  const nums = view.turns.map(Number);
  if (nums.some((n, i) => i && n > nums[i - 1])) throw new Error(name + " not newest first " + nums.join(","));
  if (view.pageScroll) throw new Error(name + " page scrolled");
  if (view.overflow !== "auto" && view.overflow !== "scroll") throw new Error(name + " log overflow " + view.overflow);
  if (errors.length) throw new Error(name + " console " + errors.join(" | "));
  await browser.close();
}

for (const [w, h] of [[1024, 768], [1180, 820], [1133, 670]]) {
  await run(webkit, "webkit " + w, w, h);
  await run(chromium, "chromium " + w, w, h);
}
console.log("r13-history-log ok");
