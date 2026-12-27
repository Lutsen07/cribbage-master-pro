import { webkit, chromium } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";

async function open(engine, width, height) {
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
  return { browser, page, errors };
}

async function skipZoom(engine, name) {
  const { browser, page, errors } = await open(engine, 1180, 820);
  await page.evaluate(() => {
    const api = window.__landlord;
    api.getState().players[0].position = 0;
    api.forceDice([1, 2]);
    api.dispatch({ type: "roll" });
  });
  await page.waitForFunction(() => document.getElementById("board").classList.contains("land-zoom") && !document.getElementById("overlay").hidden);
  const cash = await page.evaluate(() => window.__landlord.getState().players[0].cash);
  const t0 = Date.now();
  await page.click("#overlay .sheet", { position: { x: 24, y: 24 } });
  await page.waitForFunction(() => !document.getElementById("board").classList.contains("land-zoom"), null, { timeout: 400 });
  const skipped = Date.now() - t0;
  const after = await page.evaluate(() => ({
    cash: window.__landlord.getState().players[0].cash,
    phase: window.__landlord.getState().phase,
    owner: window.__landlord.getState().props[3].owner,
    zoom: document.getElementById("board").classList.contains("land-zoom"),
  }));
  if (after.cash !== cash || after.owner != null || after.phase !== "buy") {
    throw new Error(name + " skip tap also bought " + JSON.stringify(after));
  }
  await page.click("#overlay [data-act=buy]");
  const bought = await page.evaluate(() => window.__landlord.getState().props[3].owner);
  if (bought !== 0) throw new Error(name + " next tap did not buy");
  if (errors.length) throw new Error(name + " console " + errors.join(" | "));
  await browser.close();
  return skipped;
}

async function skipBuild(engine, name, hotel) {
  const { browser, page, errors } = await open(engine, 1180, 820);
  await page.evaluate((wantHotel) => {
    const api = window.__landlord;
    const s = api.getState();
    s.props[1].owner = 0;
    s.props[3].owner = 0;
    s.props[1].houses = wantHotel ? 4 : 0;
    s.props[3].houses = wantHotel ? 4 : 0;
    s.phase = "manage";
    s.pending = null;
    api.redraw();
  }, hotel);
  await page.click("[data-act=manage]");
  await page.waitForSelector(hotel ? "[data-hotel='1']" : "[data-build='1']");
  await page.click(hotel ? "[data-hotel='1']" : "[data-build='1']");
  await page.waitForSelector(hotel ? ".fx-hotel" : ".fx-house", { timeout: 2000 });
  const houses = await page.evaluate(() => window.__landlord.getState().props[1].houses);
  await page.click("#overlay .sheet", { position: { x: 20, y: 16 } });
  await page.waitForFunction((sel) => !document.querySelector(sel), hotel ? ".fx-hotel" : ".fx-house", { timeout: 400 });
  const after = await page.evaluate(() => ({
    houses: window.__landlord.getState().props[1].houses,
    other: window.__landlord.getState().props[3].houses,
    sheet: !document.getElementById("overlay").hidden,
  }));
  if (after.houses !== houses || after.other !== (hotel ? 4 : 0) || !after.sheet) {
    throw new Error(name + " skip tap changed the build " + JSON.stringify({ houses, after }));
  }
  if (!hotel) {
    await page.click("[data-build='3']");
    const built = await page.evaluate(() => window.__landlord.getState().props[3].houses);
    if (built !== 1) throw new Error(name + " next tap did not build");
  }
  if (errors.length) throw new Error(name + " console " + errors.join(" | "));
  await browser.close();
}

async function skipStamp(engine, name) {
  const { browser, page, errors } = await open(engine, 1180, 820);
  await page.evaluate(() => {
    const api = window.__landlord;
    api.getState().players[0].position = 0;
    api.forceDice([1, 2]);
    api.dispatch({ type: "roll" });
  });
  await page.waitForSelector("#overlay [data-act=buy]");
  await page.waitForFunction(() => !document.getElementById("board").classList.contains("land-zoom"));
  await page.click("#overlay [data-act=buy]");
  await page.waitForSelector(".fx-stamp", { timeout: 2000 });
  const spot = await page.evaluate(() => {
    const space = document.querySelector('[data-space="10"]');
    const r = space.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.mouse.click(spot.x, spot.y);
  await page.waitForFunction(() => !document.querySelector(".fx-stamp"), null, { timeout: 400 });
  if (errors.length) throw new Error(name + " console " + errors.join(" | "));
  await browser.close();
}

async function manageClick(engine, name) {
  const { browser, page, errors } = await open(engine, 1180, 820);
  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    s.props[1].owner = 0;
    s.props[3].owner = 0;
    s.players[0].position = 0;
    s.phase = "roll";
    s.pending = null;
    api.redraw();
    api.forceDice([1, 2]);
    api.dispatch({ type: "roll" });
  });
  await page.waitForSelector("[data-act=manage]");
  await page.waitForFunction(() => document.getElementById("board").classList.contains("land-zoom"));
  await page.waitForTimeout(480);
  const before = await page.evaluate(() => {
    const btn = document.querySelector("[data-act=manage]");
    const r = btn.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      box: [r.x, r.y, r.width, r.height],
      hit: !!hit?.closest("[data-act=manage]"),
      ui: document.getElementById("center-ui").style.width,
    };
  });
  await page.evaluate(() => window.__landlord.redraw());
  const after = await page.evaluate(() => {
    const btn = document.querySelector("[data-act=manage]");
    const r = btn.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      box: [r.x, r.y, r.width, r.height],
      hit: !!hit?.closest("[data-act=manage]"),
      ui: document.getElementById("center-ui").style.width,
      zoom: document.getElementById("board").classList.contains("land-zoom"),
    };
  });
  if (!before.hit || !after.hit) throw new Error(name + " Manage is covered " + JSON.stringify({ before, after }));
  if (before.ui !== after.ui || before.box.some((n, i) => Math.abs(n - after.box[i]) > 0.5)) {
    throw new Error(name + " Manage moved during zoom " + JSON.stringify({ before, after }));
  }
  const zooming = await page.evaluate(() => document.getElementById("board").classList.contains("land-zoom"));
  if (zooming) {
    await page.click("[data-act=manage]", { timeout: 2000 });
    const swallowed = await page.evaluate(() => ({
      zoom: document.getElementById("board").classList.contains("land-zoom"),
      sheet: !!document.querySelector(".manage-row, .owned-empty-sheet"),
    }));
    if (swallowed.zoom || swallowed.sheet) throw new Error(name + " zoom tap was not swallowed " + JSON.stringify(swallowed));
  }
  const t0 = Date.now();
  await page.click("[data-act=manage]", { timeout: 2000 });
  const opened = await page.evaluate(() => !!document.querySelector(".manage-row, .owned-empty-sheet"));
  if (!opened) throw new Error(name + " Manage click did not open the sheet");
  if (Date.now() - t0 > 2000) throw new Error(name + " Manage click was slow");
  if (errors.length) throw new Error(name + " console " + errors.join(" | "));
  await browser.close();
}

await skipZoom(webkit, "webkit");
await skipZoom(chromium, "chromium");
await skipBuild(webkit, "webkit", false);
await skipBuild(chromium, "chromium", false);
await skipBuild(webkit, "webkit-hotel", true);
await skipStamp(webkit, "webkit");
await manageClick(chromium, "chromium");
await manageClick(webkit, "webkit");
console.log("b8-skip-manage ok");
