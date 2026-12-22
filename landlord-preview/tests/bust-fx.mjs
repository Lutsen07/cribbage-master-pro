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
  const debtor = s.players[s.currentIndex];
  debtor.cash = 0;
  s.props[1].owner = debtor.id;
  s.props[3].owner = debtor.id;
  s.props[1].houses = 0;
  s.props[3].houses = 0;
  s.props[1].mortgaged = true;
  s.props[3].mortgaged = true;
  s.phase = "debt";
  s.debt = { debtorId: debtor.id, creditorId: "bank", amount: 500, reason: "Income Tax", potFee: true, paid: 0 };
  api.redraw();
  api.dispatch({ type: "bankrupt" });
});
await page.waitForTimeout(220);
const mid = await page.evaluate(() => ({
  out: document.querySelector(".fx-out")?.innerText || "",
  deeds: document.querySelectorAll(".fx-deed").length,
  cracked: !!document.querySelector(".prow.cracked"),
  bankrupt: window.__landlord.getState().players.some((p) => p.bankrupt),
}));
if (!/is out/.test(mid.out)) throw new Error("missing out moment " + JSON.stringify(mid));
if (mid.deeds < 1) throw new Error("deeds did not scatter " + JSON.stringify(mid));
if (!mid.cracked) throw new Error("chip did not crack " + JSON.stringify(mid));
if (!mid.bankrupt) throw new Error("player not bankrupt");
await page.waitForTimeout(400);
const stayed = await page.evaluate(() => !!document.querySelector(".prow.cracked, .prow.out"));
if (!stayed) throw new Error("cracked chip did not persist");
if (errors.length) throw new Error(errors.join(" | "));
await browser.close();
console.log("PASS bust fx", mid);
