import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";
const sizes = [[1024, 768], [1112, 834], [1180, 820], [1210, 834], [1366, 1024], [1133, 670], [1180, 746], [1376, 958]];
const banned = [/Tenn\./, /Conn\./, /Medit\./, /Gdns/, /\bN\./, /Penn\./, /\bAve\b/];
const browser = await webkit.launch();

function midWordBreaks() {
  const bad = [];
  const roots = [
    ...document.querySelectorAll(".mini-deed b, .hold-item, .manage-name, .trade-prop, .pay-log, #prompt, .land-label, .space .nm, .sheet"),
  ];
  for (const root of roots) {
    const cs = getComputedStyle(root);
    if (cs.wordBreak !== "normal" && cs.wordBreak !== "keep-all") {
      bad.push({ text: root.textContent.trim().slice(0, 40), reason: "word-break " + cs.wordBreak });
    }
    if (cs.overflowWrap !== "normal" && cs.overflowWrap !== "break-word") {
      // overflow-wrap break-word can still split a long word; treat it as a failure for name surfaces
    }
    if ((root.matches(".mini-deed b, .hold-item, .manage-name, .trade-prop, .pay-log, #prompt") || root.closest(".mini-deed, .sheet, .pay-log")) && cs.overflowWrap !== "normal") {
      bad.push({ text: root.textContent.trim().slice(0, 40), reason: "overflow-wrap " + cs.overflowWrap });
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
      const text = node.textContent;
      const re = /\S+/g;
      let match = re.exec(text);
      while (match) {
        const range = document.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        const rects = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5);
        const tops = new Set(rects.map((r) => Math.round(r.top)));
        if (tops.size > 1) bad.push({ word: match[0], text: text.trim().slice(0, 48), reason: "mid-word wrap" });
        match = re.exec(text);
      }
      node = walker.nextNode();
    }
    if (root.matches(".mini-deed b") && root.scrollWidth > root.clientWidth + 0.5) {
      bad.push({ text: root.textContent.trim(), reason: "scrollWidth", sw: root.scrollWidth, cw: root.clientWidth });
    }
  }
  return bad;
}

for (const [width, height] of sizes) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await page.click('[data-count="4"]');
  await page.click("#start");
  await page.waitForSelector("[data-space='39'] .nw");
  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    const owned = [1, 3, 5, 9, 12, 18, 28, 29, 32, 34, 39];
    for (const i of owned) s.props[i].owner = 0;
    s.props[6].owner = 1;
    s.props[28].mortgaged = true;
    s.phase = "manage";
    s.log.push("Player 1 bought Mediterranean Avenue for $60.");
    s.log.push("Player 1 paid Player 2 $8 rent for Connecticut Avenue.");
    api.redraw();
  });
  const board = await page.evaluate(() => {
    const banned = [/Tenn\./, /Conn\./, /Medit\./, /Gdns/, /\bN\./, /Penn\./, /\bAve\b/];
    const names = [...document.querySelectorAll(".space .nm")].map((nm) => {
      const space = nm.closest(".space");
      return {
        i: space.dataset.space,
        text: nm.textContent.trim(),
        sw: nm.scrollWidth,
        cw: nm.clientWidth,
        clipped: nm.scrollWidth > nm.clientWidth + 0.5,
      };
    });
    const bad = names.filter((name) => banned.some((re) => re.test(name.text)));
    const clipped = names.filter((name) => name.clipped);
    const rails = [5, 15, 25, 35].map((i) => document.querySelector(`[data-space="${i}"] .nm`)?.textContent.trim());
    const railRR = rails.every((n) => / RR$/.test(n) || n === "Short Line RR");
    const railFull = rails.every((n) => /Railroad$/.test(n) || n === "Short Line");
    const rents = [...document.querySelectorAll(".pr.rent, .pr.utility, .pr.mortgaged")].map((el) => {
      const cs = getComputedStyle(el);
      return { text: el.textContent.trim(), color: cs.color, size: cs.fontSize, weight: cs.fontWeight };
    });
    const flag = document.querySelector(".own.flag")?.getBoundingClientRect();
    const deeds = [...document.querySelectorAll(".mini-deed b")].map((b) => b.textContent.trim());
    return { bad, clipped, rails, railRR, railFull, rents, flag: flag ? { w: flag.width, h: flag.height } : null, deeds, names };
  });
  if (board.bad.length) throw new Error(`${width}x${height} abbreviations ${board.bad.map((n) => n.text).join(", ")}`);
  if (board.clipped.length) throw new Error(`${width}x${height} clipped names ${JSON.stringify(board.clipped)}`);
  if (!board.railRR && !board.railFull) throw new Error(`${width}x${height} railroad forms differ ${board.rails.join(" | ")}`);
  const colors = new Set(board.rents.map((r) => r.color));
  const sizeset = new Set(board.rents.map((r) => r.size));
  if (colors.size !== 1 || sizeset.size !== 1) throw new Error(`${width}x${height} rent style differs ${JSON.stringify(board.rents)}`);
  if (!board.rents.some((r) => /^Rent \$/.test(r.text))) throw new Error(`${width}x${height} missing rent`);
  if (!board.rents.some((r) => r.text === "Mortgaged")) throw new Error(`${width}x${height} missing Mortgaged`);
  if (!board.flag || board.flag.w < 13 || board.flag.h < 19) throw new Error(`${width}x${height} flag small ${JSON.stringify(board.flag)}`);
  if (board.deeds.some((name) => banned.some((re) => re.test(name)))) throw new Error(`${width}x${height} mini-deed abbreviations ${board.deeds.join(", ")}`);
  if (!board.deeds.some((name) => /Mediterranean/.test(name))) throw new Error(`${width}x${height} mini-deed missing Mediterranean ${board.deeds.join(", ")}`);
  if (!board.deeds.some((name) => /Connecticut/.test(name))) throw new Error(`${width}x${height} mini-deed missing Connecticut ${board.deeds.join(", ")}`);
  if (!board.deeds.some((name) => /Pennsylvania/.test(name))) throw new Error(`${width}x${height} mini-deed missing Pennsylvania ${board.deeds.join(", ")}`);
  if (!board.deeds.some((name) => /North Carolina/.test(name))) throw new Error(`${width}x${height} mini-deed missing North Carolina ${board.deeds.join(", ")}`);

  let breaks = await page.evaluate(midWordBreaks);
  if (breaks.length) throw new Error(`${width}x${height} mid-word on board ${JSON.stringify(breaks.slice(0, 8))}`);

  await page.click("[data-player='0']");
  await page.waitForSelector(".sheet");
  const holdings = await page.locator(".sheet").innerText();
  if (banned.some((re) => re.test(holdings))) throw new Error(`${width}x${height} holdings abbreviations ${holdings}`);
  breaks = await page.evaluate(midWordBreaks);
  if (breaks.length) throw new Error(`${width}x${height} mid-word in holdings ${JSON.stringify(breaks.slice(0, 8))}`);
  await page.click("[data-close]");

  await page.click('[data-act="manage"]');
  await page.waitForSelector(".sheet");
  const manage = await page.locator(".sheet").innerText();
  if (banned.some((re) => re.test(manage))) throw new Error(`${width}x${height} manage abbreviations ${manage}`);
  breaks = await page.evaluate(midWordBreaks);
  if (breaks.length) throw new Error(`${width}x${height} mid-word in manage ${JSON.stringify(breaks.slice(0, 8))}`);
  await page.click("[data-close]");

  await page.click('[data-act="trade"]');
  await page.waitForSelector(".sheet");
  const trade = await page.locator(".sheet").innerText();
  if (banned.some((re) => re.test(trade))) throw new Error(`${width}x${height} trade abbreviations ${trade}`);
  breaks = await page.evaluate(midWordBreaks);
  if (breaks.length) throw new Error(`${width}x${height} mid-word in trade ${JSON.stringify(breaks.slice(0, 8))}`);
  await page.click("[data-close]");

  const whole = await page.evaluate(() => document.body.innerText);
  if (banned.some((re) => re.test(whole))) throw new Error(`${width}x${height} DOM abbreviations ${whole.match(/Tenn\.|Conn\.|Medit\.|Gdns|\bN\.|Penn\.|\bAve\b/g)}`);
  console.log("PASS r12 names", `${width}x${height}`, board.rails.join(" | "));
  await page.close();
}
await browser.close();
