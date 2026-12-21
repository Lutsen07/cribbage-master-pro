import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";
import fs from "node:fs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord/";
const out = "/opt/cursor/artifacts";
fs.mkdirSync(out, { recursive: true });

// Safari toolbars: subtract 74 CSS px from the height in each orientation.
const TOOLBAR_PX = 74;

const devices = [
  { id: "ipad-mini", name: "iPad mini", portrait: [744, 1133] },
  { id: "ipad", name: "iPad", portrait: [820, 1180] },
  { id: "ipad-air-11", name: "iPad Air 11", portrait: [820, 1180] },
  { id: "ipad-pro-11", name: "iPad Pro 11", portrait: [834, 1194] },
  { id: "ipad-pro-13", name: "iPad Pro 13", portrait: [1032, 1376] },
];

function viewports() {
  const list = [];
  for (const device of devices) {
    const [pw, ph] = device.portrait;
    list.push({
      device,
      orientation: "portrait",
      width: pw,
      height: ph - TOOLBAR_PX,
      full: `${pw}x${ph}`,
    });
    list.push({
      device,
      orientation: "landscape",
      width: ph,
      height: pw - TOOLBAR_PX,
      full: `${ph}x${pw}`,
    });
  }
  return list;
}

function slug(vp) {
  return `${vp.device.id}-${vp.orientation}-${vp.width}x${vp.height}`;
}

async function assertNoPageScroll(page, label) {
  const metrics = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    scrollWidth: document.documentElement.scrollWidth,
    bodyScrollHeight: document.body.scrollHeight,
    bodyScrollWidth: document.body.scrollWidth,
    innerHeight: window.innerHeight,
    innerWidth: window.innerWidth,
    scrollY: window.scrollY,
    scrollX: window.scrollX,
    appHeight: getComputedStyle(document.documentElement).getPropertyValue("--app-height").trim(),
    usedVh: [...document.styleSheets].some((sheet) => {
      try {
        return [...sheet.cssRules].some((rule) => String(rule.cssText).includes("100vh"));
      } catch {
        return false;
      }
    }),
  }));
  const problems = [];
  if (metrics.scrollHeight > metrics.innerHeight) {
    problems.push(`document scrollHeight ${metrics.scrollHeight} > innerHeight ${metrics.innerHeight}`);
  }
  if (metrics.scrollWidth > metrics.innerWidth) {
    problems.push(`document scrollWidth ${metrics.scrollWidth} > innerWidth ${metrics.innerWidth}`);
  }
  if (metrics.bodyScrollHeight > metrics.innerHeight) {
    problems.push(`body scrollHeight ${metrics.bodyScrollHeight} > innerHeight ${metrics.innerHeight}`);
  }
  if (metrics.bodyScrollWidth > metrics.innerWidth) {
    problems.push(`body scrollWidth ${metrics.bodyScrollWidth} > innerWidth ${metrics.innerWidth}`);
  }
  if (metrics.scrollY !== 0 || metrics.scrollX !== 0) {
    problems.push(`page scrolled to ${metrics.scrollX},${metrics.scrollY}`);
  }
  if (metrics.usedVh) problems.push("stylesheet uses 100vh");
  if (problems.length) throw new Error(`${label}: ${problems.join("; ")}`);
  return metrics;
}

async function boxesOutside(page, selector) {
  return page.evaluate((sel) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    return [...document.querySelectorAll(sel)].flatMap((el) => {
      if (el.hidden || el.closest("[hidden]")) return [];
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") return [];
      const r = el.getBoundingClientRect();
      const inside = r.width > 0 && r.height > 0
        && r.left >= -0.5 && r.top >= -0.5
        && r.right <= vw + 0.5 && r.bottom <= vh + 0.5;
      return inside ? [] : [{
        sel,
        text: (el.innerText || el.getAttribute("aria-label") || "").slice(0, 48),
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      }];
    });
  }, selector);
}

async function assertInside(page, label, selectors) {
  const bad = [];
  for (const sel of selectors) {
    const missing = await page.locator(sel).count();
    if (!missing) bad.push({ sel, text: "missing" });
    bad.push(...await boxesOutside(page, sel));
  }
  if (bad.length) throw new Error(`${label}: controls outside viewport ${JSON.stringify(bad)}`);
}

async function openFresh(browser, vp) {
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.removeItem("landlord-save-v1"));
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector("#start");
  return { context, page };
}

async function startGame(page, count) {
  await page.click(`[data-count="${count}"]`);
  await assertNoPageScroll(page, `setup ${count}`);
  await assertInside(page, `setup ${count} Start`, ["#start"]);
  await page.click("#start");
  await page.waitForSelector("[data-space='39']");
}

async function assertBoard(page, label) {
  await assertNoPageScroll(page, label);
  const count = await page.locator("[data-space]").count();
  if (count !== 40) throw new Error(`${label}: expected 40 spaces, got ${count}`);
  const badSpaces = await boxesOutside(page, "[data-space]");
  if (badSpaces.length) throw new Error(`${label}: spaces outside viewport ${JSON.stringify(badSpaces)}`);
  await assertInside(page, label, [
    "#banner",
    "#players",
    ".prow",
    "#dice-stage",
    "#actions button",
    "#prompt",
  ]);
}

async function giveManyProperties(page) {
  await page.evaluate(() => {
    const s = window.__landlord.getState();
    for (let i = 0; i < 40; i++) {
      if (s.props[i]) s.props[i].owner = i % 2;
    }
  });
}

const browser = await webkit.launch();
const failures = [];
const passes = [];

for (const vp of viewports()) {
  const label = `${vp.device.name} ${vp.orientation} ${vp.width}x${vp.height} (full ${vp.full} minus ${TOOLBAR_PX}px toolbar)`;
  const { context, page } = await openFresh(browser, vp);
  try {
    for (const count of [2, 6]) {
      await page.click(`[data-count="${count}"]`);
      await assertNoPageScroll(page, `${label} setup ${count}`);
      await assertInside(page, `${label} setup ${count}`, ["#start"]);
    }
    await page.screenshot({ path: `${out}/landlord-noscroll-${slug(vp)}-setup6.png` });

    await startGame(page, 6);
    await assertBoard(page, `${label} board`);
    await page.screenshot({ path: `${out}/landlord-noscroll-${slug(vp)}-board.png` });

    await page.click("[data-space='39']");
    await page.waitForSelector("[data-close]");
    await assertNoPageScroll(page, `${label} deed`);
    await assertInside(page, `${label} deed`, [".sheet", "[data-close]"]);
    await page.click("[data-close]");

    await page.click("[data-player='0']");
    await page.waitForSelector("[data-close]");
    await assertNoPageScroll(page, `${label} holdings`);
    await assertInside(page, `${label} holdings`, [".sheet", "[data-close]"]);
    await page.click("[data-close]");

    await giveManyProperties(page);
    await page.click("[data-act=trade]");
    await page.waitForSelector("#offer-trade");
    await assertNoPageScroll(page, `${label} trade`);
    await assertInside(page, `${label} trade`, [".sheet", "#offer-trade", "[data-close]"]);
    const clippedTrade = await page.evaluate(() => {
      const sheet = document.querySelector(".sheet").getBoundingClientRect();
      return [...document.querySelectorAll(".trade-prop")].flatMap((el) => {
        const r = el.getBoundingClientRect();
        const clippedX = r.left < sheet.left - 1 || r.right > sheet.right + 1;
        return clippedX ? [{ name: el.innerText, left: r.left, right: r.right, sheetLeft: sheet.left, sheetRight: sheet.right }] : [];
      });
    });
    if (clippedTrade.length) throw new Error(`${label} trade buttons clip: ${JSON.stringify(clippedTrade)}`);
    await page.click("[data-close]");

    await page.click("[data-act=manage]");
    await page.waitForSelector("[data-close]");
    await assertNoPageScroll(page, `${label} build/mortgage`);
    await assertInside(page, `${label} build/mortgage`, [".sheet", "[data-close]"]);
    await page.click("[data-close]");

    await page.evaluate(() => window.__landlord.forceDice([1, 2]));
    await page.click("[data-act=roll]");
    const buy = page.locator("[data-buy-deed]");
    if (await buy.count()) {
      await assertNoPageScroll(page, `${label} buy deed`);
      await assertInside(page, `${label} buy deed`, ["[data-buy-deed] button"]);
      await page.locator("[data-buy-deed] [data-act=declineBuy]").click();
    }
    if (await page.locator("[data-act=auctionPass]").count()) {
      await assertNoPageScroll(page, `${label} auction`);
      await assertInside(page, `${label} auction`, ["#banner", "#actions button"]);
      const banner = await page.locator("#banner").innerText();
      if (!banner.includes("Player 1")) {
        throw new Error(`${label} auction banner should name the bidder Player 1: ${banner}`);
      }
    }

    await page.evaluate(() => {
      const s = window.__landlord.getState();
      for (const prop of Object.values(s.props)) {
        prop.owner = null;
        prop.mortgaged = false;
        prop.houses = 0;
      }
      s.players[0].cash = 0;
      s.props[1].owner = 0;
      s.props[3].owner = 0;
      s.props[1].mortgaged = true;
      s.props[3].mortgaged = true;
      s.phase = "debt";
      s.debt = { debtorId: 0, amount: 200, creditorId: "bank", reason: "Income Tax", potFee: true, paid: 0 };
      s.currentIndex = 0;
      s.auction = null;
      s.pending = null;
    });
    await page.evaluate(() => window.__landlord.dispatch({ type: "bankrupt" }));
    const bankBanner = await page.locator("#banner").innerText();
    const bankState = await page.evaluate(() => window.__landlord.getState());
    if (bankState.phase !== "auction") throw new Error(`${label} T2 expected auction, got ${bankState.phase}`);
    if (bankBanner.includes("Player 1") || !bankBanner.includes("Player 2")) {
      throw new Error(`${label} T2 bank auction banner named the wrong player: ${bankBanner}`);
    }
    await assertNoPageScroll(page, `${label} bank auction`);
    await assertInside(page, `${label} bank auction`, ["#banner", "#actions button"]);

    passes.push(label);
    console.log("PASS", label);
  } catch (err) {
    failures.push(`${label}: ${err.message}`);
    console.error("FAIL", label, err.message);
    await page.screenshot({ path: `${out}/landlord-noscroll-${slug(vp)}-FAIL.png` }).catch(() => {});
  }
  await context.close();
}

await browser.close();
console.log(JSON.stringify({ toolbarPx: TOOLBAR_PX, passed: passes.length, failed: failures.length, failures }, null, 2));
if (failures.length) process.exit(1);
