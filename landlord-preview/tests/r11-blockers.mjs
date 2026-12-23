import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";
const sizes = [[1024, 768], [1133, 670], [1180, 746], [1180, 820], [1376, 958]];
const browser = await webkit.launch();
const errors = [];

async function open(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => {
    localStorage.removeItem("landlord-preview-save-v1");
    localStorage.removeItem("landlord-preview-prefs");
  });
  await page.reload({ waitUntil: "networkidle" });
  return page;
}

for (const [width, height] of sizes) {
  const page = await open(width, height);
  await page.click('[data-count="6"]');
  await page.click("#start");
  await page.waitForSelector("[data-act=roll]");
  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    const owned = [1, 3, 5, 6, 8, 9, 11, 12, 13, 14, 16, 18, 19];
    for (const i of owned) s.props[i].owner = s.players[0].id;
    s.phase = "manage";
    api.redraw();
  });
  await page.waitForTimeout(120);
  const layout = await page.evaluate(() => {
    const players = document.getElementById("players").getBoundingClientRect();
    const rows = [...document.querySelectorAll(".prow")].map((row) => {
      const r = row.getBoundingClientRect();
      const pips = [...row.querySelectorAll(".set-pip, .count-pip")].map((p) => p.getBoundingClientRect());
      const mid = document.elementFromPoint(r.left + Math.min(40, r.width / 2), r.top + r.height / 2);
      return {
        name: row.querySelector(".chip-name")?.textContent,
        h: r.height,
        top: r.top,
        bottom: r.bottom,
        visible: r.height >= 40 && r.top >= 0 && r.bottom <= innerHeight + 1 && r.top >= players.top - 1 && r.bottom <= players.bottom + 1,
        hit: mid?.closest(".prow") === row,
        pipOverflow: pips.some((p) => p.right > r.right + 0.5 || p.left < r.left - 0.5),
        rowRight: Math.round(r.right),
        pipRight: pips.length ? Math.round(Math.max(...pips.map((p) => p.right))) : null,
      };
    });
    const chips = [...document.querySelectorAll(".count-pip")].map((el) => {
      const r = el.getBoundingClientRect();
      return { text: el.textContent.trim(), w: r.width, h: r.height, wrap: getComputedStyle(el).whiteSpace };
    });
    const banner = document.getElementById("banner");
    const who = banner.querySelector(".who");
    const sub = who?.nextElementSibling;
    return {
      playersH: players.height,
      rows,
      chips,
      banner: {
        text: banner.innerText,
        clientH: banner.clientHeight,
        scrollH: banner.scrollHeight,
        whoClientH: who?.clientHeight,
        whoScrollH: who?.scrollHeight,
        subClientH: sub?.clientHeight,
        subScrollH: sub?.scrollHeight,
        whoFont: who ? parseFloat(getComputedStyle(who).fontSize) : 0,
        subFont: sub ? parseFloat(getComputedStyle(sub).fontSize) : 0,
      },
    };
  });
  if (layout.banner.scrollH > layout.banner.clientH + 1) throw new Error(`${width}x${height} banner clipped ${JSON.stringify(layout.banner)}`);
  if (layout.banner.whoScrollH > layout.banner.whoClientH + 1 || layout.banner.subScrollH > layout.banner.subClientH + 1) {
    throw new Error(`${width}x${height} banner text clipped ${JSON.stringify(layout.banner)}`);
  }
  if (layout.banner.whoFont < 16 || layout.banner.subFont < 16) throw new Error(`${width}x${height} banner font too small ${JSON.stringify(layout.banner)}`);
  if (layout.playersH < 200) throw new Error(`${width}x${height} players collapsed ${JSON.stringify(layout)}`);
  if (layout.rows.length !== 6) throw new Error(`${width}x${height} missing rows`);
  if (!layout.chips.length) throw new Error(`${width}x${height} missing RR/UT chips`);
  for (const chip of layout.chips) {
    if (chip.wrap !== "nowrap" || chip.h > 20 || chip.w < 28) throw new Error(`${width}x${height} count chip wrapped ${JSON.stringify(chip)}`);
  }
  for (const row of layout.rows) {
    if (!row.visible) throw new Error(`${width}x${height} row hidden ${JSON.stringify(row)}`);
    if (!row.hit) throw new Error(`${width}x${height} row not tappable ${JSON.stringify(row)}`);
    if (row.pipOverflow) throw new Error(`${width}x${height} pips overflow ${JSON.stringify(row)}`);
  }
  for (let i = 0; i < 6; i++) {
    await page.locator(".prow").nth(i).click();
    const holdings = await page.evaluate(() => !document.getElementById("overlay")?.hidden && /Holdings/.test(document.getElementById("overlay")?.textContent || ""));
    if (!holdings) throw new Error(`${width}x${height} row ${i + 1} did not open Holdings`);
    await page.click("[data-close]");
  }
  await page.close();
}

{
  const page = await open(1180, 820);
  await page.click("#start");
  await page.waitForSelector("[data-act=roll]");
  await page.evaluate(() => {
    const api = window.__landlord;
    api.getState().phase = "manage";
    api.redraw();
    api.demo("buy");
  });
  const ready = Date.now();
  while (Date.now() - ready < 4000) {
    const shown = await page.evaluate(() => !document.getElementById("short-layer")?.hidden);
    if (shown) break;
    await page.waitForTimeout(80);
  }
  const before = await page.evaluate(() => ({
    short: !document.getElementById("short-layer")?.hidden,
    current: window.__landlord.getState().currentIndex,
    phase: window.__landlord.getState().phase,
    pe: getComputedStyle(document.getElementById("short-layer")).pointerEvents,
    caption: getComputedStyle(document.getElementById("skip-short")).pointerEvents,
  }));
  if (!before.short) throw new Error("buy short missing " + JSON.stringify(before));
  if (before.pe !== "none") throw new Error("short layer still captures taps " + JSON.stringify(before));
  if (before.caption !== "auto") throw new Error("skip control not tappable " + JSON.stringify(before));
  const cover = await page.evaluate(() => {
    const stage = document.querySelector(".short-stage")?.getBoundingClientRect();
    const edges = [...document.querySelectorAll(".space")].filter((el) => {
      const side = el.dataset.side;
      return side === "bottom" || side === "top" || side === "left" || side === "right" || el.classList.contains("corner");
    });
    const hit = edges.find((el) => {
      const r = el.getBoundingClientRect();
      return stage && !(stage.right < r.left + 8 || stage.left > r.right - 8 || stage.bottom < r.top + 8 || stage.top > r.bottom - 8);
    });
    const end = document.querySelector("[data-act=endTurn]")?.getBoundingClientRect();
    const mid = end ? document.elementFromPoint(end.left + end.width / 2, end.top + end.height / 2) : null;
    return {
      coversEdge: !!hit,
      endHit: mid?.closest("[data-act=endTurn]") != null,
      stage,
    };
  });
  if (cover.coversEdge) throw new Error("short covers a board edge " + JSON.stringify(cover));
  if (!cover.endHit) throw new Error("End turn covered during short " + JSON.stringify(cover));
  await page.click("[data-act=endTurn]");
  await page.waitForTimeout(200);
  const after = await page.evaluate(() => ({
    current: window.__landlord.getState().currentIndex,
    phase: window.__landlord.getState().phase,
  }));
  if (after.current === before.current) throw new Error("End turn during short did not end the turn " + JSON.stringify({ before, after }));
  await page.close();
}

{
  const page = await open(1180, 820);
  await page.click("#start");
  await page.waitForSelector("[data-act=roll]");
  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    s.props[1].owner = s.players[0].id;
    s.props[3].owner = s.players[1].id;
    s.phase = "manage";
    api.redraw();
    api.dispatch({
      type: "proposeTrade",
      fromId: s.players[0].id,
      toId: s.players[1].id,
      give: { cash: 50, props: [1], cards: [] },
      want: { cash: 0, props: [3], cards: [] },
    });
  });
  await page.waitForTimeout(200);
  const trade = await page.evaluate(() => {
    const summary = document.querySelector(".trade-summary");
    const style = summary ? getComputedStyle(summary) : null;
    return {
      phase: window.__landlord.getState().phase,
      banner: document.querySelector(".banner .who")?.textContent || "",
      color: style?.color,
      size: style ? parseFloat(style.fontSize) : 0,
      text: summary?.textContent || "",
    };
  });
  if (trade.phase !== "trade") throw new Error("trade phase missing " + JSON.stringify(trade));
  if (trade.banner !== "Trade: both players confirm") throw new Error("trade banner wrong " + JSON.stringify(trade));
  if (trade.size < 16) throw new Error("trade summary too small " + JSON.stringify(trade));
  const rgb = trade.color.match(/\d+/g)?.map(Number) || [];
  if (!(rgb[0] > 220 && rgb[1] > 210 && rgb[2] > 190)) throw new Error("trade summary not light " + JSON.stringify(trade));
  await page.close();
}

await browser.close();
if (errors.length) throw new Error(errors.join("\n"));
console.log("r11 blockers ok");
