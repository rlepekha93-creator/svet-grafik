// Забирає графік відключень з сайту ДТЕК Дніпровські електромережі
// і зберігає data/schedule.json тільки коли графік змінився.
import { chromium } from "playwright";
import fs from "node:fs";

const GROUPS = ["GPV18.1"]; // черги, які зберігаємо
const URL = "https://www.dtek-dnem.com.ua/ua/shutdowns";
const OUT = "data/schedule.json";

const browser = await chromium.launch();
const page = await browser.newPage({
  userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  locale: "uk-UA",
  timezoneId: "Europe/Kiev",
});
let fact = null;
for (let i = 0; i < 3 && !fact; i++) {
  try {
    await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForFunction(() => window.DisconSchedule && window.DisconSchedule.fact, null, { timeout: 30000 });
    fact = await page.evaluate(() => window.DisconSchedule.fact);
  } catch (e) {
    console.log("спроба", i + 1, "не вдалася:", e.message.split("\n")[0]);
    await page.waitForTimeout(10000);
  }
}
await browser.close();
if (!fact || !fact.data) {
  console.log("Графік не отримано");
  process.exit(1);
}

const days = {};
for (const [ts, groups] of Object.entries(fact.data)) {
  days[ts] = {};
  for (const g of GROUPS) if (groups[g]) days[ts][g.replace("GPV", "")] = groups[g];
}
const next = { days, update: fact.update || null };

let prev = null;
try { prev = JSON.parse(fs.readFileSync(OUT, "utf8")); } catch {}
if (prev && JSON.stringify(prev.days) === JSON.stringify(next.days) && prev.update === next.update) {
  console.log("Без змін");
} else {
  fs.writeFileSync(OUT, JSON.stringify(next, null, 1) + "\n");
  console.log("Графік оновлено:", next.update);
}
// Раз на добу — відмітка, щоб GitHub не вимкнув розклад через неактивність
fs.writeFileSync("data/alive.txt", new Date().toISOString().slice(0, 10) + "\n");
