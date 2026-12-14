// 線上人數與「大家正在打什麼」（林老師 12-14）
// - 每個分頁定期回報（POST /api/online）：瀏覽器的隨機代號（不是帳號）＋正在做什麼（doing）。閒置（選單、結算頁）不送 doing。
// - 只放記憶體，90 秒沒回報就不算；不存名字、不寫資料庫。
// - 一般練習另外記「這一局」（runs）：題目 spec 與即時速度（打對字數、經過時間），給別人「打同一題」比速度用，只用來顯示、不影響成績。
//   對外只給伺服器發的隨機代號（token），不給瀏覽器代號。
import { CATS, LENS, CAT_NAME, LEN_NAME, DIFF_NAME, isDiff, textOf, levelOfSpecs } from "../shared/bank.js";
import { MODES } from "../shared/modes.js";
import { INPUTS, speedOf, unitOf } from "../shared/judge.js";
import { randomBytes } from "node:crypto";

export const ONLINE_MS = 90000; // 多久沒回報就不算在線上
export const RUN_KEEP_MS = 5 * 60000; // 打完（或離開）的一局再留多久（讓正在跟他比的人拿到最後的速度）
const MAX_SEEN = 20000, MAX_RUNS = 20000;
const ID_RE = /^[0-9a-z]{12}$/;
const RUN_RE = /^[0-9a-z]{6,16}$/;

const seen = new Map(); // 瀏覽器代號 → { ts, doing, token }
const runs = new Map(); // token → { owner, rid, c, l, m, d, i, spec, n, ms, done, gone, ts, start }

/** 冒險模式的關卡 → 分組（server/quest.js 的 questWhere；測試可以換掉） */
let questWhere = () => null;
export function setQuestWhere(fn) { questWhere = fn; }

const int = (x, max) => (Number.isFinite(x) ? Math.max(0, Math.min(max, Math.round(x))) : 0);

/** 檢查前端送來的 doing；不認得、格式不對就當閒置（null） */
export function cleanDoing(x) {
  if (!x || typeof x !== "object") return null;
  if (x.kind === "practice") {
    if (!CATS.includes(x.c) || !LENS.includes(x.l) || !MODES.includes(x.m) || !isDiff(x.d)) return null;
    const out = { kind: "practice", c: x.c, l: x.l, m: x.m, d: x.d, i: INPUTS.includes(x.i) ? x.i : "kb", spec: null,
      run: typeof x.run === "string" && RUN_RE.test(x.run) ? x.run : "", n: int(x.n, 200000), ms: int(x.ms, 3600000), done: x.done === true };
    const sp = x.spec;
    if (sp && typeof sp === "object" && sp.c === x.c && sp.l === x.l && Array.isArray(sp.i) && sp.i.length && sp.i.length <= 20) {
      const spec = { c: sp.c, l: sp.l, i: sp.i.slice() };
      try { if (textOf(spec) && levelOfSpecs([spec]) === x.d) out.spec = spec; } catch {}
    }
    return out;
  }
  if (x.kind === "quest") {
    const w = typeof x.level === "string" && x.level.length <= 320 ? questWhere(x.level) : null;
    return w ? { kind: "quest", level: x.level, where: w } : null;
  }
  if (["daily", "boss", "keys"].includes(x.kind)) return { kind: x.kind };
  return null;
}

function prune(now) {
  for (const [k, v] of seen) if (now - v.ts > ONLINE_MS) seen.delete(k);
  for (const [t, r] of runs) {
    const owner = seen.get(r.owner);
    if (!r.done && !r.gone && (!owner || owner.token !== t)) { r.gone = true; r.ts = now; } // 沒打完就離開了
    if ((r.done || r.gone) && now - r.ts > RUN_KEEP_MS) runs.delete(t);
  }
}

/**
 * 一個分頁回報（POST /api/online）。回傳線上人數。
 * doing：{ kind: "practice", c, l, m, d, i, spec, run, n, ms, done }｜{ kind: "quest", level }｜{ kind: "daily" | "boss" | "keys" }｜null（閒置）
 *   practice 的 run：前端每一局的隨機代號；n、ms：目前打對幾個字、打了幾毫秒；done：這一局打完了（之後就算閒置）
 */
export function report(id, rawDoing, now = Date.now()) {
  prune(now);
  if (typeof id !== "string" || !ID_RE.test(id)) return seen.size;
  let e = seen.get(id);
  if (!e) { if (seen.size >= MAX_SEEN) return seen.size; e = { ts: now, doing: null, token: null }; seen.set(id, e); }
  e.ts = now;
  const d = cleanDoing(rawDoing);
  if (d?.kind === "practice" && d.run) {
    let r = e.token && runs.get(e.token);
    if (!r || r.rid !== d.run) {
      if (r && !r.done) { r.gone = true; r.ts = now; }
      r = null;
      if (runs.size < MAX_RUNS) {
        const token = randomBytes(9).toString("base64url");
        r = { owner: id, rid: d.run, c: d.c, l: d.l, m: d.m, d: d.d, i: d.i, spec: d.spec, n: 0, ms: 0, done: false, gone: false, ts: now, start: now };
        runs.set(token, r); e.token = token;
      } else e.token = null;
    }
    if (r && !r.done) {
      if (d.ms >= r.ms) { r.n = d.n; r.ms = d.ms; }
      if (!r.spec && d.spec) r.spec = d.spec;
      r.ts = now;
      if (d.done) r.done = true;
    }
  } else if (e.token) {
    const r = runs.get(e.token);
    if (r && !r.done) { r.gone = true; r.ts = now; }
    e.token = null;
  }
  e.doing = d && !(d.kind === "practice" && d.done) ? d : null; // 打完了＝結算畫面＝閒置
  return seen.size;
}
export const onlineCount = (now = Date.now()) => { prune(now); return seen.size; };

const speedOfRun = (r) => (r.ms > 0 ? Math.round(Math.min(speedOf(r.c, r.n, r.ms), r.c === "zh" ? 400 : 250) * 10) / 10 : 0);

/** 分組：一般練習依題庫×長度×難度（模式合併，點進去用人最多的模式）；冒險依章；其他各一組 */
function groupOf(d) {
  if (d.kind === "practice") return { key: `p:${d.c}:${d.l}:${d.d}`, kind: "practice", icon: "⌨️", label: `${CAT_NAME[d.c]}・${LEN_NAME[d.l]}・${DIFF_NAME[d.d]}`, c: d.c, l: d.l, d: d.d };
  if (d.kind === "quest") return { kind: "quest", ...d.where };
  if (d.kind === "daily") return { key: "daily", kind: "daily", icon: "📅", label: "今日挑戰", go: "/?daily=1" };
  if (d.kind === "boss") return { key: "boss", kind: "boss", icon: "🌍", label: "世界 Boss", go: "/quest?boss" };
  if (d.kind === "keys") return { key: "keys", kind: "keys", icon: "⌨️", label: "指法入門", go: "/keys" };
  return null;
}

/**
 * 大家正在打什麼（GET /api/online/doing）：{ n, playing, groups: [{ key, kind, icon, label, count, go?, m?, same? }] }
 * 一般練習的組：m＝這組人最多的模式；same＝有人正在打的那一題（token、模式、題目、目前速度），沒有就不給。
 * me：呼叫的人自己的瀏覽器代號（「打同一題」不挑自己）。不含任何名字或瀏覽器代號。
 */
export function doingGroups(me = "", now = Date.now()) {
  prune(now);
  const gs = new Map();
  for (const [id, e] of seen) {
    if (!e.doing) continue;
    const g0 = groupOf(e.doing); if (!g0) continue;
    let g = gs.get(g0.key);
    if (!g) { g = { ...g0, count: 0, modes: {}, cands: [] }; gs.set(g0.key, g); }
    g.count++;
    if (e.doing.kind === "practice") {
      g.modes[e.doing.m] = (g.modes[e.doing.m] || 0) + 1;
      const r = e.token && runs.get(e.token);
      if (id !== me && r && r.spec && !r.done && !r.gone) g.cands.push({ token: e.token, r });
    }
  }
  const groups = [...gs.values()].map(({ modes, cands, ...g }) => {
    if (g.kind !== "practice") return g;
    g.m = Object.entries(modes).sort((a, b) => b[1] - a[1] || MODES.indexOf(a[0]) - MODES.indexOf(b[0]))[0]?.[0] || "full";
    g.go = "/?join=" + encodeURIComponent(g.key);
    // 有開始打的優先，再挑最近開始的那一局
    cands.sort((a, b) => (b.r.n > 0) - (a.r.n > 0) || b.r.start - a.r.start);
    const t = cands[0];
    if (t) g.same = { token: t.token, m: t.r.m, i: t.r.i, spec: t.r.spec, speed: speedOfRun(t.r), unit: unitOf(t.r.c) };
    return g;
  }).sort((a, b) => b.count - a.count || (a.key < b.key ? -1 : 1));
  return { n: seen.size, playing: groups.reduce((a, g) => a + g.count, 0), groups };
}

/** 某一局的即時進度（GET /api/online/run?t=token）：給正在跟他比的人更新灰貓與結算的比較 */
export function runLive(token, now = Date.now()) {
  prune(now);
  const r = typeof token === "string" && runs.get(token);
  if (!r) return null;
  return { speed: speedOfRun(r), n: r.n, ms: r.ms, done: r.done, gone: r.gone, c: r.c, unit: unitOf(r.c) };
}

/** 測試用：清空 */
export function resetTogether() { seen.clear(); runs.clear(); }
