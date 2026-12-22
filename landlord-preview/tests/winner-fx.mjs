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
  s.players.forEach((p, i) => { if (i > 0) p.bankrupt = true; });
  s.phase = "gameover";
  s.winnerId = s.players[0].id;
  api.redraw();
  api.demo("win");
  api.demo("buy");
});
await page.waitForTimeout(400);
const win = await page.evaluate(() => {
  const overlay = document.getElementById("overlay");
  const short = document.getElementById("short-layer");
  const winner = overlay?.querySelector(".winner");
  const shortBox = short && !short.hidden ? short.getBoundingClientRect() : null;
  const winBox = winner?.getBoundingClientRect();
  return {
    gameOver: document.body.classList.contains("game-over"),
    overlayHidden: overlay?.hidden,
    victory: overlay?.classList.contains("victory-layer"),
    trophy: !!overlay?.querySelector(".trophy"),
    token: !!overlay?.querySelector(".winner-token"),
    standings: overlay?.querySelectorAll(".standings li").length || 0,
    confetti: document.querySelectorAll(".fx-confetti, .victory-fx i").length,
    shortHidden: !short || short.hidden || getComputedStyle(short).display === "none",
    shortText: short?.innerText || "",
    z: Number(getComputedStyle(overlay).zIndex),
    shortZ: short ? Number(getComputedStyle(short).zIndex) : 0,
    overlap: !!(shortBox && winBox && shortBox.bottom > winBox.top && shortBox.top < winBox.bottom),
  };
});
if (!win.gameOver || win.overlayHidden || !win.victory) throw new Error("victory missing " + JSON.stringify(win));
if (!win.trophy || !win.token) throw new Error("trophy or token missing " + JSON.stringify(win));
if (win.standings < 3) throw new Error("standings missing " + JSON.stringify(win));
if (!win.shortHidden) throw new Error("cast popup on victory " + JSON.stringify(win));
if (win.z < 40 || win.z <= win.shortZ) throw new Error("victory not on top " + JSON.stringify(win));
if (errors.length) throw new Error(errors.join(" | "));
await browser.close();
console.log("PASS winner fx", win);
