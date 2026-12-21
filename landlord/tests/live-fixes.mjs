import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";
import { createGame, apply, serialize } from "../js/engine.js";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord/";
const browser = await webkit.launch();

async function open(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.removeItem("landlord-save-v1"));
  await page.reload({ waitUntil: "networkidle" });
  await page.click("#start");
  await page.waitForSelector("[data-act=roll]");
  return { page, errors };
}

async function skip(page) {
  await page.evaluate(() => window.__landlord.skipMove && window.__landlord.skipMove());
  await page.waitForFunction(() => !window.__landlord.isMoving || !window.__landlord.isMoving());
}

// L1 cancel keeps the save; start resets only after Start new game.
{
  const { page, errors } = await open(1180, 746);
  const before = await page.evaluate(() => localStorage.getItem("landlord-save-v1"));
  await page.click("#new-game");
  await page.waitForSelector("#cancel-new");
  const popup = await page.locator("[data-new-game]").innerText();
  if (!popup.includes("Start a new game? The current game will be lost.")) throw new Error("L1 popup text missing");
  const focused = await page.evaluate(() => document.activeElement && document.activeElement.id);
  if (focused !== "cancel-new") throw new Error("L1 Cancel is not focused: " + focused);
  const box = await page.locator("[data-new-game]").boundingBox();
  if (!box || box.y < 0 || box.y + box.height > 746) throw new Error("L1 popup does not fit");
  await page.click("#cancel-new");
  const kept = await page.evaluate(() => localStorage.getItem("landlord-save-v1"));
  if (kept !== before) throw new Error("L1 Cancel changed the save");
  if (!(await page.locator("[data-act=roll]").count())) throw new Error("L1 Cancel left the game");

  await page.click("#new-game");
  await page.mouse.click(10, 10);
  if (await page.locator("[data-new-game]").count()) throw new Error("L1 outside tap did not cancel");
  const keptOutside = await page.evaluate(() => localStorage.getItem("landlord-save-v1"));
  if (keptOutside !== before) throw new Error("L1 outside tap changed the save");

  await page.click("#new-game");
  await page.click("#confirm-new");
  await page.waitForSelector("#start");
  const cleared = await page.evaluate(() => localStorage.getItem("landlord-save-v1"));
  if (cleared) throw new Error("L1 Start new game did not clear the save");
  if (errors.length) throw new Error("L1 console: " + errors.join(" | "));
  console.log("PASS L1 new-game cancel keeps save, outside cancels, start resets");
  await page.close();
}

// L3 pips match engine dice, total beside dice, doubles message.
{
  const { page, errors } = await open(1180, 746);
  await page.evaluate(() => window.__landlord.forceDice([2, 2]));
  await page.click("[data-act=roll]");
  await skip(page);
  const dice = await page.evaluate(() => window.__landlord.getState().dice);
  const faces = await page.locator(".die").evaluateAll((els) => els.map((el) => Number(el.dataset.value)));
  const pips = await page.locator(".die").evaluateAll((els) => els.map((el) => el.querySelectorAll(".pip.on").length));
  const total = await page.locator("#dice-total").innerText();
  const readout = await page.locator("#dice-readout").innerText();
  if (faces[0] !== dice[0] || faces[1] !== dice[1]) throw new Error(`L3 faces ${faces} != dice ${dice}`);
  if (pips[0] !== dice[0] || pips[1] !== dice[1]) throw new Error(`L3 pips ${pips} != dice ${dice}`);
  if (Number(total) !== dice[0] + dice[1]) throw new Error("L3 total mismatch " + total);
  if (!/Doubles/i.test(readout)) throw new Error("L3 doubles message missing: " + readout);
  if (errors.length) throw new Error("L3 console: " + errors.join(" | "));
  console.log("PASS L3 pips match engine dice", dice.join("+"), "total", total);
  await page.close();
}

// L3 third doubles goes to jail message.
{
  const { page } = await open(1180, 746);
  await page.evaluate(() => {
    const s = window.__landlord.getState();
    s.doublesCount = 2;
    s.phase = "roll";
  });
  await page.evaluate(() => window.__landlord.forceDice([3, 3]));
  await page.click("[data-act=roll]");
  await skip(page);
  const readout = await page.locator("#dice-readout").innerText();
  const st = await page.evaluate(() => window.__landlord.getState());
  if (!st.players[0].inJail) throw new Error("L3 third doubles did not jail");
  if (!/jail/i.test(readout) && !/jail/i.test(st.rollNote || "")) throw new Error("L3 jail message missing: " + readout + " / " + st.rollNote);
  console.log("PASS L3 third-doubles jail message");
  await page.close();
}

// L4 money notices.
{
  const { page, errors } = await open(1180, 746);
  const seen = [];
  async function rollBuyOrSkip(dice) {
    await page.evaluate((d) => window.__landlord.forceDice(d), dice);
    await page.click("[data-act=roll]");
    await skip(page);
  }
  await rollBuyOrSkip([1, 2]);
  if (await page.locator("[data-buy-deed] [data-act=buy]").count()) {
    await page.locator("[data-buy-deed] [data-act=buy]").click();
  }
  seen.push(...await page.evaluate(() => window.__landlord.notices()));
  await page.click("[data-act=endTurn]");
  await rollBuyOrSkip([1, 2]);
  seen.push(...await page.evaluate(() => window.__landlord.notices()));
  const toast = await page.locator("#toast").innerText();
  const text = seen.join(" | ") + " | " + toast;
  if (!text.includes("Paid $4 rent to Player 1 for Baltic Avenue")) throw new Error("L4 rent paid missing: " + text);
  if (!text.includes("Player 1 collected $4 rent")) throw new Error("L4 rent collected missing: " + text);
  if (!text.includes("Player 1 bought Baltic Avenue for $60")) throw new Error("L4 buy missing: " + text);
  if (errors.length) throw new Error("L4 console: " + errors.join(" | "));
  console.log("PASS L4 buy and rent notices");
  await page.close();
}

{
  const { page } = await open(1180, 746);
  await page.evaluate(() => {
    const s = window.__landlord.getState();
    s.players[0].position = 38;
    s.phase = "roll";
  });
  await page.evaluate(() => {
    window.__landlord.getState();
  });
  // Force a render by a harmless path: set position then roll 2 to land on GO? 38+2=0.
  await page.evaluate(() => {
    const s = window.__landlord.getState();
    s.players[0].position = 38;
  });
  await page.evaluate(() => window.__landlord.forceDice([1, 1]));
  // doubles from 38 lands on GO (0) and pays 200. Use non-double 1+2=3 -> 1 Mediterranean, not GO.
  await page.evaluate(() => window.__landlord.forceDice([1, 2]));
  // Place on 37 so 1+2 lands on GO.
  await page.evaluate(() => { window.__landlord.getState().players[0].position = 37; });
  const cashBefore = await page.evaluate(() => window.__landlord.getState().players[0].cash);
  await page.click("[data-act=roll]");
  await skip(page);
  const notices = await page.evaluate(() => window.__landlord.notices());
  const cashAfter = await page.evaluate(() => window.__landlord.getState().players[0].cash);
  if (cashAfter !== cashBefore + 200) throw new Error("L4 GO cash " + cashBefore + " -> " + cashAfter);
  if (!notices.some((n) => n.includes("Passed GO") || n.includes("Landed on GO"))) {
    throw new Error("L4 GO notice missing: " + notices.join(" | "));
  }
  console.log("PASS L4 GO notice", notices.join(" | "));
  await page.close();
}

// L5 animation does not change engine results; tap skip; jail does not pay GO.
{
  let engine = createGame({
    seed: 1,
    players: [
      { name: "Player 1", token: "scottie", color: "#c0392b" },
      { name: "Player 2", token: "tophat", color: "#1f6feb" },
      { name: "Player 3", token: "cat", color: "#1e8449" },
    ],
  });
  engine.forcedDice = [[1, 2]];
  engine = apply(engine, { type: "roll" });

  const { page, errors } = await open(1180, 746);
  await page.evaluate(() => window.__landlord.forceDice([1, 2]));
  await page.click("[data-act=roll]");
  const mid = await page.evaluate(() => ({
    moving: window.__landlord.isMoving(),
    enginePos: window.__landlord.getState().players[0].position,
    cash: window.__landlord.getState().players[0].cash,
  }));
  if (mid.enginePos !== 3) throw new Error("L5 engine position changed by animation setup: " + mid.enginePos);
  if (!mid.moving) throw new Error("L5 expected a move animation");
  await page.locator("#board").click({ position: { x: 20, y: 20 } });
  await page.waitForFunction(() => !window.__landlord.isMoving());
  const after = await page.evaluate(() => window.__landlord.getState());
  if (after.players[0].position !== engine.players[0].position) throw new Error("L5 skip changed position");
  if (after.players[0].cash !== engine.players[0].cash) throw new Error("L5 skip changed cash");
  const label = await page.locator("#land-label").innerText();
  if (!label.includes("Player 1 landed on Baltic Avenue")) throw new Error("L5 landed label: " + label);
  const landed = await page.locator("[data-space='3']").evaluate((el) => el.classList.contains("landed"));
  if (!landed) throw new Error("L5 landing highlight missing");
  if (errors.length) throw new Error("L5 console: " + errors.join(" | "));
  console.log("PASS L5 animation skip keeps engine result and shows landing");
  await page.close();
}

{
  const { page } = await open(1180, 746);
  await page.evaluate(() => {
    const s = window.__landlord.getState();
    s.players[0].position = 28;
    s.phase = "roll";
  });
  const cashBefore = await page.evaluate(() => window.__landlord.getState().players[0].cash);
  await page.evaluate(() => window.__landlord.forceDice([1, 1]));
  await page.click("[data-act=roll]");
  await skip(page);
  const st = await page.evaluate(() => window.__landlord.getState());
  if (st.players[0].position !== 10 || !st.players[0].inJail) throw new Error("L5 jail landing failed");
  if (st.players[0].cash !== cashBefore) throw new Error("L5 jail paid GO: " + cashBefore + " -> " + st.players[0].cash);
  console.log("PASS L5 Go to Jail does not pay GO");
  await page.close();
}

// Six tokens on one space, no overlap, at 1133x670.
{
  const page = await browser.newPage({ viewport: { width: 1133, height: 670 }, hasTouch: true });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.removeItem("landlord-save-v1"));
  await page.reload({ waitUntil: "networkidle" });
  await page.click('[data-count="6"]');
  await page.click("#start");
  await page.evaluate(() => {
    const s = window.__landlord.getState();
    s.players.forEach((p) => { p.position = 0; });
    window.__landlord.redraw();
  });
  const tokens = await page.locator("[data-space='0'] .tok").evaluateAll((els) => els.map((el) => {
    const r = el.getBoundingClientRect();
    return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height };
  }));
  if (tokens.length !== 6) throw new Error("L5 expected 6 tokens on GO, got " + tokens.length);
  for (let i = 0; i < tokens.length; i++) {
    for (let j = i + 1; j < tokens.length; j++) {
      const a = tokens[i];
      const b = tokens[j];
      const overlap = a.l < b.r - 0.5 && a.r > b.l + 0.5 && a.t < b.b - 0.5 && a.b > b.t + 0.5;
      if (overlap) throw new Error(`L5 tokens overlap ${i} and ${j}: ${JSON.stringify({ a, b })}`);
    }
  }
  const scroll = await page.evaluate(() => ({
    sh: document.documentElement.scrollHeight,
    sw: document.documentElement.scrollWidth,
    ih: innerHeight,
    iw: innerWidth,
  }));
  if (scroll.sh > scroll.ih || scroll.sw > scroll.iw) throw new Error("L5 six-token layout scrolls");
  console.log("PASS L5 six tokens fan out on GO without overlap");
  await page.close();
}

await browser.close();
void serialize;
