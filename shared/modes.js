// 一般模式的「模式」：打完一題，或計時（1、3、5 分鐘，打完一段自動接下一段）。前後端共用。
// 排行榜依「題庫 × 長度 × 模式」分開；伺服器驗算用 limitOf 拿時間上限。
export const MODES = ["full", "t60", "t180", "t300"];
export const MODE_NAME = { full: "打完一題", t60: "1 分鐘", t180: "3 分鐘", t300: "5 分鐘" };
const LIMIT = { t60: 60000, t180: 180000, t300: 300000 };
/** 計時模式的時間上限（毫秒）；打完一題回傳 null */
export const limitOf = (m) => LIMIT[m] ?? null;
export const isTimed = (m) => !!LIMIT[m];
/** 幾分鐘（打完一題算 1，給「最少打對字數」放大用） */
export const minutesOf = (m) => (LIMIT[m] || 60000) / 60000;
/** 上排行榜、分享最少要打對幾個字：1 分鐘以內用 base，3、5 分鐘依時間等比例放大（20 → 60、100） */
export const minCorrectOf = (m, base) => Math.round(base * minutesOf(m));
/** 一局最多幾段題目（5 分鐘打單詞、句子會接很多段） */
export const MAX_SPECS = 200;
