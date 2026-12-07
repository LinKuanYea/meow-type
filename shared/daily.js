// 每日挑戰：全站同一天同一題，題目由台灣日期決定（同一個日期一定算出同一題），打完一題模式。
// 每週輪替題庫和長度（DAILY_PLAN，依星期幾）；週五程式句子單週 C++、雙週 Python。
// 英文、中文會用到英文島字表、中文島人物誌的題目：呼叫前要先登記這些來源（伺服器一啟動就登記了）。
// 伺服器第一次用到某一天的題目時會存進資料庫（daily_picks），之後題庫加題目、換版本，當天的題目也不會變。
import { poolOf, randomSpec, textOf } from "./bank.js";

export const WEEKDAY = ["日", "一", "二", "三", "四", "五", "六"];
/** 星期幾（0＝週日）→ [題庫, 長度]；週五另外算 */
export const DAILY_PLAN = [["zh", "para"], ["cpp", "para"], ["py", "para"], ["en", "sent"], ["zh", "sent"], null, ["en", "word"]];
export const DAILY_MIN_CHARS = 40; // 太短的題目不出（排行榜要打對 20 個字以上）
export const DAILY_GRACE = 15 * 60000; // 午夜前開始、午夜後才打完：15 分鐘內還算前一天的挑戰
export const DAY = /^\d{4}-\d{2}-\d{2}$/;

const dayNum = (day) => Math.floor(Date.parse(day + "T00:00:00Z") / 86400000);
/** 日期字串 → 32 位元的種子（FNV-1a） */
function seedOf(s) { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; }
/** 決定性的亂數（mulberry32） */
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** 這一天的題庫和長度；k＝這種題目第幾次出現（每週一次，週五的程式題兩週一次），用來輪流出題 */
export function dailyKind(day) {
  const dow = new Date(Date.parse(day + "T00:00:00Z")).getUTCDay();
  const week = Math.floor((dayNum(day) + 3) / 7); // 1970-01-01 是週四；+3 讓週次從週一開始算
  if (DAILY_PLAN[dow]) return { c: DAILY_PLAN[dow][0], l: DAILY_PLAN[dow][1], dow, k: week };
  return { c: week % 2 ? "py" : "cpp", l: "sent", dow, k: Math.floor(week / 2) };
}

/** 這一天的挑戰題：{ day, c, l, dow, spec }（spec 跟一般模式的題目規格一樣） */
export function dailyOf(day) {
  if (!DAY.test(day) || Number.isNaN(Date.parse(day + "T00:00:00Z"))) return null;
  const { c, l, dow, k } = dailyKind(day), rnd = rng(seedOf("meow-daily:" + day));
  if (l === "word") return { day, c, l, dow, spec: randomSpec(c, l, null, rnd, "", "all") };
  const all = poolOf(c, l, "all"), ok = all.filter((x) => (textOf({ c, l, i: [x] }) || "").length >= DAILY_MIN_CHARS);
  const pool = ok.length ? ok : all;
  // 題目少（程式題十幾題）：固定洗牌後每週輪下一題，全部出過才重複；題目多（英文例句幾千句）：直接用日期抽
  let pick;
  if (pool.length <= 200) {
    const r2 = rng(seedOf(`meow-daily:${c}:${l}`)), order = pool.slice();
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r2() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    pick = order[((k % order.length) + order.length) % order.length];
  } else pick = pool[Math.floor(rnd() * pool.length)];
  return { day, c, l, dow, spec: { c, l, i: [pick] } };
}

/** 兩個題目規格是不是同一題 */
export const sameSpec = (a, b) => !!a && !!b && a.c === b.c && a.l === b.l && Array.isArray(a.i) && Array.isArray(b.i) && a.i.length === b.i.length && a.i.every((k, n) => k === b.i[n]);
