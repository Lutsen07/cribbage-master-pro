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
  s.players[0].position = 23;
  s.phase = "roll";
  s.pending = null;
  api.redraw();
  api.forceDice([3, 4]);
});
await page.click("[data-act=roll]");
const ready = Date.now();
while (Date.now() - ready < 9000) {
  const shown = await page.evaluate(() => !document.getElementById("short-layer")?.hidden && document.getElementById("short-layer")?.dataset.kind === "jail");
  if (shown) break;
  await page.waitForTimeout(80);
}
await page.waitForTimeout(900);

const jail = await page.evaluate(() => {
  const board = document.getElementById("board").getBoundingClientRect();
  const corner = document.querySelector('[data-space="10"]').getBoundingClientRect();
  const walker = document.querySelector(".jail-scene .cast")?.getBoundingClientRect();
  const caption = document.getElementById("skip-short")?.getBoundingClientRect();
  return {
    short: !document.getElementById("short-layer")?.hidden,
    kind: document.getElementById("short-layer")?.dataset.kind,
    bars: document.querySelectorAll(".fx-bars i").length,
    jailCam: document.body.classList.contains("jail-cam"),
    juniper: !!document.querySelector(".jail-scene .cast"),
    lantern: !!document.querySelector(".lantern-arm"),
    skip: !!document.getElementById("skip-short"),
    cornerVisible: corner.left >= -2 && corner.bottom <= innerHeight + 2 && corner.top >= 0,
    walkerOnScreen: !!(walker && walker.left >= -8 && walker.right <= innerWidth + 8 && walker.bottom <= innerHeight + 8),
    coversCorner: !!(walker && !(walker.right < corner.left || walker.left > corner.right || walker.bottom < corner.top || walker.top > corner.bottom)),
    captionOnScreen: !!(caption && caption.left >= 0 && caption.right <= innerWidth && caption.bottom <= innerHeight),
    boardShift: getComputedStyle(document.getElementById("board")).transform,
    scrollX: document.documentElement.scrollWidth - innerWidth,
    scrollY: document.documentElement.scrollHeight - innerHeight,
    boardRight: board.right,
  };
});

if (!jail.short || jail.kind !== "jail") throw new Error("jail short missing " + JSON.stringify(jail));
if (jail.bars < 5) throw new Error("jail bars missing " + JSON.stringify(jail));
if (!jail.jailCam || !jail.juniper || !jail.lantern || !jail.skip) throw new Error("jail scene incomplete " + JSON.stringify(jail));
if (!jail.cornerVisible) throw new Error("jail corner clipped " + JSON.stringify(jail));
if (!jail.walkerOnScreen) throw new Error("Juniper off screen " + JSON.stringify(jail));
if (jail.coversCorner) throw new Error("jail short covers the Jail corner " + JSON.stringify(jail));
if (!jail.captionOnScreen) throw new Error("jail caption off screen " + JSON.stringify(jail));
if (jail.scrollX > 1 || jail.scrollY > 1) throw new Error("jail cam caused scroll " + JSON.stringify(jail));

await page.click("#skip-short");
await page.waitForTimeout(240);
const skipped = await page.evaluate(() => document.getElementById("short-layer")?.hidden);
if (!skipped) throw new Error("jail short did not skip");

await page.evaluate(() => {
  const api = window.__landlord;
  const s = api.getState();
  const seat = s.players.findIndex((p) => p.inJail);
  const i = seat >= 0 ? seat : 0;
  s.currentIndex = i;
  s.players[i].inJail = true;
  s.players[i].position = 10;
  s.players[i].jailTurns = 1;
  s.phase = "jail";
  s.pending = null;
  api.redraw();
});
await page.waitForSelector("[data-act=jailPay]");
await page.click("[data-act=jailPay]");
await page.waitForTimeout(180);
const leaving = await page.evaluate(() => ({
  bars: !!document.querySelector(".fx-bars.lift"),
  hop: !!document.querySelector(".fx-hop"),
}));
if (!leaving.bars) throw new Error("leaving jail did not lift bars");
await page.waitForTimeout(1100);
const left = await page.evaluate(() => ({
  inJail: window.__landlord.getState().players.some((p) => p.inJail),
  hop: !!document.querySelector(".fx-hop"),
}));
if (left.inJail) throw new Error("player still in jail");
if (errors.length) throw new Error("console errors " + errors.join(" | "));
await browser.close();
console.log("PASS jail scene");
