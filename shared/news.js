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

/* ---------- 搜尋 ---------- */
export const NEWS_Q_MAX = 60;
/** 搜尋字串 → 每個詞一個比對式（空白隔開，每個詞都要有）。英文從字首比對（space 找得到 spacewalk，rain 不會找到 train），中文找片段；不分大小寫、全形半形 */
export const newsTerms = (q) => String(q || "").normalize("NFKC").slice(0, NEWS_Q_MAX).split(/\s+/).filter(Boolean).slice(0, 6)
  .map((w) => new RegExp((/^[A-Za-z0-9]/.test(w) ? "\\b" : "") + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"));
/**
 * 搜尋新聞：full＝false 只找標題和主題；true 再加英文內文和單字表（英文、中文意思）。
 * 回傳 [{ key, snip }]，順序跟 list 一樣（新的在前）；snip＝標題沒有的詞在內文出現的那一段文字（沒有就是空字串）
 */
export function searchNews(list, q, full, getN) {
  const terms = newsTerms(q); if (!terms.length) return [];
  const out = [];
  for (const it of list) {
    const head = `${it.title}\n${it.topic}`.normalize("NFKC"), left = terms.filter((t) => !t.test(head));
    if (!left.length) { out.push({ key: it.key, snip: "" }); continue; }
    const n = full && getN(it.key); if (!n) continue;
    const body = [...n.paras, ...n.vocab.map((v) => `${v.w}：${v.zh}`)].map((x) => x.normalize("NFKC"));
    if (!left.every((t) => body.some((x) => t.test(x)))) continue;
    const x = body.find((y) => left[0].test(y)), at = x.search(left[0]);
    let a = Math.max(0, at - 50), b = Math.min(x.length, at + 90);
    if (a > 0) { const k = x.indexOf(" ", a); a = k >= 0 && k < at ? k + 1 : a; } // 不要從單字中間切
    if (b < x.length) { const k = x.lastIndexOf(" ", b); b = k > at ? k : b; }
    out.push({ key: it.key, snip: (a > 0 ? "…" : "") + x.slice(a, b) + (b < x.length ? "…" : "") });
  }
  return out;
}
