import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";
const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: 1180, height: 746 }, hasTouch: true });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.goto(url, { waitUntil: "networkidle" });
await page.evaluate(() => {
  localStorage.removeItem("landlord-preview-save-v1");
  localStorage.removeItem("landlord-preview-prefs");
});
await page.reload({ waitUntil: "networkidle" });
await page.click("#start");
await page.waitForSelector("[data-act=roll]");

await page.evaluate(() => {
  const api = window.__landlord;
  const s = api.getState();
  s.props[1].owner = 0;
  s.props[6].owner = 1;
  s.props[1].houses = 0;
  s.props[6].houses = 0;
  s.props[1].mortgaged = false;
  s.props[6].mortgaged = false;
  s.phase = "manage";
  api.redraw();
  api.dispatch({
    type: "proposeTrade",
    fromId: 0,
    toId: 1,
    give: { cash: 80, properties: [1], cards: [] },
    want: { cash: 20, properties: [6], cards: [] },
  });
});
await page.waitForTimeout(200);
for (let i = 0; i < 3; i++) {
  const btn = page.locator("#overlay:not([hidden]) [data-act=confirmTrade]");
  if (!(await btn.count())) break;
  await btn.first().click();
  await page.waitForTimeout(180);
}
await page.waitForTimeout(220);
const mid = await page.evaluate(() => ({
  deeds: document.querySelectorAll(".fx-deed").length,
  notes: document.querySelectorAll(".fx-note").length,
  owner1: window.__landlord.getState().props[1].owner,
  owner6: window.__landlord.getState().props[6].owner,
  noteText: [...document.querySelectorAll(".fx-note b")].map((el) => el.textContent),
}));
if (mid.deeds < 2) throw new Error("trade deeds missing " + JSON.stringify(mid));
if (mid.notes < 6) throw new Error("trade cash notes missing " + JSON.stringify(mid));
if (!mid.noteText.includes("$80") || !mid.noteText.includes("$20")) throw new Error("trade cash amounts " + JSON.stringify(mid));
if (mid.owner1 !== 1 || mid.owner6 !== 0) throw new Error("trade ownership " + JSON.stringify(mid));
await page.waitForTimeout(1200);
if (errors.length) throw new Error(errors.join(" | "));
await browser.close();
console.log("PASS trade fx", mid);
