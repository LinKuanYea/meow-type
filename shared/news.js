// 每日新聞任務：每天 3 篇國際新聞英文短文（高中程度，用自己的話改寫，附單字、理解題、原始報導連結），主題錯開，打完任一篇就算當天完成。
// 原始檔在 content/news/日期-編號.json（例：2026-11-28-1.json；最早的 2026-11-27.json 只有一篇、沒有編號），
// scripts/build-text-bank.mjs 檢查後複製到 shared/news/。每篇的 key＝檔名（不含 .json），關卡 id＝"news-" + key。
// 前端顯示與伺服器驗算共用這裡的關卡設定與小魚乾規則。

export const NEWS_TARGET = 25; // 三星速度（WPM）
export const NEWS_FISH = { today: 10, history: 4, streakMin: 3, streakBonus: 5 };
export const NEWS_KEY = /^\d{4}-\d{2}-\d{2}(-[1-9])?$/;
export const NEWS_ID = /^news-(\d{4}-\d{2}-\d{2}(?:-[1-9])?)$/;
export const keyDate = (key) => String(key).slice(0, 10);

/** 台灣時間的日期字串（YYYY-MM-DD） */
export function twDate(ms = Date.now()) { return new Date(ms + 8 * 3600000).toISOString().slice(0, 10); }
export function addDays(date, n) { return new Date(Date.parse(date + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10); }

/** 新聞 → 冒險模式的關卡（每一段是一個段落，打完自動接下一段） */
export function newsLevel(n) {
  return {
    id: "news-" + (n.key || n.date), name: n.title, segMax: n.key && n.key !== n.date ? 850 : undefined, lang: "en", texts: n.paras, target: NEWS_TARGET, news: n,
    boss: { name: "今日新聞怪", glyph: "N", color: "#5a8fd6" }, big: true, prev: null, login: false, index: 0, chapter: "news", island: "news",
  };
}

/** 小魚乾：當天的新聞每顆新星 10 條、以前的 4 條；當天第一篇過關且連續 3 天以上再加 5 條（streak 傳 0 表示今天已經領過）；重打同冒險模式 */
export function newsFishFor(isToday, prevStars, stars, replaysToday, streak, replayFish, replayPerDay) {
  let f = Math.max(0, stars - prevStars) * (isToday ? NEWS_FISH.today : NEWS_FISH.history);
  if (isToday && prevStars === 0 && stars > 0 && streak >= NEWS_FISH.streakMin) f += NEWS_FISH.streakBonus;
  if (stars > 0 && stars <= prevStars && replaysToday < replayPerDay) f += replayFish;
  return f;
}

/** 連續天數：dates＝「在新聞當天就過關」的日期；從今天（今天還沒打就從昨天）往回數 */
export function streakOf(dates, today) {
  const set = new Set(dates);
  let d = set.has(today) ? today : addDays(today, -1), n = 0;
  while (set.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

/* ---------- 月曆 ---------- */
/** "2026-12" → 每週一列、週日開頭：[["", "", "2026-12-01", …], …]，不屬於這個月的格子是空字串 */
export function monthWeeks(ym) {
  const [y, m] = ym.split("-").map(Number), days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = [...new Array(new Date(Date.UTC(y, m - 1, 1)).getUTCDay()).fill(""), ...Array.from({ length: days }, (_, i) => `${ym}-${String(i + 1).padStart(2, "0")}`)];
  while (cells.length % 7) cells.push("");
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}
/** 前後幾個月："2026-12", 1 → "2027-01" */
export function addMonth(ym, n) {
  const [y, m] = ym.split("-").map(Number), k = y * 12 + m - 1 + n;
  return `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, "0")}`;
}
