// 喵打冒險模式：地圖、戰鬥、結算、換裝
import { analyze } from "/shared/analyze.js";
import { analysisHTML } from "/report.js";
import { setDoing, nudge, onPick } from "/online.js";
import { ISLANDS, LEVELS, starsOf, unlocked, STAR_RULE, FISH, learnItem, withSegs, mergeSums, etaMin, SEG_MAX } from "/shared/quest.js";
import { ITEMS, ITEM, SLOTS, DEFAULT_OUTFIT } from "/shared/items.js";
import { BANK } from "/shared/bank.js";
import { EVENT, EVENT_LEVELS } from "/shared/event.js";
import { renderXmas } from "/xmas.js";
import { newsLevel, NEWS_FISH, NEWS_TARGET, monthWeeks, addMonth, newsTerms, NEWS_Q_MAX } from "/shared/news.js";
import { customLevel } from "/shared/custom.js";
import { VOCAB_BY_ID, dictUrl, STAGES, hiddenAt, VOCAB_STAR_RULE, VOCAB_SOURCE, customVocabLevel, reviewLevel, wordsOfLevel, UNIT_SIZE, CUSTOM_MAX_WORDS } from "/shared/vocabq.js";
import { Typist, summarize } from "/shared/judge.js";
import { esc } from "/shared/analyze.js";
import { ME, loadMe, onLogin, login, askLogin } from "/account.js";
import { drawDressed } from "/cat.js";
import { Battle } from "/battle.js";
import { TypeBox } from "/typebox.js";
import { learnCard, codeCard } from "/learn.js";
import { videoPanel, canMakeVideo } from "/vidui.js";
import { openDen } from "/den.js";
import { quickRow } from "/quick.js";
import { BOSS, BOSS_RULE, DAILY_CAP, BOSS_FISH, randomPiece, accBonus } from "/shared/boss.js";

const $ = (s) => document.querySelector(s);
const store = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const online = /^https?:$/.test(location.protocol);
async function api(path, body) {
  try {
    const r = await fetch(path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    return r.ok ? j : { error: j.error || "連不上伺服器，等一下再試" };
  } catch { return { error: "連不上伺服器，等一下再試" }; }
}
let tt;
function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("show"), 2200); }
const rule = () => "back"; // 打錯時一律要倒退修

/* ---------- 進度：登入的人存在伺服器；沒登入只能玩第 1 章，星星存在這台電腦 ---------- */
const ST = { login: false, fish: 0, stars: {}, best: {}, owned: [], outfit: { ...DEFAULT_OUTFIT } };
const LOCAL = "mt-adv-local";
/* 分段存檔：登入的人存在伺服器（ST.segs＝打到第幾段）；沒登入存在這台電腦（含每段成績，最後一段一起送去算星星） */
const SEGKEY = "mt-quest-seg";
const localSegs = () => store.get(SEGKEY, {});
const segDone = (lv) => (ST.login ? ST.segs?.[lv.id] || 0 : localSegs()[lv.id]?.done || 0);
function setLocalSeg(id, v) { const a = localSegs(); if (v) a[id] = v; else delete a[id]; store.set(SEGKEY, a); }
/* 預估時間：用這個人最近的平均速度（登入看伺服器紀錄，沒登入看這台電腦），沒有紀錄就用 15 WPM */
const AVGKEY = "mt-quest-avg";
function avgOf(lang) {
  const v = ST.login ? ST.avg?.[lang] : (() => { const a = store.get(AVGKEY, {})[lang] || []; return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0; })();
  return v > 3 ? { wpm: v, mine: true } : { wpm: lang === "zh" ? 30 : 15, mine: false }; // 沒有紀錄：英文、程式 15 WPM，中文 30 字/分
}
function rememberSpeed(lang, sp) { const a = store.get(AVGKEY, {}); a[lang] = [sp, ...(a[lang] || [])].slice(0, 20); store.set(AVGKEY, a); }
/** 關卡卡片上的「約 N 分鐘」和「存到第幾段」 */
function etaHTML(lv, charsLeft, total) {
  const a = avgOf(lv.lang), done = segDone(lv), n = lv.segs?.length || 1;
  return `<span class="lve" title="${a.mine ? `用你最近的平均速度 ${Math.round(a.wpm)} ${unitTxt(lv)} 估計` : `還沒有你的紀錄，先用 ${a.wpm} ${unitTxt(lv)} 估計`}">⏱ 約 ${etaMin(charsLeft ?? total, a.wpm, lv.lang)} 分鐘${n > 1 ? `・分 ${n} 段` : ""}${done ? `・<b>存到第 ${done} 段</b>` : ""}</span>`;
}
const leftChars = (lv) => lv.segs.slice(segDone(lv)).flat().reduce((a, t) => a + t.length, 0);
async function loadState() {
  const s = online ? await api("/api/quest") : { login: false };
  if (s.login) { Object.assign(ST, s); if (s.gifts?.length) toast(`🎁 聖誕樹的目標達成，拿到${s.gifts.map((g) => g.name).join("、")}！`); }
  else Object.assign(ST, { login: false, fish: 0, stars: store.get(LOCAL, {}), best: {}, owned: [], outfit: { ...DEFAULT_OUTFIT }, main: DEFAULT_OUTFIT.fur, cats: {} });
  $("#fish").hidden = !ST.login;
  $("#fish").textContent = `🐟 ${ST.fish}`;
}
const starsTxt = (n, max = 3) => "★".repeat(n) + "☆".repeat(max - n);

/* ---------- 地圖 ---------- */
let island = store.get("mt-adv-island", "cpp");
/* 限時活動：開放與否看伺服器（/api/event）；?preview=xmas 可以在開放前先看 */
const EVT = { open: false };
const evPreview = new URLSearchParams(location.search).get("preview") === "xmas";
async function loadEvent() { const e = online ? await api("/api/event") : {}; EVT.open = evPreview || !!e.open; }
function renderMap() {
  show("map");
  if (island === "xmas" && !EVT.open) island = "cpp"; // 活動結束了
  $("#islands").innerHTML = (EVT.open ? `<button type="button" data-v="xmas" class="xm-tab" aria-pressed="${island === "xmas"}">${EVENT.name}</button>` : "") + `<button type="button" data-v="boss" aria-pressed="${island === "boss"}">🌍 世界 Boss</button><button type="button" data-v="news" aria-pressed="${island === "news"}">📰 每日新聞</button>` + ISLANDS.map((is) => `<button type="button" data-v="${is.id}" aria-pressed="${is.id === island}"${is.open ? "" : ' class="soon"'}>${esc(is.name)}${is.open ? "" : "（準備中）"}</button>`).join("");
  if (island === "news") return renderNews();
  if (island === "boss") return renderBoss();
  if (island === "xmas") return renderXmas({ el: $("#chapters"), hint: $("#mapHint"), ST, api, starsTxt, etaHTML, leftChars, unlocked, visible: () => island === "xmas" && !$("#map").hidden });
  const is = ISLANDS.find((x) => x.id === island) || ISLANDS[0];
  $("#mapHint").innerHTML = !is.open ? "這座島還在蓋，先到 C++ 島冒險吧！"
    : `${STAR_RULE}。${ST.login ? "" : `<b>沒登入只能玩第 1 章，也拿不到小魚乾和裝扮。</b><button type="button" class="link" id="mapLogin">用 Google 登入</button>`}`;
  if (is.id === "en") $("#mapHint").innerHTML = `${VOCAB_STAR_RULE}。每個單元 ${UNIT_SIZE} 個字，分三段：${STAGES.map((s, i) => `${i + 1}. ${s}`).join("、")}。單元不用照順序打。${ST.login ? "" : `<b>沒登入：第 2 級要登入，也拿不到小魚乾。</b><button type="button" class="link" id="mapLogin">用 Google 登入</button>`}<br><small>${VOCAB_SOURCE}</small>`;
  $("#mapLogin")?.addEventListener("click", login);
  $("#chapters").innerHTML = is.chapters.map((ch, ci) => {
    const need = ch.login && !ST.login;
    const doneN = ch.levels.filter((lv) => ST.stars[lv.id]).length;
    const crowd = `<span class="crowd" data-crowd="${ch.id}" hidden></span>`;
    // 關卡卡片：下面多一個「🏆 排行」（有人過關才出現，見 fillCrowd）
    const card = (lv, inner, open) => `<li><div class="lvwrap"><button type="button" class="lvl${lv.big ? " big" : ""}${ST.stars[lv.id] ? " done" : ""}" data-lv="${lv.id}"${open ? "" : " disabled"}>${inner}<span class="lvc" data-lvc="${lv.id}"></span></button><button type="button" class="lvbtn" data-lvb="${lv.id}" hidden>🏆 這一關的排行</button></div></li>`;
    if (ch.vocabLevel != null) return `<details class="chap" id="ch-${ch.id}"${ci === 0 ? " open" : ""}><summary><h3>${esc(ch.name)}（${ch.levels.length} 個單元，打過 ${doneN} 個）${need ? '<span class="lock">要登入</span>' : ""}${crowd}</h3></summary><ol class="lvls">${ch.levels.map((lv) => {
      const s = ST.stars[lv.id] || 0, open = !need;
      return card(lv, `<span class="lvn">Unit ${lv.index + 1}</span><span class="lvt">${esc(lv.name)}</span><span class="lvs" aria-label="${s} 顆星">${open ? starsTxt(s) : "🔒"}</span>${open ? etaHTML(lv, leftChars(lv)) : ""}`, open);
    }).join("")}</ol></details>`;
    return `<div class="chap" id="ch-${ch.id}"><h3>${esc(ch.name)}${need ? '<span class="lock">要登入</span>' : ""}${crowd}</h3><ol class="lvls">${ch.levels.map((lv) => {
      const s = ST.stars[lv.id] || 0, open = !need && unlocked(lv, ST.stars);
      return card(lv, `<span class="lvn">${lv.chapter.split("-")[1]}-${lv.index + 1}</span><span class="lvt">${esc(lv.name)}</span>
        <span class="lvs" aria-label="${s} 顆星">${open ? starsTxt(s) : "🔒"}</span>${open ? etaHTML(lv, leftChars(lv)) : ""}${lv.drop ? `<span class="lvd">掉落：${esc(ITEM.get(lv.drop).name)}</span>` : ""}`, open);
    }).join("")}</ol></div>`;
  }).join("");
  if (is.id === "en") renderVocabTop();
  fillCrowd(); loadCrowd();
}
$("#islands").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  island = b.dataset.v; store.set("mt-adv-island", island); renderMap();
});
$("#chapters").addEventListener("click", (e) => {
  const lb = e.target.closest("[data-lvb]"); if (lb) return openBoard({ type: "level", level: lb.dataset.lvb });
  const b = e.target.closest("[data-lv]"); if (b && !b.disabled) return play(LEVELS.get(b.dataset.lv) || EVENT_LEVELS.get(b.dataset.lv));
  const nl = e.target.closest("[data-nlearn]"); if (nl) return showNewsLearn(nl.dataset.nlearn);
  const n = e.target.closest("[data-news]"); if (n) return playNews(n.dataset.news);
  if (e.target.closest("#wbGo")) return playBoss();
  if (e.target.closest("#wbSeen")) return bossSeen();
});

/* ---------- 每日新聞 ---------- */
const fmtDate = (d) => { const [y, m, dd] = d.split("-").map(Number); return `${m} 月 ${dd} 日（${"日一二三四五六"[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()]}）`; };
const CAL = { ym: "", day: "" }; // 月曆目前看的月份、選的日期（打完回來還在同一頁）
async function renderNews() {
  $("#mapHint").innerHTML = `每天 3 篇國際新聞短文（高中程度的英文改寫，每篇約 100 字），<b>打完任一篇就算完成今日任務</b>；打完學單字、答理解題。${STAR_RULE.replace(/速度達標/, `速度 ${NEWS_TARGET} WPM`)}。`
    + (ST.login ? `當天的新聞每顆新星 ${NEWS_FISH.today} 條小魚乾（3 篇都可以拿），連續 ${NEWS_FISH.streakMin} 天以上再加 ${NEWS_FISH.streakBonus} 條；以前的新聞每顆星 ${NEWS_FISH.history} 條。` : `<b>登入才能拿小魚乾、記連續天數。</b><button type="button" class="link dologin">用 Google 登入</button>`);
  $("#chapters").innerHTML = '<p class="empty">載入中…</p>';
  const r = online ? await api("/api/news") : { error: "要連上伺服器" };
  if (island !== "news") return;
  if (r.error) { $("#chapters").innerHTML = `<p class="empty">${esc(r.error)}</p>`; return; }
  const todays = r.list.filter((n) => n.date === r.today);
  const doneToday = todays.some((n) => n.stars > 0);
  // 打過的文章多一個「看全文與單字」：不用再打一次就能複習
  const card = (n, big, i) => `<div class="ncard">${card0(n, big, i)}${n.stars ? `<button type="button" class="nlearn" data-nlearn="${n.key}">📖 看全文與單字</button>` : ""}</div>`;
  card.eta = (n) => (n.chars ? etaHTML({ id: "news-" + n.key, lang: "en", segs: new Array(((m) => (n.chars > m * 1.2 ? Math.ceil(n.chars / m) : 1))(n.key !== n.date ? 850 : SEG_MAX)) }, null, n.chars) : "");
  const card0 = (n, big, i) => `<button type="button" class="lvl news${big ? " big" : ""}${n.stars ? " done" : ""}" data-news="${n.key}">
    <span class="lvn">${big && todays.length > 1 ? `第 ${i + 1} 篇` : fmtDate(n.date)}・${esc(n.topic)}</span><span class="lvt">${esc(n.title)}</span><span class="lvs" aria-label="${n.stars} 顆星">${starsTxt(n.stars)}</span>${card.eta(n)}${big ? `<span class="go">${n.stars ? "再打一次" : doneToday ? "再打一篇" : "開始今日任務"} →</span>` : ""}</button>`;
  $("#chapters").innerHTML = `<div class="chap"><h3>今日任務${doneToday ? '<span class="ok">✓ 今天完成了</span>' : ""}${ST.login && r.streak ? `<span class="streak">🔥 連續 ${r.streak} 天</span>` : ""}</h3>
    ${todays.length ? `<div class="today"><div class="tcards">${todays.map((n, i) => card(n, true, i)).join("")}</div><div class="board" id="nBoard"><p class="empty">排行榜載入中…</p></div></div>` : `<p class="empty">今天的新聞還沒出來（每天清晨更新），先玩以前的吧！</p>`}</div>
    <div class="chap" id="nFind"></div><div class="chap" id="nCal"></div>`;
  drawCal(r, card); bindFind(r, card);
  if (todays.length) showBoard(todays, todays[0].key);
}
const FIND = { q: "", full: false }; // 搜尋的字和範圍（打完回來還在）
const HITS_MAX = 50;
/** 把符合的字標出來（先切開再各自跳脫，內容不會變成標籤） */
function markTerms(text, terms) {
  let out = "", rest = text;
  while (rest) {
    let at = -1, len = 0;
    for (const t of terms) { const m = t.exec(rest); if (m && m[0] && (at < 0 || m.index < at)) { at = m.index; len = m[0].length; } }
    if (at < 0) break;
    out += esc(rest.slice(0, at)) + `<mark>${esc(rest.slice(at, at + len))}</mark>`; rest = rest.slice(at + len);
  }
  return out + esc(rest);
}
/** 新聞搜尋：有輸入字的時候，月曆換成搜尋結果 */
function bindFind(r, card) {
  const el = $("#nFind"), byKey = new Map(r.list.map((n) => [n.key, n]));
  el.innerHTML = `<h3>找新聞</h3><div class="nfind" role="search"><input type="search" id="nq" maxlength="${NEWS_Q_MAX}" value="${esc(FIND.q)}" placeholder="輸入中文或英文，例如：太空、robot" aria-label="搜尋新聞" autocomplete="off">
    <div class="seg" role="group" aria-label="搜尋範圍"><button type="button" data-full="0">標題</button><button type="button" data-full="1">全文</button></div></div><div id="nHits" aria-live="polite"></div>`;
  const inp = $("#nq"), box = $("#nHits"), cal = $("#nCal");
  let timer = 0, no = 0;
  const paint = () => el.querySelectorAll("[data-full]").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.full === "1") === FIND.full)));
  const run = async () => {
    const q = FIND.q.trim(), me = ++no; // me：只顯示最後一次搜尋的結果
    cal.hidden = !!q;
    if (!q) { box.innerHTML = ""; return; }
    const a = await api(`/api/news/search?q=${encodeURIComponent(q)}${FIND.full ? "&full=1" : ""}`);
    if (me !== no || !box.isConnected) return;
    if (a.error) { box.innerHTML = `<p class="empty">${esc(a.error)}</p>`; return; }
    const terms = newsTerms(q), hits = a.hits.filter((h) => byKey.has(h.key));
    box.innerHTML = !hits.length ? `<p class="empty">找不到「${esc(q)}」。${FIND.full ? "換個字試試看。" : '<button type="button" class="link" data-full="1">改成搜尋全文</button>'}</p>`
      : `<p class="hint">找到 ${hits.length} 篇${hits.length > HITS_MAX ? `，先列出最新的 ${HITS_MAX} 篇` : ""}。點文章看詳情。</p><ol class="nhits">${hits.slice(0, HITS_MAX).map((h) => {
        const n = byKey.get(h.key);
        return `<li><button type="button" class="nhit${n.stars ? " ok" : ""}" data-hit="${n.key}"><small>${fmtDate(n.date)}・${markTerms(n.topic, terms)}　<span class="lvs" aria-label="${n.stars} 顆星">${starsTxt(n.stars)}</span></small><b>${markTerms(n.title, terms)}</b>${h.snip ? `<span lang="en">${markTerms(h.snip, terms)}</span>` : ""}</button></li>`;
      }).join("")}</ol>`;
  };
  inp.addEventListener("input", (e) => { FIND.q = inp.value; clearTimeout(timer); if (!e.isComposing) timer = setTimeout(run, 250); }); // 注音還在組字時不搜尋
  inp.addEventListener("compositionend", () => { FIND.q = inp.value; clearTimeout(timer); timer = setTimeout(run, 250); });
  el.onclick = (e) => {
    const f = e.target.closest("[data-full]"), h = e.target.closest("[data-hit]");
    if (f) { FIND.full = f.dataset.full === "1"; paint(); run(); if (f.classList.contains("link")) inp.focus(); }
    if (h) showNewsInfo(byKey.get(h.dataset.hit), card);
  };
  paint(); if (FIND.q) run();
}
/** 新聞月曆：每一天列出當天的文章（打過的打勾），點文章看詳情；點日期在月曆下面列出那一天 */
function drawCal(r, card) {
  const el = $("#nCal"), by = new Map();
  for (const n of r.list) by.set(n.date, [...(by.get(n.date) || []), n]);
  const last = r.today.slice(0, 7), first = [...by.keys()].reduce((a, d) => (d < a ? d : a), r.today).slice(0, 7);
  const ym = CAL.ym = !CAL.ym || CAL.ym > last ? last : CAL.ym < first ? first : CAL.ym;
  if (CAL.day.slice(0, 7) !== ym) CAL.day = "";
  const [y, m] = ym.split("-").map(Number), all = r.list.filter((n) => n.date.startsWith(ym)), doneN = all.filter((n) => n.stars).length;
  const cell = (d) => {
    if (!d) return '<td class="none"></td>';
    const ns = by.get(d) || [], k = ns.filter((n) => n.stars).length, day = Number(d.slice(8));
    const cls = [ns.length ? "" : "empty0", k ? "done" : "", d === r.today ? "today0" : "", d === CAL.day ? "sel" : ""].join(" ").trim();
    if (!ns.length) return `<td class="${cls}"${d === r.today ? ' aria-current="date"' : ""}><span class="cday"><b>${day}</b></span></td>`;
    return `<td class="${cls}"${d === r.today ? ' aria-current="date"' : ""}><button type="button" class="cday" data-cday="${d}" aria-pressed="${d === CAL.day}" aria-label="${fmtDate(d)}，${ns.length} 篇，打過 ${k} 篇"><b>${day}</b><small>${k ? "✓ " : ""}${k}/${ns.length}</small></button>
      ${ns.map((n) => `<button type="button" class="cnews${n.stars ? " ok" : ""}" data-cnews="${n.key}" title="${esc(n.title)}" aria-label="${esc(n.topic)}：${esc(n.title)}${n.stars ? `（打過，${n.stars} 顆星）` : "（還沒打）"}"><i aria-hidden="true">${n.stars ? "✓" : ""}</i><span>${esc(n.topic)}</span></button>`).join("")}</td>`;
  };
  const sel = by.get(CAL.day);
  el.innerHTML = `<h3>新聞月曆</h3>
    <div class="calhead"><button type="button" data-cmon="-1" aria-label="上個月"${ym <= first ? " disabled" : ""}>←</button><h4 aria-live="polite">${y} 年 ${m} 月</h4><button type="button" data-cmon="1" aria-label="下個月"${ym >= last ? " disabled" : ""}>→</button>${ym !== last ? '<button type="button" data-cmon="0">回本月</button>' : ""}</div>
    <p class="hint">這個月打過 ${doneN}／${all.length} 篇。點日期列出那一天的文章<span class="calwide">，或直接點文章看詳情</span>。</p>
    <table class="cal"><thead><tr>${[..."日一二三四五六"].map((x) => `<th scope="col">${x}</th>`).join("")}</tr></thead><tbody>${monthWeeks(ym).map((w) => `<tr>${w.map(cell).join("")}</tr>`).join("")}</tbody></table>
    ${sel ? `<div class="calday" id="calDay"><h4>${fmtDate(CAL.day)}</h4><ol class="lvls">${sel.map((n) => `<li>${card(n)}</li>`).join("")}</ol></div>` : ""}`;
  el.onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    let back = "";
    if (b.dataset.cmon) { CAL.ym = b.dataset.cmon === "0" ? last : addMonth(ym, Number(b.dataset.cmon)); back = `[data-cmon="${b.dataset.cmon}"]`; }
    else if (b.dataset.cday) { CAL.day = CAL.day === b.dataset.cday ? "" : b.dataset.cday; back = `[data-cday="${b.dataset.cday}"]`; }
    else if (b.dataset.cnews) return showNewsInfo(r.list.find((n) => n.key === b.dataset.cnews), card);
    else return; // 文章卡片：交給 #chapters 的處理
    drawCal(r, card);
    const f = el.querySelector(back); (f && !f.disabled ? f : el.querySelector(".calhead button:not(:disabled)"))?.focus({ preventScroll: true }); // 重畫後焦點留在原本的按鈕
    if (b.dataset.cday && CAL.day) $("#calDay").scrollIntoView({ block: "nearest" });
  };
}
/** 月曆上點一篇文章：標題、星星、預估時間、排行榜；打過的可以看全文與單字 */
async function showNewsInfo(n, card) {
  const from = document.activeElement, ov = document.createElement("div");
  ov.className = "ov"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", n.title);
  ov.innerHTML = `<div class="panel"><p class="hint">📰 ${fmtDate(n.date)}・${esc(n.topic)}</p><h2>${esc(n.title)}</h2>
    <p><span class="lvs" aria-label="${n.stars} 顆星">${starsTxt(n.stars)}</span>　${n.stars ? "打過了" : "還沒打過"}　${card.eta(n)}</p>
    <div class="btns"><button type="button" class="main" data-a="play">${n.stars ? "再打一次" : "開始打字"} →</button>${n.stars ? '<button type="button" data-a="learn">📖 看全文與單字</button>' : ""}<button type="button" data-a="close">關閉</button></div>
    <h4>這一篇的排行榜</h4><div data-board><p class="empty">載入中…</p></div></div>`;
  document.body.append(ov);
  const close = () => { ov.remove(); document.removeEventListener("keydown", key); if (from?.isConnected) from.focus({ preventScroll: true }); };
  const key = (e) => {
    if (e.key === "Escape") return close();
    if (e.key !== "Tab") return;
    const bs = [...ov.querySelectorAll("button")], a = bs[0], z = bs[bs.length - 1]; // Tab 留在視窗裡
    if (!ov.contains(document.activeElement)) { e.preventDefault(); a.focus(); }
    else if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  };
  document.addEventListener("keydown", key);
  ov.addEventListener("click", (e) => {
    if (e.target === ov) return close();
    const a = e.target.closest("[data-a]")?.dataset.a; if (!a) return;
    close(); if (a === "play") playNews(n.key); if (a === "learn") showNewsLearn(n.key);
  });
  ov.querySelector("[data-a=play]").focus({ preventScroll: true });
  const b = await api(`/api/news/${n.key}/board`);
  ov.querySelector("[data-board]").innerHTML = boardRows(b);
}
const boardRows = (b) => (b.error || !b.length ? '<p class="empty">還沒有人打完，搶第一個！</p>'
  : `<table class="lb"><tbody>${b.map((x, i) => `<tr class="${x.me ? "me" : ""}"><td class="rk">${i + 1}</td><td>${esc(x.name)}${x.me ? "（你）" : ""}</td><td class="n">${Math.round(x.speed)}</td><td class="n">${starsTxt(x.stars)}</td></tr>`).join("")}</tbody></table>`);
// 今天每篇各有排行榜，用分頁切換
async function showBoard(todays, key) {
  const el0 = $("#nBoard"); if (!el0) return;
  const tabs = todays.length > 1 ? `<div class="btabs" role="group" aria-label="選文章">${todays.map((n, i) => `<button type="button" data-bkey="${n.key}" aria-pressed="${n.key === key}">第 ${i + 1} 篇</button>`).join("")}</div>` : "";
  const b = await api(`/api/news/${key}/board`);
  const el = $("#nBoard"); if (!el) return;
  el.innerHTML = `<h4>今天的排行榜</h4>` + tabs + boardRows(b);
  el.querySelectorAll("[data-bkey]").forEach((x) => x.addEventListener("click", () => showBoard(todays, x.dataset.bkey)));
}
async function playNews(date) {
  const n = await api("/api/news/" + date);
  if (n.error) return toast(n.error);
  play(withSegs(newsLevel(n)));
}
/* ---------- 朗讀（瀏覽器內建的語音，不用下載音檔） ---------- */
const TTS = "speechSynthesis" in window && typeof SpeechSynthesisUtterance === "function";
let enVoice = null;
function pickVoice() {
  const vs = speechSynthesis.getVoices().filter((v) => /^en[-_]/i.test(v.lang));
  enVoice = vs.find((v) => /en[-_]US/i.test(v.lang) && /natural|google|samantha|aria|jenny/i.test(v.name)) || vs.find((v) => /en[-_]US/i.test(v.lang)) || vs[0] || null;
}
if (TTS) { pickVoice(); speechSynthesis.addEventListener?.("voiceschanged", pickVoice); }
function say(text, btn, lang = "en-US") {
  if (!TTS) return;
  const playing = btn?.classList.contains("on");
  speechSynthesis.cancel();
  document.querySelectorAll(".say.on").forEach((b) => b.classList.remove("on"));
  if (playing) return; // 再按一次＝停止
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang; u.rate = 0.9;
  if (lang === "en-US" && enVoice) u.voice = enVoice;
  else if (lang !== "en-US") { const v = speechSynthesis.getVoices().find((x) => /zh[-_]TW/i.test(x.lang)) || speechSynthesis.getVoices().find((x) => /^zh/i.test(x.lang)); if (v) u.voice = v; }
  if (btn) { btn.classList.add("on"); u.onend = u.onerror = () => btn.classList.remove("on"); }
  speechSynthesis.speak(u);
}
const sayBtn = (text, label) => (TTS ? `<button type="button" class="say" data-say="${esc(text)}" aria-label="${esc(label)}" title="${esc(label)}">🔊</button>` : "");
// 切句子：句點後面接空白和大寫才算句尾（1.5、U.S. 這種不切）
const sentencesOf = (paras) => paras.flatMap((p) => p.replace(/([.!?]["')]*)\s+(?=["'(]?[A-Z])/g, "$1\n").split("\n")).map((x) => x.trim()).filter(Boolean);
const stemOf = (w) => w.toLowerCase().replace(/(e|y|ies|es|s|ed|ing)$/, "").slice(0, Math.max(3, Math.min(w.length, 6)));
const wordRe = (w) => new RegExp(`\\b(${w.split(/\s+/).map((x) => stemOf(x).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\w*\\s+")}\\w*)`, "i");
/** 中文島人物誌打完：人物小卡、詞彙（解釋、同義、反義、例句）、選擇題、易錯字、查證來源 */
function personLearn(p) {
  const zsay = (t, label) => (TTS ? `<button type="button" class="say" data-lang="zh-TW" data-say="${esc(t)}" aria-label="${esc(label)}" title="${esc(label)}">🔊</button>` : "");
  return `<div class="learn"><h3>${esc(p.cardTitle || "人物小卡：" + p.name)}</h3>
    <dl class="pcard">${p.card.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
    <h3>重要詞彙</h3><table class="lb vocab"><thead><tr><th>詞</th><th>解釋</th><th>同義</th><th>反義</th></tr></thead><tbody>${p.vocab.map((v) => `<tr><td><b>${esc(v.w)}</b> ${zsay(v.w, "念 " + v.w)}</td><td>${esc(v.d)}</td><td>${esc(v.syn || "—")}</td><td>${esc(v.ant || "—")}</td></tr>
      <tr class="ex"><td colspan="4"><div><small>例句</small>${esc(v.ex).replace(v.w, `<mark>${esc(v.w)}</mark>`)} ${zsay(v.ex, "念例句")}</div></td></tr>`).join("")}</tbody></table>
    <h3>讀懂了嗎？</h3>${p.questions.map((q, i) => `<fieldset class="nq" data-a="${q.answer}"><legend>${i + 1}. ${esc(q.q)}</legend>${q.options.map((o, k) => `<label><input type="radio" name="nq${i}" value="${k}"> ${esc(o)}</label>`).join("")}<p class="why" hidden>${esc(q.why)}</p></fieldset>`).join("")}
    ${p.typos?.length ? `<h3>易錯字</h3><ul class="typos">${p.typos.map((t) => `<li><b>${esc(t.w)}</b>：${esc(t.note)}</li>`).join("")}</ul>` : ""}
    <h3>查證來源</h3><ul class="srcs">${p.sources.map((x) => `<li>${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)}</a>` : esc(x.name)}</li>`).join("")}</ul>
    <p class="hint">${esc(p.foot || "文章由 Claude 查證、撰稿，林老師審稿。有不同說法的地方都有標「一說」「相傳」。")}</p></div>`;
}
/** 新聞打完：全文（單字標出來）、單字（發音、文中句子、例句）、理解題、原始報導 */
function newsLearn(n) {
  const LV = (x) => ["", "國中", "高中", "進階"][x] || "";
  const sents = sentencesOf(n.paras);
  let full = n.paras.map((p) => esc(p));
  for (const v of n.vocab) { const re = new RegExp(wordRe(v.w).source, "i"); full = full.map((p) => p.replace(re, "<mark>$1</mark>")); }
  return `<div class="learn"><h3>全文 ${TTS ? `<button type="button" class="say all" data-say="${esc(n.paras.join(" "))}">🔊 朗讀全文</button>` : ""}</h3>
    <div class="fulltext">${full.map((p) => `<p>${p}</p>`).join("")}</div>
    <h3>單字</h3><table class="lb vocab"><tbody>${n.vocab.map((v) => {
      const inText = sents.find((x) => wordRe(v.w).test(x));
      return `<tr><td><b>${esc(v.w)}</b> ${sayBtn(v.w, "念 " + v.w)} ${dictA(v.w)}</td><td>${esc(v.pos)}</td><td>${esc(v.zh)}</td><td class="n"><span class="lv">${LV(v.lv)}</span></td></tr>
        <tr class="ex"><td colspan="4">${inText ? `<div><small>文中</small>${esc(inText).replace(new RegExp(wordRe(v.w).source, "i"), "<mark>$1</mark>")} ${sayBtn(inText, "念這句")}</div>` : ""}${v.ex ? `<div><small>例句</small>${esc(v.ex)} ${sayBtn(v.ex, "念例句")}${v.exZh ? `<span class="zh">${esc(v.exZh)}</span>` : ""}</div>` : ""}</td></tr>`;
    }).join("")}</tbody></table>${TTS ? "" : '<p class="hint">這個瀏覽器不支援朗讀。</p>'}
    <h3>讀懂了嗎？</h3>${n.questions.map((q, i) => `<fieldset class="nq" data-a="${q.answer}"><legend>${i + 1}. ${esc(q.q)}</legend>${q.options.map((o, k) => `<label><input type="radio" name="nq${i}" value="${k}"> ${esc(o)}</label>`).join("")}<p class="why" hidden>${esc(q.why)}</p></fieldset>`).join("")}
    <p class="hint">${n.note ? "資料來源" : "原始報導"}：${n.sources.map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.name)}</a>`).join("、")}（${esc(n.note || "這篇是用自己的話改寫的練習文章")}）</p></div>`;
}
/* ---------- 世界 Boss（shared/boss.js、server/boss.js） ---------- */
let WB = null, wbTimer = 0, wbLast = "";
const WB_POLL = 12000;
function drawBossArt(cv, b) {
  const c = cv.getContext("2d"), s = Math.floor(Math.min(cv.width / 16, cv.height / 14));
  const n = parseInt(b.color.slice(1), 16), dk = `rgb(${Math.round((n >> 16) * 0.65)},${Math.round(((n >> 8) & 255) * 0.65)},${Math.round((n & 255) * 0.65)})`;
  const pal = { b: b.color, d: dk, w: "#fff", e: "#1a1a1a", m: "#5a1a1a", p: "#f4a0b0" };
  c.imageSmoothingEnabled = false; c.clearRect(0, 0, cv.width, cv.height);
  const ox = (cv.width - 16 * s) / 2, oy = (cv.height - 14 * s) / 2;
  b.art.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== ".") { c.fillStyle = pal[ch]; c.fillRect(ox + i * s, oy + j * s, s, s); } }));
  c.fillStyle = "rgba(255,255,255,.92)"; c.font = `bold ${s * 3.2}px ui-monospace, Consolas, monospace`; c.textAlign = "center"; c.textBaseline = "middle";
  c.fillText(b.glyph, ox + 8 * s, oy + 10.8 * s);
}
const leftTxt = (ms) => { if (ms <= 0) return "這週結束了"; const d = Math.floor(ms / 86400000), h = Math.floor((ms % 86400000) / 3600000); return d ? `還剩 ${d} 天 ${h} 小時` : h ? `還剩 ${h} 小時` : `還剩 ${Math.max(1, Math.round(ms / 60000))} 分鐘`; };
const agoTxt = (ms) => (ms < 60000 ? "剛剛" : ms < 3600000 ? `${Math.floor(ms / 60000)} 分鐘前` : ms < 86400000 ? `${Math.floor(ms / 3600000)} 小時前` : `${Math.floor(ms / 86400000)} 天前`);
async function renderBoss() {
  $("#mapHint").innerHTML = `每週一隻世界 Boss，<b>全部登入的人一起打同一隻</b>、共用血條（台灣時間週一 00:00 到週日 23:59）。${esc(BOSS_RULE)}`
    + (ST.login ? "" : `<b>要登入才能出擊</b>（沒登入可以看血條和排行）。<button type="button" class="link dologin">用 Google 登入</button>`);
  if (!WB) $("#chapters").innerHTML = '<p class="empty">載入中…</p>';
  await refreshBoss(true);
  clearInterval(wbTimer);
  wbTimer = setInterval(() => { if (island !== "boss" || $("#map").hidden) return clearInterval(wbTimer); if (!document.hidden) refreshBoss(); }, WB_POLL);
}
async function refreshBoss(full) {
  const r = online ? await api("/api/boss") : { error: "要連上伺服器" };
  if (island !== "boss" || $("#map").hidden) return;
  if (r.error) { if (!WB) $("#chapters").innerHTML = `<p class="empty">${esc(r.error)}</p>`; return; }
  const changed = !WB || WB.week !== r.week || !!WB.rewards?.length !== !!r.rewards?.length;
  WB = r;
  if (full || changed || !$("#wbBody")) bossShell();
  bossLive();
}
/** 不會跟著輪詢變的部分：Boss 的樣子、介紹、獎勵通知 */
function bossShell() {
  const r = WB, b = r.boss, rw = r.rewards || [];
  $("#chapters").innerHTML = `<div class="wb" id="wbBody">
    ${rw.length ? `<div class="wb-gift" role="status"><canvas id="wbGiftCv" width="120" height="105" aria-hidden="true"></canvas><div><h3>🎉 世界 Boss 被打倒了！</h3>${rw.map((x) => `<p>「${esc(x.boss)}」（${x.week.slice(5).replace("-", "/")} 那週）：你造成 ${x.dmg} 傷害${x.rank ? `，<b>第 ${x.rank} 名</b>` : ""}，拿到 🐟 ${x.fish} 條小魚乾${x.item ? `＋限定${x.item.kind === "den" ? "家具" : "裝扮"}「<b>${esc(x.item.name)}</b>」` : ""}！</p>`).join("")}
      <button type="button" class="main" id="wbSeen">收下</button></div></div>` : ""}
    <div class="wb-head"><canvas id="wbCv" width="160" height="140" aria-label="${esc(b.name)}的樣子"></canvas>
      <div><p class="wb-tag">本週世界 Boss・主題 <b>${esc(b.themeName)}</b></p><h3>${esc(b.name)}</h3><p>${esc(b.intro)}</p>
      ${b.item ? `<p class="hint">打倒的獎勵：每個有造成傷害的人 🐟 ${BOSS_FISH.clear} 條＋限定${b.item.kind === "den" ? "貓窩家具" : "裝扮"}「${esc(b.item.name)}」；傷害前 3 名再加 ${BOSS_FISH.top.join("、")} 條。週日還沒打倒，Boss 就會逃走。</p>` : ""}</div></div>
    <div class="wb-hp"><div class="wb-bar" role="progressbar" aria-label="Boss 剩下的血" aria-valuemin="0" id="wbBar"><i id="wbFill" style="width:${r.hp ? ((r.left / r.hp) * 100).toFixed(2) : 0}%"></i></div><p><b id="wbLeft"></b><span id="wbTime"></span></p></div>
    <div class="wb-me" id="wbMe"></div>
    <div class="wb-grid"><div class="board"><h4>本週傷害排行</h4><div id="wbTop"></div></div><div class="board"><h4>最近的攻擊</h4><ul class="wb-feed" id="wbFeed"></ul></div></div>
  </div>`;
  drawBossArt($("#wbCv"), b);
  if (rw.length && rw[0].item) {
    const it = rw[0].item, c = $("#wbGiftCv").getContext("2d"); c.imageSmoothingEnabled = false;
    if (it.kind === "outfit") drawDressed(c, 4, 0, 7, 0, { ...ST.outfit, [ITEM.get(it.id).slot]: it.id });
    else { c.font = "64px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("🏠", 60, 54); }
  }
}
/** 跟著輪詢更新的部分：血條、剩幾天、我的傷害、排行、最近的攻擊 */
function bossLive() {
  const r = WB, el = $("#wbBody"); if (!el) return;
  const pct = r.hp ? (r.left / r.hp) * 100 : 0;
  $("#wbFill").style.width = pct.toFixed(2) + "%";
  $("#wbBar").setAttribute("aria-valuemax", r.hp); $("#wbBar").setAttribute("aria-valuenow", r.left);
  $("#wbLeft").textContent = r.defeated ? `已經被打倒了！（${r.players} 人合力）` : `${r.left.toLocaleString()} / ${r.hp.toLocaleString()} 血・${r.players} 人參戰`;
  $("#wbTime").textContent = r.defeated ? "　下週一換新的 Boss" : "　" + leftTxt(r.end - r.now);
  const me = r.me;
  $("#wbMe").innerHTML = !r.login ? `<p>登入後就能出擊，一起打倒${esc(r.boss.name)}！</p><button type="button" class="main dologin">用 Google 登入</button>`
    : `<div class="big"><div><small>我的傷害</small><strong>${me.dmg}</strong></div><div class="s"><small>名次</small><strong>${me.rank ? `第 ${me.rank} 名` : "—"}</strong></div><div class="s"><small>今天算傷害的次數</small><strong>${me.today} / ${r.cap}</strong></div></div>
      ${r.banned ? `<p class="hint">帳號停權中，不能打世界 Boss。</p>` : r.defeated ? `<button type="button" class="main" id="wbGo">🏃 追擊！</button><p class="hint">Boss 倒下了，到週日都可以追擊：傷害記在追擊榜，照樣有小魚乾${me.rewarded ? "" : `；<b>你還沒拿到這週的獎勵，追擊一次（有算傷害）就補發 ${esc(r.boss.item?.name || "限定獎勵")}</b>`}。${me.today >= r.cap ? `今天的 ${r.cap} 次已經用完了，明天再來。` : ""}</p>` : `<button type="button" class="main" id="wbGo">⚔️ 出擊！</button><p class="hint">${me.today >= r.cap ? `今天的 ${r.cap} 次已經用完了：還可以打，但不會扣血、沒有小魚乾，明天再來。` : `每次打一段 ${esc(r.boss.themeName)}（從題庫隨機抽），打完就攻擊。`}</p>`}`;
  const chaseHTML = r.chase ? `<h4 style="margin-top:14px">🏃 追擊榜${me?.chase ? `（你 ${me.chase}）` : ""}</h4>` + (r.chase.top.length ? `<table class="lb"><tbody>${r.chase.top.map((x, i) => `<tr class="${x.me ? "me" : ""}"><td class="rk">${i + 1}</td><td>${esc(x.name)}${x.me ? "（你）" : ""}</td><td class="n">${x.dmg}</td></tr>`).join("")}</tbody></table>` : '<p class="empty">還沒有人追擊</p>') : "";
  $("#wbTop").innerHTML = (r.top.length ? `<table class="lb"><tbody>${r.top.map((x, i) => `<tr class="${x.me ? "me" : ""}"><td class="rk">${i + 1}</td><td>${esc(x.name)}${x.me ? "（你）" : ""}</td><td class="n">${x.dmg}</td></tr>`).join("")}</tbody></table>` : '<p class="empty">還沒有人出擊，搶第一個！</p>') + chaseHTML;
  $("#wbFeed").innerHTML = r.recent.length ? r.recent.map((x) => `<li><b>${esc(x.name)}</b> ${x.chase ? "追擊" : "造成"} <b>${x.dmg}</b> 傷害<span class="hint">　${agoTxt(r.now - x.ts)}</span></li>`).join("") : '<li class="empty">還沒有攻擊紀錄</li>';
}
async function bossSeen() {
  const r = await api("/api/boss/seen", {});
  if (r.error) return toast(r.error);
  await loadState(); toast("收下了！裝扮到「換裝」、家具到「貓窩」看看");
  WB = null; renderBoss();
}
function playBoss() {
  if (!ST.login) return login();
  const r = WB, p = randomPiece(r.boss.theme, wbLast); wbLast = p.id;
  play({ id: "world-boss", world: { piece: p.id, week: r.week, hp: r.hp, left: r.left }, name: r.boss.name, lang: p.lang, texts: p.texts, segs: [p.texts], chars: p.chars, from: p.from,
    boss: { name: r.boss.name, glyph: r.boss.glyph, color: r.boss.color, art: r.boss.art }, big: true, target: 0, chapter: "boss", index: 0 }, 0);
}
async function bossFinish(lv, sum) {
  const run = R; run.waiting = true;
  $("#res").innerHTML = `<div class="res"><h2>結算中…</h2></div>`; $("#res").hidden = false;
  const events = R.ty.events.slice(), rule = R.rule;
  const o = online ? await api("/api/boss/hit", { piece: lv.world.piece, week: lv.world.week, rule, events }) : { error: "要連上伺服器" };
  run.waiting = false;
  if (!o.error) {
    ST.fish = o.total; $("#fish").textContent = `🐟 ${ST.fish}`;
    WB = o.state;
    battle.hp = Math.max(1, o.state.hp); battle.left = o.state.left;
    if (o.killed || o.state.defeated) battle.win(now());
    if (!o.flagged) rememberSpeed(lv.lang, o.speed);
  }
  if (R !== run) return;
  const why = o.error ? "" : o.flagged ? "這次的打字節奏不太像人打的，不算傷害。"
    : o.over ? `今天已經出擊 ${o.cap} 次了，這次不扣血（本來可以造成 ${o.raw} 傷害），明天再來！`
    : o.chase ? `追擊：打對 ${o.correct} 個字 × 正確率加成 ${o.bonus}，${o.raw} 點記在追擊榜。${o.joined ? "這週的獎勵補發給你了，回世界 Boss 頁收下！" : ""}`
    : `打對 ${o.correct} 個字 × 正確率加成 ${o.bonus}${o.dmg < o.raw ? `（最後一擊只需要 ${o.dmg}）` : ""}${o.lastWeek ? "。你在換週前就開始打了，這次算在上週的 Boss。" : ""}`;
  $("#res").innerHTML = `<div class="res questres">
    <h2>${o.error ? "這次沒有送出" : o.chase && o.counted ? `追擊！${o.raw} 點` : o.killed ? `🎉 最後一擊！打倒${esc(lv.name)}！` : o.dmg ? `對${esc(lv.name)}造成 ${o.dmg} 傷害！` : `${esc(lv.name)}沒有受傷…`}</h2>
    <p>${esc(why)}</p>
    <div class="big"><div><small>速度（${unitTxt(lv)}）</small><strong>${Math.round(o.speed ?? sum.speed)}</strong></div>
      <div class="s"><small>正確率</small><strong>${Math.round((o.acc ?? sum.acc) * 100)}%</strong></div>
      <div class="s"><small>今天的次數</small><strong>${o.error ? "—" : `${o.today} / ${o.cap}`}</strong></div></div>
    ${o.error ? `<p class="nickrule">${esc(o.error)}</p>` : ""}
    ${o.fish ? `<p class="gain">🐟 +${o.fish} 小魚乾（現在 ${ST.fish} 條）</p>` : ""}
    ${o.killed ? `<p class="gain">大家合力打倒了世界 Boss！每個有造成傷害的人都拿到獎勵，回世界 Boss 頁面收下。</p>` : ""}
    <p class="hint">這段來自：${esc(lv.from)}${o.state ? `・Boss 還剩 ${o.state.left} 血` : ""}</p>
    ${canMakeVideo() && !o.flagged && !o.error ? `<div class="vid" id="vid"><button type="button" class="main" id="bVid">🎬 做成縮時影片</button><span class="hint">把剛剛的攻擊過程做成幾秒的直式影片。</span></div>` : ""}
    <div class="btns">${o.state && !o.state.defeated ? '<button class="main" id="bAgain" type="button">再出擊</button>' : ""}<button id="bMap" type="button"${o.state && !o.state.defeated ? "" : ' class="main"'}>回世界 Boss</button></div></div>`;
  if ($("#bVid")) $("#bVid").onclick = () => videoPanel($("#vid"), { scene: "battle", lang: lv.lang, texts: lv.texts, boss: lv.boss, big: true, rule, events, outfit: ST.outfit, nick: ME.user?.nick || "", stars: 0, unit: "WPM", title: `🌍 世界 Boss ${lv.name}` }, {
    link: { kind: "boss", piece: lv.world.piece, rule, events }, toast, file: "meow-type-world-boss",
    shareText: `我在喵打跟大家一起打世界 Boss「${lv.name}」！ https://meow-type.otlab.org/quest`,
  });
  $("#bAgain")?.addEventListener("click", playBoss);
  $("#bMap").onclick = () => { R = null; cancelAnimationFrame(raf); island = "boss"; renderMap(); };
  quickRow($("#res"));
  $("#res").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
}
function show(id) { for (const s of ["map", "play", "closet", "den"]) $("#" + s).hidden = s !== id; }

/* ---------- 戰鬥 ---------- */
const battle = new Battle($("#arena"));
let R = null, raf = 0;
const now = () => performance.now();
const TB = TypeBox({ box: $("#box"), txt: $("#txt"), ta: $("#ta"), comp: $("#comp") }, {
  ty: () => R && R.ty, active: () => !!R && !R.ended, started: () => !!R && !!R.start,
  isCode: () => R && (R.lv.lang === "cpp" || R.lv.lang === "py"), cat: () => (R ? R.lv.lang : "cpp"), rule: () => R.rule,
  event, pasted: () => toast("這裡不能貼上，要自己打喔"),
  escape: () => play(R.lv, R.seg),
  ime: () => { if (!R.ime) toast("輸入法在中文模式，請切到英數"); R.ime = (R.ime || 0) + 1; },
  mask: (i) => !!R?.lv.vocab && R.seg > 0 && hiddenAt(R.ty.text, i), // 英文島第 2、3 段：只給首尾字母
  reveal: (i) => !!R && R.ty.keys.some((k) => k.chunk === R.ty.chunk && k.i === i && !k.ok && !k.after), // 這個字母打錯過或按過提示
  tab: () => vocabHint(),
  // 手機、平板：喵打的螢幕鍵盤（中文島照舊用系統鍵盤）；英文島第 2、3 段鍵盤上多一個「💡 提示」鍵
  vkb: true, toast, hintOk: () => !!R?.lv.vocab && R.seg > 0 && !R.ended,
});
/** 英文島提示：亮出下一個字母（算一次錯，這個字會收進錯字本） */
function vocabHint() {
  if (!R?.lv.vocab || R.seg === 0 || R.ended) return;
  const i = R.ty.typed.length;
  if (R.ty.firstBad() >= 0) { toast("先倒退把打錯的字刪掉"); return; }
  if (!hiddenAt(R.ty.text, i)) { toast("這個字母已經看得到了"); return; }
  event([0, "h"]); TB.paint();
}
/* ---------- 英文島：錯字本（沒登入存在這台電腦；登入的存在伺服器） ---------- */
const RVKEY = "mt-vocab-review";
const twToday = (d = 0) => new Date(Date.now() + 8 * 3600000 + d * 86400000).toISOString().slice(0, 10);
const REV_DAYS = [1, 3, 7, 14, 30];
function localReview(ids, miss) {
  const b = store.get(RVKEY, {});
  for (const id of ids) {
    if (miss.has(id)) b[id] = { box: 0, due: twToday(REV_DAYS[0]), misses: (b[id]?.misses || 0) + 1 };
    else if (b[id]) { const box = b[id].box + 1; if (box >= REV_DAYS.length) delete b[id]; else b[id] = { ...b[id], box, due: twToday(REV_DAYS[box]) }; }
  }
  store.set(RVKEY, b);
}
/** 離線時自己算這一段打錯的字 */
function localMiss() { return [...new Set(R.ty.keys.filter((k) => !k.ok && !k.after).map((k) => R.lv.vocab.items[R.seg][k.chunk]?.id).filter(Boolean))]; }
async function reviewBook() {
  if (ST.login && online) { const r = await api("/api/vocab/review"); if (!r.error) return r; }
  const b = store.get(RVKEY, {}), today = twToday(), all = Object.entries(b).map(([id, x]) => ({ id: +id, ...x })).sort((a, c) => (a.due < c.due ? -1 : 1));
  return { due: all.filter((x) => x.due <= today).slice(0, 50).map((x) => x.id), total: all.length, list: all };
}
/* ---------- 英文島：地圖上方的「錯字本」和「自選範圍」 ---------- */
async function renderVocabTop() {
  const lvN = [[1, "第 1 級"], [2, "第 2 級"], [3, "第 3 級"], [4, "第 4 級"], [5, "第 5 級"], [6, "第 6 級"], [0, "國中附錄"]].filter(([l]) => wordsOfLevel(l).length);
  const box = document.createElement("div");
  box.className = "vtop";
  box.innerHTML = `<div class="vbox"><h3>📒 錯字本</h3><p id="vrInfo" class="hint">載入中…</p><button type="button" class="main" id="vrGo" hidden>開始複習</button></div>
    <div class="vbox"><h3>🎯 自選範圍（考試範圍）</h3><p class="hint">照單字書的順序（字母順序），選第幾個到第幾個，一次最多 ${CUSTOM_MAX_WORDS} 個。不給小魚乾。</p>
    <p class="row"><select id="vsL" aria-label="級別">${lvN.map(([l, t]) => `<option value="${l}">${t}（${wordsOfLevel(l).length} 個）</option>`).join("")}</select>
    第 <input type="number" id="vsA" min="1" value="1" aria-label="從第幾個"> ～ <input type="number" id="vsB" min="1" value="${UNIT_SIZE}" aria-label="到第幾個"> 個
    <button type="button" id="vsGo">開始</button></p><p class="hint" id="vsInfo"></p></div>
    <div class="vbox vfind"><h3>🔍 找單字在哪一關</h3><p class="row"><input type="search" id="vfQ" placeholder="輸入英文或中文，例如 apple、蘋果" aria-label="搜尋單字" autocomplete="off" spellcheck="false"></p><div id="vfR" aria-live="polite"></div></div>`;
  $("#chapters").prepend(box);
  const info = () => { const l = +$("#vsL").value, w = wordsOfLevel(l), a = +$("#vsA").value, b = +$("#vsB").value; $("#vsInfo").textContent = a >= 1 && b >= a && b <= w.length ? `${w[a - 1].t} ～ ${w[b - 1].t}（${b - a + 1} 個）` : `範圍是 1～${w.length}`; };
  ["vsL", "vsA", "vsB"].forEach((k) => $("#" + k).addEventListener("input", info)); info();
  $("#vsGo").onclick = () => {
    const l = +$("#vsL").value, a = +$("#vsA").value, b = +$("#vsB").value, lv = customVocabLevel(`vs-${l}-${a}-${b}`);
    if (!lv) return toast(`範圍不對：第 1～${wordsOfLevel(l).length} 個之間，一次最多 ${CUSTOM_MAX_WORDS} 個`);
    play(lv);
  };
  $("#vfQ").addEventListener("input", () => vocabFind($("#vfQ").value));
  $("#vfR").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-go]"); if (b) openLevel(b.dataset.go);
    const s = e.target.closest("button[data-say]"); if (s) say(s.dataset.say, s);
  });
  const r = await reviewBook();
  if (!$("#vrInfo")) return;
  $("#vrInfo").innerHTML = r.total ? `錯字本裡有 <b>${r.total}</b> 個字，今天要複習 <b>${r.due.length}</b> 個。${ST.login ? "" : "（沒登入：只存在這台電腦）"}` : "還沒有錯字。在「看中文拼英文」「例句填空」拼錯的字會自動收進來，隔 1、3、7、14、30 天再考一次。";
  if (r.due.length) { $("#vrGo").hidden = false; $("#vrGo").onclick = () => play(reviewLevel("vr-" + r.due.join("."))); }
}
/* ---------- 英文島：搜尋單字在哪一關（英文比開頭、中文比意思） ---------- */
let VUNIT = null; // 單字 id → { lv（單元）, n（第幾個）, lvl（級別）, k（在級別裡第幾個）}
function vocabUnits() {
  if (VUNIT) return VUNIT;
  VUNIT = new Map();
  for (const lv of LEVELS.values()) if (lv.island === "en" && lv.vocab) lv.vocab.ids.forEach((id, n) => VUNIT.set(id, { lv, n }));
  for (const l of [0, 1, 2, 3, 4, 5, 6]) wordsOfLevel(l).forEach((v, k) => { const u = VUNIT.get(v.id); if (u) Object.assign(u, { lvl: l, k: k + 1 }); });
  return VUNIT;
}
function vocabFind(q) {
  const out = $("#vfR"); q = q.trim();
  if (!q) { out.innerHTML = ""; return; }
  const U = vocabUnits(), en = /^[A-Za-z][A-Za-z '.-]*$/.test(q), ql = q.toLowerCase();
  const all = [...U.keys()].map((id) => ({ ...U.get(id), v: VOCAB_BY_ID.get(id) })).filter((x) => x.v);
  const hit = en
    ? all.filter((x) => x.v.t.toLowerCase().startsWith(ql) || x.v.w.toLowerCase().split(/[\/(), ]+/).includes(ql)).sort((a, b) => (a.v.t.toLowerCase() !== ql) - (b.v.t.toLowerCase() !== ql) || a.v.t.length - b.v.t.length || a.v.t.localeCompare(b.v.t))
    : all.filter((x) => x.v.zh.includes(q)).sort((a, b) => a.v.zh.length - b.v.zh.length);
  const lvName = (l) => (l ? `第 ${l} 級` : "國中附錄");
  if (!hit.length) { out.innerHTML = `<p class="hint">找不到「${esc(q)}」。${en ? "試試看只打前面幾個字母，或用原形（例如 go，不是 went）。" : "試試看換個說法。"}</p>`; return; }
  out.innerHTML = `<ul class="vfind-list">${hit.slice(0, 12).map((x) => {
    const st = ST.stars?.[x.lv.id] || 0;
    return `<li><b>${esc(x.v.t)}</b> ${TTS ? `<button type="button" class="say" data-say="${esc(x.v.t)}" aria-label="念 ${esc(x.v.t)}">🔊</button>` : ""} <span class="vpos">${esc(x.v.pos)}</span> ${esc(x.v.zh)}
      <br><small>在 <b>${lvName(x.lvl)}・第 ${x.lv.index + 1} 單元</b>（${esc(x.lv.name)}，單元裡第 ${x.n + 1} 個；單字書第 ${x.k} 個）${st ? " " + "★".repeat(st) : ""}${x.lv.login && !ST.login ? "・要登入" : ""}</small>
      <button type="button" data-go="${esc(x.lv.id)}">去這一關</button> ${dictA(x.v.t)}</li>`;
  }).join("")}</ul>${hit.length > 12 ? `<p class="hint">還有 ${hit.length - 12} 個，打長一點可以找得更準。</p>` : ""}`;
}
/* ---------- 英文島：每個字上面的提示（第 1 段看字打、第 2 段看中文、第 3 段例句填空） ---------- */
function vocabPrompt() {
  const el = $("#vprompt");
  if (!R?.lv.vocab) { el.hidden = true; return; }
  const v = R.lv.vocab.items[R.seg][R.part], n = R.lv.vocab.items[R.seg].length;
  const blank = (s) => esc(s).replace(new RegExp(`(^|[^A-Za-z'])(${v.t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})(?![A-Za-z])`, "i"), (m, a, w) => `${a}<b class="blank">${w[0]}${"＿".repeat(Math.max(1, w.length - 2))}${w.length > 1 ? w[w.length - 1] : ""}</b>`);
  const tipTxt = `打錯會亮出正確的字母；想不起來按 <kbd>Tab</kbd> 或 <button type="button" class="vtip">💡 提示</button>（看提示的字會收進錯字本）`;
  const sayB = (t) => (TTS ? `<button type="button" class="say" data-say="${esc(t)}" aria-label="念 ${esc(t)}">🔊</button>` : "");
  el.innerHTML = `<div class="vstage">${STAGES.map((s, i) => `<span class="${i === R.seg ? "on" : i < R.seg ? "done" : ""}">${i + 1} ${s}</span>`).join("")}<span class="vcount">${R.part + 1} / ${n}</span></div>` +
    (R.seg === 0 ? `<p class="vword"><b>${esc(v.t)}</b> ${sayB(v.t)} <span class="vpos">${esc(v.pos)}</span> ${esc(v.zh)}</p><p class="vex">${esc(v.ex)}</p>`
      : R.seg === 1 ? `<p class="vword"><span class="vpos">${esc(v.pos)}</span> <b class="vzh">${esc(v.zh)}</b> ${sayB(v.t)}</p><p class="hint">拼出這個字（已經給你第一個和最後一個字母）。${tipTxt}</p>`
        : `<p class="vex">${blank(v.ex)} ${sayB(v.ex)}</p><p class="hint">${esc(v.exZh)}<br>${tipTxt}</p>`);
  el.hidden = false;
  el.querySelectorAll(".say").forEach((b) => b.addEventListener("mousedown", (e) => { e.preventDefault(); say(b.dataset.say, b); }));
  el.querySelectorAll(".vtip").forEach((b) => b.addEventListener("mousedown", (e) => { e.preventDefault(); vocabHint(); TB.focus(); }));
}

function play(lv, seg = segDone(lv)) {
  $("#ls").previousElementSibling.textContent = `速度（${unitTxt(lv)}）`;
  cancelAnimationFrame(raf);
  if (TTS) speechSynthesis.cancel();
  const chOn = CH && CH.level === lv.id;
  $("#chBar").hidden = !chOn;
  if (chOn) $("#chBar").textContent = `⚔️ 挑戰：${CH.nick || "對方"} 在這一關打了 ${Math.round(CH.speed)} ${CH.unit || "WPM"}${CH.stars ? "、" + "★".repeat(CH.stars) : ""}，打贏他！`;
  show("play");
  if (seg >= lv.segs.length) seg = 0;
  const texts = lv.segs[seg], nSeg = lv.segs.length;
  R = { lv, seg, texts, rule: rule(), ty: null, lastKey: 0, part: 0, start: 0, ended: false, endT: 0, lastC: 0, pend: 0, combo: 0 };
  R.ty = new Typist(R.rule, (ty) => {
    if (R.part + 1 < texts.length) { R.part++; ty.setText(texts[R.part]); TB.build(); vocabPrompt(); return; }
    queueMicrotask(finish);
  });
  R.ty.setText(texts[0]);
  $("#lvName").textContent = lv.world ? `🌍 世界 Boss　${lv.name}` : (lv.news ? `📰 ${fmtDate(lv.news.date)}　${lv.name}` : lv.event ? `🎄 ${lv.name}` : lv.custom ? `✎ ${lv.name}` : `${lv.chapter.split("-")[1]}-${lv.index + 1}　${lv.name}`) + (nSeg > 1 ? `（第 ${seg + 1}/${nSeg} 段）` : "");
  $("#restart0").hidden = seg === 0;
  const code = lv.lang === "cpp" || lv.lang === "py", cjk = code && lv.texts.some((t) => /[\u3000-\u9fff\uff00-\uffef]/.test(t));
  $("#hint").textContent = (code ? "Tab 縮排（補到 4 的倍數）・" : "") + "Esc 重來這一關・不能貼上" + (cjk ? "・字串裡的中文要切回中文輸入法，打完再切回英數" : "");
  $("#lg").textContent = lv.world ? "×1" : `${lv.target}`;
  $("#lg").previousElementSibling.textContent = lv.world ? "傷害加成" : "三星目標";
  battle.reset({ boss: lv.boss, hp: lv.chars, outfit: ST.outfit, big: lv.big, snow: lv.event });
  battle.left = battle.shown = lv.chars - lv.segs.slice(0, seg).flat().reduce((a, t) => a + t.length, 0); // 前面幾段已經打掉的血
  if (lv.world) { battle.hp = Math.max(1, lv.world.hp); battle.left = battle.shown = lv.world.left; } // 世界 Boss：畫面上的血條是全部人共用的血
  $("#res").hidden = true; $("#box").classList.remove("end");
  TB.build(); TB.paint(); live(); vocabPrompt();
  frame();
  TB.focus();
  scrollTo({ top: 0 });
  TB.engage(); // 觸控裝置：叫出螢幕鍵盤，捲到看得到游標
}
function frame() {
  raf = requestAnimationFrame(() => {
    if (!R) return;
    battle.combo = R.combo;
    battle.draw(now());
    if (R.start && !R.ended) live();
    if (!R.ended || R.waiting || now() - Math.max(R.endedAt, battle.won || 0) < 1500) frame();
  });
}
function event(ev) {
  if (!R || R.ended) return;
  const t0 = now();
  if (!R.start) { R.start = t0; R.lastKey = t0; nudge(); } // 開始打：馬上告訴「大家正在打什麼」
  R.lastKey = t0;
  ev[0] = Math.round(t0 - R.start); R.endT = ev[0];
  const r = R.ty.apply(ev);
  if (r.rejected) toast(matchMedia("(pointer: coarse)").matches ? "一次湧進太多字，已擋下：手機請關掉鍵盤的「預測文字／建議字」，一個一個字母打" : "一次湧進太多字，已擋下");
  battle.key(t0);
  const c = R.ty.totalCorrect(), d = Math.max(0, c - R.lastC);
  R.lastC = Math.max(R.lastC, c);
  if (r.trip) { R.combo = 0; battle.miss(t0); }
  else if (d) {
    const before = R.combo; R.combo += d; R.pend += d;
    const crit = Math.floor(R.combo / 25) > Math.floor(before / 25);
    const nl = ev[1] === "i" && ev[2].includes("\n");
    if (R.pend >= 8 || nl || crit) { battle.damage(t0, d, R.pend, crit); R.pend = 0; }
    else battle.damage(t0, d, 0, false);
  }
  if (!R.ended) { TB.paint(); }
}
function live() {
  const ms = R.ended ? R.endT : R.start ? now() - R.start : 0;
  const s = summarize(R.ty, R.lv.lang, Math.max(1, ms));
  $("#ls").textContent = R.start ? Math.round(s.speed) : 0;
  $("#la").textContent = s.keys ? Math.round(s.acc * 100) + "%" : "100%";
  $("#lt").textContent = (ms / 1000).toFixed(1);
  if (R.lv.world) $("#lg").textContent = "×" + accBonus(s.keys ? s.acc : 1);
}

async function finish() {
  if (R.ended) return;
  const lv = R.lv;
  R.ended = true; R.endedAt = now(); $("#ta").blur(); $("#box").classList.add("end");
  nudge(); CROWD = null; // 打完了＝閒置；地圖上的人數重新讀
  if (R.pend) battle.damage(now(), 0, R.pend, false);
  live(); TB.paint();
  let sum = summarize(R.ty, lv.lang, Math.max(1, R.endT));
  if (lv.world) return bossFinish(lv, sum);
  const seg = R.seg, nSeg = lv.segs.length, last = seg === nSeg - 1;
  const prior = !ST.login ? (localSegs()[lv.id]?.parts || []).slice(0, seg) : [];
  const local = last ? starsOf(lv, nSeg > 1 && !ST.login ? mergeSums(lv.lang, [...prior, sum]) : sum) : 0;
  const prev = ST.stars[lv.id] || 0;
  let out = { stars: local, fish: 0, drops: [], flagged: false };
  $("#res").innerHTML = `<div class="res"><h2>結算中…</h2></div>`; $("#res").hidden = false;
  if (online) {
    const run = R; run.waiting = true;
    const r = await api("/api/quest/clear", { level: lv.id, rule: R.rule, seg, prior, events: R.ty.events.slice() });
    if (r.error) out.error = r.error; else out = r;
    run.waiting = false;
  }
  if (lv.vocab && seg > 0 && !out.error && !out.flagged) {
    // 錯字本：伺服器有回傳就用伺服器的判定；沒登入的存在這台電腦
    R.vMiss = [...new Set([...(R.vMiss || []), ...(out.vocabMiss || [])])];
    if (!ST.login) localReview(lv.vocab.items[seg].map((v) => v.id), new Set(out.vocabMiss || localMiss()));
  }
  if (!out.error && !out.flagged) rememberSpeed(lv.lang, out.part ? out.part.speed : out.speed ?? sum.speed);
  if (nSeg > 1 && !last && !out.error) {
    // 還有下一段：存檔（登入的人伺服器已經存了），顯示「繼續下一段」
    if (!out.flagged) { if (ST.login) ST.segs = { ...ST.segs, [lv.id]: seg + 1 }; else setLocalSeg(lv.id, { done: seg + 1, parts: [...prior, { correct: sum.correct, keys: sum.keys, errs: sum.errs, ms: Math.round(sum.ms) }] }); }
    if (!R || R.lv !== lv || !R.ended) return;
    return renderSegDone(lv, seg, nSeg, sum, out);
  }
  if (nSeg > 1 && !out.error) { if (ST.login) { const c = { ...ST.segs }; delete c[lv.id]; ST.segs = c; } else setLocalSeg(lv.id, null); if (out.speed != null) sum = { ...sum, speed: out.speed, acc: out.acc, ms: out.ms }; }
  if (ST.login && !out.error) { ST.stars[lv.id] = Math.max(prev, out.stars); if (typeof out.total === "number") ST.fish = out.total; out.drops.forEach((d) => ST.owned.push(d)); out.event?.gifts?.forEach((g) => g.item && ST.owned.push(g.item)); $("#fish").textContent = `🐟 ${ST.fish}`; }
  if (!ST.login && out.stars > prev) { ST.stars[lv.id] = out.stars; store.set(LOCAL, ST.stars); }
  if (!R || R.lv !== lv || !R.ended) return; // 等結果的時候已經離開這一關（進度照樣記下）
  out.events = R.ty.events.slice(); out.rule = R.rule; out.segTexts = R.texts; out.seg = seg;
  if (out.stars > 0) battle.win(now());
  renderResult(lv, sum, out, prev);
}

/** 分段關卡：打完一段（還沒到最後一段） */
/** 打字分析（跟一般練習同一套）：看剛剛這一局（分段的關卡只看這一段） */
function anlHTML(lv, label) {
  if (!R?.ty?.keys.length) return "";
  const A = analyze(R.ty, lv.lang, Math.max(1, R.endT));
  return `<details class="anl"><summary>📊 ${label}</summary>${analysisHTML(A, lv.lang, R.rule)}</details>`;
}
function renderSegDone(lv, seg, nSeg, sum, out) {
  $("#res").innerHTML = `<div class="res questres">
    <h2>${out.flagged ? "這一段不算" : `第 ${seg + 1} 段完成！`}</h2>
    <p>${out.flagged ? "這次的打字節奏不太像人打的，這一段要重打。" : `${esc(lv.boss.name)}還剩 ${lv.segs.slice(seg + 1).flat().reduce((a, t) => a + t.length, 0)} 點血。已經存檔，現在離開，下次會從第 ${seg + 2} 段接著打。`}</p>
    <div class="big"><div><small>這段的速度（${unitTxt(lv)}）</small><strong>${Math.round(sum.speed)}</strong></div>
      <div class="s"><small>正確率</small><strong>${Math.round(sum.acc * 100)}%</strong></div>
      <div class="s"><small>進度</small><strong>${out.flagged ? seg : seg + 1} / ${nSeg} 段</strong></div></div>
    ${!ST.login && !out.flagged ? `<p class="hint">沒登入：進度只存在這台電腦。</p>` : ""}
    ${anlHTML(lv, "這一段的打字分析")}
    <div class="btns">${out.flagged ? '<button class="main" id="bAgain" type="button">重打這一段</button>' : '<button class="main" id="bNextSeg" type="button">繼續下一段</button>'}<button id="bMap" type="button">回地圖</button></div></div>`;
  $("#bNextSeg")?.addEventListener("click", () => play(lv, seg + 1));
  $("#bAgain")?.addEventListener("click", () => play(lv, seg));
  $("#bMap").onclick = renderMap;
  quickRow($("#res"));
  $("#res").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
}
function nextLevel(lv) {
  if (lv.event) { const a = [...EVENT_LEVELS.values()], k = a.indexOf(lv); return [...a.slice(k + 1), ...a.slice(0, k)].find((x) => !ST.stars[x.id] && unlocked(x, ST.stars)) || null; } // 下一個還沒過的
  if (lv.news || lv.custom) return null;
  for (const is of ISLANDS) for (const ch of is.chapters) { const k = ch.levels.indexOf(lv); if (k >= 0) return ch.levels[k + 1] || is.chapters[is.chapters.indexOf(ch) + 1]?.levels[0] || null; }
  return null;
}
function renderResult(lv, sum, out, prev) {
  const s = out.stars, nx = nextLevel(lv);
  const canNext = nx && s > 0 && (!nx.login || ST.login);
  const it = learnItem(lv), spec = it ? { c: lv.lang, l: it.len, i: [BANK[lv.lang][it.len].indexOf(it)] } : null;
  const L = lv.quiz ? codeCard(lv.quiz, lv.quiz.from) : lv.event && lv.lang === "zh" ? { html: personLearn(lv.story), bind: bindNewsQuiz } : lv.event ? { html: newsLearn(lv.story), bind: bindNewsQuiz }
    : spec ? learnCard(spec, lv.lang, it.len) : lv.news ? { html: newsLearn(lv.news), bind: bindNewsQuiz } : lv.person ? { html: personLearn(lv.person), bind: bindNewsQuiz } : null;
  const why = s === 0 ? (out.flagged ? "這次的打字節奏不太像人打的，不算過關。" : "正確率要 85% 以上才算打倒怪物，再試一次！")
    : s === 1 ? "正確率 95% 以上就有第 2 顆星。" : s === 2 ? `速度到 ${lv.target} ${unitTxt(lv)} 就有第 3 顆星。` : "三顆星全拿！";
  $("#res").innerHTML = `<div class="res questres">
    <h2>${s ? `打倒${esc(lv.boss.name)}！` : `${esc(lv.boss.name)}還站著…`}</h2>
    <p class="bigstars" aria-label="${s} 顆星">${starsTxt(s)}</p><p>${why}${s > prev && prev ? `（原本 ${prev} 顆）` : ""}</p>
    <div class="big"><div><small>速度（${unitTxt(lv)}）</small><strong>${Math.round(sum.speed)}</strong></div>
      <div class="s"><small>正確率</small><strong>${Math.round(sum.acc * 100)}%</strong></div>
      <div class="s"><small>時間</small><strong>${(sum.ms / 1000).toFixed(1)} 秒</strong></div></div>
    ${out.error ? `<p class="nickrule">${esc(out.error)}</p>` : ""}
    ${ST.login ? (out.fish ? `<p class="gain">🐟 +${out.fish} 小魚乾（現在 ${ST.fish} 條）${out.streak ? `　🔥 連續 ${out.streak} 天` : ""}</p>` : s && s <= prev ? `<p class="hint">重打已經拿過的星星：每次 ${FISH.replay} 條小魚乾，每天最多 ${FISH.replayPerDay} 次。</p>` : "")
      : lv.custom ? `<p class="loginhint"><button type="button" class="link dologin">用 Google 登入</button>就能上這個題組的排行榜。</p>`
      : `<p class="loginhint"><button type="button" class="link dologin">用 Google 登入</button>就能拿小魚乾、換裝，進度也會存起來（第 2 章以後要登入）。</p>`}
    ${out.event ? `<p class="gain">🎄 ${out.event.added ? "你在全站的聖誕樹上點亮了一盞燈！" : "這一關今天已經點過燈了，明天可以再點一盞。"}現在全站 ${out.event.lights} 盞，你點了 ${out.event.mine} 盞。</p>${giftHTML(out.event.gifts)}` : lv.event && !ST.login && s ? `<p class="hint">登入之後過關，就能在全站的聖誕樹上點亮一盞燈。</p>` : ""}
    ${out.drops?.length ? `<div class="drop"><canvas id="dropCv" width="160" height="140"></canvas><p>獲得裝扮：<b>${esc(ITEM.get(out.drops[0]).name)}</b>！到「換裝」穿上它。</p></div>` : ""}
    ${canMakeVideo() && !out.flagged && !out.error ? `<div class="vid" id="vid"><button type="button" class="main" id="bVid">🎬 做成縮時影片</button><span class="hint">把剛剛的打怪過程做成幾秒的直式影片，可以分享到 IG 限時動態。</span></div>` : ""}
    ${CH && CH.level === lv.id && !out.error ? vsHTML(sum) : ""}
    ${!out.flagged && !out.error && out.events ? `<div class="chalbox" id="chal"><button type="button" id="bChal">⚔️ 挑戰朋友</button><span class="hint">產生這一關的連結，朋友打開就直接打同一關、跟你比。</span></div>` : ""}
    ${anlHTML(lv, lv.segs.length > 1 ? "打字分析（最後這一段）" : "打字分析")}
    ${LEVELS.has(lv.id) ? '<div class="board lvbd" id="lvBoard"><p class="empty">這一關的排行載入中…</p></div>' : ""}
    ${L ? L.html : ""}${lv.vocab ? vocabResult(lv) : ""}${lv.custom && !lv.vocab ? '<div class="board" id="setBoard"><p class="empty">排行榜載入中…</p></div>' : ""}
    <div class="btns">${canNext ? '<button class="main" id="bNext" type="button">下一關</button>' : ""}<button${canNext ? "" : ' class="main"'} id="bAgain" type="button">再打一次</button><button id="bMap" type="button">回地圖</button></div></div>`;
  if (out.drops?.length) { const c = $("#dropCv").getContext("2d"); c.imageSmoothingEnabled = false; drawDressed(c, 8, 0, 9, 0, { ...ST.outfit, [ITEM.get(out.drops[0]).slot]: out.drops[0] }); }
  if (lv.vocab) $("#res").querySelectorAll(".say").forEach((b) => b.addEventListener("click", () => say(b.dataset.say, b)));
  if (L) L.bind($("#res"), { answered: 0, correct: 0, skipped: 0, opened: 0, onAnswer: (ok) => ok && toast("答對了！") });
  if ($("#bVid")) $("#bVid").onclick = () => videoUI(lv, out);
  if ($("#bChal")) $("#bChal").onclick = () => challengeUI(lv, out, sum);
  $("#bAgain").onclick = () => play(lv);
  $("#bMap").onclick = renderMap;
  if (lv.news) $("#bMap").textContent = "回新聞列表";
  if (lv.event) $("#bMap").textContent = "回聖誕樹";
  if (lv.custom && !lv.vocab) { $("#bMap").textContent = "去冒險地圖"; showSetBoard(lv.custom.id); }
  if (canNext) $("#bNext").onclick = () => play(nx);
  if (LEVELS.has(lv.id)) levelBoardBox($("#lvBoard"), lv.id, "all");
  quickRow($("#res"));
  $("#res").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
}
/** 限時活動：這次剛拿到的全站目標禮物 */
function giftHTML(gifts) { return gifts?.length ? `<p class="gain">🎁 全站目標達成！你拿到${gifts.map((g) => esc(g.name)).join("、")}。</p>` : ""; }
/** 英文島結算：這個單元的單字表（這次拼錯的標出來） */
/** 查劍橋辭典（另開分頁） */
const dictA = (t) => `<a class="dict" href="${dictUrl(t)}" target="_blank" rel="noopener noreferrer" title="在劍橋辭典查 ${esc(t)}（另開分頁）">📖 劍橋</a>`;
function vocabResult(lv) {
  const miss = new Set(R?.vMiss || []), items = lv.vocab.items[0];
  return `<div class="learn"><h3>這個單元的字${miss.size ? `（拼錯 ${miss.size} 個，已收進錯字本）` : "（全部拼對！）"}</h3>
    <table class="lb vocab"><tbody>${items.map((v) => `<tr class="${miss.has(v.id) ? "miss" : ""}"><td><b>${esc(v.t)}</b> ${TTS ? `<button type="button" class="say" data-say="${esc(v.t)}" aria-label="念 ${esc(v.t)}">🔊</button>` : ""} ${dictA(v.t)}</td><td>${esc(v.pos)}</td><td>${esc(v.zh)}</td><td class="n">${miss.has(v.id) ? "✗" : "✓"}</td></tr>
      <tr class="ex"><td colspan="4"><div><small>例句</small>${esc(v.ex)}<span class="zh">${esc(v.exZh)}</span></div></td></tr>`).join("")}</tbody></table>
    <p class="hint"><small>${VOCAB_SOURCE}</small></p></div>`;
}
const unitTxt = (lv) => (lv.lang === "zh" ? "字/分" : "WPM");
/* ---------- 老師自訂題組（/t/編號） ---------- */
async function showSetBoard(id) {
  const b = online ? await api(`/api/set/${id}/board`) : { error: "離線" };
  const el = $("#setBoard"); if (!el) return;
  el.innerHTML = `<h4>這個題組的排行榜</h4>` + (b.error || !b.length ? `<p class="empty">${ST.login ? "還沒有人上榜（要過關才算）" : "登入的人過關後會上榜"}</p>`
    : `<table class="lb"><tbody>${b.map((x, i) => `<tr class="${x.me ? "me" : ""}"><td class="rk">${i + 1}</td><td>${esc(x.name)}${x.me ? "（你）" : ""}</td><td class="n">${Math.round(x.speed)}</td><td class="n">${starsTxt(x.stars)}</td></tr>`).join("")}</tbody></table>`);
}
const SET_PATH = /^\/t\/([0-9A-Za-z]{6})$/.exec(location.pathname);
async function playSet(id) {
  const s = await api("/api/set/" + id);
  if (s.error) { renderMap(); return toast(s.error); }
  document.title = `${s.title}｜喵打`;
  play(withSegs(customLevel(s)));
}
async function showNewsLearn(key) {
  const n = await api("/api/news/" + key);
  if (n.error) return toast(n.error);
  const ov = document.createElement("div");
  ov.className = "ov"; ov.id = "nlOv"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", n.title);
  ov.innerHTML = `<div class="panel nlpanel"><p class="hint">📰 ${fmtDate(n.date)}・${esc(n.topic)}</p><h2>${esc(n.title)}</h2>${newsLearn(n)}
    <div class="btns"><button type="button" class="main" id="nlPlay">再打一次</button><button type="button" id="nlClose">關閉</button></div></div>`;
  document.body.append(ov);
  const close = () => { if (TTS) speechSynthesis.cancel(); ov.remove(); document.removeEventListener("keydown", esc_); };
  const esc_ = (e) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", esc_);
  ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
  bindNewsQuiz(ov);
  $("#nlClose").onclick = close;
  $("#nlPlay").onclick = () => { close(); play(withSegs(newsLevel(n))); };
  $("#nlClose").focus({ preventScroll: true });
}
function bindNewsQuiz(root) {
  root.querySelectorAll(".say").forEach((b) => b.addEventListener("click", () => say(b.dataset.say, b, b.dataset.lang || "en-US")));
  root.querySelectorAll(".nq").forEach((fs) => fs.addEventListener("change", (e) => {
    const k = Number(e.target.value), a = Number(fs.dataset.a);
    fs.querySelectorAll("label").forEach((l, i) => { l.classList.toggle("right", i === a); l.classList.toggle("wrong", i === k && k !== a); });
    fs.querySelector(".why").hidden = false;
    fs.querySelectorAll("input").forEach((x) => { x.disabled = true; });
    toast(k === a ? "答對了！" : "再看一次文章找找看");
  }));
}
/* ---------- 縮時影片 ---------- */
/* ---------- 挑戰連結（/quest?ch=編號，用影片連結 vlinks 存：伺服器驗算過的那一局） ---------- */
let CH = null; // 正在接受的挑戰：{ level, nick, speed, stars, unit }
function vsHTML(sum) {
  const mine = Math.round(sum.speed), his = Math.round(CH.speed), who = CH.nick ? esc(CH.nick) : "對方";
  return `<p class="gain">⚔️ ${mine > his ? `你贏了 ${who}！` : mine === his ? `跟 ${who} 一樣快！` : `差一點，${who} 比你快 ${his - mine}。`}（你 ${mine}，${who} ${his} ${esc(CH.unit || "WPM")}）</p>`;
}
async function challengeUI(lv, out, sum) {
  const box = $("#chal");
  box.innerHTML = '<p class="hint">產生連結中…</p>';
  let r;
  try { const res = await fetch("/api/vlink", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "quest", level: lv.id, seg: out.seg || 0, stars: out.stars, rule: out.rule, events: out.events }) }); r = await res.json(); if (!res.ok) throw new Error(r.error); }
  catch (e) { box.innerHTML = `<p class="nickrule">做不出連結：${esc(e.message || "連不上伺服器")}</p>`; return; }
  const url = `${location.origin}/quest?ch=${r.id}`, name = lv.news || lv.event || lv.custom ? lv.name : `${lv.chapter.split("-")[1]}-${lv.index + 1} ${lv.name}`;
  const text = `我在喵打「${name}」打了 ${Math.round(sum.speed)} ${unitTxt(lv)}，你打得贏嗎？`;
  box.innerHTML = `<p><b>挑戰連結</b>（${r.days} 天內有效）：<input type="text" readonly value="${esc(url)}" aria-label="挑戰連結" class="chalurl"></p>
    <p class="row"><button type="button" id="cCopy">複製連結</button>${navigator.share ? '<button type="button" id="cShare">分享…</button>' : ""}<button type="button" id="cQr">📱 QR code</button></p><div class="qrbox" hidden></div>`;
  box.querySelector(".chalurl").addEventListener("focus", (e) => e.target.select());
  $("#cCopy").onclick = async () => { try { await navigator.clipboard.writeText(`${text} ${url}`); toast("已複製，貼給朋友吧！"); } catch { box.querySelector(".chalurl").select(); toast("請按 Ctrl+C 複製"); } };
  if ($("#cShare")) $("#cShare").onclick = () => navigator.share({ title: "喵打挑戰", text, url }).catch(() => {});
  $("#cQr").onclick = async () => { const q = box.querySelector(".qrbox"); const { qrSVG } = await import("/qr.js"); q.innerHTML = qrSVG(url, 200); q.hidden = false; };
}
/** 直接打某一關：/quest?lv=關卡、/quest?ch=挑戰編號、/quest?boss（影片和挑戰連結用） */
async function openLevel(id) {
  if (id === "boss") { island = "boss"; return renderMap(); }
  const nm = /^news-(.+)$/.exec(id); if (nm) { island = "news"; return playNews(nm[1]); } // 打完「回新聞列表」回到新聞
  const sm = /^set-(.+)$/.exec(id); if (sm) return playSet(sm[1]);
  const vl = customVocabLevel(id) || reviewLevel(id); if (vl) { island = "en"; return play(vl); }
  if (EVENT_LEVELS.has(id)) {
    if (!EVT.open) { renderMap(); return toast("這個活動已經結束了"); }
    island = "xmas"; const e = EVENT_LEVELS.get(id);
    if (!unlocked(e, ST.stars)) { renderMap(); return toast(`先過任意 ${e.anyN} 關，再來挑戰 Boss`); }
    return play(e);
  }
  const lv = LEVELS.get(id);
  if (!lv) { renderMap(); return toast("找不到這一關"); }
  island = lv.island;
  if (lv.login && !ST.login) { renderMap(); toast("這一關要登入才能玩"); return askLogin("（這一關要登入才能玩）"); }
  if (!unlocked(lv, ST.stars)) { renderMap(); return toast("這一關還沒解鎖：先把前面的關卡打過（1 顆星就可以）"); }
  play(lv);
}
async function startFromUrl() {
  const q = new URLSearchParams(location.search);
  if (q.has("ch")) {
    const v = await api("/api/vlink/" + encodeURIComponent(q.get("ch")));
    if (v.error || !v.level) { renderMap(); return toast("這個挑戰連結不存在或已經過期（7 天）"); }
    CH = { level: v.level, nick: v.nick, speed: v.speed || 0, stars: v.stars, unit: v.unit };
    toast(`${v.nick || "有人"} 在這一關打了 ${Math.round(v.speed || 0)} ${v.unit || "WPM"}，打贏他！`);
    return openLevel(v.level);
  }
  if (q.has("lv")) return openLevel(q.get("lv"));
  if (q.has("boss")) return openLevel("boss");
  if (q.has("map")) return openMap(q.get("map"));
  return false;
}
function videoUI(lv, out) {
  const title = lv.news ? `📰 ${fmtDate(lv.news.date)} ${lv.name}` : lv.event ? `🎄 ${lv.name}` : lv.custom ? `✎ ${lv.name}` : `${lv.chapter.split("-")[1]}-${lv.index + 1} ${lv.name}`;
  videoPanel($("#vid"), { scene: "battle", snow: !!lv.event, lang: lv.lang, texts: out.segTexts || lv.texts, boss: lv.boss, big: lv.big, rule: out.rule, events: out.events, outfit: ST.outfit, nick: ME.user?.nick || "", stars: out.stars, unit: unitTxt(lv), title }, {
    link: { kind: "quest", level: lv.id, seg: out.seg || 0, stars: out.stars, rule: out.rule, events: out.events }, toast, file: `meow-type-${lv.id}`,
    shareText: `我在喵打打倒了${lv.boss.name}！你打得贏嗎？ ${location.origin}/quest?lv=${encodeURIComponent(lv.id)}`,
  });
}
$("#restart0").onclick = () => { if (R) play(R.lv, 0); };
$("#back").onclick = () => { R = null; cancelAnimationFrame(raf); nudge(); renderMap(); };

/* ---------- 換裝與圖鑑 ---------- */
function bossOf(levelId) { if (EVENT_LEVELS.has(levelId)) return "2026 聖誕活動的雪怪"; if (String(levelId).startsWith("boss:")) return `世界 Boss「${BOSS.get(levelId.slice(5))?.name || ""}」`; const lv = LEVELS.get(levelId); return lv ? `${lv.chapter.split("-")[1]}-${lv.index + 1} ${lv.boss.name}` : ""; }
/* 每隻貓各自換裝：先選貓，再選部位。一件配件同時只能穿在一隻貓身上，換給別隻貓穿時會自動從原本那隻脫下 */
const CL = { cat: null, slot: "hat", filt: "all" };
const furName = (f) => ITEM.get(f)?.name || "貓";
const ownSet = () => new Set([...ST.owned, ...ITEMS.filter((x) => x.price === 0).map((x) => x.id)]);
const myCats = () => { const own = ownSet(); return ITEMS.filter((x) => x.slot === "fur" && own.has(x.id)).map((x) => x.id); };
/** 某隻貓的整套裝扮 */
const catOutfit = (f) => ({ fur: f, ...(ST.cats?.[f] || {}) });
/** 這件配件現在穿在哪隻貓身上 */
const wornBy = (id) => Object.keys(ST.cats || {}).find((f) => Object.values(ST.cats[f]).includes(id)) || null;
function renderCloset() {
  show("closet");
  const own = ownSet(), cats = myCats(), main = ST.main || ST.outfit?.fur || "fur-orange";
  if (!ST.login) ST.cats = {};
  if (!cats.includes(CL.cat)) CL.cat = main;
  const cat = CL.cat, out = catOutfit(cat);
  const pv = $("#preview").getContext("2d"); pv.imageSmoothingEnabled = false; pv.clearRect(0, 0, 224, 196);
  drawDressed(pv, 0, 0, 14, 0, ST.login ? out : ST.outfit);
  const isMain = cat === main;
  $("#closetHint").innerHTML = ST.login
    ? `<b class="clname">${esc(furName(cat))}${isMain ? '<span class="mainbadge">⭐ 主貓</span>' : ""}</b>
      ${isMain ? `<span class="hint">主貓會出現在一般練習的跑道、分享圖片、縮時影片和冒險的戰鬥裡。</span>` : `<button type="button" class="main" data-main="${cat}">⭐ 設為主貓</button><span class="hint">主貓會出現在一般練習、分享圖片和戰鬥裡。</span>`}
      <span class="hint">🐟 ${ST.fish} 條小魚乾。打倒 Boss 會掉落特別的裝扮，其他用小魚乾買。一件配件同時只能穿在一隻貓身上。</span>`
    : `<button type="button" class="link dologin">用 Google 登入</button>才能收集和換裝。`;
  const tabs = SLOTS.map(([slot, name]) => { const all = ITEMS.filter((x) => x.slot === slot); return [slot, name, all.filter((x) => own.has(x.id)).length, all.length]; });
  const list = ITEMS.filter((x) => x.slot === CL.slot && (CL.filt === "all" || (CL.filt === "mine" ? own.has(x.id) : !own.has(x.id))));
  $("#slots").innerHTML = (ST.login ? `<h3>我的貓（${cats.length} 隻）<small class="hint">點一隻貓幫牠換裝</small></h3><div class="catpick" role="group" aria-label="選要換裝的貓">${cats.map((f) => `<button type="button" data-cat="${f}" aria-pressed="${f === cat}"><canvas width="64" height="56" data-pick="${f}" aria-hidden="true"></canvas><span>${esc(furName(f))}${f === main ? " ⭐" : ""}</span></button>`).join("")}</div>` : "")
    + `<div class="seg cltabs" role="group" aria-label="部位">${tabs.map(([slot, name, h, n]) => `<button type="button" data-slot="${slot}" aria-pressed="${slot === CL.slot}">${slot === "fur" ? "貓（毛色）" : name}<small>（${h}/${n}）</small></button>`).join("")}</div>
    <div class="seg clfilt" role="group" aria-label="篩選">${[["all", "全部"], ["mine", "已擁有"], ["buy", "還沒有"]].map(([k, t]) => `<button type="button" data-filt="${k}" aria-pressed="${CL.filt === k}">${t}</button>`).join("")}</div>
    <div class="items">${list.map((it) => itemCard(it, own, cat, out)).join("") || '<p class="empty">沒有符合的東西</p>'}</div>`;
  document.querySelectorAll("#slots canvas[data-it]").forEach((cv) => {
    const it = ITEM.get(cv.dataset.it), c = cv.getContext("2d"); c.imageSmoothingEnabled = false;
    const o = it.slot === "fur" ? { fur: it.id } : { fur: cat, [it.slot]: it.id };
    drawDressed(c, 0, 0, 6, 0, o, cv.dataset.has === "1" || it.price ? {} : { tint: "#8a7d70" });
  });
  document.querySelectorAll("#slots canvas[data-pick]").forEach((cv) => { const c = cv.getContext("2d"); c.imageSmoothingEnabled = false; drawDressed(c, 0, 0, 4, 0, catOutfit(cv.dataset.pick)); });
}
function itemCard(it, own, cat, out) {
  const has = own.has(it.id), slot = it.slot;
  const on = slot === "fur" ? it.id === cat : out[slot] === it.id;
  const by = slot !== "fur" && has ? wornBy(it.id) : null;
  let act = "", note = "";
  if (ST.login) {
    if (slot === "fur") act = has ? (on ? '<span class="on">正在換裝</span>' : `<button type="button" data-cat="${it.id}">幫牠換裝</button>`) : `<button type="button" data-buy="${it.id}"${ST.fish < it.price ? " disabled" : ""}>🐟 ${it.price} 買</button>`;
    else if (has) act = on ? `<button type="button" data-off="${slot}">脫下</button>` : `<button type="button" class="main" data-wear="${it.id}">${by ? "換給這隻穿" : "穿上"}</button>`;
    else if (it.price) act = `<button type="button" data-buy="${it.id}"${ST.fish < it.price ? " disabled" : ""}>🐟 ${it.price} 買</button>`;
    if (by && by !== cat) note = `<small class="by">${esc(furName(by))}穿著</small>`;
  }
  const how = slot === "fur" ? (has ? "已擁有（一隻貓）" : `🐟 ${it.price}・買了就多一隻貓`) : has ? "已擁有" : it.from?.startsWith("event:") ? "2026 聖誕活動：全站點亮 100 盞燈" : it.from ? `打倒 ${esc(bossOf(it.from))} 取得` : `🐟 ${it.price}`;
  return `<div class="item${has ? "" : " no"}${on ? " worn" : ""}"><canvas width="96" height="84" data-it="${it.id}" data-has="${has ? 1 : 0}"></canvas><b>${esc(it.name)}</b>
    <small>${how}</small>${note}${act}</div>`;
}
async function wear(body, msg) {
  const r = await api("/api/quest/wear", body);
  if (r.error) return toast(r.error);
  Object.assign(ST, { outfit: r.outfit, main: r.main, cats: r.cats });
  const mv = r.moved?.[0];
  toast(mv ? `「${ITEM.get(mv.item).name}」從${furName(mv.from)}身上脫下來，換給${furName(body.cat)}穿了` : msg);
  renderCloset();
}
$("#closet").addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.slot) { CL.slot = d.slot; return renderCloset(); }
  if (d.filt) { CL.filt = d.filt; return renderCloset(); }
  if (d.cat) { CL.cat = d.cat; return renderCloset(); }
  if (d.main) return wear({ main: d.main }, `${furName(d.main)}是主貓了！`);
  if (d.buy) {
    const it = ITEM.get(d.buy);
    if (!confirm(`用 ${it.price} 條小魚乾買「${it.name}」？`)) return;
    const r = await api("/api/quest/buy", { item: it.id });
    if (r.error) return toast(r.error);
    Object.assign(ST, r); $("#fish").textContent = `🐟 ${ST.fish}`;
    if (it.slot === "fur") CL.cat = it.id;
    toast(it.slot === "fur" ? `${it.name}來到你家了！現在可以幫牠換裝` : `買到了「${it.name}」！`);
    return renderCloset();
  }
  const o = { ...(ST.cats?.[CL.cat] || {}) };
  if (d.wear) o[ITEM.get(d.wear).slot] = d.wear;
  else if (d.off) delete o[d.off];
  else return;
  wear({ cat: CL.cat, outfit: o }, d.wear ? `${furName(CL.cat)}換上「${ITEM.get(d.wear).name}」` : "脫下來了");
});
$("#goCloset").onclick = renderCloset;
$("#back2").onclick = renderMap;
/* ---------- 貓窩（client/den.js） ---------- */
const den = () => openDen({ show, api, toast, ST });
$("#goDen").onclick = den;
$("#back3").onclick = renderMap;
addEventListener("resize", () => { if (R && !$("#play").hidden) TB.paint(); });

/* ---------- 開始 ---------- */
(async () => {
  await Promise.all([loadMe(), loadState(), loadEvent()]); // 同時讀，不要一個等一個
  if (evPreview) island = "xmas";
  const fromUrl = /[?&](ch|lv|boss|map)\b/.test(location.search);
  if (SET_PATH) { await playSet(SET_PATH[1]); askLogin("（登入才會上這個題組的排行榜）"); }
  else if (fromUrl) { await startFromUrl(); history.replaceState(null, "", "/quest"); }
  else { renderMap(); askLogin("（沒登入只能玩第 1 章）"); }
  if (ST.login && island !== "boss" && !SET_PATH) api("/api/boss").then((r) => { if (r.rewards?.length) toast("🌍 世界 Boss 被打倒了！到「世界 Boss」收下獎勵"); });
  window.__mtReady = true;
})();
onLogin(async () => { await loadState(); if (!$("#map").hidden) renderMap(); else if (!$("#closet").hidden) renderCloset(); else if (!$("#den").hidden) den(); if (ME.user) toast("登入了！進度和小魚乾會存在你的帳號"); });

/* ---------- 大家正在打什麼（client/online.js） ---------- */
// 正在打（開始打了、還沒打完、60 秒內有按鍵）才回報；地圖、結算畫面都算閒置
setDoing(() => (R && R.start && !R.ended && now() - R.lastKey < 60000 ? (R.lv.world ? { kind: "boss" } : { kind: "quest", level: R.lv.id }) : null));
/** 打開某一章（或每日新聞、英文島）的地圖，捲到那一章 */
function openMap(id) {
  if (R && !R.ended && R.start && !confirm("要離開這一關嗎？")) return;
  R = null; cancelAnimationFrame(raf);
  const ch = ISLANDS.flatMap((is) => is.chapters.map((c) => ({ is, c }))).find((x) => x.c.id === id);
  island = id === "news" || id === "xmas" ? id : ch ? ch.is.id : ISLANDS.some((is) => is.id === id) ? id : island;
  store.set("mt-adv-island", island);
  renderMap();
  const el = ch && document.getElementById("ch-" + id);
  if (el) {
    if (el.tagName === "DETAILS") el.open = true;
    el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
  }
}
onPick((g) => {
  const m = /^\/quest\?map=(.+)$/.exec(g.go || "");
  if (m) { openMap(decodeURIComponent(m[1])); return true; }
  if (g.kind === "boss") { if (R && !R.ended && R.start && !confirm("要離開這一關嗎？")) return true; R = null; cancelAnimationFrame(raf); island = "boss"; renderMap(); return true; }
  return false;
});

/* ---------- 地圖上的人數：每章「🐾 N 人在這裡」、每關「M 人過關」（伺服器快取 1 分鐘） ---------- */
let CROWD = null, crowdAt = 0, crowdLoading = false;
async function loadCrowd() {
  if (!online || crowdLoading || (CROWD && Date.now() - crowdAt < 60000)) return;
  crowdLoading = true;
  const r = await api("/api/quest/crowd");
  crowdLoading = false;
  if (r.error) return;
  CROWD = r; crowdAt = Date.now();
  fillCrowd();
}
function fillCrowd() {
  if (!CROWD) return;
  document.querySelectorAll("[data-crowd]").forEach((el) => { const n = CROWD.chapters[el.dataset.crowd] || 0; el.hidden = !n; el.textContent = n ? `🐾 ${n} 人在這裡` : ""; el.title = "最遠進度停在這一章的登入玩家"; });
  document.querySelectorAll("[data-lvc]").forEach((el) => {
    const n = CROWD.levels[el.dataset.lvc] || 0, k = CROWD.mine?.[el.dataset.lvc];
    el.innerHTML = n ? `${n} 人過關${k ? `・<b>我第 ${k} 名</b>` : ""}` : "";
  });
  document.querySelectorAll("[data-lvb]").forEach((b) => { b.hidden = !CROWD.levels[b.dataset.lvb]; });
}

/* ---------- 冒險模式排行榜：進度榜（星星數）、成績榜（每一關） ---------- */
const QB = { type: "progress", island: "all", p: "week", level: "" };
const ISL = ISLANDS.filter((is) => is.open);
const lvLabel = (lv) => (lv.vocab ? `Unit ${lv.index + 1} ${lv.name}` : `${lv.chapter.split("-")[1]}-${lv.index + 1} ${lv.name}`);
const boardRule = (b) => (b.type === "progress"
  ? (b.p === "week" ? "本週（台灣時間週一 00:00 起）新拿到的星星數；同分時先拿到的排前面。每週一重新開始，新同學也有機會上榜！" : "到現在的總星星數；同分時先達到的排前面。")
  : (b.by === "acc" ? "每人最好的一次。單字關卡的星星看拼得對不對，所以先比正確率、再比速度（正確率 90% 以上才算）。" : "每人最好的一次，比速度（正確率 90% 以上、節奏正常才算）。"));
function boardTableHTML(b, short = false) {
  const unit = b.type === "level" ? unitTxt(LEVELS.get(b.level)) : "";
  const rows = short ? b.rows.slice(0, 5) : b.rows;
  const me = b.me ? (rows.some((r) => r.me) && !short ? "" : `<p class="qbme">你是第 ${b.me.rank} 名（共 ${b.total} 人）${b.type === "progress" ? `・${b.me.stars} 顆星` : `・${Math.round(b.me.speed)} ${unit}・${Math.round(b.me.acc * 100)}%`}</p>`)
    : `<p class="qbme">${ST.login ? (b.type === "progress" ? (b.p === "week" ? "你這週還沒拿到新的星星。" : "你還沒有星星。") : "你還沒上這一關的榜（正確率 90% 以上過關就會上榜）。") : `<button type="button" class="link dologin">用 Google 登入</button>的人才會上榜。`}</p>`;
  if (!rows.length) return `<p class="empty">${b.p === "week" ? "這週還沒有人上榜，搶第一！" : "還沒有人上榜。"}</p>${me}`;
  return `<table class="lb"><thead><tr><th>名次</th><th>暱稱</th>${b.type === "progress" ? '<th class="n">星星</th>' : `<th class="n">速度（${unit}）</th><th class="n">正確率</th>`}</tr></thead><tbody>${rows.map((r) => `<tr class="${r.me ? "me" : ""}"><td class="rk">${r.rank}</td><td>${esc(r.name)}${r.me ? "（你）" : ""}</td>${b.type === "progress" ? `<td class="n">★ ${r.stars}</td>` : `<td class="n">${Math.round(r.speed)}</td><td class="n">${Math.round(r.acc * 100)}%</td>`}</tr>`).join("")}</tbody></table>${me}`;
}
/** 結算畫面：這一關的排行（前 5 名＋我的名次） */
async function levelBoardBox(el, level, p) {
  if (!el) return;
  const b = online ? await api(`/api/quest/board?type=level&level=${encodeURIComponent(level)}&p=${p}`) : { error: "要連上伺服器" };
  if (!el.isConnected) return;
  if (b.error) { el.innerHTML = `<p class="empty">${esc(b.error)}</p>`; return; }
  el.innerHTML = `<h4>🏆 這一關的排行</h4><div class="seg" role="group" aria-label="時間範圍">${[["week", "本週"], ["all", "全部"]].map(([v, t]) => `<button type="button" data-p="${v}" aria-pressed="${p === v}">${t}</button>`).join("")}</div>
    ${boardTableHTML(b, true)}<p class="qbrule">${boardRule(b)}</p><button type="button" class="lvbtn" id="lvBoardAll">看完整排行</button>`;
  el.querySelectorAll("[data-p]").forEach((x) => x.addEventListener("click", () => levelBoardBox(el, level, x.dataset.p)));
  el.querySelector("#lvBoardAll").onclick = () => openBoard({ type: "level", level, p });
}
/** 🏆 排行榜（可切換進度／成績、島、本週／全部） */
function openBoard(opt = {}) {
  Object.assign(QB, opt);
  if (QB.type === "level") { const lv = LEVELS.get(QB.level); if (lv) QB.island = lv.island; }
  if (QB.type === "level" && !LEVELS.has(QB.level)) { const is = ISL.find((x) => x.id === QB.island) || ISL[0]; QB.island = is.id; QB.level = is.chapters[0].levels[0].id; }
  document.querySelector("#qbOv")?.remove();
  const ov = document.createElement("div");
  ov.className = "ov"; ov.id = "qbOv"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "冒險模式排行榜");
  ov.innerHTML = `<div class="panel qbpanel"><h2>🏆 冒險模式排行榜</h2><div id="qbCtl"></div><div id="qbBody"><p class="empty">載入中…</p></div><div class="btns"><button type="button" id="qbClose">關閉</button></div></div>`;
  document.body.append(ov);
  const close = () => { ov.remove(); document.removeEventListener("keydown", onKey); $("#goBoard")?.focus(); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
  ov.querySelector("#qbClose").onclick = close;
  ov.querySelector("#qbCtl").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-k]"); if (!b) return;
    QB[b.dataset.k] = b.dataset.v;
    if (b.dataset.k === "island" && QB.type === "level") { const is = ISL.find((x) => x.id === QB.island) || ISL[0]; if (LEVELS.get(QB.level)?.island !== is.id) QB.level = is.chapters[0].levels[0].id; }
    if (b.dataset.k === "type" && QB.type === "level") { if (QB.island === "all") QB.island = ISL[0].id; if (LEVELS.get(QB.level)?.island !== QB.island) QB.level = (ISL.find((x) => x.id === QB.island) || ISL[0]).chapters[0].levels[0].id; }
    drawBoard();
  });
  ov.querySelector("#qbCtl").addEventListener("change", (e) => { if (e.target.id === "qbLevel") { QB.level = e.target.value; drawBoard(); } });
  drawBoard();
  ov.querySelector("#qbCtl button[aria-pressed=true]")?.focus();
}
async function drawBoard() {
  const ctl = $("#qbCtl"); if (!ctl) return;
  const seg = (k, opts, label) => `<div class="seg" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button type="button" data-k="${k}" data-v="${v}" aria-pressed="${QB[k] === v}">${t}</button>`).join("")}</div>`;
  const isl = QB.type === "level" ? ISL : [{ id: "all", name: "全部島" }, ...ISL];
  const is = ISL.find((x) => x.id === QB.island);
  ctl.innerHTML = `<div class="qbrow">${seg("type", [["progress", "進度榜（星星）"], ["level", "成績榜（每一關）"]], "排行榜種類")}${seg("p", [["week", "本週"], ["all", "全部"]], "時間範圍")}</div>
    <div class="qbrow">${seg("island", isl.map((x) => [x.id, x.name]), "島")}</div>
    ${QB.type === "level" && is ? `<div class="qbrow"><label for="qbLevel" class="sr">關卡</label><select id="qbLevel">${is.chapters.map((ch) => `<optgroup label="${esc(ch.name)}">${ch.levels.map((lv) => `<option value="${lv.id}"${lv.id === QB.level ? " selected" : ""}>${esc(lvLabel(lv))}</option>`).join("")}</optgroup>`).join("")}</select></div>` : ""}`;
  const want = JSON.stringify(QB);
  const url = QB.type === "level" ? `/api/quest/board?type=level&level=${encodeURIComponent(QB.level)}&p=${QB.p}` : `/api/quest/board?type=progress&island=${QB.island}&p=${QB.p}`;
  const b = online ? await api(url) : { error: "要連上伺服器" };
  if (!$("#qbBody") || JSON.stringify(QB) !== want) return;
  $("#qbBody").innerHTML = b.error ? `<p class="empty">${esc(b.error)}</p>` : boardTableHTML(b) + `<p class="qbrule">${boardRule(b)}${ST.login ? "" : "要登入才會上榜。"}暱稱被標記不雅的不會顯示出來。</p>`;
}
$("#goBoard").onclick = () => openBoard();
