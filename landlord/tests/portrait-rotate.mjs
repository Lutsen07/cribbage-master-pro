import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord/";
const TOOLBAR_PX = 74;
const MESSAGE = "Turn your iPad sideways";

const devices = [
  { id: "ipad-mini", name: "iPad mini", portrait: [744, 1133] },
  { id: "ipad", name: "iPad", portrait: [820, 1180] },
  { id: "ipad-air-11", name: "iPad Air 11", portrait: [820, 1180] },
  { id: "ipad-pro-11", name: "iPad Pro 11", portrait: [834, 1194] },
  { id: "ipad-pro-13", name: "iPad Pro 13", portrait: [1032, 1376] },
];

async function assertNoPageScroll(page, label) {
  const metrics = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    scrollWidth: document.documentElement.scrollWidth,
    innerHeight: window.innerHeight,
    innerWidth: window.innerWidth,
    scrollY: window.scrollY,
    scrollX: window.scrollX,
  }));
  if (metrics.scrollHeight > metrics.innerHeight || metrics.scrollWidth > metrics.innerWidth) {
    throw new Error(`${label}: page scrolls ${JSON.stringify(metrics)}`);
  }
  if (metrics.scrollY !== 0 || metrics.scrollX !== 0) {
    throw new Error(`${label}: page offset ${metrics.scrollX},${metrics.scrollY}`);
  }
}

async function assertRotateMessage(page, label) {
  const info = await page.evaluate((expected) => {
    const msg = document.getElementById("rotate-msg");
    const style = msg ? getComputedStyle(msg) : null;
    const box = msg ? msg.getBoundingClientRect() : null;
    const hiddenUi = ["#app", "#setup", "#game", "#board", "#banner", "#start", "#overlay"].map((sel) => {
      const el = document.querySelector(sel);
      if (!el) return { sel, visible: false };
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const visible = cs.visibility !== "hidden" && cs.display !== "none" && r.width > 0 && r.height > 0
        && Number(cs.opacity) !== 0;
      return { sel, visible, visibility: cs.visibility, display: cs.display };
    });
    return {
      text: msg ? msg.textContent.trim() : "",
      display: style?.display,
      fontSize: style ? parseFloat(style.fontSize) : 0,
      box,
      hiddenUi,
      expected,
    };
  }, MESSAGE);

  if (info.text !== MESSAGE) throw new Error(`${label}: message was "${info.text}"`);
  if (info.display === "none" || !info.box || info.box.width < 1 || info.box.height < 1) {
    throw new Error(`${label}: rotate message is not visible`);
  }
  if (info.fontSize < 32) throw new Error(`${label}: message text is not large (${info.fontSize}px)`);
  if (info.box.top > 1 || info.box.left > 1 || info.box.bottom < info.box.height - 1) {
    // full screen cover
  }
  const vw = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
  if (info.box.width < vw.w - 1 || info.box.height < vw.h - 1) {
    throw new Error(`${label}: rotate message is not full screen ${JSON.stringify(info.box)} vs ${JSON.stringify(vw)}`);
  }
  const visibleUi = info.hiddenUi.filter((item) => item.visible);
  if (visibleUi.length) throw new Error(`${label}: game UI still visible ${JSON.stringify(visibleUi)}`);
  await assertNoPageScroll(page, label);
}

const browser = await webkit.launch();
const failures = [];

for (const device of devices) {
  const [pw, ph] = device.portrait;
  const portrait = { width: pw, height: ph - TOOLBAR_PX };
  const landscape = { width: ph, height: pw - TOOLBAR_PX };
  const label = `${device.name} portrait ${portrait.width}x${portrait.height}`;
  const context = await browser.newContext({
    viewport: portrait,
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  try {
    await page.goto(url, { waitUntil: "networkidle" });
    await page.evaluate(() => localStorage.removeItem("landlord-save-v1"));
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForSelector("#rotate-msg");
    await assertRotateMessage(page, `${label} setup`);
    await page.setViewportSize(landscape);
    await page.waitForSelector("#start");
    await page.click("#start");
    await page.waitForSelector("[data-space='39']");
    await page.evaluate(() => window.__landlord.forceDice([1, 2]));
    await page.click("[data-act=roll]");
    await page.waitForSelector("[data-buy-deed]");
    await page.locator("[data-buy-deed] [data-act=buy]").click();
    await page.waitForFunction(() => window.__landlord.getState().props[3].owner === 0);
    const before = await page.evaluate(() => JSON.stringify(window.__landlord.getState()));

    await page.setViewportSize(portrait);
    await assertRotateMessage(page, `${label} during game`);
    const during = await page.evaluate(() => JSON.stringify(window.__landlord.getState()));
    if (during !== before) throw new Error(`${label}: game state changed while portrait`);

    await page.setViewportSize(landscape);
    await page.waitForSelector("[data-space='39']");
    const after = await page.evaluate(() => JSON.stringify(window.__landlord.getState()));
    if (after !== before) throw new Error(`${label}: game state changed after rotating back`);
    const resumed = await page.evaluate(() => {
      const board = document.getElementById("board");
      const msg = document.getElementById("rotate-msg");
      return {
        boardVisible: getComputedStyle(board).visibility !== "hidden" && board.getBoundingClientRect().width > 0,
        msgHidden: getComputedStyle(msg).display === "none",
        owner: window.__landlord.getState().props[3].owner,
      };
    });
    if (!resumed.boardVisible || !resumed.msgHidden || resumed.owner !== 0) {
      throw new Error(`${label}: game did not resume ${JSON.stringify(resumed)}`);
    }
    console.log("PASS", label);
  } catch (err) {
    failures.push(`${label}: ${err.message}`);
    console.error("FAIL", label, err.message);
  }
  await context.close();
}

await browser.close();
if (failures.length) {
  console.error(JSON.stringify({ toolbarPx: TOOLBAR_PX, failures }, null, 2));
  process.exit(1);
}
console.log(JSON.stringify({ toolbarPx: TOOLBAR_PX, passed: devices.length, failed: 0 }, null, 2));
