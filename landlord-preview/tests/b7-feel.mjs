import { webkit, chromium } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";

async function run(engine, name) {
  const browser = await engine.launch();
  const page = await browser.newPage({ viewport: { width: 1180, height: 820 }, hasTouch: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });

  const setup = await page.evaluate(() => ({
    cards: document.querySelectorAll(".player-card").length,
    choices: [...document.querySelectorAll(".setup-choice")].map((el) => el.innerText.replace(/\s+/g, " ").trim()),
    pot: document.getElementById("pot-toggle")?.innerText || "",
  }));
  if (setup.cards < 3) throw new Error(name + " setup cards " + JSON.stringify(setup));
  if (!setup.choices.some((text) => /3\s*players/.test(text))) throw new Error(name + " player count cards " + JSON.stringify(setup));
  if (!/Free Parking/.test(setup.pot)) throw new Error(name + " parking card " + JSON.stringify(setup));

  const vibe = await page.evaluate(() => {
    try {
      if (typeof navigator.vibrate === "function") navigator.vibrate(1);
      return "ok";
    } catch (err) {
      return String(err);
    }
  });
  if (vibe !== "ok") throw new Error(name + " vibrate threw " + vibe);

  await page.click("#start");
  await page.waitForSelector("[data-act=roll]");
  await page.click("#settings");
  const music = await page.locator("#music-toggle").innerText();
  if (music !== "Off") throw new Error(name + " music default " + music);
  await page.click("[data-close]");

  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    s.props[1].owner = 0;
    s.props[3].owner = 0;
    s.props[1].houses = 4;
    s.props[3].houses = 4;
    s.players[0].cash = 1500;
    s.phase = "manage";
    s.pending = null;
    api.redraw();
    api.dispatch({ type: "buildHotel", playerId: 0, spaceIndex: 1 });
  });
  const hotel = await page.waitForSelector("#short-layer[data-kind=hotel]", { timeout: 5000 }).then(() => true).catch(() => false);
  if (!hotel) throw new Error(name + " hotel scene missing");
  await page.click("#skip-short");

  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector("[data-resume-card]");
  const resume = await page.evaluate(() => document.querySelector("[data-resume-card]")?.innerText || "");
  if (!/is up/.test(resume) || !/Turn/.test(resume) || !/Continue/.test(resume) || !/New game/.test(resume)) {
    throw new Error(name + " resume card " + resume);
  }
  await page.click("#resume-new");
  const confirm = await page.evaluate(() => document.querySelector("[data-new-game]")?.innerText || "");
  if (!/Start a new game\?/.test(confirm) || !/The current game will be lost/.test(confirm)) {
    throw new Error(name + " resume new game confirm " + confirm);
  }

  const scroll = await page.evaluate(() => document.documentElement.scrollHeight > document.documentElement.clientHeight + 1);
  if (scroll) throw new Error(name + " page scrolled");
  if (errors.length) throw new Error(name + " console " + errors.join(" | "));
  await browser.close();
}

await run(webkit, "webkit");
await run(chromium, "chromium");
console.log("b7-feel ok");
