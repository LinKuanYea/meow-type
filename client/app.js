// 喵打：前端
import { setDoing, nudge, sendNow, onPick, groupOf } from "/online.js";
import { CAT_NAME, LEN_NAME, CODE_UNITS, randomSpec, textOf, setNewsSource, newsKeysOf, DIFF_NAME, isDiff, diffsOf, effDiff, levelOf, levelOfSpecs, unitDiff } from "/shared/bank.js";
import { learnCard } from "/learn.js";
import { ME, loadMe, onLogin, loginHint, nickField, bannedNote, askLogin } from "/account.js";
import { catSVG, dressedSVG } from "/cat.js";
import { TypeBox } from "/typebox.js";
import { videoPanel, canMakeVideo } from "/vidui.js";
import { shareCard, bindShare, drawResultImage, setText } from "/share.js";
import { Typist, summarize, speedOf, unitOf, replay, INPUT_NAME, TOUCH_MAX_WPM } from "/shared/judge.js";
import { MODE_NAME, limitOf, isTimed, minCorrectOf } from "/shared/modes.js";
import { TIERS, tierOf, tierInfo, rankEligible } from "/shared/rank.js";
import { WEEKDAY, sameSpec } from "/shared/daily.js";
import { twDate, streakOf } from "/shared/news.js";
import { analyze, tips, drillText, baseKey, show, esc, classify } from "/shared/analyze.js";
import { kbHTML } from "/report.js";
import { quickRow } from "/quick.js";
import { EVENT } from "/shared/event-info.js";

const $ = (s) => document.querySelector(s);
const VERSION = "__APP_VERSION__";
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
const SID = rid();
const CONSENT_KEY = "mt-consent-v1";
let consent = store.get(CONSENT_KEY, null); // true / false / null（還沒選）
let CID = store.get("mt-cid", null);
const device = (() => {
  const touch = matchMedia("(pointer: coarse)").matches;
  if (!touch) return "desktop";
  return Math.min(screen.width, screen.height) >= 700 ? "tablet" : "mobile";
})();
const online = /^https?:$/.test(location.protocol);
function post(path, body) {
  if (!online) return Promise.resolve(null);
  return fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: path !== "/api/score" && path !== "/api/tier" })
    .then((r) => (r.status === 204 ? {} : r.json())).catch(() => null);
}

// 打錯時一律「要倒退修」（v0.13 起只剩這一種，林老師 11-27 決定）
// diff＝想打的難度（簡單／進階，林老師 12-08；跟其他設定一起記在 localStorage，預設簡單）
const S = Object.assign({ cat: "cpp", len: "para", mode: "full", unit: "", diff: "easy" }, store.get("mt-settings", {}), { rule: "back" });
delete S.range; // v0.34 以前的「範圍」設定（改成難度了）
if (!isDiff(S.diff)) S.diff = "easy";
const isCode = () => S.cat === "cpp" || S.cat === "py";
const timed = () => isTimed(S.mode) && !R.drill;
const LIMIT = () => limitOf(S.mode) || 60000; // 計時模式的時間（毫秒）
const txt = $("#txt"), ta = $("#ta"), box = $("#box"), comp = $("#comp");
let R = null, raf = 0, lastSpec = null;

/* ---------- 像素貓 ---------- */
const SV = [[catSVG(0, 0), catSVG(1, 0)], [catSVG(0, 1), catSVG(1, 1)]];
const me = $("#me"), gh = $("#ghost");
/** 登入的人：跑道上的貓穿上冒險模式的裝扮 */
let OUTFIT = null;
async function loadOutfit() {
  if (!ME.user) { SV[0] = [catSVG(0, 0), catSVG(1, 0)]; me.classList.remove("dressed"); me._f = -1; setCat(me, 0, 0); return; }
  try {
    const q = await (await fetch("/api/quest", { cache: "no-store" })).json();
    if (!q.outfit) return;
    OUTFIT = q.outfit;
    SV[0] = [dressedSVG(0, q.outfit), dressedSVG(1, q.outfit)];
    me.classList.add("dressed"); me._f = -1; setCat(me, 0, 0);
  } catch {}
}
function setCat(el, g, f) { if (el._f === f) return; el.querySelector("svg")?.remove(); el.insertAdjacentHTML("afterbegin", SV[g][f]); el._f = f; }
setCat(me, 0, 0); setCat(gh, 1, 0);
function placeCat(el, p) { const w = $("#track").clientWidth - 64 - 36; el.style.left = 6 + Math.max(0, Math.min(1, p)) * w + "px"; }
function trip() { me.classList.remove("trip"); void me.offsetWidth; me.classList.add("trip"); }

/* ---------- 冒險模式的內容（英文字表、每日新聞、人物誌）：選到才載入 ---------- */
// 字表 1 MB 多，只有選英文單詞、句子才載入；新聞從伺服器拿（伺服器已經擋掉未來的日期和管理頁下架的）
const NEWS = new Map(); // 新聞 key → 新聞
let newsPool = []; // 可以抽的新聞 key（/api/practice-news：最新的幾十篇）
setNewsSource({ get: (k) => NEWS.get(k) || null, keys: () => newsPool });
const loading = {};
const loadOnce = (name, fn) => (loading[name] ||= fn().catch(() => { delete loading[name]; }));
const loadVocab = () => loadOnce("v", () => import(`/shared/bank-vocab.js?v=${VERSION}`));
const loadPeople = () => loadOnce("p", () => import(`/shared/bank-people.js?v=${VERSION}`));
const loadNewsPool = () => (online ? loadOnce("n", async () => {
  const r = await fetch("/api/practice-news"); if (!r.ok) throw new Error("讀不到新聞");
  const list = await r.json(); for (const n of list) NEWS.set(n.key, n); newsPool = list.map((n) => n.key);
}) : Promise.resolve());
/** 挑戰、分享連結裡比較舊的新聞（不在 newsPool 裡）：一篇一篇拿；下架的拿不到，就當作題目對不上 */
const loadNews = (keys) => Promise.all(keys.filter((k) => !NEWS.has(k) && online).map(async (k) => {
  try { const r = await fetch("/api/news/" + k); if (r.ok) NEWS.set(k, await r.json()); } catch {}
}));
/** 這個設定（題庫、長度、難度）要用到的來源：英文單詞、句子的字表和新聞兩個難度都有；人物誌只有中文進階 */
function sourcesFor(c, l, d) {
  const out = [];
  if (c === "en" && l !== "para") out.push(loadVocab());
  if (c === "en" && l === "para") out.push(loadNewsPool());
  if (c === "zh" && l !== "word" && d === "hard") out.push(loadPeople());
  return Promise.all(out);
}

/* ---------- 難度 ---------- */
// 按鈕顯示的難度：想要的難度這個設定有就用它（中文單詞只有簡單、選了程式單元由單元決定）
const unitNow = () => (isCode() ? S.unit : "");
const uiDiff = () => { const ok = diffsOf(S.cat, S.len, unitNow()); return ok.includes(S.diff) ? S.diff : ok[0]; };
let DF = uiDiff(); // 實際出題的難度（來源載入後再確認一次，見 start）
function syncDiff() {
  const ok = diffsOf(S.cat, S.len, unitNow()), cur = uiDiff();
  document.querySelectorAll('.seg[data-k="diff"] button').forEach((b) => {
    b.setAttribute("aria-pressed", b.dataset.v === cur);
    b.disabled = !ok.includes(b.dataset.v);
    b.title = b.disabled ? `${CAT_NAME[S.cat]}${LEN_NAME[S.len]}${isCode() && S.unit ? `（${S.unit}）` : ""}沒有${DIFF_NAME[b.dataset.v]}的題目` : "";
  });
  $("#diffNote").textContent = isCode() && S.unit && CODE_UNITS[S.cat].includes(S.unit) ? `單元「${S.unit}」屬於${DIFF_NAME[unitDiff(S.unit)]}，難度跟著單元`
    : ok.length === 1 ? `${CAT_NAME[S.cat]}${LEN_NAME[S.len]}只有${DIFF_NAME[ok[0]]}${S.cat === "zh" ? "，進階（人物誌）請選句子或整段" : ""}` : "";
}
/** 題目規格用到的來源（挑戰、分享連結） */
function sourcesForSpecs(specs) {
  const ks = specs.flatMap((x) => (Array.isArray(x?.i) ? x.i : [])).map(String), out = [loadNews(newsKeysOf(specs))];
  if (ks.some((k) => /^vx?:/.test(k))) out.push(loadVocab());
  if (ks.some((k) => /^ps?:/.test(k))) out.push(loadPeople());
  return Promise.all(out);
}
/** 載入要用的來源再隨機出一題（載入超過一下子就先顯示「載入題庫中」）；extra：另外要等的（挑戰的題目）。被後來的設定蓋掉就回傳 false */
let startTok = 0;
async function start(extra) {
  const tok = ++startTok;
  const wait = setTimeout(() => { if (tok !== startTok) return; abandon(); cancelAnimationFrame(raf); R = null; txt.textContent = "載入題庫中…"; }, 120);
  const want = uiDiff();
  DF = want;
  await Promise.all([sourcesFor(S.cat, S.len, want), extra]);
  clearTimeout(wait);
  if (tok !== startTok) return false;
  DF = effDiff(S.cat, S.len, want, unitNow());
  if (DF !== want) { toast(`${DIFF_NAME[want]}的題目暫時讀不到，先出${DIFF_NAME[DF]}的`); loadBoard(); }
  newRun();
  return true;
}

/* ---------- 最佳紀錄（這台電腦） ---------- */
// 簡單沿用分難度以前的 key（舊的最佳紀錄都是那時候打的），進階另外存
const pbKey = (d) => `mt-pb-${S.cat}-${S.len}-${S.mode}${d === "hard" ? "-hard" : ""}`;

/* ---------- 一局 ---------- */
/* 學一下的使用紀錄：離開結算畫面時送出 */
let learnLog = null;
function flushLearn() {
  if (learnLog && consent === true) post("/api/learn", { cid: CID, sid: SID, c: learnLog.c, l: learnLog.l, item: learnLog.item, quiz: learnLog.quiz, answered: learnLog.answered, correct: learnLog.correct, skipped: learnLog.skipped, opened: learnLog.opened });
  learnLog = null;
}
function abandon() {
  flushLearn();
  if (R && R.ty.started && !R.ended) { sendRun(false); post("/api/end", { sid: SID }); }
}
/** newRun()：隨機新題；newRun(null, false, spec)：同一題再一次；newRun(文字, true)：弱點練習 */
function newRun(text, drill, spec) {
  abandon();
  cancelAnimationFrame(raf);
  if (drill) spec = null;
  else {
    if (!spec) { spec = randomSpec(S.cat, S.len, lastSpec, Math.random, unitNow(), DF) || randomSpec(S.cat, S.len, lastSpec, Math.random, unitNow()); lastSpec = spec; }
    text = textOf(spec);
  }
  // 這一局的難度：指定的題目（挑戰、同一題再一次）看題目本身，隨機出的就是 DF
  const diff = drill ? null : levelOf(spec) || DF;
  // 今日挑戰：題目要跟今天的挑戰題一樣（換一題、弱點練習就不是挑戰了）
  if (daily && !(spec && sameSpec(spec, daily.spec) && S.mode === "full")) daily = null;
  R = { rid: Math.random().toString(36).slice(2, 12).padEnd(10, "0"), lastKey: 0, ty: null, touch: false, specs: spec ? [spec] : [], spec0: spec, diff, start: 0, ended: false, endT: 0, pastes: 0, ime: 0, drill: !!drill, text0: text, pb: drill ? null : store.get(pbKey(diff), null), rival: drill ? null : rival, daily };
  // 灰貓：挑戰對手的速度，沒有的話用這台電腦的最佳紀錄。速度換算成每分鐘打對幾個字元（WPM × 5）
  // 從分享連結挑戰：1 分鐘模式照對方的題目順序出
  R.queue = R.rival?.specs && spec && JSON.stringify(spec) === JSON.stringify(R.rival.specs[0]) ? R.rival.specs.slice(1).map((x) => ({ ...x })) : [];
  R.ghost = R.rival ? { cpm: R.rival.c === "zh" ? R.rival.speed : R.rival.speed * 5 } : R.pb;
  R.ty = new Typist(S.rule, chunkDone);
  R.ty.setText(text);
  build(); paint(); updLive();
  placeCat(me, 0); placeCat(gh, 0); gh.style.display = R.ghost ? "" : "none";
  gh.querySelector("span").textContent = R.rival ? (R.rival.me ? "你的紀錄" : R.rival.name) : "最佳紀錄";
  rivalBar(); dailyBar();
  $("#res").hidden = true; box.classList.remove("end");
  const cjk = isCode() && /[\u3000-\u9fff\uff00-\uffef]/.test(text);
  $("#hint").textContent = (isCode() ? "Tab 縮排（補到 4 的倍數）・" : "") + "Esc 重來同一題・不能貼上" + (S.cat === "zh" ? "・用注音或其他中文輸入法打" : "") + (cjk ? "・字串裡的中文要切回中文輸入法，打完再切回英數" : "");
  ta.value = ""; ta.focus({ preventScroll: true });
  nudge(); // 換了一局：上一局（如果正在打）不算了
}
const TB = TypeBox({ box, txt, ta, comp }, {
  ty: () => R && R.ty, active: () => !!R && !R.ended, started: () => !!R && !!R.start,
  isCode, cat: () => S.cat, rule: () => S.rule, event, pasted,
  escape: () => newRun(R.text0, R.drill, R.spec0),
  ime: () => { if (!R.ime) toast("輸入法在中文模式，請切到英數"); R.ime++; },
  // 手機、平板：用喵打的螢幕鍵盤（中文照舊用系統鍵盤）；這一局只要有一下是觸控打的就算觸控成績
  vkb: true, touch: () => { if (R && !R.ended) R.touch = true; }, toast,
});
/** 這一局的輸入方式：kb（實體鍵盤）／touch（觸控） */
const inputOf = (run) => (run?.touch ? "touch" : "kb");
let lastInput = null; // 最近打完的那一局的輸入方式（排行榜預設看這個）
const myInput = () => lastInput || (TB.touch() ? "touch" : "kb");
const build = () => TB.build(), paint = () => TB.paint();
function now() { return performance.now(); }
function event(ev) {
  if (!R || R.ended) return;
  const t0 = now();
  if (!R.start) { R.start = t0; post("/api/start", { sid: SID }); loop(); R.lastKey = t0; nudge(); }
  R.lastKey = t0;
  if (timed() && t0 - R.start >= LIMIT()) { finish(LIMIT()); return; }
  ev[0] = Math.round(t0 - R.start);
  R.endT = ev[0];
  const r = R.ty.apply(ev);
  if (r.rejected) toast(matchMedia("(pointer: coarse)").matches ? "一次湧進太多字，已擋下：手機請關掉鍵盤的「預測文字／建議字」，一個一個字母打" : "一次湧進太多字，已擋下");
  if (r.trip) trip();
  if (!R.ended) { paint(); updLive(); }
}
function chunkDone(ty) {
  if (timed()) {
    const spec = R.queue.length ? R.queue.shift() : randomSpec(S.cat, S.len, lastSpec, Math.random, unitNow(), R.diff || DF); lastSpec = spec; R.specs.push(spec);
    ty.setText(textOf(spec)); build();
    return;
  }
  queueMicrotask(() => finish(R.endT));
}

/* ---------- 計時與即時數字 ---------- */
const elapsed = () => (R.start ? (R.ended ? R.ms : now() - R.start) : 0);
function goal() {
  const min = LIMIT() / 60000; // 3、5 分鐘：終點依時間放大
  if (timed()) return Math.max((R.ghost ? R.ghost.cpm * 1.1 : S.cat === "zh" ? 50 : 180) * min, R.ty.totalCorrect() + 1);
  return R.ty.text.length;
}
function updLive() {
  const ms = elapsed(), c = R.ty.totalCorrect(), ks = R.ty.keys.filter((k) => !k.after);
  $("#lu").textContent = "速度（" + unitOf(S.cat) + "）";
  $("#ls").textContent = Math.round(speedOf(S.cat, c, ms));
  $("#la").textContent = ks.length ? Math.round((ks.filter((k) => k.ok).length / ks.length) * 100) + "%" : "100%";
  $("#le").textContent = ks.filter((k) => !k.ok).length;
  $("#lt0").textContent = timed() ? "剩下（秒）" : "時間（秒）";
  $("#lt").textContent = timed() ? Math.max(0, (LIMIT() - ms) / 1000).toFixed(1) : (ms / 1000).toFixed(1);
  placeCat(me, c / goal());
  if (R.ghost) placeCat(gh, timed() ? ((ms / 60000) * R.ghost.cpm) / goal() : (R.ghost.cpm * ms) / 60000 / R.ty.text.length);
}
function loop() {
  raf = requestAnimationFrame(() => {
    if (!R || R.ended) return;
    const t = now(), f = Math.floor(t / 120) % 2;
    setCat(me, 0, t - R.start - R.endT < 400 ? f : 0); setCat(gh, 1, f);
    updLive();
    if (timed() && t - R.start >= LIMIT()) { finish(LIMIT()); return; }
    loop();
  });
}

/* ---------- 結算 ---------- */
function runPayload(finished) {
  ensureCid();
  const ms = R.ended ? R.ms : R.endT;
  const s = summarize(R.ty, S.cat, ms || 1), c = classify(R.ty.keys.filter((k) => !k.after && !k.ok));
  return { cid: CID, sid: SID, device, c: S.cat, l: R.drill ? "drill" : S.len, m: S.mode, d: R.diff, rule: S.rule, drill: R.drill, ms: Math.round(ms), correct: s.correct, keys: s.keys, errs: s.errs,
    acc: s.acc, speed: s.speed, width: c.width.length, indent: c.indent.length, semi: c.semi.length, kase: c.kase.length, enter: c.enter.length,
    backs: R.ty.backs, pastes: R.pastes, bursts: R.ty.bursts, ime: R.ime, input: inputOf(R), finished };
}
function sendRun(finished) { if (consent === true) post("/api/run", runPayload(finished)); }

function finish(ms) {
  if (R.ended) return;
  R.ended = true; R.ms = ms; cancelAnimationFrame(raf); ta.blur(); box.classList.add("end");
  const IN = inputOf(R); lastInput = IN; binp = null; dinp = null;
  post("/api/end", { sid: SID });
  { const d = doingOf(R); if (d?.kind === "practice") sendNow({ ...d, n: R.ty.totalCorrect(), ms: Math.round(ms), done: true }); else nudge(); } // 打完：告訴伺服器最後的速度，之後算閒置
  setCat(me, 0, 0); setCat(gh, 1, 0); updLive(); paint();
  const A = analyze(R.ty, S.cat, ms), sp = speedOf(S.cat, A.correct, ms), cpm = A.correct / (ms / 60000 || 1);
  const TR = tierResult(A); // 要先算：被標成可疑的成績不存成最佳紀錄（不然灰貓永遠追不到）
  let isPB = false;
  if (!R.drill && !TR.flagged && A.correct > 5 && A.acc >= 0.8 && (!R.pb || cpm > R.pb.cpm)) { isPB = !!R.pb; store.set(pbKey(R.diff), { cpm, chars: A.correct }); }
  sendRun(true);
  const T = tips(A, { cat: S.cat, rule: S.rule, pastes: R.pastes, ime: R.ime }), c = A.cls;
  const L = R.drill ? null : learnCard(R.specs[0], S.cat, S.len);
  const NF1 = nickField("nick", store.get("mt-nick", "")), NF2 = nickField("snick", store.get("mt-nick", ""));
  const chip = (l, n) => `<span class="${n ? "hot" : ""}">${l} ${n}</span>`;
  const mx = Math.max(1, ...A.seg);
  const needB = minCorrectOf(S.mode, 20), needS = minCorrectOf(S.mode, 10); // 3、5 分鐘依時間放大
  const canBoard = !R.drill && A.acc >= 0.9 && A.correct >= needB && online;
  const DY = R.daily, RD = R.diff, setNow = setName(S.cat, S.len, S.mode, RD) + (IN === "touch" ? `・${INPUT_NAME.touch}` : "");
  const again = !!(DY || R.rival || R.drill); // 今日挑戰、跟人比、弱點練習：主要按鈕是同一題再一次；一般練習是下一題
  $("#res").innerHTML = `<div class="res">
   <h2>${R.drill ? "弱點練習結果" : DY ? "📅 今日挑戰的成績" : "這次的成績"}${IN === "touch" ? ' <span class="inb" title="用觸控螢幕打的，排在觸控排行榜">📱 觸控</span>' : ""} ${isPB ? '<span class="pb">新紀錄</span>' : ""}</h2>
   ${R.rival?.live ? `<p class="vs${sp > R.rival.speed && R.rival.speed > 0 ? " win" : ""}" id="liveVs" aria-live="polite">${liveVsText(sp)}</p>` : R.rival ? `<p class="vs ${sp > R.rival.speed ? "win" : ""}">${sp > R.rival.speed ? `${R.rival.me ? "你超越了自己的紀錄" : `你贏了 ${esc(R.rival.name)}`}！（${Math.round(sp)} 比 ${Math.round(R.rival.speed)}）`
      : `還差 ${Math.max(1, Math.ceil(R.rival.speed - sp))} ${unitOf(S.cat)} 就追上${R.rival.me ? "自己的紀錄" : ` ${esc(R.rival.name)}`}，再試一次！`}</p>` : ""}
   <div class="big"><div><small>速度（${unitOf(S.cat)}）</small><strong>${Math.round(sp)}</strong></div>
    <div class="s"><small>正確率</small><strong>${Math.round(A.acc * 100)}%</strong></div>
    <div class="s"><small>時間</small><strong>${(ms / 1000).toFixed(1)} 秒</strong></div>
    <div class="s"><small>打對的字</small><strong>${A.correct}</strong></div>
    ${S.cat !== "zh" ? `<div class="s"><small>字元／分</small><strong>${Math.round(cpm)}</strong></div>` : ""}</div>
   ${TR.html}
   ${DY ? `<p class="dres" id="dres">${dailyResText(null)}</p>` : ""}
   ${canBoard ? (NF1.banned ? bannedNote() : `<form class="submit" id="sub"><label for="nick"><b>${DY ? "上今日挑戰排行榜" : "上排行榜"}</b></label>${NF1.html}<button class="main" type="submit">送出成績</button><p id="subMsg">${DY ? `今日挑戰（也會列入「${setNow}」排行榜）` : setNow}，每人只留最好的一次。</p>${NF1.note}${loginHint()}</form>`)
      : !R.drill && online ? `<div class="submit"><p>正確率 90% 以上、打對 ${needB} 個字以上才能上排行榜${needB > 20 ? `（${MODE_NAME[S.mode]}模式依時間放大）` : ""}。</p></div>` : ""}
   ${shareCard(!R.drill && online ? (A.acc >= 0.8 && A.correct >= needS ? (NF2.banned ? { can: false, reason: "你的帳號已被停權，不能分享。有問題請找老師。" } : { can: true, field: NF2, hint: loginHint() }) : { can: false, reason: `正確率 80% 以上、打對 ${needS} 個字以上，就能產生挑戰連結分享給朋友。` }) : { can: false, reason: R.drill ? "弱點練習不能分享，打一般題目再來炫耀吧。" : "要連上伺服器才能分享。" })}
   ${!R.drill && online && canMakeVideo() && A.acc >= 0.8 && A.correct >= needS ? `<div class="vid" id="vid"><button type="button" class="main" id="bVid">🎬 做成縮時影片</button><span class="hint">把剛剛打字的過程做成幾秒的直式影片，可以分享到 IG 限時動態。</span></div>` : ""}
   ${L ? L.html : ""}
   <div class="cols"><div><h3>建議</h3><ul class="tips">${T.map(([b, t]) => `<li><b>${b}</b>${t}</li>`).join("") || "<li><b>很穩</b>這次沒有明顯的問題。</li>"}</ul></div>
   <div><h3>錯誤分類</h3><div class="chips">${chip("全形半形", c.width.length)}${isCode() ? chip("縮排", c.indent.length) + chip("大小寫", c.kase.length) : ""}${S.cat === "cpp" ? chip("分號", c.semi.length) : ""}${isCode() ? chip("Enter", c.enter.length) : ""}${chip("其他", c.other.length)}</div>
   ${S.cat !== "zh" && A.E.length ? "<h3>哪些鍵打錯</h3>" + kbHTML(A) : ""}
   <h3>速度變化</h3><div class="curve">${A.seg.map((v) => `<i style="height:${(v / mx) * 100}%" title="${Math.round(v)}"></i>`).join("")}</div><div class="cl"><span>開始</span><span>結束</span></div>
   ${A.pauses.length ? `<h3 style="margin-top:16px">停最久的地方</h3><ol class="pz">${A.pauses.map((k) => `<li><code>${esc(show(k.exp))}</code> 前停了 ${(k.gap / 1000).toFixed(1)} 秒</li>`).join("")}</ol>` : ""}</div></div>
   <div class="btns">${again ? '<button class="main" id="bAgain" type="button">同一題再一次</button><button id="bNew" type="button">換一題</button>' : '<button class="main" id="bNew" type="button">換一題</button><button id="bAgain" type="button">同一題再一次</button>'}${A.E.length ? '<button id="bDrill" type="button">針對弱點練習</button>' : ""}</div></div>`;
  $("#res").hidden = false;
  const won = R.rival && sp > R.rival.speed;
  if (R.rival?.live) { R.rival.mine = sp; livePoll(); }
  if (R.rival?.share && !R.rival.reported) { R.rival.reported = true; post(`/api/share/${R.rival.share}/${won ? "win" : "lose"}`, {}); }
  if ($("#bVid")) {
    const vd = { c: S.cat, l: S.len, m: S.mode, d: RD, rule: S.rule, specs: R.specs.slice(), events: R.ty.events.slice() };
    $("#bVid").onclick = () => videoPanel($("#vid"), {
      scene: "race", lang: vd.c, texts: vd.specs.map(textOf), rule: vd.rule, events: vd.events, limitMs: limitOf(vd.m),
      outfit: OUTFIT, nick: ME.user?.nick || store.get("mt-nick", ""), unit: unitOf(vd.c), title: setName(vd.c, vd.l, vd.m, vd.d), sub: setName(vd.c, vd.l, vd.m, vd.d),
    }, { link: { kind: "practice", ...vd }, toast, file: "meow-type", shareText: "我在喵打打了 " + Math.round(sp) + " " + unitOf(vd.c) + "！你打得贏嗎？ https://meow-type.otlab.org/" });
  }
  bindShare($("#res"), {
    toast,
    create: (name) => { store.set("mt-nick", name); if (ME.user && !ME.user.nick) { ME.user.nick = name; syncNickFields(); } return post("/api/share", { cid: ensureCid(), name, c: S.cat, l: S.len, m: S.mode, d: RD, rule: S.rule, input: IN, specs: R.specs.slice(), events: R.ty.events.slice(), ms: Math.round(ms), speed: sp }); },
    imageData: { outfit: OUTFIT, c: S.cat, l: S.len, m: S.mode, d: RD, rule: S.rule, speed: sp, acc: A.acc, ms, correct: A.correct, ts: Date.now(), beat: won && !R.rival.me ? R.rival.name : null },
  });
  if (DY) dailyPlayed(DY, { specs: R.specs.slice(), events: R.ty.events.slice(), speed: sp, input: IN });
  if (TR.up) promote(S.cat, TR.up);
  // 登入的人：打完自動送去伺服器驗算段位（不上排行榜），確認後才升段
  if (TR.pending) post("/api/tier", { c: S.cat, l: S.len, m: S.mode, d: RD, rule: S.rule, input: IN, specs: R.specs.slice(), events: R.ty.events.slice(), ms: Math.round(ms), speed: sp }).then(async (r) => {
    if (!r || r.error || !r.tier) return;
    await loadTiers();
    if (r.tier.after > r.tier.before) promote(S.cat, r.tier.after); else refreshTierBox(S.cat);
  });
  if (L) {
    const it0 = R.specs[0];
    learnLog = { c: S.cat, l: S.len, item: it0 ? it0.i.join(",") : "", quiz: /id="quiz"/.test(L.html) ? 1 : 0, answered: 0, correct: 0, skipped: 0, opened: 0,
      onAnswer(right) {
        if (!right) return;
        const n = store.get("mt-quiz-right", 0) + 1; store.set("mt-quiz-right", n);
        me.classList.remove("hop"); void me.offsetWidth; me.classList.add("hop");
        toast(`答對了！你已經答對 ${n} 題`);
      } };
    L.bind($("#res"), learnLog);
  }
  const same = R.text0, drill = R.drill, specs = R.specs.slice(), events = R.ty.events.slice(), rule = S.rule;
  const spec0 = R.spec0;
  $("#bAgain").onclick = () => { newRun(same, drill, spec0); TB.engage(); };
  $("#bNew").onclick = () => { newRun(); TB.engage(); };
  if ($("#bDrill")) $("#bDrill").onclick = () => { newRun(drillText(A, S.cat), true); TB.engage(); };
  const f = $("#sub");
  if (f) f.onsubmit = async (e) => {
    e.preventDefault();
    const name = $("#nick").value.trim(), msg = $("#subMsg");
    if (!name) { msg.textContent = "先填一個暱稱"; $("#nick").focus(); return; }
    store.set("mt-nick", name);
    f.querySelector("button").disabled = true; msg.textContent = "送出中…";
    const r = await post("/api/score", { cid: ensureCid(), name, c: S.cat, l: S.len, m: S.mode, d: RD, rule, input: IN, specs, events, ms: Math.round(ms), speed: sp, ...(DY ? { daily: DY.day } : {}) });
    if (!r || r.error) { msg.textContent = r?.error || "送不出去，等一下再試"; f.querySelector("button").disabled = false; return; }
    if (ME.user && !ME.user.nick) { ME.user.nick = name; syncNickFields(); }
    msg.className = "msg";
    msg.textContent = r.flagged ? (IN === "touch" && S.cat !== "zh" && sp > TOUCH_MAX_WPM ? `收到了，但觸控打到 ${Math.round(sp)} WPM 超過觸控排行榜的上限（${TOUCH_MAX_WPM}），先不放上排行榜。` : "收到了，但這次的打字節奏不太像人打的，先不放上排行榜。")
      : DY ? (r.dailyRank ? `上榜了！今日挑戰第 ${r.dailyRank} 名。` : "收到了，但沒有比你今天之前的成績好，排行榜留最好的那次。")
      : r.rank ? `上榜了！今天第 ${r.rank} 名。` : "收到了，但沒有比你之前的成績好，排行榜留最好的那次。";
    if (r.tier && ME.user) { await loadTiers(); refreshTierBox(S.cat); } // 段位打完已自動確認過，這裡只更新顯示
    loadBoard(); if (DY) loadDaily();
  };
  quickRow($("#res"));
  $("#res").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
}
// 隨機編號：排行榜用它做「每人只留最好的一次」；只有同意之後才會跟著練習數據送出
function ensureCid() { if (!CID) { CID = rid(); store.set("mt-cid", CID); } return CID; }

/** 帳號已有暱稱：結算畫面兩個暱稱欄都換成帳號暱稱並鎖住 */
function syncNickFields() {
  if (!ME.user?.nick) return;
  for (const id of ["#nick", "#snick"]) { const el = $(id); if (el) { el.value = ME.user.nick; el.readOnly = true; } }
  document.querySelectorAll(".nickrule").forEach((p) => { p.innerHTML = '這是你的帳號暱稱，要改請到<a href="/me">我的紀錄</a>。暱稱不可以有不雅字眼，發現會被管理員停權。'; });
}

/* ---------- 打字段位（門檻在 shared/rank.js；登入的人以伺服器為準，沒登入的用這個瀏覽器的最佳紀錄） ---------- */
let TS = null; // 登入的人：伺服器上的段位 { cpp: { best, tier }, … }
async function loadTiers() {
  TS = null;
  if (!ME.user || !online) return;
  try { const r = await fetch("/api/me/tiers", { cache: "no-store" }); TS = r.ok ? await r.json() : null; } catch {}
}
const localBest = () => store.get("mt-tier-best", {});
/** 目前的最好速度（算段位用） */
const curBest = (c) => (ME.user && TS ? TS[c]?.best ?? null : localBest()[c] ?? null);
function tierBadge(c, t) {
  if (t == null || t < 0) return "";
  const x = TIERS[t];
  return ` <span class="tier t${t}" title="${CAT_NAME[c]}段位：${x.name}">${x.icon}<i>${x.name}</i></span>`;
}
function tierLine(c, best, extra = "") {
  const info = tierInfo(c, best);
  if (!info) return `<span class="tier tnone">未定段</span><span>${CAT_NAME[c]}還沒有段位：正確率 90% 以上、打對 20 個字以上的成績就會定段。</span>${extra}`;
  return `${tierBadge(c, info.i)}<span>${CAT_NAME[c]}段位・最好 ${Math.round(best)} ${unitOf(c)}${info.next ? `・再快 ${info.next.need} ${unitOf(c)} 升到 ${info.next.icon} ${info.next.name}` : "・已經是最高段位了！"}</span>${extra}`;
}
/** 結算畫面的段位：這一局能不能算段位、有沒有升段（沒登入：直接升；登入：打完自動送伺服器驗算，確認後才升） */
function tierResult(A) {
  if (R.drill) return { html: "" };
  // 跟伺服器一樣用判定引擎重播一次，被標成可疑的成績不算段位
  let r = null;
  try { r = replay({ texts: R.specs.map(textOf), rule: S.rule, cat: S.cat, events: R.ty.events, limitMs: timed() ? LIMIT() : null, input: inputOf(R) }); } catch {}
  const flags = r?.ok ? r.flags : ["replay"], speed = r?.ok ? r.sum.speed : 0;
  const elig = rankEligible({ mode: S.mode, drill: R.drill, acc: A.acc, correct: A.correct, flags });
  const prev = curBest(S.cat), before = tierOf(S.cat, prev);
  let up = 0, pending = 0;
  if (elig) {
    const lb = localBest();
    if (!(lb[S.cat] >= speed)) {
      lb[S.cat] = Math.round(speed * 10) / 10; store.set("mt-tier-best", lb);
      const li = store.get("mt-tier-input", {}); li[S.cat] = inputOf(R); store.set("mt-tier-input", li); // 「我的紀錄」註明是觸控成績
    }
    const after = tierOf(S.cat, Math.max(prev ?? 0, speed));
    if (after > before) { if (ME.user && TS) pending = after; else up = after; }
  }
  const note = pending ? `<small>這次的速度可以升到 ${TIERS[pending].icon} ${TIERS[pending].name}，正在確認成績…</small>`
    : !elig && A.acc >= 0.9 && A.correct >= 20 && flags.length ? '<small>這次的打字節奏不太像人打的，不算段位。</small>' : "";
  return { up, pending, flagged: flags.length > 0, html: `<div class="tierbox" id="tierbox">${tierLine(S.cat, curBest(S.cat), note)}</div>` };
}
function refreshTierBox(c) { const b = $("#tierbox"); if (b) b.innerHTML = tierLine(c, curBest(c)); }
/** 升段：結算畫面的段位列閃一下，跑道上的貓跳一下 */
function promote(c, t) {
  const b = $("#tierbox");
  if (!b) return;
  refreshTierBox(c);
  b.insertAdjacentHTML("afterbegin", `<b class="tierup">升段！</b>`);
  b.classList.remove("up"); void b.offsetWidth; b.classList.add("up");
  me.classList.remove("hop"); void me.offsetWidth; me.classList.add("hop");
  toast(`升段了！${CAT_NAME[c]} ${TIERS[t].icon} ${TIERS[t].name}`);
}

/* ---------- 📅 今日挑戰：全站同一天同一題（題目由日期決定，伺服器會檢查） ---------- */
let daily = null; // 正在打的今日挑戰 { day, dow, spec, c, l }
let DS = null; // /api/daily 的內容
const dayText = (day, dow) => `${+day.slice(5, 7)}/${+day.slice(8)}（週${WEEKDAY[dow]}）`;
/** 沒登入的人：參加過的日期存在瀏覽器（算連續天數） */
const localDays = () => store.get("mt-daily-days", []);
function markLocalDay(day) { const d = new Set(localDays()); d.add(day); store.set("mt-daily-days", [...d].sort().slice(-400)); }
const myStreak = () => (ME.user ? DS?.me?.streak ?? 0 : streakOf(localDays(), DS?.day || twDate()));
async function loadDaily() {
  if (!online) return;
  try {
    const r = await fetch("/api/daily?" + new URLSearchParams({ me: CID || "", i: dayInput() }), { cache: "no-store" });
    DS = r.ok ? await r.json() : null;
    if (DS) DS.at = Date.now();
  } catch { DS = null; }
  renderDaily();
}
let dOpen = false;
let dinp = null; // 今日挑戰排行看哪一種輸入方式（null＝跟著自己這次的輸入方式）
const dayInput = () => dinp || myInput();
function renderDaily() {
  const el = $("#daily");
  if (!DS || DS.error || !DS.spec) { el.hidden = true; return; }
  const st = myStreak(), played = DS.me.played || (!ME.user && localDays().includes(DS.day));
  const left = Math.max(0, DS.next - (Date.now() - DS.at)), h = Math.floor(left / 3600000), m = Math.floor((left % 3600000) / 60000);
  const top = DS.rows[0];
  el.hidden = false;
  el.innerHTML = `<div class="dh"><h2>📅 今日挑戰</h2><span class="dsub">${dayText(DS.day, DS.dow)}・${setName(DS.c, DS.l, "full")}</span><span class="dlv dlv-${DS.d === "hard" ? "hard" : "easy"}" title="今天的難度">${DIFF_NAME[DS.d] || DIFF_NAME.easy}</span><span class="dleft">${h ? `${h} 小時 ` : ""}${m} 分後換題</span></div>
   <p class="dnote">全站今天都打同一題，每人留最好的一次，沒登入也能上榜。${DS.people ? `今天已經有 ${DS.people} 人參加。` : "今天還沒有人參加，搶頭香！"}</p>
   <div class="dstats">
    <div><small>我今天的名次${DS.i === "touch" ? "（📱 觸控）" : ""}</small><strong>${DS.me.rank ? `第 ${DS.me.rank} 名` : played ? "還沒上榜" : "還沒參加"}</strong><span>${DS.me.rank ? `共 ${DS.ranked} 人上榜` : played ? "送出成績就會上榜" : "打完就算參加"}</span></div>
    <div><small>連續參加</small><strong>${st ? `🔥 ${st} 天` : "0 天"}</strong><span>${played ? "今天參加了" : st ? "今天打完就接上" : "今天打完開始算"}</span></div>
    <div><small>今天最快${DS.i === "touch" ? "（📱 觸控）" : ""}</small><strong>${top ? `${Math.round(top.speed)} ${unitOf(DS.c)}` : "—"}</strong><span>${top ? esc(top.name) : "等你來"}</span></div>
   </div>
   <div class="dbtns"><button class="main" type="button" id="dGo">${played ? "再挑戰一次" : "開始今日挑戰"}</button><button type="button" id="dTop" aria-expanded="${dOpen}" aria-controls="dList">${dOpen ? "收起排行" : "今天的排行"}</button></div>
   <div id="dList"${dOpen ? "" : " hidden"}><div class="seg dinp" role="group" aria-label="輸入方式">${["kb", "touch"].map((v) => `<button type="button" data-v="${v}" aria-pressed="${DS.i === v}">${INPUT_NAME[v]}</button>`).join("")}</div>${DS.rows.length ? boardTable(DS.rows, DS.c, DS.l, "full", DS.d, true) : '<p class="empty">還沒有人上榜，第一名就是你的。</p>'}</div>`;
  $("#dGo").onclick = startDaily;
  $("#dTop").onclick = () => { dOpen = !dOpen; renderDaily(); $("#dTop").focus(); };
  el.querySelectorAll(".dinp button").forEach((b) => b.onclick = async () => { dinp = b.dataset.v; await loadDaily(); el.querySelector(`.dinp button[data-v="${dinp}"]`)?.focus(); });
}
async function startDaily() {
  if (!DS?.spec) return;
  const d = { day: DS.day, dow: DS.dow, spec: DS.spec, c: DS.c, l: DS.l, d: isDiff(DS.d) ? DS.d : "easy" };
  Object.assign(S, { cat: d.c, len: d.l, mode: "full", unit: "", diff: d.d });
  store.set("mt-settings", S); syncSeg(); syncUnit();
  rival = null; daily = null;
  if (!(await start(sourcesForSpecs([d.spec])))) return;
  if (!textOf(d.spec)) { toast("今天的挑戰題讀不到，重新整理看看"); return; }
  daily = d;
  newRun(null, false, { ...d.spec });
  loadBoard();
  if (TB.touch()) TB.engage();
  else $("#dbar").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
}
function dailyBar() {
  const bar = $("#dbar");
  if (!R?.daily) { bar.hidden = true; return; }
  bar.hidden = false;
  bar.querySelector("span").textContent = `📅 今日挑戰 ${dayText(R.daily.day, R.daily.dow)}：${setName(R.daily.c, R.daily.l, "full", R.daily.d)}，全站同一題`;
}
$("#dOff").addEventListener("click", () => { daily = null; newRun(); });
const dailyResText = (st) => (st == null ? "記錄參加中…" : `🔥 連續參加 ${st} 天${st >= 3 ? "，太強了！" : "！"}明天再來接下去。`);
/** 打完今日挑戰：記一次參加（登入的人記在伺服器；沒登入的記在瀏覽器，同意匿名記錄的話也送一筆給參加人數統計） */
async function dailyPlayed(d, x) {
  markLocalDay(d.day);
  const el = () => $("#dres");
  if (!ME.user && el()) el().textContent = dailyResText(streakOf(localDays(), d.day));
  let r = null;
  if (online && (consent === true || ME.user)) {
    r = await post("/api/daily/play", { cid: consent === true ? ensureCid() : CID, day: d.day, c: d.c, l: d.l, m: "full", d: d.d, rule: S.rule, input: x.input, specs: x.specs, events: x.events, speed: x.speed });
  }
  if (el()) {
    if (r?.error) el().textContent = r.error;
    else if (ME.user) el().textContent = dailyResText(r?.streak ?? streakOf(localDays(), d.day));
  }
  loadDaily();
}
setInterval(() => {
  if (!DS) return;
  if (twDate() !== DS.day) loadDaily(); // 過了午夜：換新的題目
  else if (!$("#daily").contains(document.activeElement)) renderDaily(); // 更新「幾分後換題」
}, 60000);

/* ---------- 排行榜 ---------- */
let per = store.get("mt-board-per", "day");
let perPicked = false; // 自己按過「今天／本週／全部」就照他選的；沒按過、今天又還沒有人上榜，就往後找有成績的
const PER_NAME = { day: "今天", week: "本週", all: "全部" };
async function boardFetch(url, q) {
  const list = perPicked ? [per] : ["day", "week", "all"].slice(["day", "week", "all"].indexOf(per));
  let rows = [], p = per;
  for (p of list) { rows = await (await fetch(url + "?" + new URLSearchParams({ ...q, p }))).json(); if (!Array.isArray(rows)) throw 0; if (rows.length) break; }
  return { rows, note: rows.length && p !== per ? `<p class="hint bnote">${PER_NAME[per]}還沒有人上榜，先看${PER_NAME[p]}的成績。${per === "day" ? "現在打一場，你就是今天的第一名。" : ""}</p>` : "" };
}
let scope = store.get("mt-board-scope", "mine"); // mine＝目前的設定；all＝所有排行
let binp = null; // 排行榜看哪一種輸入方式：kb 實體鍵盤／touch 觸控（null＝跟著自己這次的輸入方式）
const boardInput = () => binp || myInput();
/** 「英文・單詞・1 分鐘・進階」（d＝難度；弱點練習沒有難度） */
const setName = (c, l, m, d) => `${CAT_NAME[c]}・${LEN_NAME[l]}・${MODE_NAME[m] || MODE_NAME.full}${DIFF_NAME[d] ? "・" + DIFF_NAME[d] : ""}`;
let boardRows = []; // 給「挑戰他」按鈕用
/** noChal：不要「挑戰他」按鈕（今日挑戰的排行：大家本來就打同一題） */
function boardTable(rows, c, l, m, d, noChal = false) {
  return `<table class="lb"><thead><tr><th>名次</th><th>暱稱</th><th class="n">速度（${unitOf(c)}）</th><th class="n">正確率</th>${noChal ? "" : '<th><span class="sr">挑戰</span></th>'}</tr></thead><tbody>${rows.map((r, i) => {
    if (noChal) return `<tr class="${r.me ? "me" : ""}"><td class="rk">${i + 1}</td><td>${esc(r.name)}${tierBadge(c, r.tier)}${r.login ? ' <span class="okb" title="已用 Google 登入">✓</span>' : ""}${r.me ? "（你）" : ""}</td><td class="n">${Math.round(r.speed)}</td><td class="n">${Math.round(r.acc * 100)}%</td></tr>`;
    const k = boardRows.push({ ...r, c, l, m, d }) - 1;
    return `<tr class="${r.me ? "me" : ""}"><td class="rk">${i + 1}</td><td>${esc(r.name)}${tierBadge(c, r.tier)}${r.login ? ' <span class="okb" title="已用 Google 登入">✓</span>' : ""}${r.me ? "（你）" : ""}</td><td class="n">${Math.round(r.speed)}</td><td class="n">${Math.round(r.acc * 100)}%</td>`
      + `<td class="ch"><button type="button" class="chal" data-k="${k}">${r.me ? "挑戰自己" : "挑戰他"}</button></td></tr>`;
  }).join("")}</tbody></table>`;
}
async function loadBoard() {
  document.querySelectorAll("#bper button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === per));
  document.querySelectorAll("#bscope button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === scope));
  const bd = DF, bi = boardInput(); // 目前設定的難度、輸入方式
  document.querySelectorAll("#binp button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === bi));
  $("#btitle").textContent = bi === "touch" ? "排行榜・📱 觸控" : "排行榜";
  $("#bset").textContent = (scope === "all" ? "每種設定（題庫・長度・模式・難度）的前 5 名" : `${setName(S.cat, S.len, S.mode, bd)}（${unitOf(S.cat)}）`) + (bi === "touch" ? "・手機平板的觸控成績" : "");
  if (!online) { $("#blist").innerHTML = '<p class="empty">要連上伺服器才看得到排行榜。</p>'; return; }
  boardRows = [];
  try {
    if (scope === "all") {
      const { rows: groups, note } = await boardFetch("/api/boards", { me: CID || "", i: bi });
      $("#blist").innerHTML = groups.length ? note + groups.map((g) => `<h3 class="bg">${setName(g.c, g.l, g.m, g.d)}${g.i === "touch" ? "・📱 觸控" : ""}</h3>${boardTable(g.rows, g.c, g.l, g.m, g.d)}`).join("")
        : '<p class="empty">這段時間還沒有人上榜。</p>';
    } else {
      const { rows, note } = await boardFetch("/api/board", { c: S.cat, l: S.len, m: S.mode, d: bd, i: bi, me: CID || "" });
      $("#blist").innerHTML = rows.length ? note + boardTable(rows, S.cat, S.len, S.mode, bd) : '<p class="empty">還沒有人上榜，第一名就是你的。</p>';
    }
  } catch { $("#blist").innerHTML = '<p class="empty">排行榜暫時讀不到。</p>'; }
}
$("#bper").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; per = b.dataset.v; perPicked = true; store.set("mt-board-per", per); loadBoard(); });
$("#binp").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; binp = b.dataset.v; loadBoard(); });
$("#bscope").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; scope = b.dataset.v; store.set("mt-board-scope", scope); loadBoard(); });
$("#blist").addEventListener("click", (e) => {
  const b = e.target.closest(".chal"); if (!b) return;
  const r = boardRows[+b.dataset.k]; if (!r) return;
  challenge(r);
});

/* ---------- 挑戰：用跟對方一樣的設定打，跑道上的灰貓換成對方的速度 ---------- */
let rival = null; // { name, speed, c, l, m, d, rule }
async function challenge(r) {
  Object.assign(S, { cat: r.c, len: r.l, mode: r.m, unit: "", diff: isDiff(r.d) ? r.d : "easy" });
  store.set("mt-settings", S); syncSeg(); syncUnit();
  // 有存題目就打對方那一題（1 分鐘模式照對方的題目順序）；舊成績沒存題目（或那篇新聞下架了）就隨機出
  const all = Array.isArray(r.specs) ? r.specs : [];
  rival = null;
  if (!(await start(sourcesForSpecs(all)))) return;
  // 分難度以前的舊成績，題目可能混了簡單和進階（伺服器不收混合的成績）：那就隨機出這個難度的題目
  const specs = all.length && all.every((x) => x && x.c === r.c && x.l === r.l && textOf(x)) && levelOfSpecs(all) === DF ? all : null;
  rival = { name: r.name, speed: r.speed, me: r.me, c: r.c, l: r.l, m: r.m, d: DF, specs };
  if (specs) newRun(null, false, { ...specs[0] }); else newRun();
  loadBoard();
  if (TB.touch()) TB.engage(); // 觸控：叫出螢幕鍵盤，自己捲到看得到打字的地方
  else scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
function rivalBar() {
  const bar = $("#rival");
  if (!rival) { bar.hidden = true; return; }
  bar.hidden = false;
  if (rival.live) { bar.querySelector("span").textContent = `👥 跟另一位同學打同一題：他${rival.done ? "打完是" : rival.gone ? "離開前是" : "目前"} ${Math.round(rival.speed)} ${unitOf(rival.c)}・${setName(rival.c, rival.l, rival.m, rival.d)}（灰貓）`; return; }
  bar.querySelector("span").textContent = `${rival.me ? "挑戰自己的紀錄" : `挑戰 ${rival.name}`}：${Math.round(rival.speed)} ${unitOf(rival.c)}・${setName(rival.c, rival.l, rival.m, rival.d)}`;
}
$("#rivalOff").addEventListener("click", () => { rival = null; newRun(); });

/* ---------- 大家正在打什麼（client/online.js）：回報自己在打什麼、點一組加入 ---------- */
// 正在打（開始打了、還沒打完、60 秒內有按鍵）才回報；選單、結算畫面都算閒置。弱點練習沒有難度，不回報。
const doingOf = (run) => {
  if (!run || !run.start || run.drill) return null;
  if (run.daily) return { kind: "daily" };
  return { kind: "practice", c: S.cat, l: S.len, m: S.mode, d: run.diff, i: inputOf(run), spec: run.spec0, run: run.rid, n: run.ty.totalCorrect(), ms: Math.round((run.ended ? run.ms : now() - run.start) || 0) };
};
setDoing(() => (R && R.start && !R.ended && now() - R.lastKey < 60000 ? doingOf(R) : null));
/** 加入一組一般練習：有人正在打某一題就打同一題（灰貓＝他的即時速度），沒有就用同樣的設定隨機出題 */
async function joinGroup(g) {
  const sm = g.same;
  Object.assign(S, { cat: g.c, len: g.l, mode: sm ? sm.m : g.m || "full", unit: "", diff: g.d });
  store.set("mt-settings", S); syncSeg(); syncUnit();
  rival = null; daily = null;
  if (!(await start(sm ? sourcesForSpecs([sm.spec]) : undefined))) return;
  if (sm && textOf(sm.spec) && levelOfSpecs([sm.spec]) === DF) {
    rival = { name: "另一位同學", speed: sm.speed || 0, c: g.c, l: g.l, m: sm.m, d: DF, specs: [sm.spec], live: sm.token, done: false, gone: false };
    newRun(null, false, { ...sm.spec });
    toast("跟另一位同學打同一題！灰貓是他的速度");
    livePoll();
  } else toast(`現在沒有人正在打同一題，先用「${setName(S.cat, S.len, S.mode, DF)}」出一題`);
  loadBoard();
  if (TB.touch()) TB.engage();
  else scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
/** 結算畫面：跟另一位同學比（他還在打就用目前的速度，打完再更新） */
function liveVsText(mine) {
  const rv = R?.rival || rival; if (!rv) return "";
  const u = unitOf(rv.c), a = Math.round(mine), b = Math.round(rv.speed);
  if (!(rv.speed > 0)) return `另一位同學還沒開始打，他打完會在這裡更新。（你 ${a} ${u}）`;
  const st = rv.done ? "" : rv.gone ? "（他沒打完就離開了，用他離開前的速度比）" : "（他還在打，這是他目前的速度，打完會更新）";
  return (a > b ? `你比另一位同學快！` : a === b ? "你跟另一位同學一樣快！" : `另一位同學比你快 ${b - a} ${u}。`) + `（你 ${a}，他 ${b} ${u}）${st}`;
}
/** 每 5 秒問一次那一局的速度：更新灰貓、上面的提示列、結算的比較；他打完或離開、或 3 分鐘後停 */
let liveT = 0;
function livePoll() {
  clearTimeout(liveT);
  const rv = rival; if (!rv?.live || rv.done || rv.gone) return;
  rv.until ||= Date.now() + 10 * 60000;
  liveT = setTimeout(async () => {
    if (rival !== rv || Date.now() > rv.until) return;
    if (R?.ended && !rv.mine) return; // 結算了但不是這一局（換題等）
    try {
      const r = await fetch("/api/online/run?t=" + encodeURIComponent(rv.live), { cache: "no-store" });
      if (r.ok) {
        const x = await r.json();
        if (x.speed > 0) rv.speed = x.speed;
        rv.done = !!x.done; rv.gone = !!x.gone;
      } else rv.gone = true;
    } catch {}
    if (R?.rival === rv && R.ghost && !R.ended) R.ghost.cpm = rv.c === "zh" ? rv.speed : rv.speed * 5;
    if (R?.rival === rv) { gh.style.display = rv.speed > 0 ? "" : "none"; if (!R.ghost && rv.speed > 0) R.ghost = { cpm: rv.c === "zh" ? rv.speed : rv.speed * 5 }; }
    rivalBar();
    const el = $("#liveVs");
    if (el && rv.mine != null) { el.textContent = liveVsText(rv.mine); el.classList.toggle("win", rv.speed > 0 && rv.mine > rv.speed); }
    livePoll();
  }, 5000);
}
// 面板上點一組：一般練習在這一頁直接開；今日挑戰直接開始；其他的換頁
onPick((g) => {
  if (g.kind === "practice") { joinGroup(g); return true; }
  if (g.kind === "daily" && DS?.spec) { startDaily(); return true; }
  return false;
});
/** 從別的頁面點進來：/?join=分組、/?daily=1 */
async function joinFromUrl() {
  const q = new URLSearchParams(location.search);
  if (!q.has("join") && !q.has("daily")) return;
  history.replaceState(null, "", "/");
  if (q.has("daily")) { await loadDaily(); return startDaily(); }
  const key = q.get("join"), m = /^p:(cpp|py|en|zh):(word|sent|para):(easy|hard)$/.exec(key || "");
  if (!m) return;
  const g = await groupOf(key);
  joinGroup(g || { kind: "practice", c: m[1], l: m[2], d: m[3], m: S.mode });
}

/* ---------- 輸入事件 ---------- */
let tt;
function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("show"), 1800); }
function pasted() { if (R && !R.ended) R.pastes++; toast("這裡不能貼上，要自己打喔"); }
/* ---------- 設定 ---------- */
function syncSeg() {
  document.querySelectorAll('.opts .seg:not([data-k="diff"])').forEach((g) => g.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", S[g.dataset.k] === b.dataset.v)));
  syncDiff();
}
document.querySelectorAll(".opts .seg").forEach((g) => g.addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b || S[g.dataset.k] === b.dataset.v) return;
  S[g.dataset.k] = b.dataset.v; store.set("mt-settings", S); syncSeg(); syncUnit();
  rival = null;
  start(); loadBoard();
}));
addEventListener("resize", () => { if (R) { paint(); updLive(); } });
addEventListener("pagehide", () => { abandon(); flushLearn(); });

/* 單元（程式題才有；每個單元屬於一個難度，選了單元難度就跟著單元） */
const unitSel = $("#unit");
function syncUnit() {
  const show = isCode();
  unitSel.closest(".grp").hidden = !show;
  if (!show) return;
  const units = CODE_UNITS[S.cat];
  if (S.unit && !units.includes(S.unit)) S.unit = "";
  unitSel.innerHTML = `<option value="">全部單元</option>` + units.map((u) => `<option value="${u}"${u === S.unit ? " selected" : ""}>${u}（${DIFF_NAME[unitDiff(u)]}）</option>`).join("");
}
unitSel.addEventListener("change", () => {
  S.unit = unitSel.value;
  if (S.unit) S.diff = unitDiff(S.unit); // 選了單元：難度跟著單元（之後改回全部單元也停在這個難度）
  store.set("mt-settings", S); syncSeg(); rival = null; start(); loadBoard();
});

/* ---------- 同意說明 ---------- */
function showConsent() { $("#consent").hidden = false; $("#cYes").focus(); }
$("#cYes").onclick = () => {
  const first = consent !== true;
  consent = true; store.set(CONSENT_KEY, true); ensureCid();
  $("#consent").hidden = true; ta.focus();
  if (first) visit();
  openChallenge(); if (!shareId) askLogin();
};
$("#cNo").onclick = () => { consent = false; store.set(CONSENT_KEY, false); $("#consent").hidden = true; ta.focus(); openChallenge(); if (!shareId) askLogin(); };

/* ---------- 打開別人分享的挑戰連結（/c/xxxxxxxx） ---------- */
const shareId = /^\/c\/([0-9A-Za-z]{8})$/.exec(location.pathname)?.[1] || "";
let chalOpened = false;
async function openChallenge() {
  if (!shareId || chalOpened) return;
  chalOpened = true;
  let sh = null;
  try { const r = await fetch("/api/share/" + shareId); sh = r.ok ? await r.json() : null; } catch {}
  const box = $("#chal");
  if (!sh) {
    $("#chalBody").innerHTML = '<p>找不到這個挑戰，可能連結打錯了。直接開始練習吧！</p>';
    $("#chalGo").hidden = true; box.hidden = false; $("#chalNo").focus(); return;
  }
  $("#chalTitle").textContent = `${sh.name} 向你挑戰！`;
  $("#chalBody").innerHTML = `<p>${esc(sh.name)} 在「${setText(sh)}${sh.i === "touch" ? "・📱 觸控" : ""}」打出 <b>${Math.round(sh.speed)} ${unitOf(sh.c)}</b>，正確率 ${Math.round(sh.acc * 100)}%。接受挑戰就會打同一題，跑道上的灰貓用 ${esc(sh.name)} 的速度跑。</p><img id="chalImg" alt="${esc(sh.name)} 的成績圖片">`;
  box.hidden = false; $("#chalGo").focus();
  drawResultImage({ ...sh, url: null }).then((b) => { const img = $("#chalImg"); if (img) img.src = URL.createObjectURL(b); });
  $("#chalGo").onclick = async () => {
    box.hidden = true;
    post(`/api/share/${sh.id}/accept`, {});
    Object.assign(S, { cat: sh.c, len: sh.l, mode: sh.m, unit: "", diff: isDiff(sh.d) ? sh.d : "easy" });
    store.set("mt-settings", S); syncSeg(); syncUnit();
    rival = null;
    if (!(await start(sourcesForSpecs(sh.specs)))) return;
    // 題目找不到（那篇新聞被管理頁下架了），或是分難度以前的挑戰、題目混了簡單和進階：換一題同難度的，照樣跟他比速度
    const found = sh.specs.every(textOf), specs = found && levelOfSpecs(sh.specs) === DF ? sh.specs : null;
    if (!specs) toast(found ? `這個挑戰的題目混了簡單和進階，換一題${DIFF_NAME[DF]}的跟他比速度` : "這個挑戰的題目已經下架，換一題跟他比速度");
    rival = { name: sh.name, speed: sh.speed, c: sh.c, l: sh.l, m: sh.m, d: DF, share: sh.id, specs };
    if (specs) newRun(null, false, { ...specs[0] }); else newRun();
    TB.engage();
    loadBoard();
  };
}
$("#chalNo").onclick = () => { $("#chal").hidden = true; ta.focus(); };
$("#showConsent").onclick = showConsent;
function visit() { if (consent === true) post("/api/visit", { cid: CID, sid: SID, device, sw: screen.width, sh: screen.height }); }

/* ---------- 新版本提示 ---------- */
async function checkVersion() {
  if (!online) return;
  try {
    const v = await (await fetch("/version", { cache: "no-store" })).json();
    if (v.version && v.version !== VERSION && VERSION !== "dev") {
      const busy = R && R.ty.started && !R.ended;
      if (document.hidden && !busy) location.reload();
      else $("#newver").hidden = false;
    }
  } catch {}
}
$("#newver").onclick = () => location.reload();
setInterval(checkVersion, 60000);

/* ---------- 限時活動（shared/event.js）：活動期間首頁多一條入口，跑道下雪；過了時間自己消失 ---------- */
async function loadEvent() {
  if (!online || Date.now() < EVENT.show - 86400000 || Date.now() >= EVENT.end + 86400000) return; // 差很遠就不用問；前後一天看伺服器的時間
  try {
    const e = await (await fetch("/api/event", { cache: "no-store" })).json(), el = $("#fest");
    el.hidden = !e.open; document.body.classList.toggle("snowy", !!e.open);
    if (!e.open) return;
    const nx = e.goals.find((g) => !g.done);
    el.innerHTML = `<span class="ficon" aria-hidden="true">🎄</span><span><b>${esc(EVENT.title)}</b><small>已經點亮 ${e.lights} 盞${nx ? `，再 ${nx.n - e.lights} 盞，全站一起拿到${esc(nx.name)}` : "，目標全部達成！"}</small></span><span class="fgo">去點燈 →</span>`;
  } catch {}
}

/* ---------- 開始 ---------- */
loadEvent();
syncSeg(); syncUnit(); start(); loadBoard(); loadDaily();
loadMe().then(async () => { await loadTiers(); loadBoard(); loadOutfit(); loadDaily(); if (consent !== null && !shareId) askLogin(); });
// 登入或登出後：排行榜的「你」要重新判斷，結算畫面的登入提示拿掉、暱稱帶入
onLogin(async () => {
  await loadTiers(); loadBoard(); loadOutfit(); loadDaily();
  document.querySelectorAll(".loginhint").forEach((x) => x.remove());
  syncNickFields();
  if (ME.user) toast("登入了！之後的練習會記在「我的紀錄」");
});
if (consent === null && online) showConsent(); else { visit(); openChallenge(); }
joinFromUrl();
window.__mtReady = true;
