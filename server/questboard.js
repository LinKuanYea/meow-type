// 冒險模式的大家（林老師 12-14）：地圖上的人數、進度榜、成績榜。只算四座島的關卡（每日新聞、自訂題組有自己的排行榜）。
// - 人數（questCrowd）：每章「🐾 N 人在這裡」＝最遠進度停在這一章的登入玩家；每關「M 人過關」＝有星星的登入玩家。快取 1 分鐘。
// - 進度榜（progressBoard）：比星星數，同分時先達到的排前面。全部＝目前的總星數（adv.star_ts：星星最後一次增加的時間）；
//   本週＝本週新拿到的星星數（台灣時間週一 00:00 起，用 adv_runs 算：每關本週打到的最高星數 − 本週以前的最高星數），新玩家也有機會上榜。
// - 成績榜（levelBoard）：每關每人最好的一次，正確率 90% 以上、沒被標可疑才算。一般關卡比速度（同速比正確率、再比先打出來的）；
//   英文島單字關卡的星星只看正確率，所以先比正確率、再比速度。
// 都要登入才上榜；停權的不列出；暱稱被標記不雅的顯示「已隱藏」（跟世界 Boss 排行同一套）。
import { dbh, HIDDEN_NAME } from "./stats.js";
import { ISLANDS, LEVELS } from "../shared/quest.js";
import { weekOf } from "../shared/boss.js";

export const BOARD_LIMIT = 20;
export const LEVEL_MIN_ACC = 0.9;
const CROWD_MS = 60000, PROG_MS = 120000;

/** 關卡在島上的順序（最遠進度用） */
const ORDER = new Map();
for (const is of ISLANDS) { let k = 0; for (const ch of is.chapters) for (const lv of ch.levels) ORDER.set(lv.id, { island: is.id, chapter: ch.id, k: k++ }); }
const ISLAND_IDS = ISLANDS.filter((is) => is.open).map((is) => is.id);
export const isBoardIsland = (x) => x === "all" || ISLAND_IDS.includes(x);

const NAME_SQL = `SELECT CASE WHEN EXISTS (SELECT 1 FROM scores s WHERE s.user_id=u.id AND s.name_hidden=1) OR EXISTS (SELECT 1 FROM shares h WHERE h.user_id=u.id AND h.name_hidden=1)
  THEN '${HIDDEN_NAME}' ELSE COALESCE(u.nick, '（還沒取暱稱）') END name FROM users u WHERE u.id=?`;
const nameOf = (uid) => dbh().prepare(NAME_SQL).get(uid)?.name || HIDDEN_NAME;

let crowdCache = null;
const progCache = new Map();
/** 有人拿到新的星星：進度榜重算（人數的快取照樣 1 分鐘） */
export function questBoardsChanged() { progCache.clear(); }
export function resetQuestBoards() { crowdCache = null; progCache.clear(); }

/** 一般關卡的成績榜排序 */
const orderOf = (lv) => (lv?.vocab ? "acc DESC, speed DESC, ts ASC" : "speed DESC, acc DESC, ts ASC");

/** 地圖上的人數（GET /api/quest/crowd）：{ chapters: { 章: 人數 }, levels: { 關: 過關人數 }, mine: { 關: 我的名次 } } */
export function questCrowd(user, now = Date.now()) {
  if (!crowdCache || now - crowdCache.at > CROWD_MS) {
    const db = dbh();
    const rows = db.prepare("SELECT a.user_id uid, a.level FROM adv a JOIN users u ON u.id=a.user_id WHERE a.stars>0 AND u.banned=0").all();
    const levels = {}, far = new Map(); // 「uid|島」→ 最遠的那一關
    for (const r of rows) {
      const o = ORDER.get(r.level); if (!o) continue;
      levels[r.level] = (levels[r.level] || 0) + 1;
      const key = r.uid + "|" + o.island, cur = far.get(key);
      if (!cur || o.k > cur.k) far.set(key, o);
    }
    const chapters = {};
    for (const o of far.values()) chapters[o.chapter] = (chapters[o.chapter] || 0) + 1;
    // 每關成績榜的名次（全部時間），給關卡卡片顯示「我第幾名」
    const ranks = new Map();
    for (const { level } of db.prepare("SELECT DISTINCT level FROM adv_runs WHERE flag='' AND stars>0 AND acc>=?").all(LEVEL_MIN_ACC)) {
      if (ORDER.has(level)) ranks.set(level, new Map(levelRows(level, 0).map((r, i) => [r.uid, i + 1])));
    }
    crowdCache = { at: now, chapters, levels, ranks };
  }
  const mine = {};
  if (user) for (const [lv, m] of crowdCache.ranks) if (m.has(user.id)) mine[lv] = m.get(user.id);
  return { chapters: crowdCache.chapters, levels: crowdCache.levels, mine, ttl: CROWD_MS / 1000 };
}

/** 進度榜的完整排名（快取）：[{ uid, stars, t }]，t＝達到這個星數的時間 */
function progressAll(island, period, now) {
  const wk = weekOf(now), key = `${island}|${period}|${period === "week" ? wk.key : ""}`;
  const c = progCache.get(key);
  if (c && now - c.at < PROG_MS) return c.list;
  const db = dbh(), inIsland = (lv) => { const o = ORDER.get(lv); return o && (island === "all" || o.island === island); };
  const per = new Map(); // uid → { stars, t }
  if (period === "week") {
    // 本週打到的最高星數，和第一次打到那個星數的時間
    const got = new Map();
    for (const r of db.prepare(`SELECT r.user_id uid, r.level, r.stars, r.ts FROM adv_runs r JOIN users u ON u.id=r.user_id
        WHERE r.ts>=? AND r.ts<? AND r.flag='' AND r.stars>0 AND u.banned=0 ORDER BY r.ts`).all(wk.start, wk.end)) {
      if (!inIsland(r.level)) continue;
      const k = r.uid + "|" + r.level, g = got.get(k);
      if (!g) got.set(k, { uid: r.uid, level: r.level, stars: r.stars, t: r.ts });
      else if (r.stars > g.stars) { g.stars = r.stars; g.t = r.ts; }
    }
    const beforeRuns = db.prepare("SELECT COALESCE(MAX(stars),0) s FROM adv_runs WHERE user_id=? AND level=? AND ts<? AND flag=''");
    const beforeAdv = db.prepare("SELECT stars, star_ts FROM adv WHERE user_id=? AND level=?");
    for (const g of got.values()) {
      const a = beforeAdv.get(g.uid, g.level);
      const before = Math.max(beforeRuns.get(g.uid, g.level, wk.start).s, a && a.star_ts != null && a.star_ts < wk.start ? a.stars : 0);
      const gain = g.stars - before;
      if (gain <= 0) continue;
      const p = per.get(g.uid) || { stars: 0, t: 0 };
      p.stars += gain; p.t = Math.max(p.t, g.t); per.set(g.uid, p);
    }
  } else {
    for (const r of db.prepare(`SELECT a.user_id uid, a.level, a.stars, COALESCE(a.star_ts, a.first_ts) t FROM adv a JOIN users u ON u.id=a.user_id WHERE a.stars>0 AND u.banned=0`).all()) {
      if (!inIsland(r.level)) continue;
      const p = per.get(r.uid) || { stars: 0, t: 0 };
      p.stars += r.stars; p.t = Math.max(p.t, r.t); per.set(r.uid, p);
    }
  }
  const list = [...per].map(([uid, p]) => ({ uid, ...p })).sort((a, b) => b.stars - a.stars || a.t - b.t || a.uid - b.uid);
  progCache.set(key, { at: now, list });
  if (progCache.size > 40) progCache.delete(progCache.keys().next().value);
  return list;
}

/** 把完整排名變成回傳的格式：前 BOARD_LIMIT 名＋我的名次（不給使用者編號） */
function shape(list, uid, row) {
  const top = list.slice(0, BOARD_LIMIT).map((r, i) => ({ rank: i + 1, name: nameOf(r.uid), ...row(r), me: r.uid === uid }));
  const k = uid == null ? -1 : list.findIndex((r) => r.uid === uid);
  return { rows: top, me: k >= 0 ? { rank: k + 1, ...row(list[k]) } : null, total: list.length };
}

/** 進度榜（GET /api/quest/board?type=progress&island=all|cpp|py|en|zh&p=week|all） */
export function progressBoard(island, period, user, now = Date.now()) {
  if (!isBoardIsland(island)) return null;
  const p = period === "week" ? "week" : "all";
  return { type: "progress", island, p, week: weekOf(now).key, ...shape(progressAll(island, p, now), user?.id ?? null, (r) => ({ stars: r.stars })) };
}

/** 某一關每人最好的一次（已排序）：[{ uid, speed, acc, ts }] */
function levelRows(levelId, since) {
  const lv = LEVELS.get(levelId), ord = orderOf(lv);
  return dbh().prepare(`SELECT uid, speed, acc, ts FROM (SELECT r.user_id uid, r.speed, r.acc, r.ts, ROW_NUMBER() OVER (PARTITION BY r.user_id ORDER BY ${ord}) rn
    FROM adv_runs r JOIN users u ON u.id=r.user_id WHERE r.level=? AND r.flag='' AND r.stars>0 AND r.acc>=? AND r.ts>=? AND u.banned=0) WHERE rn=1 ORDER BY ${ord}, uid`).all(levelId, LEVEL_MIN_ACC, since);
}

/** 成績榜（GET /api/quest/board?type=level&level=關卡&p=week|all）：不快取（結算畫面要馬上看到自己的名次；有索引 adv_runs_level） */
export function levelBoard(levelId, period, user, now = Date.now()) {
  const lv = LEVELS.get(levelId);
  if (!lv) return null;
  const p = period === "week" ? "week" : "all";
  const list = levelRows(levelId, p === "week" ? weekOf(now).start : 0);
  return { type: "level", level: levelId, by: lv.vocab ? "acc" : "speed", p, week: weekOf(now).key, ...shape(list, user?.id ?? null, (r) => ({ speed: Math.round(r.speed * 10) / 10, acc: r.acc })) };
}
