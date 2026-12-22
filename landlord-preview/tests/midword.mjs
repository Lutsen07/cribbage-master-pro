import { webkit } from "/tmp/pw/node_modules/playwright/index.mjs";

const url = process.env.LANDLORD_URL || "http://127.0.0.1:8765/landlord-preview/";
const sizes = [[1133, 670], [1180, 746], [1194, 760], [1376, 958]];
const browser = await webkit.launch();
let failed = false;

for (const [width, height] of sizes) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.removeItem("landlord-preview-save-v1"));
  await page.reload({ waitUntil: "networkidle" });
  await page.click("#start");
  await page.waitForSelector("[data-space='39'] .nw");
  const report = await page.evaluate(() => {
    const bad = [];
    for (const nm of document.querySelectorAll(".space .nm")) {
      const space = nm.closest(".space").getBoundingClientRect();
      const words = [...nm.querySelectorAll(".nw")];
      if (!words.length) bad.push({ text: nm.textContent, reason: "no word spans" });
      for (const word of words) {
        const rects = [...word.getClientRects()];
        const tops = new Set(rects.map((r) => Math.round(r.top)));
        const box = word.getBoundingClientRect();
        if (tops.size > 1) bad.push({ text: word.textContent, reason: "mid-word wrap" });
        if (box.left < space.left - 1 || box.right > space.right + 1) {
          bad.push({ text: word.textContent, reason: "word outside tile" });
        }
      }
    }
    return {
      bad,
      scrollH: document.documentElement.scrollHeight,
      scrollW: document.documentElement.scrollWidth,
      ih: innerHeight,
      iw: innerWidth,
      side: !!document.querySelector(".side"),
      board: Math.round(document.getElementById("board").getBoundingClientRect().height),
    };
  });
  if (report.bad.length || report.scrollH > report.ih || report.scrollW > report.iw || report.side || errors.length) {
    failed = true;
    console.error("FAIL", width, height, report, errors);
  } else {
    console.log("PASS mid-word", `${width}x${height}`, "board", report.board);
  }
  await page.close();
}

await browser.close();
if (failed) process.exit(1);
