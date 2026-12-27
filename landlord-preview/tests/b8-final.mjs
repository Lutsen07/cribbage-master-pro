import { webkit, chromium } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";

async function run(engine, name) {
  const browser = await engine.launch();
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 }, hasTouch: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });

  const setup = await page.evaluate(() => ({
    four: document.querySelector('[data-count="4"]')?.getAttribute("aria-label"),
    pot: document.getElementById("pot-toggle")?.getAttribute("aria-label"),
  }));
  if (setup.four !== "4 players") throw new Error(name + " count label " + JSON.stringify(setup));
  if (setup.pot !== "Free Parking pot: off") throw new Error(name + " pot label " + JSON.stringify(setup));

  await page.click("#start");
  await page.waitForSelector("[data-act=roll]");
  const banner = await page.evaluate(() => {
    const who = document.querySelector("#banner .who");
    const status = document.querySelector("#banner .who + div");
    const line = (el) => {
      const style = getComputedStyle(el);
      return { text: el.textContent, wrap: style.whiteSpace, height: el.getBoundingClientRect().height, line: parseFloat(style.lineHeight) || parseFloat(style.fontSize) };
    };
    return {
      liveBanner: document.getElementById("banner")?.getAttribute("aria-live"),
      livePrompt: document.getElementById("prompt")?.getAttribute("aria-live"),
      who: line(who),
      status: line(status),
      bannerHeight: document.getElementById("banner").getBoundingClientRect().height,
    };
  });
  if (banner.liveBanner !== "polite" || banner.livePrompt !== "polite") throw new Error(name + " aria-live " + JSON.stringify(banner));
  if (banner.who.wrap !== "nowrap" || banner.status.wrap !== "nowrap") throw new Error(name + " banner wraps " + JSON.stringify(banner));
  if (banner.who.height > banner.who.line + 4 || banner.status.height > banner.status.line + 4) {
    throw new Error(name + " banner taller than one line " + JSON.stringify(banner));
  }
  const fit = await page.evaluate(() => {
    const who = document.querySelector("#banner .who");
    const cash = document.querySelector("#banner .cash");
    return {
      text: who.textContent,
      clipped: who.scrollWidth > who.clientWidth + 1,
      overlapsCash: (() => {
        const a = who.getBoundingClientRect();
        const b = cash.getBoundingClientRect();
        return a.right > b.left + 1 && a.bottom > b.top + 1 && a.top < b.bottom - 1;
      })(),
    };
  });
  if (!fit.text.includes("Player 1") || fit.clipped || fit.overlapsCash) {
    throw new Error(name + " banner text cut off " + JSON.stringify(fit));
  }

  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    s.props[1].owner = 0;
    s.props[3].owner = 0;
    s.props[1].houses = 0;
    s.props[3].houses = 1;
    s.phase = "manage";
    api.redraw();
  });
  await page.click("[data-act=manage]");
  await page.waitForSelector(".manage-row");
  const sheet = await page.evaluate(() => {
    const rows = [...document.querySelectorAll(".manage-row")].map((row) => {
      const nameEl = row.querySelector(".manage-name");
      const words = [...(nameEl?.querySelectorAll(".nw") || [])];
      const tops = words.map((el) => Math.round(el.getBoundingClientRect().top));
      const build = row.querySelector("[data-build]");
      return {
        name: nameEl?.textContent || "",
        oneLine: tops.length > 0 && tops.every((top) => Math.abs(top - tops[0]) <= 2),
        lit: row.classList.contains("can-build"),
        buildEnabled: !!build && !build.disabled,
      };
    });
    return rows;
  });
  if (!sheet.length) throw new Error(name + " build sheet empty");
  for (const row of sheet) {
    if (!row.oneLine) throw new Error(name + " build name wrapped " + JSON.stringify(row));
    if (row.lit !== row.buildEnabled) throw new Error(name + " guide mismatch " + JSON.stringify(row));
  }
  if (!sheet.some((row) => row.lit) || !sheet.some((row) => !row.lit)) {
    throw new Error(name + " guide did not split legal and illegal streets " + JSON.stringify(sheet));
  }

  const scroll = await page.evaluate(() => document.documentElement.scrollHeight > document.documentElement.clientHeight + 1);
  if (scroll) throw new Error(name + " page scrolled");
  if (errors.length) throw new Error(name + " console " + errors.join(" | "));
  await browser.close();
}

await run(webkit, "webkit");
await run(chromium, "chromium");
console.log("b8-final ok");
