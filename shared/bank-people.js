// 一般模式的中文句子、整段：接上中文島人物誌（shared/people.js）
// - 整段 "p:人物id:第幾段"
// - 句子 "ps:人物id:第幾段:第幾句"（照。！？切；第幾句是切完的原始順序，篩掉的句子也佔編號，篩選規則改了編號也不會跑掉）
// 人物誌的句子、段落都算「進階」（難度規則在 shared/bank.js）。
// 只出 12～80 字、引號成對的句子（太短沒得練，引號拆一半不好讀）。
import { addSource } from "./bank.js";
import { PEOPLE } from "./people.js";

/** 段落切成句子（句號等結尾，後面的」』跟著前一句） */
export const zhSentences = (p) => p.match(/[^。！？]+[。！？]+[」』]?/g) || [];
const balanced = (s) => (s.match(/「/g) || []).length === (s.match(/」/g) || []).length && (s.match(/『/g) || []).length === (s.match(/』/g) || []).length;
const goodSent = (s) => s.length >= 12 && s.length <= 80 && balanced(s);

const PARA_POOL = [], SENT_POOL = [];
for (const p of Object.values(PEOPLE)) p.paras.forEach((t, k) => {
  PARA_POOL.push(`${p.id}:${k}`);
  zhSentences(t).forEach((s, j) => { if (goodSent(s)) SENT_POOL.push(`${p.id}:${k}:${j}`); });
});

addSource("p", {
  get(id) {
    const m = /^(zh-\d+-\d+):(\d{1,2})$/.exec(id), p = m && PEOPLE[m[1]], t = p?.paras[+m[2]];
    return t ? { t, person: p, para: +m[2] } : null;
  },
  pool: (d) => (d === "easy" ? [] : PARA_POOL),
});
addSource("ps", {
  get(id) {
    const m = /^(zh-\d+-\d+):(\d{1,2}):(\d{1,2})$/.exec(id), p = m && PEOPLE[m[1]], para = p?.paras[+m[2]];
    const t = para && zhSentences(para)[+m[3]];
    return t ? { t, person: p, para: +m[2] } : null;
  },
  pool: (d) => (d === "easy" ? [] : SENT_POOL),
});
export const PEOPLE_POOL_SIZE = { para: PARA_POOL.length, sent: SENT_POOL.length };
