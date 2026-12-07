// 一般模式的英文單詞、句子：接上英文島字表（shared/vocab.js）
// - 單詞 "v:單字編號"：單字本身
// - 句子 "vx:單字編號"：那個單字的例句
// 編號是字表的 id（content/vocab/words.json，不會變）。retired 的字不出題（舊的成績、分享連結還找得到）；
// 例句裡有 retired 的字也不出；例句重複的只出第一個。
import { addSource } from "./bank.js";
import { VOCAB_BY_ID, wordsOfLevel } from "./vocabq.js";
import { VOCAB } from "./vocab.js";

const lvKey = (v) => (v.lv == null ? 0 : v.lv);
const RETIRED = VOCAB.filter((v) => v.retired).map((v) => v.t.toLowerCase());
const hasRetired = (s) => s.toLowerCase().split(/[^a-z']+/).some((w) => RETIRED.includes(w));
const ALL = [0, 1, 2, 3, 4, 5, 6].flatMap((lv) => wordsOfLevel(lv));

const WORD_POOL = {}, SENT_POOL = {};
for (const lv of [0, 1, 2, 3, 4, 5, 6]) { WORD_POOL["lv" + lv] = []; SENT_POOL["lv" + lv] = []; }
WORD_POOL.all = []; SENT_POOL.all = [];
const seenEx = new Set();
for (const v of ALL.slice().sort((a, b) => a.id - b.id)) {
  WORD_POOL["lv" + lvKey(v)].push(String(v.id)); WORD_POOL.all.push(String(v.id));
  if (!v.ex || seenEx.has(v.ex) || hasRetired(v.ex)) continue;
  seenEx.add(v.ex);
  SENT_POOL["lv" + lvKey(v)].push(String(v.id)); SENT_POOL.all.push(String(v.id));
}

const byId = (id) => (/^\d{1,5}$/.test(id) ? VOCAB_BY_ID.get(+id) : null);
addSource("v", {
  get(id) { const v = byId(id); return v ? { t: v.t, pos: v.pos, zh: v.zh, vlv: lvKey(v), ex: v.ex, exZh: v.exZh, vid: v.id } : null; },
  pool: (r) => WORD_POOL[r] || [],
});
addSource("vx", {
  get(id) { const v = byId(id); return v?.ex ? { t: v.ex, exZh: v.exZh, word: { t: v.t, pos: v.pos, zh: v.zh, vlv: lvKey(v) }, vid: v.id } : null; },
  pool: (r) => SENT_POOL[r] || [],
});
export const VOCAB_POOL_SIZE = { word: WORD_POOL, sent: SENT_POOL };
