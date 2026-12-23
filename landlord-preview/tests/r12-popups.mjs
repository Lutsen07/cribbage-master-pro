import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";
const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: 1024, height: 768 }, hasTouch: true });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.goto("http://127.0.0.1:8765/landlord-preview/", { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.click("#start");
await page.waitForSelector("[data-act=roll]");

async function check(name) {
  const info = await page.evaluate(() => {
    const sheet = document.querySelector("#overlay .sheet");
    const body = sheet?.querySelector(".sheet-body");
    const btn = sheet?.querySelector(".sheet-foot button");
    return {
      hidden: document.getElementById("overlay")?.hidden,
      deed: !!document.querySelector(".deed-card, .play-card"),
      scroll: body ? body.scrollHeight - body.clientHeight : 99,
      pageScroll: document.documentElement.scrollHeight - innerHeight,
      btnH: btn ? btn.getBoundingClientRect().height : 0,
      sheetBottom: sheet ? sheet.getBoundingClientRect().bottom : 0,
    };
  });
  if (info.hidden || !info.deed) throw new Error(name + " missing " + JSON.stringify(info));
  if (info.scroll > 1 || info.pageScroll > 1) throw new Error(name + " scrolls " + JSON.stringify(info));
  if (info.btnH && info.btnH < 52) throw new Error(name + " button short " + JSON.stringify(info));
  if (info.sheetBottom > 768 + 1) throw new Error(name + " off screen " + JSON.stringify(info));
  console.log("PASS", name, info);
}

await page.evaluate(() => {
  const api = window.__landlord;
  const s = api.getState();
  s.phase = "buy";
  s.pending = { type: "buy", spaceIndex: 1 };
  api.redraw();
});
await check("buy");

await page.evaluate(() => {
  const api = window.__landlord;
  const s = api.getState();
  s.phase = "auction";
  s.pending = null;
  s.auction = { spaceIndex: 1, reason: "declined", highBid: 0, highBidder: null, passed: [], order: s.players.map((p) => p.id), turn: 0, minBid: 10 };
  api.redraw();
});
await check("auction");

await page.evaluate(() => {
  const api = window.__landlord;
  const s = api.getState();
  s.phase = "card";
  s.auction = null;
  s.pending = { type: "card", cardId: "chance-01", playerId: 0, deck: "chance" };
  api.redraw();
});
await page.waitForTimeout(200);
await check("chance");

if (errors.length) throw new Error(errors.join("\n"));
await browser.close();
