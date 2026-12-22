import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";
const sizes = [[1024, 768], [1133, 670], [1180, 746], [1180, 820], [1376, 958]];
const banned = [/Tenn\./, /Conn\./, /Medit\./, /Gdns/, /\bN\./, /Penn\./, /Ave\b/];
const browser = await webkit.launch();

for (const [width, height] of sizes) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await page.click("#start");
  await page.waitForSelector("[data-space='39'] .nw");
  await page.evaluate(() => {
    const api = window.__landlord;
    const s = api.getState();
    s.props[1].owner = 0;
    s.props[5].owner = 1;
    s.props[12].owner = 0;
    s.props[28].owner = 1;
    s.props[28].mortgaged = true;
    api.redraw();
  });
  const report = await page.evaluate(() => {
    const banned = [/Tenn\./, /Conn\./, /Medit\./, /Gdns/, /\bN\./, /Penn\./];
    const names = [...document.querySelectorAll(".space .nm")].map((nm) => nm.textContent.trim());
    const bad = names.filter((name) => banned.some((re) => re.test(name)));
    const rails = [5, 15, 25, 35].map((i) => document.querySelector(`[data-space="${i}"] .nm`)?.textContent.trim());
    const railRR = rails.every((n) => / RR$/.test(n) || n === "Short Line RR");
    const railFull = rails.every((n) => /Railroad$/.test(n) || n === "Short Line");
    const rents = [...document.querySelectorAll(".pr.rent, .pr.utility, .pr.mortgaged")].map((el) => {
      const cs = getComputedStyle(el);
      return { text: el.textContent.trim(), color: cs.color, size: cs.fontSize, weight: cs.fontWeight };
    });
    const flag = document.querySelector(".own.flag")?.getBoundingClientRect();
    return { bad, rails, railRR, railFull, rents, flag: flag ? { w: flag.width, h: flag.height } : null };
  });
  if (report.bad.length) throw new Error(`${width}x${height} abbreviations ${report.bad.join(", ")}`);
  if (!report.railRR && !report.railFull) throw new Error(`${width}x${height} railroad forms differ ${report.rails.join(" | ")}`);
  const colors = new Set(report.rents.map((r) => r.color));
  const sizeset = new Set(report.rents.map((r) => r.size));
  if (colors.size !== 1 || sizeset.size !== 1) throw new Error(`${width}x${height} rent style differs ${JSON.stringify(report.rents)}`);
  if (!report.rents.some((r) => /^Rent \$/.test(r.text))) throw new Error(`${width}x${height} missing rent`);
  if (!report.rents.some((r) => r.text === "Mortgaged")) throw new Error(`${width}x${height} missing Mortgaged`);
  if (!report.flag || report.flag.w < 13 || report.flag.h < 19) throw new Error(`${width}x${height} flag small ${JSON.stringify(report.flag)}`);
  console.log("PASS r12 names", `${width}x${height}`, report.rails.join(" | "));
  await page.close();
}
await browser.close();
