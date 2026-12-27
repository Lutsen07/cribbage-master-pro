import { webkit, chromium } from "/tmp/pw/node_modules/playwright/index.mjs";

const base = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";
const url = base + (base.includes("?") ? "&" : "?") + "seed=7";

async function run(engine, name) {
  const browser = await engine.launch();
  const page = await browser.newPage({ viewport: { width: 1180, height: 820 }, hasTouch: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await page.click('[data-count="2"]');
  await page.click("#start");
  await page.waitForSelector("[data-act=roll]");

  const roster = await page.evaluate(() => window.__landlord.getState().players.map((p) => ({ name: p.name, token: p.token })));

  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    s.props[1].owner = 0;
    s.props[1].houses = 0;
    s.props[1].mortgaged = false;
    s.players[0].cash = 1500;
    s.players[1].cash = 40;
    s.players[1].position = 38;
    s.currentIndex = 1;
    s.phase = "roll";
    s.pending = null;
    s.debt = null;
    api.redraw();
    api.forceDice([1, 2]);
    api.dispatch({ type: "roll" });
  });
  await page.waitForFunction(() => !window.__landlord.isMoving());
  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    if (s.phase === "manage") api.dispatch({ type: "endTurn" });
  });
  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    s.players[1].cash = 1;
    s.players[1].position = 0;
    s.currentIndex = 1;
    s.phase = "roll";
    s.pending = null;
    s.debt = null;
    s.extraRoll = false;
    api.redraw();
    api.forceDice([1, 0]);
    api.dispatch({ type: "roll" });
  });
  await page.waitForFunction(() => window.__landlord.getState().phase === "debt" || window.__landlord.getState().players[1].bankrupt);
  const debt = await page.evaluate(() => window.__landlord.getState().phase);
  if (debt === "debt") {
    await page.evaluate(() => window.__landlord.dispatch({ type: "bankrupt" }));
  }
  await page.waitForFunction(() => window.__landlord.getState().players.some((p) => p.bankrupt));
  const bust = await page.evaluate(() => ({
    bankrupt: window.__landlord.getState().players.filter((p) => p.bankrupt).map((p) => p.name),
    phase: window.__landlord.getState().phase,
    winnerId: window.__landlord.getState().winnerId,
  }));
  if (!bust.bankrupt.length) throw new Error(name + " nobody went bankrupt " + JSON.stringify(bust));

  await page.waitForSelector(".winner", { timeout: 8000 });
  const win = await page.evaluate(() => ({
    art: !!document.querySelector(".winner-art svg"),
    token: !!document.querySelector(".winner-token"),
    rematch: document.getElementById("winner-rematch")?.textContent || "",
    stats: document.querySelector("[data-end-stats]")?.innerText || "",
    turns: window.__landlord.getState().historyMeta?.turn || 0,
    rent: (window.__landlord.history() || []).filter((e) => e.kind === "rent").reduce((sum, e) => sum + (e.amount || 0), 0),
    scroll: document.documentElement.scrollHeight > document.documentElement.clientHeight + 1
      || document.body.scrollHeight > document.body.clientHeight + 1,
  }));
  if (!win.art || !win.token) throw new Error(name + " winner art missing " + JSON.stringify(win));
  if (win.rematch !== "Rematch") throw new Error(name + " rematch button " + JSON.stringify(win));
  if (!/Turns/.test(win.stats) || !/Rent collected/.test(win.stats) || !/Biggest deal/.test(win.stats)) {
    throw new Error(name + " stats missing " + JSON.stringify(win));
  }
  if (win.rent < 1) throw new Error(name + " rent stat has no history " + JSON.stringify(win));
  if (!win.stats.includes(String(win.turns))) throw new Error(name + " turn stat mismatch " + JSON.stringify(win));
  if (win.scroll) throw new Error(name + " page scrolled on winner screen");

  await page.waitForFunction(() => document.getElementById("history-layer")?.hidden !== false);
  await page.click("#winner-rematch");
  const confirm = await page.evaluate(() => document.querySelector("[data-new-game]")?.innerText || "");
  if (!/Start a new game\?/.test(confirm) || !/The current game will be lost/.test(confirm)) {
    throw new Error(name + " rematch confirm text " + confirm);
  }
  await page.waitForFunction(() => {
    const sheet = document.querySelector("[data-new-game]");
    return !!sheet && sheet.getAnimations().every((anim) => anim.playState !== "running");
  });
  await page.waitForFunction(() => !document.body.classList.contains("celebrating") || document.body.classList.contains("celebrate-paused"));
  await page.click("#confirm-new");
  await page.waitForSelector("[data-act=roll]");
  const again = await page.evaluate(() => window.__landlord.getState().players.map((p) => ({ name: p.name, token: p.token, bankrupt: p.bankrupt })));
  if (again.length !== roster.length || again.some((p, i) => p.name !== roster[i].name || p.token !== roster[i].token || p.bankrupt)) {
    throw new Error(name + " rematch roster " + JSON.stringify({ roster, again }));
  }

  if (errors.length) throw new Error(name + " console " + errors.join(" | "));
  await browser.close();
}

await run(webkit, "webkit");
await run(chromium, "chromium");
console.log("b5-finish ok");
