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
const SRC = {}; // 前綴 → { get(後面的編號) → 題目或 null, pool(難度，空字串＝全部) → 可以出的編號 }
/** 登記一個來源（shared/bank-vocab.js、shared/bank-people.js、每日新聞） */
export function addSource(prefix, src) { SRC[prefix] = src; }
export const hasSource = (prefix) => !!SRC[prefix];

/* ---------- 難度（林老師 12-08：一般模式分「簡單／進階」，排行榜依難度分開） ---------- */
// 難度只看題目編號就決定（前端出題、伺服器驗算、舊成績遷移都用這裡），規則：
// - C++、Python：看題目的單元。簡單＝輸入輸出、運算子、選擇結構；進階＝迴圈、陣列、排序、串列（其他單元）
// - 英文單詞、句子：原本 content/en 的題目＝簡單；英文島字表國中附錄、第 1～2 級＝簡單，第 3～6 級＝進階
// - 英文整段：原本 content/en 的題目＝簡單；每日新聞看單字表裡「進階」字（lv 3）的比例，NEWS_HARD_MIN 以上＝進階
// - 中文：原本 content/zh 的題目（含成語單詞）＝簡單；中文島人物誌的句子、段落＝進階（中文單詞沒有進階）
export const DIFFS = ["easy", "hard"];
export const DIFF_NAME = { easy: "簡單", hard: "進階" };
export const isDiff = (d) => DIFFS.includes(d);
/** 程式題算「簡單」的單元（其他單元都是進階） */
export const CODE_EASY_UNITS = ["Basic Input and Output", "Operators", "Selection Structure", "Conditional Loop"]; // 12-08 林老師同意條件迴圈也算簡單
export const unitDiff = (unit) => (CODE_EASY_UNITS.includes(unit) ? "easy" : "hard");
/** 英文島字表的級別（0＝國中附錄、1～6）→ 難度 */
export const vocabDiff = (lv) => ((lv ?? 0) <= 2 ? "easy" : "hard");
/** 每日新聞：單字表裡 lv 3（進階）的字占幾成以上算進階（目前的新聞大約一半一半，見回報） */
export const NEWS_HARD_MIN = 0.15;
export function newsDiff(n) {
  const v = Array.isArray(n?.vocab) ? n.vocab : [];
  if (!v.length) return "easy";
  return v.filter((x) => x && x.lv >= 3).length / v.length >= NEWS_HARD_MIN ? "hard" : "easy";
}
/** 一題的難度（題目 x 已經找到）；認不得回傳 null */
function diffOfItem(c, k, x) {
  if (c === "cpp" || c === "py") return x && typeof x === "object" ? unitDiff(x.unit) : null;
  if (Number.isInteger(k)) return "easy"; // 原本的英文、中文題目
  const p = /^([a-z]{1,3}):/.exec(k)?.[1];
  if (p === "v") return vocabDiff(x.vlv);
  if (p === "vx") return vocabDiff(x.word?.vlv);
  if (p === "n") return newsDiff(x.news);
  if (p === "p" || p === "ps") return "hard";
  return null;
}
/** 一題的難度（編號找不到回傳 null） */
export function levelOfItem(c, l, k) {
  const x = itemOf(c, l, k);
  return x === undefined ? null : diffOfItem(c, k, x);
}
/** 一個題目規格的難度：每一題都同一個難度才回傳 "easy"／"hard"，有找不到的題目或混在一起回傳 null */
export function levelOf(spec) {
  if (!spec || !Array.isArray(spec.i) || !spec.i.length) return null;
  const ds = new Set(spec.i.map((k) => levelOfItem(spec.c, spec.l, k)));
  return ds.size === 1 && !ds.has(null) ? [...ds][0] : null;
}
/** 一局（好幾段題目）的難度：全部同一個難度才回傳，否則 null（伺服器拒收） */
export function levelOfSpecs(specs) {
  if (!Array.isArray(specs) || !specs.length) return null;
  const ds = new Set(specs.map(levelOf));
  return ds.size === 1 && !ds.has(null) ? [...ds][0] : null;
}
/**
 * 舊資料（還沒分難度時的成績、分享、今日挑戰）的難度：每一題各算一票，進階比簡單多才算進階；
 * 平手、沒有題目、題目都找不到（例如新聞下架）都算簡單。
 */
export function majorityLevel(specs) {
  let easy = 0, hard = 0;
  for (const s of Array.isArray(specs) ? specs : []) for (const k of Array.isArray(s?.i) ? s.i : []) {
    const d = levelOfItem(s.c, s.l, k);
    if (d === "easy") easy++; else if (d === "hard") hard++;
  }
  return hard > easy ? "hard" : "easy";
}
/** 這個題庫、長度（程式題可以選單元）可以選哪些難度（不看來源有沒有載入） */
export function diffsOf(c, l, unit = "") {
  if (c === "cpp" || c === "py") {
    if (unit && CODE_UNITS[c]?.includes(unit)) return [unitDiff(unit)]; // 選了單元：難度由單元決定
    return DIFFS.filter((d) => BANK[c][l].some((x) => !x.retired && unitDiff(x.unit) === d));
  }
  const hasMore = Object.values(SRC_OF).some(([c2, l2]) => c2 === c && l2 === l);
  return hasMore ? DIFFS.slice() : ["easy"]; // 英文都有進階；中文只有句子、整段有（人物誌）
}
/** 實際要出的難度：想要的難度能出題就用它，不然換另一個（例如中文單詞只有簡單、新聞還沒載入） */
export function effDiff(c, l, d, unit = "") {
  const ok = diffsOf(c, l, unit);
  let want = ok.includes(d) ? d : ok[0];
  if (!poolOf(c, l, want, unit).length) want = DIFFS.find((x) => x !== want && poolOf(c, l, x, unit).length) || want;
  return want;
}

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

/** 可以出的題目編號（不含 retired）；diff：難度（"easy"／"hard"，空字串＝全部）；unit：只出這個單元（程式題，這個長度沒有那個單元的題目就出同難度的） */
export function poolOf(c, l, diff = "", unit = "") {
  const b = BANK[c][l], d = isDiff(diff) ? diff : "";
  let keys = [...b.keys()].filter((k) => !b[k]?.retired);
  if (c === "cpp" || c === "py") {
    if (unit) { const f = keys.filter((k) => b[k].unit === unit); if (f.length) return f; }
    return d ? keys.filter((k) => unitDiff(b[k].unit) === d) : keys;
  }
  if (d === "hard") keys = []; // 原本的英文、中文題目都是簡單
  const more = Object.entries(SRC_OF).filter(([p, [c2, l2]]) => c2 === c && l2 === l && SRC[p]).flatMap(([p]) => SRC[p].pool(d).map((x) => `${p}:${x}`));
  return keys.concat(more);
}

/** 隨機出一題；avoid＝上一題的規格（避免連續同一題）；unit＝只出這個單元（程式題）；diff＝難度（空字串＝全部） */
export function randomSpec(c, l, avoid, rnd = Math.random, unit = "", diff = "") {
  const keys = poolOf(c, l, diff, unit);
  if (!keys.length) return null;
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
    pool(diff) {
      const out = [];
      for (const key of keys()) { const n = get(key); if (n && diff && newsDiff(n) !== diff) continue; (n?.paras || []).forEach((_, k) => out.push(`${key}:${k}`)); }
      return out;
    },
  });
}
