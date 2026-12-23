import { webkit, chromium } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";

async function waitIdle(page) {
  await page.waitForFunction(() => !window.__landlord.isMoving());
}

async function dismissRecap(page) {
  if (await page.locator("#history-recap").count()) await page.click("#history-recap");
}

async function playTurn(page, a, b, buy) {
  await dismissRecap(page);
  await waitIdle(page);
  await page.evaluate(({ a, b }) => window.__landlord.forceDice([a, b]), { a, b });
  await page.click("[data-act=roll]");
  await waitIdle(page);
  if (buy && await page.locator("#overlay [data-act=buy]").count()) await page.click("#overlay [data-act=buy]");
  else if (await page.locator("#overlay [data-act=decline]").count()) await page.click("#overlay [data-act=decline]");
  await waitIdle(page);
  if (await page.locator("#overlay [data-act=ackCard]").count()) await page.click("#overlay [data-act=ackCard]");
  await waitIdle(page);
  while (await page.locator("[data-act=auctionPass]").count()) {
    await page.click("[data-act=auctionPass]");
    await waitIdle(page);
  }
  if (await page.locator("[data-act=endTurn]").count()) await page.click("[data-act=endTurn]");
  await waitIdle(page);
}

async function run(engine, name) {
  const browser = await engine.launch();
  const page = await browser.newPage({ viewport: { width: 1180, height: 820 }, hasTouch: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await page.click("#start");
  await page.waitForSelector("[data-act=roll]");
  await waitIdle(page);
  if (await page.locator("#history-recap").count()) throw new Error(name + " recap on first turn");

  await playTurn(page, 1, 2, true);
  const afterP1 = await page.evaluate(() => ({
    current: window.__landlord.getState().currentIndex,
    recap: document.getElementById("history-recap")?.innerText || "",
    notices: window.__landlord.notices(),
    history: window.__landlord.history(),
  }));
  if (afterP1.current !== 1) throw new Error(name + " player 2 turn missing " + JSON.stringify(afterP1));
  if (!/Since your last turn/.test(afterP1.recap)) throw new Error(name + " recap missing " + afterP1.recap);
  if (!/Player 1/.test(afterP1.recap)) throw new Error(name + " recap missing player 1 " + afterP1.recap);
  if (/Player 2/.test(afterP1.recap)) throw new Error(name + " recap includes current player " + afterP1.recap);
  const buy = afterP1.history.find((e) => e.kind === "buy");
  if (!buy || !afterP1.recap.includes("$" + buy.amount)) throw new Error(name + " buy amount mismatch " + JSON.stringify({ buy, recap: afterP1.recap }));
  const roll = afterP1.history.find((e) => e.kind === "roll");
  if (!roll || !afterP1.recap.includes("Rolled 1 and 2 = 3")) throw new Error(name + " roll missing " + afterP1.recap);

  await playTurn(page, 2, 3, true);
  const afterP2 = await page.evaluate(() => document.getElementById("history-recap")?.innerText || "");
  if (!/Player 1/.test(afterP2) || !/Player 2/.test(afterP2)) throw new Error(name + " player 3 recap " + afterP2);
  if (/Player 3/.test(afterP2)) throw new Error(name + " player 3 recap includes self " + afterP2);

  await dismissRecap(page);
  await waitIdle(page);
  await page.evaluate(() => window.__landlord.forceDice([2, 2]));
  await page.click("[data-act=roll]");
  await waitIdle(page);
  if (await page.locator("#overlay [data-act=decline]").count()) await page.click("#overlay [data-act=decline]");
  await waitIdle(page);
  while (await page.locator("[data-act=auctionPass]").count()) {
    await page.click("[data-act=auctionPass]");
    await waitIdle(page);
  }
  if (await page.locator("#overlay [data-act=ackCard]").count()) await page.click("#overlay [data-act=ackCard]");
  await waitIdle(page);
  await playTurn(page, 1, 3, true);
  const afterP3 = await page.evaluate(() => ({
    recap: document.getElementById("history-recap")?.innerText || "",
    history: window.__landlord.history(),
  }));
  if (!/Player 2/.test(afterP3.recap) || !/Player 3/.test(afterP3.recap)) throw new Error(name + " player 1 recap " + afterP3.recap);
  if (/Player 1/.test(afterP3.recap)) throw new Error(name + " player 1 recap includes own last turn " + afterP3.recap);
  if (!/doubles/.test(afterP3.recap)) throw new Error(name + " doubles missing " + afterP3.recap);
  const tap = await page.locator("#history-recap").boundingBox();
  if (!tap || tap.height < 44) throw new Error(name + " recap tap target " + JSON.stringify(tap));
  await page.click("#history-recap");
  if (await page.locator("#history-recap").count()) throw new Error(name + " recap did not dismiss");
  if (errors.length) throw new Error(name + " console " + errors.join(" | "));
  await browser.close();
}

await run(webkit, "webkit");
await run(chromium, "chromium");
console.log("r13-history-recap ok");
