// 每日挑戰（一般模式）：全站同一天同一題（題目由日期決定，見 shared/daily.js），當天排行榜、參加人數、連續參加天數。
// 成績存在 scores（daily＝日期，模式是「打完一題」，所以也會出現在一般排行榜）；每次打完挑戰記一筆 daily_plays（算參加、連續天數）。
// 函式都可以傳 now（測試用假的時間）。
import { dbh, dailyBoard } from "./stats.js";
import { textOf, majorityLevel } from "../shared/bank.js";
import { dailyOf, dailyKind, sameSpec, DAILY_GRACE, DAY } from "../shared/daily.js";
import { twDate, addDays, streakOf } from "../shared/news.js";
import { cleanInput } from "../shared/judge.js";

const TZ = 8 * 3600000;
/** 台灣時間某一天 00:00 的時間戳 */
const dayStart = (day) => Date.parse(day + "T00:00:00Z") - TZ;

/** 某一天的挑戰題（第一次用到時存進資料庫，之後題庫加題目或換版本，當天的題目都不變）。
 *  難度 d 一律用題目推算（分難度以前存的日子也一樣；題目混了兩種難度就取多數，平手算簡單） */
export function dailyPick(day, now = Date.now()) {
  if (!DAY.test(day)) return null;
  const db = dbh(), row = db.prepare("SELECT spec FROM daily_picks WHERE day=?").get(day);
  if (row) {
    try { const spec = JSON.parse(row.spec); if (textOf(spec)) return { day, ...dailyKind(day), c: spec.c, l: spec.l, d: majorityLevel([spec]), spec }; } catch {}
    db.prepare("DELETE FROM daily_picks WHERE day=?").run(day); // 存的題目找不到了（例如來源下架）：重新算
  }
  const d = dailyOf(day);
  if (!d || !textOf(d.spec)) return null;
  db.prepare("INSERT OR IGNORE INTO daily_picks (day, spec, ts) VALUES (?,?,?)").run(day, JSON.stringify(d.spec), now);
  return { ...d, d: majorityLevel([d.spec]) };
}

/**
 * 檢查送來的是不是「當天」的挑戰題：day 要是今天（台灣時間），或剛過午夜 15 分鐘內的昨天；specs 要剛好是那一天的題目。
 * 回傳 { day, pick } 或 { error }
 */
export function dailyCheck(day, specs, now = Date.now()) {
  if (typeof day !== "string" || !DAY.test(day)) return { error: "格式不對" };
  const today = twDate(now);
  if (day !== today && !(day === addDays(today, -1) && now - dayStart(today) <= DAILY_GRACE)) return { error: "過了午夜，今日挑戰已經換題了，重新整理看看今天的題目" };
  const pick = dailyPick(day, now);
  if (!pick || !Array.isArray(specs) || specs.length !== 1 || !sameSpec(specs[0], pick.spec)) return { error: "這不是今天的挑戰題" };
  return { day, pick };
}

/** 記一次打完挑戰（不管有沒有上榜）；回傳連續天數（登入的人） */
export function recordDailyPlay({ day, cid, userId, c, sum, flags, input }, now = Date.now()) {
  dbh().prepare("INSERT INTO daily_plays (ts, day, cid, user_id, cat, speed, acc, flag, input) VALUES (?,?,?,?,?,?,?,?,?)")
    .run(now, day, cid || null, userId ?? null, c, sum.speed, sum.acc, (flags || []).join(","), cleanInput(input));
  return { streak: userId != null ? userStreak(userId, now) : null };
}

/** 登入的人連續參加的天數（今天還沒打就從昨天往回數） */
export function userStreak(userId, now = Date.now()) {
  const days = dbh().prepare("SELECT DISTINCT day FROM daily_plays WHERE user_id=? ORDER BY day DESC LIMIT 400").all(userId).map((r) => r.day);
  return streakOf(days, twDate(now));
}

/** 今日挑戰的狀態：題目、排行榜前幾名、參加人數、我的名次與連續天數。
 *  排行榜（rows、ranked、我的名次）是 input 那個輸入方式的（實體鍵盤 kb／觸控 touch 分開）；參加人數不分 */
export function dailyState(user, cid, now = Date.now(), input = "kb") {
  const inp = cleanInput(input);
  const day = twDate(now), pick = dailyPick(day, now);
  if (!pick) return { day, error: "今天的挑戰題出不來" };
  const db = dbh(), uid = user?.id ?? null;
  const all = dailyBoard(day, pick.c, cid, 1000, uid, inp), k = all.findIndex((r) => r.me);
  const rows = dailyBoard(day, pick.c, cid, 20, uid, inp).map(({ id, specs, ...r }) => r);
  const people = db.prepare("SELECT COUNT(DISTINCT COALESCE('u' || user_id, cid)) n FROM daily_plays WHERE day=?").get(day).n;
  const played = uid != null ? !!db.prepare("SELECT 1 FROM daily_plays WHERE day=? AND user_id=?").get(day, uid)
    : cid ? !!db.prepare("SELECT 1 FROM daily_plays WHERE day=? AND cid=? AND user_id IS NULL").get(day, cid) : false;
  return {
    day, dow: pick.dow, c: pick.c, l: pick.l, d: pick.d, spec: pick.spec, next: dayStart(addDays(day, 1)) - now, people, ranked: all.length, rows, i: inp,
    me: { rank: k >= 0 ? k + 1 : null, best: k >= 0 ? all[k].speed : null, played, streak: uid != null ? userStreak(uid, now) : null },
  };
}
