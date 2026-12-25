// 限時活動（伺服器）：全站共用的聖誕樹。活動設定、關卡在 shared/event.js。
// - 一盞燈＝登入的人、某一天（台灣時間）、某一關過關一次（同一天同一關重打不會多一盞）。直接從 adv_runs 算，沒有另外存。
// - 燈數到了目標，有點過燈的人都有禮物。禮物在他下次打開冒險頁或打完關卡時發（event_claims 擋重複發）；活動結束後 14 天內打開也會補發。
import { dbh, HIDDEN_NAME } from "./stats.js";
import { EVENT, EVENT_WINDOW, GOALS, TREE_LIGHTS, eventOpen, eventPlayable, eventClaimable } from "../shared/event.js";

// 測試用：EVENT_OPEN=1 而且不是正式環境時，不管日期一律當成活動中（正式機 NODE_ENV=production，一定照日期）
const FORCE = process.env.EVENT_OPEN === "1" && process.env.NODE_ENV !== "production";
export const playable = (now = Date.now()) => FORCE || eventPlayable(now);
const [FROM, TO] = FORCE ? [0, 9e15] : EVENT_WINDOW;

export function initEvent() {
  dbh().exec("CREATE TABLE IF NOT EXISTS event_claims (user_id INTEGER NOT NULL, event TEXT NOT NULL, goal INTEGER NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY (user_id, event, goal))");
}
const LIGHTS = `SELECT DISTINCT r.user_id uid, r.level, (r.ts + 28800000) / 86400000 day FROM adv_runs r JOIN users u ON u.id=r.user_id
  WHERE r.level LIKE '${EVENT.id}-%' AND r.flag='' AND r.stars>0 AND r.ts>=${FROM} AND r.ts<${TO} AND u.banned=0`;
export const lights = () => dbh().prepare(`SELECT COUNT(*) n FROM (${LIGHTS})`).get().n;
export const lightsOf = (uid) => dbh().prepare(`SELECT COUNT(*) n FROM (${LIGHTS} AND r.user_id=?)`).get(uid).n;

/** 達成的目標還沒領過就發（小魚乾、裝扮、家具）；回傳這次剛拿到的 [{ n, name, fish?, item? }] */
export function settleEvent(user, now = Date.now()) {
  if (!user || user.banned || !(FORCE || eventClaimable(now)) || !lightsOf(user.id)) return [];
  const db = dbh(), n = lights(), got = [];
  for (const g of GOALS) {
    if (n < g.n || !db.prepare("INSERT OR IGNORE INTO event_claims (user_id, event, goal, ts) VALUES (?,?,?,?)").run(user.id, EVENT.id, g.n, now).changes) continue;
    if (g.fish) db.prepare("UPDATE users SET fish=fish+? WHERE id=?").run(g.fish, user.id);
    if (g.item) db.prepare("INSERT OR IGNORE INTO items (user_id, item, ts, how) VALUES (?,?,?,?)").run(user.id, g.item, now, "event:" + EVENT.id);
    got.push({ ...g });
  }
  return got;
}

const NAME = `CASE WHEN EXISTS (SELECT 1 FROM scores s WHERE s.user_id=u.id AND s.name_hidden=1) OR EXISTS (SELECT 1 FROM shares h WHERE h.user_id=u.id AND h.name_hidden=1)
  THEN '${HIDDEN_NAME}' ELSE COALESCE(u.nick, '（還沒取暱稱）') END`;
/** GET /api/event：沒登入也看得到樹和目標 */
export function eventState(user, now = Date.now()) {
  const n = lights(), db = dbh();
  const top = db.prepare(`SELECT l.uid, ${NAME} name, COUNT(*) n FROM (${LIGHTS}) l JOIN users u ON u.id=l.uid GROUP BY l.uid ORDER BY n DESC, l.uid LIMIT 10`).all();
  return {
    id: EVENT.id, name: EVENT.name, open: FORCE || eventOpen(now), end: EVENT.end, now, lights: n, full: TREE_LIGHTS,
    people: db.prepare(`SELECT COUNT(DISTINCT uid) n FROM (${LIGHTS})`).get().n,
    goals: GOALS.map((g) => ({ ...g, done: n >= g.n })),
    top: top.map((r) => ({ name: r.name, n: r.n, me: user?.id === r.uid })),
    me: user ? { lights: lightsOf(user.id) } : null,
  };
}
