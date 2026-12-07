// 打字段位：依一般模式的最好速度給段位，C++、Python、英文、中文各自一個段位。前後端共用（門檻只寫在這裡）。
// 算段位的成績：一般模式「打完一題」或計時（1 分鐘以上）、正確率 ≥ 90%、打對 20 個字以上、沒有被標成可疑（管理員放行的可以）。
// 弱點練習、冒險模式不算。登入的人以伺服器上的排行榜成績為準；沒登入的人用這個瀏覽器的最佳紀錄。
export const TIERS = [
  { id: "kitten", name: "小貓", icon: "🐱" },
  { id: "bronze", name: "銅貓", icon: "🥉" },
  { id: "silver", name: "銀貓", icon: "🥈" },
  { id: "gold", name: "金貓", icon: "🥇" },
  { id: "plat", name: "白金貓", icon: "💠" },
  { id: "diamond", name: "鑽石貓", icon: "💎" },
];
/** 每個段位的最低速度：程式、英文是 WPM；中文是字/分 */
export const TIER_MIN = { wpm: [0, 15, 25, 35, 50, 70], zh: [0, 20, 35, 50, 70, 90] };
export const RANK_ACC = 0.9;
export const RANK_MIN_CORRECT = 20;
export const RANK_MODES = ["full", "t60", "t180", "t300"];

const mins = (cat) => (cat === "zh" ? TIER_MIN.zh : TIER_MIN.wpm);
/** 速度 → 段位編號（0＝小貓…5＝鑽石貓）；沒有成績回傳 -1 */
export function tierOf(cat, speed) {
  if (typeof speed !== "number" || !Number.isFinite(speed) || speed <= 0) return -1;
  const m = mins(cat);
  let i = 0;
  while (i + 1 < m.length && speed >= m[i + 1]) i++;
  return i;
}
/** 段位的說明：{ i, name, icon, next: { name, need: 還差多少速度 } | null } */
export function tierInfo(cat, speed) {
  const i = tierOf(cat, speed);
  if (i < 0) return null;
  const m = mins(cat), nx = i + 1 < m.length ? { ...TIERS[i + 1], min: m[i + 1], need: Math.max(1, Math.ceil(m[i + 1] - speed)) } : null;
  return { i, ...TIERS[i], min: m[i], next: nx };
}
/** 這一局能不能算段位 */
export function rankEligible({ mode, drill, acc, correct, flags }) {
  return !drill && RANK_MODES.includes(mode) && acc >= RANK_ACC && correct >= RANK_MIN_CORRECT && !(flags && flags.length);
}
