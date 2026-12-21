import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord/";
const sizes = [
  [1133, 670],
  [1180, 746],
  [1194, 760],
  [1376, 958],
];

const browser = await webkit.launch();
let failed = false;

for (const [width, height] of sizes) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.removeItem("landlord-save-v1"));
  await page.reload({ waitUntil: "networkidle" });
  await page.click("#start");
  await page.waitForSelector("[data-space='39']");
  const report = await page.evaluate(() => {
    const clipped = [...document.querySelectorAll(".space .nm, .space .pr")].flatMap((el) => {
      const space = el.closest(".space").getBoundingClientRect();
      const box = el.getBoundingClientRect();
      const scaled = getComputedStyle(el).transform !== "none";
      const cut = (!scaled && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1))
        || box.left < space.left - 1 || box.right > space.right + 1
        || box.top < space.top - 1 || box.bottom > space.bottom + 1;
      if (cut) {
        return [{ text: el.textContent, sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight }];
      }
      return [];
    });
    const name = document.querySelector("[data-space='21'] .nm");
    const price = document.querySelector("[data-space='21'] .pr");
    const space = document.querySelector("[data-space='1']").getBoundingClientRect();
    return {
      clipped,
      namePx: parseFloat(getComputedStyle(name).fontSize),
      pricePx: parseFloat(getComputedStyle(price).fontSize),
      name: name.textContent,
      edgeW: space.width,
      scrollH: document.documentElement.scrollHeight,
      scrollW: document.documentElement.scrollWidth,
      ih: innerHeight,
      iw: innerWidth,
    };
  });
  if (report.clipped.length || report.scrollH > report.ih || report.scrollW > report.iw) {
    failed = true;
    console.error("FAIL", width, height, report);
  } else if (width === 1180 && (report.namePx < 14 || report.pricePx < 14 || report.namePx > 16 || report.pricePx > 16)) {
    failed = true;
    console.error("FAIL font too small", report);
  } else {
    console.log("PASS", `${width}x${height}`, `name ${report.namePx}px`, `price ${report.pricePx}px`, report.name);
  }
  await page.evaluate(() => {
    const s = window.__landlord.getState();
    s.props[1].owner = 0;
    s.props[3].owner = 0;
    s.props[5].owner = 0;
    s.props[12].owner = 1;
    s.props[28].owner = 1;
    s.props[39].owner = 1;
    s.props[39].houses = 5;
    s.props[37].owner = 1;
    s.props[29].owner = 0;
    s.props[26].owner = 0;
    s.props[27].owner = 0;
    s.props[29].houses = 5;
    s.props[15].owner = 0;
    s.props[15].mortgaged = true;
    window.__landlord.redraw();
  });
  const owned = await page.evaluate(() => {
    const clipped = [...document.querySelectorAll(".space .nm, .space .pr")].flatMap((el) => {
      const space = el.closest(".space").getBoundingClientRect();
      const box = el.getBoundingClientRect();
      const scaled = getComputedStyle(el).transform !== "none";
      const cut = (!scaled && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1))
        || box.left < space.left - 1 || box.right > space.right + 1
        || box.top < space.top - 1 || box.bottom > space.bottom + 1;
      return cut ? [el.textContent] : [];
    });
    return {
      clipped,
      med: document.querySelector("[data-space='1'] .pr").textContent,
      medColor: document.querySelector("[data-space='1'] .pr").style.color,
      boardwalk: document.querySelector("[data-space='39'] .pr").textContent,
      utility: document.querySelector("[data-space='12'] .pr").textContent,
      mortgaged: document.querySelector("[data-space='15'] .pr").textContent,
      unowned: document.querySelector("[data-space='6'] .pr").textContent,
      scrollH: document.documentElement.scrollHeight,
      scrollW: document.documentElement.scrollWidth,
      ih: innerHeight,
      iw: innerWidth,
    };
  });
  if (owned.clipped.length || owned.scrollH > owned.ih || owned.scrollW > owned.iw) {
    failed = true;
    console.error("FAIL owned labels", width, height, owned);
  } else if (owned.med !== "Rent $4" || owned.boardwalk !== "Rent $2000" || owned.utility !== "10× dice" || owned.mortgaged !== "Mortgaged" || owned.unowned !== "$100") {
    failed = true;
    console.error("FAIL owned rent text", width, height, owned);
  } else {
    console.log("PASS owned rent labels", `${width}x${height}`, owned.med, owned.boardwalk, owned.utility);
  }
  await page.close();
}

// 3 and 6 tokens stay distinguishable on one space.
for (const count of [3, 6]) {
  const page = await browser.newPage({ viewport: { width: 1180, height: 746 }, hasTouch: true });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.removeItem("landlord-save-v1"));
  await page.reload({ waitUntil: "networkidle" });
  await page.click(`[data-count="${count}"]`);
  await page.click("#start");
  await page.evaluate((n) => {
    const s = window.__landlord.getState();
    s.players.slice(0, n).forEach((p) => { p.position = 0; });
    window.__landlord.redraw();
  }, count);
  const tokens = await page.locator("[data-space='0'] .tok").evaluateAll((els) => els.map((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, color: getComputedStyle(el).borderColor };
  }));
  const spaceW = await page.locator("[data-space='0']").evaluate((el) => el.getBoundingClientRect().width);
  if (tokens.length !== count) {
    failed = true;
    console.error("FAIL token count", count, tokens.length);
  }
  const centers = new Set(tokens.map((t) => `${Math.round(t.x)}:${Math.round(t.y)}`));
  if (centers.size !== count) {
    failed = true;
    console.error("FAIL tokens not distinguishable", count, tokens);
  }
  if (count === 3 && tokens[0].w < spaceW * 0.35) {
    failed = true;
    console.error("FAIL tokens too small", tokens[0].w, spaceW);
  }
  console.log("PASS tokens", count, "width", Math.round(tokens[0].w), "space", Math.round(spaceW));
  await page.close();
}

await browser.close();
if (failed) process.exit(1);
