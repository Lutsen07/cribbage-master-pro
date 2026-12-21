import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord/";
const dir = path.dirname(fileURLToPath(import.meta.url));
const fixture = fs.readFileSync(path.join(dir, "fixtures/save-v1-current.json"), "utf8");
const missing = JSON.parse(fixture);
delete missing.rollNote;
delete missing.pot;
delete missing.players[2].jailCards;

async function resume(label, raw) {
  const browser = await webkit.launch();
  const page = await browser.newPage({ viewport: { width: 1180, height: 746 }, hasTouch: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate((save) => {
    localStorage.setItem("landlord-save-v1", save);
  }, raw);
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector("[data-space='3']");
  const state = await page.evaluate(() => window.__landlord.getState());
  const notice = await page.locator("#save-notice").count();
  await browser.close();
  if (errors.length) throw new Error(`${label} console errors: ${errors.join(" | ")}`);
  if (notice) throw new Error(`${label} showed a save error`);
  if (!state || state.players[0].cash !== 1440 || state.props[3].owner !== 0 || state.phase !== "manage") {
    throw new Error(`${label} did not resume: ${JSON.stringify(state && { cash: state.players[0].cash, owner: state.props[3].owner, phase: state.phase })}`);
  }
  console.log("PASS", label);
}

await resume("current-build fixture", fixture);
await resume("save with missing fields", JSON.stringify(missing));
