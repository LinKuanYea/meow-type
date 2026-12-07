// 題庫
// - C++、Python：林老師在 MeowJudge 的作答（shared/bank-code.js，由 scripts/build-code-bank.py 產生，附說明與預測輸出）
// - 英文、中文：原創文字，附單字、片語、成語說明（shared/bank-text.js，由 scripts/build-text-bank.mjs 從 content/en、content/zh 產生）
// 每一題可以是字串，或是 { t: 文字, …說明 }；"retired": true 的題目不再出題，但編號保留（舊的排行榜、分享連結還對得上）。
//
// 另外接上冒險模式的內容（v0.32 起，題目編號是「前綴:來源編號」的字串，不是陣列索引，來源加題目也不會變）：
// - 英文單詞 "v:單字編號"、英文句子 "vx:單字編號"（單字的例句）：shared/bank-vocab.js（英文島字表 shared/vocab.js）
// - 英文整段 "n:新聞key:第幾段"：每日新聞（伺服器用 getNews 找，未來日期和下架的找不到；前端用 /api/practice-news 載入的）
// - 中文整段 "p:人物id:第幾段"、中文句子 "ps:人物id:第幾段:第幾句"：shared/bank-people.js（中文島人物誌）
// 原本的題目編號（整數）完全不變。這些來源要先「登記」（addSource）才找得到：伺服器一開始就登記；前端選到英文、中文時才載入。
import { CODE, CODE_WORDS, CODE_UNITS } from "./bank-code.js";
import { TEXT } from "./bank-text.js";

export const BANK = {
  cpp: { word: CODE_WORDS.cpp, sent: CODE.cpp.filter((x) => x.len === "sent"), para: CODE.cpp.filter((x) => x.len === "para") },
  py: { word: CODE_WORDS.py, sent: CODE.py.filter((x) => x.len === "sent"), para: CODE.py.filter((x) => x.len === "para") },
  en: TEXT.en,
  zh: TEXT.zh,
};

export { CODE_UNITS };
export const CATS = ["cpp", "py", "en", "zh"];
export const LENS = ["word", "sent", "para"];
export const CAT_NAME = { cpp: "C++", py: "Python", en: "英文", zh: "中文" };
export const LEN_NAME = { word: "單詞", sent: "句子", para: "整段", drill: "弱點練習" };
const WORD_N = { cpp: 6, py: 6, en: 15, zh: 10 };
export const itemText = (x) => (typeof x === "string" ? x : x.t);

/* ---------- 其他來源（冒險模式的內容） ---------- */
// 前綴 → 只能用在哪個題庫、長度
export const SRC_OF = { v: ["en", "word"], vx: ["en", "sent"], n: ["en", "para"], p: ["zh", "para"], ps: ["zh", "sent"] };
const SRC = {}; // 前綴 → { get(後面的編號) → 題目或 null, pool(範圍) → 可以出的編號 }
/** 登記一個來源（shared/bank-vocab.js、shared/bank-people.js、每日新聞） */
export function addSource(prefix, src) { SRC[prefix] = src; }
export const hasSource = (prefix) => !!SRC[prefix];

/**
 * 範圍（只影響抽題，不分排行榜）：
 * all＝全部（原本的題目＋新來源）、orig＝原本的題目、lv0～lv6＝英文島字表的國中附錄、第 1～6 級（英文單詞、句子）、news＝每日新聞（英文整段）
 */
export const RANGES = {
  word: ["all", "lv0", "lv1", "lv2", "lv3", "lv4", "lv5", "lv6", "orig"],
  sent: ["all", "lv0", "lv1", "lv2", "lv3", "lv4", "lv5", "lv6", "orig"],
  para: ["all", "news", "orig"],
};
export const RANGE_NAME = { all: "全部", orig: "喵打原本的題目", lv0: "國中附錄（月份、數字…）", lv1: "第 1 級", lv2: "第 2 級", lv3: "第 3 級", lv4: "第 4 級", lv5: "第 5 級", lv6: "第 6 級", news: "每日新聞" };
/** 這個題庫、長度可以選範圍嗎（目前只有英文）；不能選或不認得的範圍一律當成 all */
export const rangeOf = (c, l, r) => (c === "en" && RANGES[l]?.includes(r) ? r : "all");

/** 一題（k：原本的整數編號，或「前綴:編號」字串）；找不到回傳 undefined */
export function itemOf(c, l, k) {
  if (Number.isInteger(k)) return BANK[c]?.[l]?.[k];
  if (typeof k !== "string" || k.length > 60) return undefined;
  const m = /^([a-z]{1,3}):(.+)$/.exec(k);
  if (!m || !SRC[m[1]] || SRC_OF[m[1]]?.[0] !== c || SRC_OF[m[1]]?.[1] !== l) return undefined;
  return SRC[m[1]].get(m[2]) ?? undefined;
}

/** 題目規格 → 用到的題目（物件或字串的陣列）。spec = { c: 類別, l: 長度, i: [編號…] } */
export function itemsOf(spec) {
  const b = BANK[spec?.c]?.[spec?.l];
  if (!b || !Array.isArray(spec.i) || !spec.i.length) return null;
  const items = spec.i.map((k) => itemOf(spec.c, spec.l, k));
  return items.some((x) => x === undefined) ? null : items;
}

/** 題目規格 → 文字 */
export function textOf(spec) {
  const items = itemsOf(spec);
  if (!items) return null;
  const ts = items.map(itemText);
  if (spec.l !== "word") return ts.length === 1 ? ts[0] : null;
  if (ts.length !== WORD_N[spec.c]) return null;
  if (spec.c === "zh") return ts.join("，") + "。";
  if (spec.c === "en") return ts.join(" ");
  return ts.join("\n");
}

/** 可以出的題目編號（不含 retired）；range：見 RANGES */
export function poolOf(c, l, range = "all", unit = "") {
  const b = BANK[c][l];
  let keys = [...b.keys()].filter((k) => !b[k]?.retired);
  if (unit && (c === "cpp" || c === "py")) { const f = keys.filter((k) => b[k].unit === unit); if (f.length) keys = f; }
  if (c !== "en" && c !== "zh") return keys;
  const r = rangeOf(c, l, range);
  if (r === "orig") return keys;
  const more = Object.entries(SRC_OF).filter(([p, [c2, l2]]) => c2 === c && l2 === l && SRC[p]).flatMap(([p]) => SRC[p].pool(r).map((x) => `${p}:${x}`));
  if (r === "all") return keys.concat(more);
  return more.length ? more : keys; // 選了級別但來源還沒載入：先出原本的題目
}

/** 隨機出一題；avoid＝上一題的規格（避免連續同一題）；unit＝只出這個單元（程式題）；range＝範圍（英文） */
export function randomSpec(c, l, avoid, rnd = Math.random, unit = "", range = "all") {
  const keys = poolOf(c, l, range, unit);
  if (l === "word") {
    const idx = [];
    let pool = keys.slice();
    while (idx.length < WORD_N[c]) {
      if (!pool.length) pool = keys.slice();
      idx.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    }
    return { c, l, i: idx };
  }
  let k, tries = 0;
  do { k = keys[Math.floor(rnd() * keys.length)]; } while (avoid && avoid.c === c && avoid.l === l && avoid.i?.[0] === k && keys.length > 1 && tries++ < 9);
  return { c, l, i: [k] };
}

/** 規格用到的每日新聞 key（前端要先載入才能出題） */
export const newsKeysOf = (specs) => [...new Set((specs || []).flatMap((s) => (Array.isArray(s?.i) ? s.i : [])).map((k) => /^n:(\d{4}-\d{2}-\d{2}(?:-[1-9])?):\d{1,2}$/.exec(String(k))?.[1]).filter(Boolean))];

/* ---------- 每日新聞（英文整段） ---------- */
// getNews(key) → 新聞（未來的日期、下架的要回傳 null）；keys() → 可以抽的新聞 key
export function setNewsSource({ get, keys }) {
  addSource("n", {
    get(id) {
      const m = /^(\d{4}-\d{2}-\d{2}(?:-[1-9])?):(\d{1,2})$/.exec(id);
      const n = m && get(m[1]), t = n?.paras?.[+m[2]];
      return typeof t === "string" ? { t, news: n, para: +m[2] } : null;
    },
    pool() {
      const out = [];
      for (const key of keys()) { const n = get(key); (n?.paras || []).forEach((_, k) => out.push(`${key}:${k}`)); }
      return out;
    },
  });
}
