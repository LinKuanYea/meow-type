// 英文島：單字關卡（大考中心第 1～6 級＋國中附錄；每 25 個字一個單元）
// 一個單元分三段（沿用分段存檔）：① 看字打 ② 看中文拼英文（只給首尾字母）③ 例句填空（只給首尾字母）
// 每段要打的都是單字本身，所以伺服器照樣用按鍵紀錄驗算；藏字、提示只是前端的顯示。
import { VOCAB } from "./vocab.js";

export const UNIT_SIZE = 25, CUSTOM_MAX_WORDS = 50;
export const VOCAB_BY_ID = new Map(VOCAB.map((v) => [v.id, v]));
export const STAGES = ["看字打", "看中文拼英文", "例句填空"];
export const VOCAB_SOURCE = "單字級別：大學入學考試中心《高中英文參考詞彙表（111 學年度起適用）》；中文意思與例句：Claude 撰寫。";

/** 固定亂數（前端和伺服器算出一樣的順序） */
function shuffled(arr, seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; const j = h % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
/** 第幾個字母要藏起來（只留第一個和最後一個；空白不藏） */
export const hiddenAt = (t, i) => i > 0 && i < t.length - 1 && t[i] !== " ";

/** 用一串單字編號做成關卡：segs＝三段，每段是單字陣列；vocab.items[段][第幾個]＝那個字的資料 */
export function vocabLevel(base, ids) {
  const items = ids.map((id) => VOCAB_BY_ID.get(id)).filter(Boolean);
  const order = [items, shuffled(items, base.id + "#2"), shuffled(items, base.id + "#3")];
  return Object.assign(base, {
    lang: "en", vocab: { items: order, ids: items.map((v) => v.id) },
    segs: order.map((list) => list.map((v) => v.t)), texts: order.flat().map((v) => v.t),
    chars: order.flat().reduce((a, v) => a + v.t.length, 0), target: base.target || 10,
  });
}
/** 單字關卡的星星：看正確率（拼對最重要），速度不算 */
export function vocabStars(sum) {
  if (!sum || sum.acc < 0.8) return 0;
  return sum.acc < 0.9 ? 1 : sum.acc < 0.97 ? 2 : 3;
}
export const VOCAB_STAR_RULE = "★ 正確率 80% 以上・★★ 90% 以上・★★★ 97% 以上（看拼得對不對，速度不算）";

/** 各級的字（照字母順序）；lv＝0 是國中附錄（月份、數字…） */
/** 某一級的字（retired：林老師決定不出題的字，留著編號、錯字本還認得，但不放進單元和自選範圍） */
export function wordsOfLevel(lv) { return VOCAB.filter((v) => !v.retired && (lv ? v.lv === lv : v.lv == null)); }
/** 劍橋線上辭典（英漢繁體）的網址；片語的空白換成 - */
export const dictUrl = (t) => `https://dictionary.cambridge.org/zht/%E8%A9%9E%E5%85%B8/%E8%8B%B1%E8%AA%9E-%E6%BC%A2%E8%AA%9E-%E7%B9%81%E9%AB%94/${encodeURIComponent(t.toLowerCase().trim().replace(/\s+/g, "-"))}`;
/** 章節：每 UNIT_SIZE 個字一個單元，最後一個單元當 Boss */
export function vocabChapters() {
  const BOSS = [["拼字小怪", "A"], ["單字蟲", "B"], ["字母蝙蝠", "C"], ["拼錯精靈", "D"]];
  const chap = (id, name, lv, login) => {
    // 最後剩不到 10 個字就併進前一個單元（不要出現只有 2 個字的單元）
    const w = wordsOfLevel(lv), rest = w.length % UNIT_SIZE, n = Math.max(1, rest && rest < 10 ? Math.floor(w.length / UNIT_SIZE) : Math.ceil(w.length / UNIT_SIZE));
    return {
      id, name, unit: "單字", login, vocabLevel: lv,
      levels: Array.from({ length: n }, (_, k) => {
        const last = k === n - 1, ws = w.slice(k * UNIT_SIZE, last ? w.length : (k + 1) * UNIT_SIZE), [bn, bg] = BOSS[k % BOSS.length];
        return { id: `${id}-${k + 1}`, name: `${ws[0].t} ～ ${ws[ws.length - 1].t}`, parts: [{ vocab: ws.map((v) => v.id) }], free: true,
          big: last || undefined, boss: last ? { name: `第 ${lv || "附"} 級單字王`, glyph: "W", color: "#d65a5a" } : { name: bn, glyph: bg, color: ["#7cc576", "#5aa9e6", "#e6a35a", "#8f7cd6"][k % 4] } };
      }),
    };
  };
  return [chap("en-1", "第 1 級", 1, false), chap("en-2", "第 2 級", 2, true), chap("en-3", "第 3 級", 3, true), chap("en-4", "第 4 級", 4, true), chap("en-5", "第 5 級", 5, true), chap("en-6", "第 6 級", 6, true), chap("en-0", "國中附錄（月份、數字…）", 0, true)].filter((c) => c.levels.length);
}

/* ---------- 自選範圍：/quest?lv=vs-級-從-到（第幾個到第幾個，1 起算，最多 50 個） ---------- */
export const VS_ID = /^vs-([0-6])-(\d{1,4})-(\d{1,4})$/;
export function customVocabLevel(id) {
  const m = VS_ID.exec(id || ""); if (!m) return null;
  const lv = +m[1], a = +m[2], b = +m[3], w = wordsOfLevel(lv);
  if (a < 1 || b < a || b > w.length || b - a + 1 > CUSTOM_MAX_WORDS) return null;
  return vocabLevel({ id, name: `自選：第 ${lv || "附"} 級 第 ${a}～${b} 個`, island: "en", chapter: "en-vs", index: 0, prev: null, login: false, free: true, custom: { id, title: `第 ${lv || "附"} 級 ${a}～${b}` }, selfPick: true,
    boss: { name: "範圍小考怪", glyph: "Q", color: "#9b6ad6" } }, w.slice(a - 1, b).map((v) => v.id));
}
/* ---------- 錯字本：/quest?lv=vr-編號.編號…（今天要複習的字，最多 50 個） ---------- */
export const VR_ID = /^vr-(\d{1,5}(?:\.\d{1,5}){0,49})$/;
export function reviewLevel(id) {
  const m = VR_ID.exec(id || ""); if (!m) return null;
  const ids = [...new Set(m[1].split(".").map(Number))].filter((i) => VOCAB_BY_ID.has(i));
  if (!ids.length) return null;
  return vocabLevel({ id, name: `錯字本複習（${ids.length} 個）`, island: "en", chapter: "en-vr", index: 0, prev: null, login: false, free: true, review: true,
    custom: { id, title: "錯字本複習" }, boss: { name: "錯字本精靈", glyph: "R", color: "#e05a8a" } }, ids);
}
/** 錯字本的間隔（天）：答對升一格，答錯回第 1 格 */
export const REVIEW_DAYS = [1, 3, 7, 14, 30];
