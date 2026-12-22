import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";
const sizes = [[1024, 768], [1133, 670], [1180, 746], [1180, 820], [1376, 958]];
const browser = await webkit.launch();

for (const [width, height] of sizes) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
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
  await page.waitForSelector("[data-space='0']");
  const empty = await page.evaluate(() => {
    const read = (i) => {
      const space = document.querySelector(`[data-space="${i}"]`);
      const nm = space.querySelector(".nm");
      const pr = space.querySelector(".pr");
      return {
        font: parseFloat(getComputedStyle(nm).fontSize),
        rentW: pr ? Math.round(pr.getBoundingClientRect().width) : 0,
        nameW: Math.round(nm.getBoundingClientRect().width),
      };
    };
    return { water: read(28), baltic: read(3), bo: read(25) };
  });
  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    s.props[28].owner = 0;
    s.props[3].owner = 0;
    s.props[25].owner = 1;
    s.players[0].position = 28;
    s.players[1].position = 3;
    s.players[2].position = 25;
    api.redraw();
  });
  await page.waitForTimeout(80);
  const occupied = await page.evaluate(() => {
    const read = (i) => {
      const space = document.querySelector(`[data-space="${i}"]`);
      const nm = space.querySelector(".nm");
      const pr = space.querySelector(".pr");
      const scale = pr ? getComputedStyle(pr).transform : "none";
      return {
        font: parseFloat(getComputedStyle(nm).fontSize),
        rentW: pr ? Math.round(pr.getBoundingClientRect().width) : 0,
        nameW: Math.round(nm.getBoundingClientRect().width),
        scale,
        tokens: space.querySelectorAll(".piece").length,
      };
    };
    return { water: read(28), baltic: read(3), bo: read(25) };
  });
  for (const key of ["water", "baltic", "bo"]) {
    if (occupied[key].tokens < 1) throw new Error(`${width}x${height} ${key} missing token`);
    if (occupied[key].font + 0.1 < empty[key].font) throw new Error(`${width}x${height} ${key} font shrank ${JSON.stringify({ empty: empty[key], occupied: occupied[key] })}`);
    if (Math.abs(occupied[key].rentW - empty[key].rentW) > 2) throw new Error(`${width}x${height} ${key} rent width changed ${JSON.stringify({ empty: empty[key], occupied: occupied[key] })}`);
    if (occupied[key].scale && occupied[key].scale !== "none") throw new Error(`${width}x${height} ${key} rent scaled ${occupied[key].scale}`);
  }
  if (errors.length) throw new Error(errors.join("\n"));
  console.log("PASS r12 tokens", `${width}x${height}`, occupied);
  await page.close();
}
await browser.close();
