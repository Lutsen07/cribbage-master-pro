import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";
const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: 1180, height: 820 }, hasTouch: true });
await page.goto(url, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.click("#start");
await page.waitForSelector("[data-act=roll]");
await page.waitForFunction(() => !window.__landlord.isMoving());

const start = await page.evaluate(() => ({
  banner: document.querySelector(".banner .who")?.textContent || "",
  prompt: document.querySelector("#prompt div:last-child")?.textContent || document.getElementById("prompt")?.textContent || "",
  land: document.getElementById("land-label")?.hidden ? "" : (document.getElementById("land-label")?.textContent || ""),
  settingsInActions: !!document.querySelector("#actions #settings, .plaza-right #settings"),
  settings: document.getElementById("settings")?.getBoundingClientRect(),
  wordmark: !!document.querySelector(".plaza-wordmark"),
  plate: !!document.querySelector(".city-plate svg"),
}));
if (!/Pass the iPad to Player 1/.test(start.banner)) throw new Error("banner missing player " + start.banner);
if (/Pass the iPad|Player 1/.test(start.prompt)) throw new Error("prompt repeats player " + start.prompt);
if (start.land && start.prompt && start.land.includes(start.prompt)) throw new Error("duplicate event " + JSON.stringify(start));
if (start.settingsInActions) throw new Error("settings still in action column");
if (!start.settings || start.settings.width < 44 || start.settings.height < 44) throw new Error("settings tap target " + JSON.stringify(start.settings));
if (start.wordmark || !start.plate) throw new Error("center art missing " + JSON.stringify(start));
const promptBox = await page.evaluate(() => {
  const el = document.getElementById("prompt");
  return { scroll: el.scrollHeight, client: el.clientHeight, text: el.textContent.trim() };
});
if (promptBox.scroll > promptBox.client) throw new Error("prompt clipped " + JSON.stringify(promptBox));

await page.evaluate(() => {
  const api = window.__landlord;
  const s = api.getState();
  s.players[0].position = 1;
  s.phase = 3;
  s.phase = "buy";
  s.pending = { type: "buy", spaceIndex: 3 };
  api.redraw();
});
const buy = await page.evaluate(() => ({
  prompt: document.getElementById("prompt")?.textContent || "",
  landHidden: document.getElementById("land-label")?.hidden,
}));
if (/Player 1, buy/.test(buy.prompt)) throw new Error("buy prompt repeats event " + buy.prompt);
if (/Bought /.test(buy.prompt)) throw new Error("buy prompt repeats purchase " + buy.prompt);

await page.evaluate(() => {
  const api = window.__landlord;
  const s = api.getState();
  s.phase = "auction";
  s.pending = null;
  s.auction = { spaceIndex: 3, reason: "declined", highBid: 0, highBidder: null, passed: [], order: s.players.map((p) => p.id), turn: 0, minBid: 10 };
  api.redraw();
});
const auction = await page.evaluate(() => ({
  prompt: document.getElementById("prompt")?.textContent || "",
  land: document.getElementById("land-label")?.hidden ? "" : (document.getElementById("land-label")?.textContent || ""),
}));
if (auction.land !== "Auction for Baltic Avenue") throw new Error("auction label " + JSON.stringify(auction));
if (/Auction for/.test(auction.prompt)) throw new Error("auction prompt repeats event " + auction.prompt);
const collected = await page.evaluate(() => /collected \$/.test(document.body.innerText));
if (collected) throw new Error("collected line still shown");

await browser.close();
console.log("PASS r12 prompt", start.prompt);
