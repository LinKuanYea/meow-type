// 喵打：伺服器
// - 提供網頁（client/、shared/）
// - /api/*：匿名練習統計、排行榜（成績用 shared/judge.js 重播按鍵紀錄驗算）
// - /admin：管理頁（統計、Google 登入設定、資料匯出；需要 ADMIN_PASSWORD 或 STATS_PASSWORD）
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CATS, LENS, CAT_NAME, LEN_NAME, DIFF_NAME, isDiff, textOf, setNewsSource, levelOfSpecs, majorityLevel } from "../shared/bank.js";
import "../shared/bank-vocab.js"; // 一般模式的英文單詞、句子（英文島字表）
import "../shared/bank-people.js"; // 一般模式的中文句子、整段（中文島人物誌）
import { replay, unitOf, cleanInput, INPUTS } from "../shared/judge.js";
import { MODES, MODE_NAME, limitOf, minCorrectOf, MAX_SPECS } from "../shared/modes.js";
import { tierOf } from "../shared/rank.js";
import { dailyState, dailyCheck, recordDailyPlay, userStreak as userStreakOf } from "./daily.js";
import { handleAdmin } from "./admin.js";
import { initAdventure, advState, advClear, advBuy, advWear, newsOverview, newsSearch, getNews, newsIndex, newsBoard, initVlinks, createVlink, getVlink, RULE, myQuest, initVocab, vocabReview, questWhere } from "./quest.js";
import { initDen, denState, denBuy, denSave } from "./den.js";
import { initCustom, getSet, setBoard } from "./custom.js";
import { loginEnabled, currentUser, handleAuth, logout, changeNick, nickNextChange, oauthConfig } from "./auth.js";
import { shareImage } from "./ogimage.js";
import { initBoss, bossState, bossHit, bossSeen, bossPiece } from "./boss.js";
import { report as onlineReport, onlineCount, doingGroups, runLive, setQuestWhere } from "./together.js";
import { eventState } from "./event.js";
import { questCrowd, progressBoard, levelBoard } from "./questboard.js";
import { initStats, history, recordVisit, recordRun, recordLearn, recordScore, board, boards, createShare, getShare, shareEvent, cleanId, dropOtherRuleScores, userTiers, bestOf, recordTierBest, migrateScoreDiffs } from "./stats.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CLIENT_DIR = path.join(ROOT, "client");
const SHARED_DIR = path.join(ROOT, "shared");

const envInt = (k, d) => { const v = Number.parseInt(process.env[k] ?? "", 10); return Number.isFinite(v) && v > 0 ? v : d; };
const PORT = Number.parseInt(process.env.PORT ?? "8080", 10);
const HOST = process.env.HOST || "0.0.0.0";
const RATE_PER_MIN = envInt("RATE_PER_MIN", 1500); // 同一個 IP 每分鐘最多幾個請求（學校全班共用一個對外 IP，所以設高一點）
/* 版本：部署時由 deploy.sh 帶入 GitHub commit 代碼（APP_VERSION）與時間（APP_BUILT） */
const PKG_VERSION = JSON.parse(await readFile(path.join(ROOT, "package.json"), "utf8")).version;
const APP_VERSION = /^[0-9a-f]{4,40}$/.test(process.env.APP_VERSION || "") ? process.env.APP_VERSION : "dev";
const APP_BUILT = String(process.env.APP_BUILT || "").replace(/[^0-9/: -]/g, "").slice(0, 20);
const VERSION_LABEL = `v${PKG_VERSION}（${APP_VERSION}${APP_BUILT ? `・${APP_BUILT}` : ""}）`;
console.log(`喵打 ${VERSION_LABEL}`);
initStats(process.env.STATS_DB || path.join(ROOT, "data", "stats.db"));
dropOtherRuleScores();
initAdventure();
initDen();
initCustom();
initVocab();
initBoss();
initVlinks();
// 一般模式的英文整段：每日新聞（getNews 已經擋掉未來的日期和管理頁下架的）
setNewsSource({ get: (k) => getNews(k), keys: () => newsIndex().map((n) => n.key) });
// v0.35：舊成績補上難度（題目來源都登記好了才算得出來；只處理還沒有難度的）
migrateScoreDiffs();
/** 一般模式要抽的新聞（最新的 PRACTICE_NEWS 篇；更早的新聞編號照樣認得，挑戰、分享連結打得開） */
const PRACTICE_NEWS = 30;
function practiceNews() {
  return newsIndex().slice(0, PRACTICE_NEWS).map((n) => getNews(n.key)).filter(Boolean)
    .map(({ key, date, title, topic, paras, vocab, sources }) => ({ key, date, title, topic, paras, vocab, sources }));
}

/* ---------- Node 版本檢查（2026-10-21 資安更新） ---------- */
const PATCHED = { 22: [22, 23, 4], 24: [24, 22, 1], 26: [26, 12, 1] };
(function checkNodeVersion() {
  const v = process.versions.node.split(".").map(Number), p = PATCHED[v[0]];
  const lower = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
  if (!p) console.warn(`[資安警告] Node ${process.versions.node} 不在目前維護中的版本線，請改用 24.22.1 以上。`);
  else if (lower(v, p) < 0) console.warn(`[資安警告] Node ${process.versions.node} 低於 2026-10 資安修補版 ${p.join(".")}，請更新。`);
})();

/* ---------- 正在打字的人（auto-update.sh 用來判斷能不能更新） ---------- */
const active = new Map(); // sid → 開始時間
const ACTIVE_MS = 3 * 60000;
/* ---------- 線上人數、大家正在打什麼（server/together.js：只放記憶體，90 秒沒報到就不算） ---------- */
setQuestWhere(questWhere);
function playing() { const t = Date.now(); for (const [k, v] of active) if (t - v > ACTIVE_MS) active.delete(k); return active.size; }

/* ---------- 靜態檔案 ---------- */
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };
const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com", "connect-src 'self'", "img-src 'self' data: blob:", "media-src 'self' blob:",
  "base-uri 'none'", "frame-ancestors 'none'", "form-action 'none'",
].join("; ");
const SEC_HEADERS = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Content-Security-Policy": CSP, "Cache-Control": "no-cache" };
const json = (res, code, obj) => { res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }); res.end(obj === undefined ? undefined : JSON.stringify(obj)); };

export const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (/^\/(api|auth|admin)(\/|$)/.test(url.pathname) && !rateOk(req)) return json(res, 429, { error: "太多請求了，等一下再試" });
    if (url.pathname.startsWith("/auth/") && req.method === "GET" && await handleAuth(req, res, url)) return;
    if (await handleAdmin(req, res, url)) return;
    if (req.method === "POST" && url.pathname.startsWith("/api/")) { await handleApi(req, res, url.pathname); return; }
    if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405, { Allow: "GET, HEAD, POST" }); res.end(); return; }
    if (url.pathname === "/api/board") return handleBoard(req, res, url.searchParams);
    if (url.pathname === "/api/quest/den") return json(res, 200, denState(currentUser(req)));
    if (url.pathname === "/api/boss") return json(res, 200, bossState(currentUser(req)));
    if (url.pathname === "/api/event") return json(res, 200, eventState(currentUser(req)));
    if (url.pathname === "/api/quest") return json(res, 200, advState(currentUser(req)));
    if (url.pathname === "/api/quest/crowd") return json(res, 200, questCrowd(currentUser(req)));
    if (url.pathname === "/api/quest/board") {
      const q = url.searchParams, u = currentUser(req);
      const r = q.get("type") === "level" ? levelBoard(q.get("level") || "", q.get("p"), u) : progressBoard(q.get("island") || "all", q.get("p"), u);
      return r ? json(res, 200, r) : json(res, 404, { error: "找不到這個排行榜" });
    }
    if (url.pathname === "/api/online/doing") return json(res, 200, doingGroups(url.searchParams.get("me") || ""));
    if (url.pathname === "/api/online/run") { const r = runLive(url.searchParams.get("t")); return r ? json(res, 200, r) : json(res, 404, { error: "這一局已經結束很久了" }); }
    if (url.pathname === "/api/news") return json(res, 200, newsOverview(currentUser(req)));
    if (url.pathname === "/api/news/search") return json(res, 200, newsSearch(url.searchParams.get("q"), url.searchParams.get("full") === "1"));
    if (url.pathname === "/api/practice-news") return json(res, 200, practiceNews());
    if (url.pathname === "/api/daily") return json(res, 200, dailyState(currentUser(req), cleanId(url.searchParams.get("me")), Date.now(), cleanInput(url.searchParams.get("i"))));
    if (url.pathname === "/api/me/tiers") { const u = currentUser(req); return u ? json(res, 200, userTiers(u.id)) : json(res, 401, { error: "要先登入" }); }
    const vm = /^\/api\/vlink\/([0-9A-Za-z]{8})$/.exec(url.pathname);
    if (vm) { const v = getVlink(vm[1]); return v ? json(res, 200, v) : json(res, 404, { error: "這個影片連結不存在或已經過期（7 天）" }); }
    const setM = /^\/api\/set\/([0-9A-Za-z]{6})(\/board)?$/.exec(url.pathname);
    if (setM) {
      const set = getSet(setM[1]);
      const r = !set ? null : setM[2] ? setBoard(setM[1], currentUser(req)) : { id: set.id, title: set.title, lang: set.lang, texts: set.texts, target: set.target };
      return r ? json(res, 200, r) : json(res, 404, { error: "找不到這個題組（可能打錯網址，或老師收起來了）" });
    }
    const nm = /^\/api\/news\/(\d{4}-\d{2}-\d{2}(?:-[1-9])?)(\/board)?$/.exec(url.pathname);
    if (nm) {
      const r = nm[2] ? newsBoard(nm[1], currentUser(req)) : getNews(nm[1]);
      return r ? json(res, 200, r) : json(res, 404, { error: "找不到這篇新聞" });
    }
    if (url.pathname === "/api/me") {
      const u = currentUser(req);
      return json(res, 200, { login: loginEnabled(), user: u ? { nick: u.nick || "", email: u.email || "", nickNext: nickNextChange(u), banned: !!u.banned } : null });
    }
    if (url.pathname === "/api/vocab/review") {
      const u = currentUser(req);
      return u ? json(res, 200, vocabReview(u)) : json(res, 401, { error: "要先登入" });
    }
    if (url.pathname === "/api/me/quest") {
      const u = currentUser(req);
      return u ? json(res, 200, myQuest(u)) : json(res, 401, { error: "要先登入" });
    }
    if (url.pathname === "/api/me/history") {
      const u = currentUser(req);
      return u ? json(res, 200, { user: { nick: u.nick || "", email: u.email || "", nickNext: nickNextChange(u), banned: !!u.banned }, ...history(u.id), tiers: userTiers(u.id), streak: userStreakOf(u.id) }) : json(res, 401, { error: "要先登入" });
    }
    const sm = /^\/api\/share\/([0-9A-Za-z]{8})$/.exec(url.pathname);
    if (sm) { const sh = getShare(sm[1], true); return sh ? json(res, 200, sh) : json(res, 404, { error: "找不到這個挑戰，可能連結打錯了" }); }
    if (url.pathname === "/api/boards") {
      const p = ["day", "week", "all"].includes(url.searchParams.get("p")) ? url.searchParams.get("p") : "day";
      return json(res, 200, boards(p, cleanId(url.searchParams.get("me")), 5, currentUser(req)?.id ?? null, cleanInput(url.searchParams.get("i"))));
    }
    if (url.pathname === "/stats" || url.pathname === "/stats/export.json") { res.writeHead(302, { Location: url.pathname === "/stats" ? "/admin" : "/admin/export.json" }); res.end(); return; } // 舊網址
    if (url.pathname === "/healthz") return json(res, 200, { ok: true, version: APP_VERSION, label: VERSION_LABEL, node: process.versions.node, playing: playing(), online: onlineCount() });
    if (url.pathname === "/version") return json(res, 200, { version: APP_VERSION, label: VERSION_LABEL });
    const imgId = /^\/c\/([0-9A-Za-z]{8})\.png$/.exec(url.pathname)?.[1];
    if (imgId) return sendShareImage(res, imgId);
    let p = decodeURIComponent(url.pathname);
    const shareId = /^\/c\/([0-9A-Za-z]{8})$/.exec(p)?.[1] || "";
    if (p === "/" || shareId) p = "/index.html";
    if (p === "/me") p = "/me.html";
    if (p === "/keys") p = "/keys.html"; // 指法入門
    if (p === "/quest" || /^\/t\/[0-9A-Za-z]{6}$/.test(p)) p = "/quest.html"; // /t/編號：老師自訂題組
    if (/^\/v\/[0-9A-Za-z]{8}$/.test(p)) p = "/v.html";
    if (p === "/adv") { res.writeHead(301, { Location: "/quest" }); res.end(); return; } // v0.9 的舊網址（"adv" 會被廣告阻擋外掛擋掉）
    if (p === "/privacy" || p === "/terms") p += ".html";
    let base = CLIENT_DIR, rel = p;
    if (p.startsWith("/shared/")) { base = SHARED_DIR; rel = p.slice("/shared".length); }
    const file = path.resolve(base, "." + rel);
    const type = MIME[path.extname(file)];
    if (!file.startsWith(base + path.sep) || !type) throw new Error("not found");
    let data = await readFile(file);
    if (base === CLIENT_DIR && /^text\/(html|javascript)/.test(type)) {
      data = data.toString("utf8").replaceAll("__APP_VERSION_LABEL__", VERSION_LABEL).replaceAll("__APP_VERSION__", APP_VERSION);
    }
    if (type.startsWith("text/html")) data = String(data).replace("<!--OG-->", ogTags(shareId, req));
    // JS 的 import 網址都加上版本號：瀏覽器或 Cloudflare 快取了舊的檔案也不會混到新版（v0.2.1 出過「舊 bank.js＋新 app.js」）
    if (type.startsWith("text/javascript")) data = versionImports(data.toString("utf8"));
    // 網址帶著這一版的版本號：內容不會再變，讓瀏覽器一直留著（英文字表 1 MB 多，原本每次換頁都重新下載）
    const fixed = APP_VERSION !== "dev" && url.searchParams.get("v") === APP_VERSION && !type.startsWith("text/html");
    res.writeHead(200, { "Content-Type": type, ...SEC_HEADERS, ...(type.startsWith("text/html") ? { "Cache-Control": "no-store" } : fixed ? { "Cache-Control": "public, max-age=31536000, immutable" } : {}) });
    res.end(req.method === "HEAD" ? undefined : data);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" });
    res.end("找不到這個頁面");
  }
});

/** 分享連結的預覽文字（LINE、Messenger 等貼上連結時顯示） */
/** 預覽圖：同一個分享＋同一套裝扮畫過就用快取（最多 200 張） */
const imgCache = new Map();
function sendShareImage(res, id) {
  const sh = getShare(id, false);
  if (!sh) { res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" }); res.end("找不到這個分享"); return; }
  const key = id + JSON.stringify(sh.outfit);
  let png = imgCache.get(key);
  if (!png) {
    png = shareImage(sh, unitOf(sh.c));
    imgCache.set(key, png);
    if (imgCache.size > 200) imgCache.delete(imgCache.keys().next().value);
  }
  res.writeHead(200, { "Content-Type": "image/png", "Content-Length": png.length, "Cache-Control": "public, max-age=3600", "X-Content-Type-Options": "nosniff" });
  res.end(png);
}
function siteUrl(req) {
  const u = oauthConfig().url;
  if (u) return u;
  const host = String(req.headers.host || "").replace(/[^0-9A-Za-z.:-]/g, "");
  return (req.headers["x-forwarded-proto"] === "https" || req.headers["cf-visitor"] ? "https://" : "http://") + host;
}
function ogTags(shareId, req) {
  const sh = shareId && getShare(shareId, false);
  const title = sh ? `${sh.name} 向你挑戰喵打！` : "喵打：貓咪打字練習";
  const desc = sh ? `${CAT_NAME[sh.c]}・${LEN_NAME[sh.l]}・${MODE_NAME[sh.m] || "打完一題"}・${DIFF_NAME[sh.d] || DIFF_NAME.easy}：${Math.round(sh.speed)} ${unitOf(sh.c)}，正確率 ${Math.round(sh.acc * 100)}%。你打得贏嗎？`
    : "程式、英文、中文打字練習，打完告訴你哪裡可以更好。";
  const e = (x) => x.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const img = sh ? `<meta property="og:image" content="${e(siteUrl(req) + "/c/" + sh.id + ".png")}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">` : "";
  return `<meta property="og:title" content="${e(title)}"><meta property="og:description" content="${e(desc)}"><meta property="og:type" content="website">${img}`;
}

export function versionImports(js) {
  return js.replace(/(\bfrom\s*["'])((?:\.{1,2})?\/[^"'?]+\.js)(["'])/g, `$1$2?v=${APP_VERSION}$3`);
}

/* ---------- API ---------- */
const rate = new Map();
let clientErrs = 0; // 每分鐘最多記 60 筆前端錯誤
setInterval(() => { clientErrs = 0; }, 60000).unref();
setInterval(() => rate.clear(), 60000).unref();
function clientIp(req) { return String(req.headers["cf-connecting-ip"] || req.socket.remoteAddress || ""); } // 只用來限流，不儲存
function rateOk(req) { const ip = clientIp(req), n = (rate.get(ip) || 0) + 1; rate.set(ip, n); return n <= RATE_PER_MIN; }
function readJson(req, limit) {
  return new Promise((resolve) => {
    let size = 0; const chunks = [];
    req.on("data", (c) => { size += c.length; if (size > limit) { req.removeAllListeners("data"); resolve("too-big"); } else chunks.push(c); });
    req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); } catch { resolve(null); } });
    req.on("error", () => resolve(null));
  });
}
async function handleApi(req, res, pathname) {
  const body = await readJson(req, pathname === "/api/score" || pathname === "/api/tier" || pathname === "/api/share" || pathname === "/api/daily/play" || pathname === "/api/quest/clear" || pathname === "/api/boss/hit" || pathname === "/api/vlink" ? 512 * 1024 : 4096);
  if (body === "too-big") { res.writeHead(413, { Connection: "close" }); res.end(); res.on("finish", () => req.socket.destroy()); return; }
  if (!body || typeof body !== "object") return json(res, 400, { error: "格式不對" });
  const user = currentUser(req);
  try {
    if (pathname === "/api/logout") return logout(req, res);
    if (pathname === "/api/me/nick") {
      if (!user) return json(res, 401, { error: "要先登入" });
      const nick = cleanName(body.nick);
      if (!nick) return json(res, 400, { error: "先填一個暱稱" });
      if (badName(nick)) return json(res, 400, { error: "暱稱有不適合的字，換一個吧" });
      const r = changeNick(user.id, nick);
      return r.error ? json(res, 400, { error: r.error }) : json(res, 200, { ok: true, nick, nickNext: nickNextChange(currentUser(req)) });
    }
    if (pathname === "/api/start") { const s = cleanId(body.sid); if (s && active.size < 5000) active.set(s, Date.now()); return json(res, 204); }
    if (pathname === "/api/end") { active.delete(cleanId(body.sid)); return json(res, 204); }
    if (pathname === "/api/online") return json(res, 200, { n: onlineReport(body.id, body.doing) });
    if (pathname === "/api/visit") { recordVisit(body); return json(res, 204); }
    if (pathname === "/api/run") { recordRun(body, user?.id ?? null); return json(res, 204); }
    if (pathname === "/api/learn") { recordLearn(body, user?.id ?? null); return json(res, 204); }
    if (pathname === "/api/score") return handleScore(res, body, user);
    if (pathname === "/api/tier") return handleTier(res, body, user);
    if (pathname === "/api/daily/play") return handleDailyPlay(res, body, user);
    if (pathname === "/api/vlink") { const r = createVlink(user, body, { textOf, CATS, LENS, CAT_NAME, LEN_NAME, DIFF_NAME, levelOfSpecs, unitOf, bossPiece }); return r.error ? json(res, r.status, { error: r.error }) : json(res, 200, r); }
    const adv = { "/api/quest/clear": advClear, "/api/quest/buy": advBuy, "/api/quest/wear": advWear, "/api/quest/den/buy": denBuy, "/api/quest/den/save": denSave, "/api/boss/hit": bossHit, "/api/boss/seen": bossSeen }[pathname];
    if (adv) { const r = adv(user, body); return r.error ? json(res, r.status || 400, { error: r.error }) : json(res, 200, r); }
    if (pathname === "/api/share") return handleShareCreate(res, body, user);
    const ev = /^\/api\/share\/([0-9A-Za-z]{8})\/(accept|win|lose)$/.exec(pathname);
    if (ev) { shareEvent(ev[1], ev[2]); return json(res, 204); }
    if (pathname === "/api/client-error") {
      const clip = (x, n) => String(x ?? "").replace(/[\u0000-\u001f]/g, " ").slice(0, n);
      if (clientErrs++ < 60) console.warn(`[前端錯誤] v=${clip(body.v, 12)} ${clip(body.msg, 300)} ｜ ${clip(body.ua, 200)}`);
      return json(res, 204);
    }
  } catch (e) { console.warn(`[API] ${pathname}：${e.message}`); return json(res, 400, { error: "格式不對" }); }
  json(res, 404, { error: "沒有這個功能" });
}

/* 暱稱：去掉控制字元與 HTML 符號，最多 10 個字；擋掉不適合的字 */
const BAD = ["幹", "靠北", "靠杯", "操你", "屌", "雞掰", "機掰", "智障", "白癡", "白痴", "去死", "垃圾", "賤", "婊", "fuck", "shit", "bitch", "dick", "porn"];
export function cleanName(s) {
  if (typeof s !== "string") return "";
  s = s.normalize("NFKC").replace(/[\u0000-\u001f\u007f-\u009f<>&"'`\\]/g, "").replace(/\s+/g, " ").trim();
  return Array.from(s).slice(0, 10).join("");
}
export const badName = (s) => { const t = s.toLowerCase().replace(/[\s._\-*]/g, ""); return BAD.some((w) => t.includes(w)); };

/**
 * 驗證一局的成績（排行榜、分享共用）：暱稱、設定、題目、難度、重播按鍵紀錄。
 * 難度由題目編號決定（shared/bank.js 的 levelOfSpecs），同一局的題目要同一個難度，不然拒收；
 * 前端有送 d 的話要跟題目算出來的一樣（舊版前端沒送就用題目算的）。
 * mixedOk：今日挑戰（分難度以前存的題目可能混了兩種難度）就取多數。
 * input：輸入方式（kb／touch，前端宣稱的；觸控有速度上限，見 shared/judge.js 的 TOUCH_MAX_WPM）
 * 回傳 { error } 或 { cid, name, specs, d, sum, flags, input }
 */
function verifyRun(b, { minAcc, minCorrect, what, needName = true, mixedOk = false }) {
  const cid = cleanId(b.cid), name = cleanName(b.name);
  if (!cid && needName) return { error: "格式不對" };
  if (needName && !name) return { error: "先填一個暱稱" };
  if (name && badName(name)) return { error: "暱稱有不適合的字，換一個吧" };
  if (!CATS.includes(b.c) || !LENS.includes(b.l) || !MODES.includes(b.m) || b.rule !== RULE) return { error: "格式不對" };
  const specs = Array.isArray(b.specs) ? b.specs.slice(0, MAX_SPECS) : [];
  if (!specs.length || (b.m === "full" && specs.length !== 1) || specs.some((x) => !x || x.c !== b.c || x.l !== b.l)) return { error: "題目對不上" };
  const texts = specs.map(textOf);
  if (texts.some((t) => !t)) return { error: "題目對不上" };
  const d = levelOfSpecs(specs) || (mixedOk ? majorityLevel(specs) : null);
  if (!d) return { error: "這一局的題目混了簡單和進階，不能算成績" };
  if (b.d != null && b.d !== d) return { error: "難度對不上" };
  const input = cleanInput(b.input);
  const r = replay({ texts, rule: b.rule, cat: b.c, events: b.events, limitMs: limitOf(b.m), input });
  if (!r.ok) return { error: "成績驗算沒過：" + r.reason };
  const need = minCorrectOf(b.m, minCorrect); // 3、5 分鐘要打對的字數依時間放大
  if (r.sum.acc < minAcc || r.sum.correct < need) return { error: `正確率 ${Math.round(minAcc * 100)}% 以上、打對 ${need} 個字以上才能${what}` };
  const flags = r.flags.slice();
  if (typeof b.speed !== "number" || Math.abs(b.speed - r.sum.speed) > 1) flags.push("mismatch");
  return { cid, name, specs: specs.map((x) => ({ c: x.c, l: x.l, i: x.i })), d, sum: r.sum, flags, input };
}

/** 段位（Lin 12-08：登入的人打完自動升段，不用送出成績）：伺服器重播驗算，正確率 90%、打對 20 字以上、沒被標可疑才算；停權的人不算 */
function handleTier(res, b, user) {
  if (!user) return json(res, 401, { error: "要先登入" });
  if (user.banned) return json(res, 403, { error: "帳號停權中" });
  const v = verifyRun(b, { minAcc: 0.9, minCorrect: 20, what: "算段位", needName: false });
  if (v.error) return json(res, 400, { error: v.error });
  const before = bestOf(b.c, user.id, null);
  if (!v.flags.length) recordTierBest(user.id, b.c, v.sum.speed, v.input);
  json(res, 200, { ok: true, flagged: v.flags.length > 0, tier: { before: tierOf(b.c, before), after: tierOf(b.c, bestOf(b.c, user.id, null)) } });
}

function handleScore(res, b, user) {
  // 每日挑戰：先確認是當天的題目（打完一題模式）
  let daily = null;
  if (b.daily != null) {
    if (b.m !== "full") return json(res, 400, { error: "每日挑戰是打完一題模式" });
    const d = dailyCheck(b.daily, b.specs);
    if (d.error) return json(res, 400, { error: d.error });
    daily = d.day;
  }
  const v = verifyRun(b, { minAcc: 0.9, minCorrect: 20, what: "上排行榜", mixedOk: daily != null });
  if (v.error) return json(res, 400, { error: v.error });
  const nu = accountName(user, v); if (nu) return json(res, 403, { error: nu });
  const s = v.sum, flags = v.flags;
  const before = user ? bestOf(b.c, user.id, null) : null;
  const out = recordScore({ cid: v.cid, userId: user?.id ?? null, name: v.name, specs: v.specs, c: b.c, l: b.l, m: b.m, d: v.d, rule: b.rule, speed: s.speed, acc: s.acc, correct: s.correct, ms: Math.round(s.ms), flag: flags.join(","), daily, input: v.input });
  if (flags.length) console.warn(`[排行榜] 可疑成績（${flags.join(",")}）：${b.c}/${b.l}/${b.m}/${v.d}/${v.input} ${s.speed.toFixed(1)}`);
  // 段位（登入的人以伺服器為準）：送出前後的段位，前端用來顯示升段
  const tier = user ? { before: tierOf(b.c, before), after: tierOf(b.c, bestOf(b.c, user.id, null)) } : null;
  json(res, 200, { ok: true, flagged: flags.length > 0, rank: out.rank, dailyRank: out.dailyRank, daily, d: v.d, i: v.input, speed: s.speed, acc: s.acc, tier });
}

/** 打完每日挑戰（不管有沒有上榜）：驗算後記一筆參加，回傳連續天數（登入的人） */
function handleDailyPlay(res, b, user) {
  if (!user && !cleanId(b.cid)) return json(res, 400, { error: "格式不對" });
  if (b.m !== "full") return json(res, 400, { error: "每日挑戰是打完一題模式" });
  const d = dailyCheck(b.day, b.specs);
  if (d.error) return json(res, 400, { error: d.error });
  const v = verifyRun({ ...b, name: "" }, { minAcc: 0, minCorrect: 0, what: "記錄", needName: false, mixedOk: true });
  if (v.error) return json(res, 400, { error: v.error });
  const r = recordDailyPlay({ day: d.day, cid: cleanId(b.cid), userId: user?.id ?? null, c: b.c, sum: v.sum, flags: v.flags, input: v.input });
  json(res, 200, { ok: true, day: d.day, streak: r.streak, flagged: v.flags.length > 0 });
}

/**
 * 登入的人：排行榜和分享一律用帳號暱稱（改暱稱要到「我的紀錄」，7 天一次）；還沒設定暱稱的，第一次送出就把它設成帳號暱稱。
 * 停權的帳號不能上排行榜或分享。回傳錯誤訊息，沒問題回傳空字串（並把 v.name 換成帳號暱稱）。
 */
function accountName(user, v) {
  if (!user) return "";
  if (user.banned) return "這個帳號已被停權，不能上排行榜或分享。有問題請找老師。";
  if (user.nick) { v.name = user.nick; return ""; }
  const r = changeNick(user.id, v.name);
  return r.error || "";
}

/* ---------- 分享挑戰 ---------- */
function handleShareCreate(res, b, user) {
  const v = verifyRun(b, { minAcc: 0.8, minCorrect: 10, what: "分享" });
  if (v.error) return json(res, 400, { error: v.error });
  if (v.flags.length) { console.warn(`[分享] 可疑成績不給分享（${v.flags.join(",")}）`); return json(res, 400, { error: "這次的打字節奏不太像人打的，不能分享" }); }
  const s = v.sum;
  const nu = accountName(user, v); if (nu) return json(res, 403, { error: nu });
  const id = createShare({ cid: v.cid, userId: user?.id ?? null, name: v.name, c: b.c, l: b.l, m: b.m, d: v.d, rule: b.rule, specs: v.specs, speed: s.speed, acc: s.acc, correct: s.correct, ms: Math.round(s.ms), input: v.input });
  json(res, 200, { ok: true, id, d: v.d, i: v.input, speed: s.speed, acc: s.acc });
}
const SHARE_ID = /^[0-9A-Za-z]{8}$/;

/** 排行榜：題庫 × 長度 × 模式 × 難度（d；舊版前端沒帶就當簡單）× 輸入方式（i：kb／touch；沒帶就當實體鍵盤） */
function handleBoard(req, res, q) {
  const c = q.get("c"), l = q.get("l"), m = q.get("m"), d = q.get("d") ?? "easy", i = q.get("i") ?? "kb", p = ["day", "week", "all"].includes(q.get("p")) ? q.get("p") : "day";
  if (!CATS.includes(c) || !LENS.includes(l) || !MODES.includes(m) || !isDiff(d) || !INPUTS.includes(i)) return json(res, 400, { error: "格式不對" });
  json(res, 200, board(c, l, m, d, p, cleanId(q.get("me")), 20, currentUser(req)?.id ?? null, i).map(({ id, ...r }) => r));
}

server.listen(PORT, HOST, () => console.log(`喵打伺服器在 http://${HOST}:${server.address().port}`));
const stop = () => { server.close(); setTimeout(() => process.exit(0), 500).unref(); };
process.on("SIGTERM", stop); process.on("SIGINT", stop);
