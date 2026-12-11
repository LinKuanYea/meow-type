// 個人頁：只有登入的本人看得到自己的練習歷史
import { CAT_NAME, LEN_NAME, CATS } from "/shared/bank.js";
import { MODE_NAME } from "/shared/modes.js";
import { TIERS, TIER_MIN, tierInfo } from "/shared/rank.js";
import { streakOf, twDate } from "/shared/news.js";
import { unitOf } from "/shared/judge.js";
import { esc } from "/shared/analyze.js";
import { login, logout } from "/account.js";

const $ = (s) => document.querySelector(s);
const setName = (c, l, m) => `${CAT_NAME[c] || c}・${LEN_NAME[l] || l}・${MODE_NAME[m] || m}`;
const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } } };

/* ---------- 打字段位（門檻在 shared/rank.js）：best＝{ cpp: 最好速度, … }；streak＝今日挑戰連續參加天數 ---------- */
// touch＝{ cpp: true, … }：最好的那次是觸控打的（段位不分輸入方式、取最快的，這裡註明一下）
function tiersHTML(best, streak, note, touch = {}) {
  const card = (c) => {
    const b = best[c], t = tierInfo(c, b);
    if (!t) return `<div><small>${CAT_NAME[c]}</small><strong><span class="tier tnone">未定段</span></strong><span class="hint">打一局正確率 90% 以上的就會定段</span></div>`;
    return `<div><small>${CAT_NAME[c]}</small><strong><span class="tier t${t.i}">${t.icon}<i>${t.name}</i></span></strong>
      <span class="hint">最好 ${Math.round(b)} ${unitOf(c)}${touch[c] ? "（📱 觸控）" : ""}${t.next ? `・再快 ${t.next.need} 升 ${t.next.icon}${t.next.name}` : "・最高段位"}</span></div>`;
  };
  return `<section class="band2 board"><div class="bh"><h2>打字段位</h2><span class="hint">📅 今日挑戰連續參加 <b>${streak} 天</b></span></div>
    <div class="tiers">${CATS.map(card).join("")}</div>
    <p class="hint">${note} 門檻：程式、英文 ${TIERS.map((x, i) => `${x.icon}${x.name} ${TIER_MIN.wpm[i]}`).slice(1).join("・")} WPM；中文 ${TIERS.map((x, i) => `${x.icon}${x.name} ${TIER_MIN.zh[i]}`).slice(1).join("・")} 字/分。</p></section>`;
}
const localTiers = () => tiersHTML(store.get("mt-tier-best", {}), streakOf(store.get("mt-daily-days", []), twDate()), "這是這個瀏覽器的紀錄（沒登入）。",
  Object.fromEntries(Object.entries(store.get("mt-tier-input", {})).map(([c, i]) => [c, i === "touch"])));
const tw = (ts) => { const d = new Date(ts); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const fmtTime = (ts) => { const d = new Date(ts); return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const pct = (x) => (x == null ? "—" : Math.round(x * 100) + "%");
let tt;
function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("show"), 1800); }

/* ---------- 給你的建議：把所有練習加起來看（打完一局的建議只看那一局） ---------- */
const CN = (c) => CAT_NAME[c] || c;
function overallTips(d) {
  const L = [];
  for (const e of d.errors) {
    if (e.n < 3 || !e.keys) continue;
    const per = (x) => (x / e.keys) * 100, all = per(e.errs), code = e.c === "cpp" || e.c === "py";
    const kinds = [["width", e.c === "zh" ? "全形／半形（中文標點要用全形）" : "全形／半形（程式和英文的符號要用半形，打之前先把輸入法切到英數）"],
      ["indent", "縮排（每多一層多 4 個空白，可以直接按 Tab）"], ["semi", "分號（C++ 每個敘述最後都要有 ;）"], ["kase", "大小寫（程式裡 Cout 和 cout 是不同的字）"], ["enter", "換行（一行打完記得按 Enter）"]]
      .filter(([k]) => (k !== "indent" || code) && (k !== "semi" || e.c === "cpp") && (k !== "kase" || e.c !== "zh"))
      .map(([k, t]) => [t, e[k] || 0]).filter(([, n]) => n >= 3 && n / Math.max(1, e.errs) >= 0.2).sort((a, b) => b[1] - a[1]);
    if (kinds.length) L.push([`${CN(e.c)}：錯最多的是${kinds[0][0].split("（")[0]}`, `佔了你${CN(e.c)}錯誤的 ${Math.round((kinds[0][1] / Math.max(1, e.errs)) * 100)}%。${kinds[0][0].includes("（") ? kinds[0][0].split("（")[1].replace("）", "") + "。" : ""}`]);
    if (all > 8) L.push([`${CN(e.c)}：每 100 個按鍵錯 ${all.toFixed(1)} 次`, "先放慢、打準，正確率到 95% 以上再加速；一直倒退修會比慢慢打準更慢。"]);
    else if (e.backs && per(e.backs) > 12) L.push([`${CN(e.c)}：倒退鍵用得很多`, `大約每 ${Math.round(100 / per(e.backs))} 個按鍵就刪一次。眼睛看著要打的下一個字，不要看鍵盤。`]);
  }
  // 速度有沒有進步：同一個題庫，最早 10 局 vs 最近 10 局
  for (const c of [...new Set(d.trend.map((x) => x.c))]) {
    const t = d.trend.filter((x) => x.c === c);
    if (t.length < 15) continue;
    const avg = (a) => a.reduce((x, y) => x + y.speed, 0) / a.length, a0 = avg(t.slice(0, 10)), a1 = avg(t.slice(-10)), u = unitOf(c);
    if (a1 > a0 * 1.1) L.push([`${CN(c)}：進步了 ${Math.round(a1 - a0)} ${u}`, `最早 10 局平均 ${Math.round(a0)}，最近 10 局平均 ${Math.round(a1)}。照這樣練下去！`]);
    else if (a1 < a0 * 1.03) L.push([`${CN(c)}：速度最近卡住了（平均 ${Math.round(a1)} ${u}）`, "可以換長一點的題目、試試 1 分鐘模式，或用打完一局的「針對弱點練習」專門練常錯的字。"]);
  }
  if (d.total.done >= 5 && !d.total.week) L.push(["這 7 天都沒練", "打字是熟能生巧，每天 5 分鐘比一週一次 1 小時有用。"]);
  if (!L.length && d.total.done) L.push(["目前沒有明顯的弱點", "正確率和錯誤都還不錯。可以挑戰長一點的題目，或去冒險模式打 Boss。"]);
  return L.slice(0, 6);
}
/* ---------- 冒險模式 ---------- */
function questHTML(q) {
  if (!q) return "";
  const bar = (a, b) => `<div class="mbar" role="img" aria-label="${a} / ${b}"><span style="width:${b ? Math.round((a / b) * 100) : 0}%"></span></div>`;
  const st = (n) => "★".repeat(n) + "☆".repeat(3 - n);
  return `<section class="band2 board"><div class="bh"><h2>冒險模式</h2><a href="/quest">去冒險 →</a></div>
    <div class="big"><div><small>小魚乾</small><strong>🐟 ${q.fish}</strong></div><div class="s"><small>裝扮</small><strong>${q.items} / ${q.itemsTotal}</strong></div>
      <div class="s"><small>貓窩家具</small><strong>${q.den} 件</strong></div><div class="s"><small>過關次數</small><strong>${q.runs}</strong></div></div>
    <div class="isl">${q.islands.map((is) => `<div><h3>${esc(is.name)}</h3>
      <p>過關 ${is.cleared} / ${is.levels} 關　★ ${is.stars} / ${is.maxStars}　Boss ${is.bosses} / ${is.chapters}</p>${bar(is.stars, is.maxStars)}
      <p class="hint">${is.next ? `下一關：<a href="/quest?lv=${encodeURIComponent(is.next.id)}">${esc(is.next.name)}</a>` : is.cleared === is.levels ? "全部過關了！" : ""}</p></div>`).join("")}
      <div><h3>📰 每日新聞</h3><p>打完 ${q.news.done} 篇　在當天打完的天數 ${q.news.days} 天</p><p>${q.news.streak ? `🔥 連續 ${q.news.streak} 天` : '<span class="hint">今天打一篇就開始連續天數</span>'}</p></div>
      ${q.boss ? `<div><h3>🌍 世界 Boss</h3><p>參戰 ${q.boss.weeks} 週　總傷害 ${q.boss.dmg}${q.boss.chase ? `（追擊 ${q.boss.chase}）` : ""}</p><p>拿到獎勵 ${q.boss.rewards} 次${q.boss.bestRank ? `　最好第 ${q.boss.bestRank} 名` : ""}</p></div>` : ""}
      ${q.sets ? `<div><h3>✎ 老師的題組</h3><p>打完 ${q.sets} 個</p></div>` : ""}
    </div>
    ${q.recent.length ? `<h3>最近的過關</h3><table class="lb"><thead><tr><th>時間</th><th>關卡</th><th class="n">星星</th><th class="n">速度</th><th class="n">正確率</th></tr></thead><tbody>
      ${q.recent.map((r) => `<tr><td>${tw(r.ts)}</td><td>${esc(r.name)}</td><td class="n stars">${st(r.stars)}</td><td class="n">${Math.round(r.speed)} ${unitOf(r.lang)}</td><td class="n">${pct(r.acc)}</td></tr>`).join("")}</tbody></table>`
      : '<p class="empty">還沒打過冒險模式。</p>'}</section>`;
}
async function main() {
  const r = await fetch("/api/me/history", { cache: "no-store" });
  if (r.status === 401) {
    $("#who").textContent = "還沒登入";
    $("#main").innerHTML = `<div class="board"><p>登入之後，在喵打的練習會記在這裡：速度怎麼進步、常錯哪些字、分享的挑戰有沒有人接。</p>
      <p class="hint">只拿 Google 帳號的編號和 email，不存姓名；這一頁只有你自己看得到。之前沒登入時的練習不會併進來。</p>
      <div class="btns"><button class="main" type="button" id="go">用 Google 登入</button></div></div>${localTiers()}`;
    $("#go").onclick = login;
    addEventListener("message", (e) => { if (e.origin === location.origin && e.data?.type === "mt-login" && e.data.ok) location.reload(); });
    return;
  }
  const d = await r.json();
  const q = await fetch("/api/me/quest", { cache: "no-store" }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
  const T = overallTips(d);
  $("#who").textContent = `用 ${d.user.email || "Google 帳號"} 登入`;
  const t = d.total;
  const hours = t.ms / 3600000;
  const cats = [...new Set(d.trend.map((x) => x.c))];
  $("#main").innerHTML = `
  <section class="board">
    ${d.user.banned ? '<div class="msg err" role="alert">你的帳號已被停權：排行榜成績和分享連結都不會顯示，也不能上榜、分享或改暱稱。還是可以練習。有問題請找老師。</div>' : ""}
    <form class="submit" id="nickForm"><label for="nick"><b>暱稱</b></label><input id="nick" maxlength="10" value="${esc(d.user.nick)}" placeholder="排行榜上顯示的名字"${d.user.nickNext || d.user.banned ? " disabled" : ""}>
      <button class="main" type="submit"${d.user.nickNext || d.user.banned ? " disabled" : ""}>儲存</button>
      <button type="button" class="link" id="out">登出</button>
      <p id="nickMsg">${d.user.nickNext ? `暱稱剛改過，${fmtTime(d.user.nickNext)} 以後才能再改。` : d.user.nick ? "暱稱可以改，但每改一次，7 天內不能再改。" : "第一次設定暱稱。設定後還可以改，但每改一次，7 天內不能再改。"}
      排行榜和分享只顯示暱稱，不顯示 email。<b>暱稱不可以有不雅字眼，發現會被管理員停權。</b></p></form>
    <div class="big" style="margin-top:16px">
      <div><small>練完的局數</small><strong>${t.done || 0}</strong></div>
      <div class="s"><small>這 7 天練了</small><strong>${t.week || 0} 局</strong></div>
      <div class="s"><small>總共練了</small><strong>${hours >= 1 ? hours.toFixed(1) + " 小時" : Math.round(t.ms / 60000) + " 分鐘"}</strong></div>
      <div class="s"><small>預測輸出答對</small><strong>${d.learn.answered ? `${d.learn.correct}/${d.learn.answered}` : "—"}</strong></div>
    </div>
  </section>
  ${tiersHTML(Object.fromEntries(Object.entries(d.tiers || {}).map(([c, x]) => [c, x.best])), d.streak || 0, "以上排行榜（含今日挑戰）的成績計算：打完一題或計時模式、正確率 90% 以上、打對 20 個字以上、沒被標成可疑；實體鍵盤和觸控（📱）的成績取最快的。",
    Object.fromEntries(Object.entries(d.tiers || {}).map(([c, x]) => [c, !!x.touch])))}
  ${T.length ? `<section class="band2 board"><h2>給你的建議</h2><p class="hint">把你所有練習（一般模式）加起來看；打完一局的建議只看那一局。</p>
    <ul class="tips">${T.map(([h, b]) => `<li><b>${esc(h)}</b>${esc(b)}</li>`).join("")}</ul></section>` : ""}
  ${questHTML(q)}
  ${t.done ? `
  <section class="band2 board"><div class="bh"><h2>速度變化</h2>${cats.length > 1 ? `<div class="seg" id="tcat">${cats.map((c, i) => `<button type="button" data-v="${c}" aria-pressed="${i === 0}">${CAT_NAME[c]}</button>`).join("")}</div>` : ""}</div>
    <div class="fig" id="chart" style="min-height:240px"><svg role="img" aria-label="速度變化圖"></svg></div><p class="hint" id="chartNote"></p></section>
  <section class="band2 board"><h2>各種設定的成績</h2>
    <table class="lb"><thead><tr><th>設定</th><th class="n">局數</th><th class="n">最好</th><th class="n">平均</th><th class="n">正確率</th></tr></thead><tbody>
    ${d.best.map((b) => `<tr><td>${setName(b.c, b.l, b.m)}</td><td class="n">${b.n}</td><td class="n">${Math.round(b.best)} ${unitOf(b.c)}</td><td class="n">${Math.round(b.avg)}</td><td class="n">${pct(b.acc)}</td></tr>`).join("")}</tbody></table></section>
  <section class="band2 board"><h2>常犯的錯</h2><p class="hint">每 100 個按鍵平均錯幾次</p>
    <table class="lb"><thead><tr><th>題庫</th><th class="n">全部</th><th class="n">全形半形</th><th class="n">縮排</th><th class="n">分號</th><th class="n">大小寫</th><th class="n">倒退</th></tr></thead><tbody>
    ${d.errors.map((e) => { const k = Math.max(1, e.keys); const r = (x) => ((x / k) * 100).toFixed(1);
      return `<tr><td>${CAT_NAME[e.c]}</td><td class="n">${r(e.errs)}</td><td class="n">${r(e.width)}</td><td class="n">${e.c === "cpp" || e.c === "py" ? r(e.indent) : "—"}</td><td class="n">${e.c === "cpp" ? r(e.semi) : "—"}</td><td class="n">${e.c === "zh" ? "—" : r(e.kase)}</td><td class="n">${r(e.backs)}</td></tr>`; }).join("")}</tbody></table></section>
  <section class="band2 board"><h2>最近的練習</h2>
    <table class="lb"><thead><tr><th>時間</th><th>設定</th><th class="n">速度</th><th class="n">正確率</th><th class="n">秒數</th></tr></thead><tbody>
    ${d.recent.map((x) => `<tr><td>${tw(x.ts)}</td><td>${LEN_NAME[x.l] ? setName(x.c, x.l, x.m) : esc(x.l)}</td><td class="n">${Math.round(x.speed)} ${unitOf(x.c)}</td><td class="n">${pct(x.acc)}</td><td class="n">${(x.ms / 1000).toFixed(1)}</td></tr>`).join("")}</tbody></table></section>`
  : `<section class="band2 board"><p class="empty">登入之後還沒練完任何一局。<a href="/">去練一局</a>，這裡就會開始有紀錄。</p></section>`}
  <section class="band2 board"><h2>我分享的挑戰</h2>
    ${d.shares.length ? `<table class="lb"><thead><tr><th>時間</th><th>設定</th><th class="n">我的速度</th><th class="n">被打開</th><th class="n">接受挑戰</th><th class="n">挑戰者贏／輸</th></tr></thead><tbody>
    ${d.shares.map((x) => `<tr><td><a href="/c/${esc(x.id)}">${tw(x.ts)}</a></td><td>${setName(x.c, x.l, x.m)}</td><td class="n">${Math.round(x.speed)} ${unitOf(x.c)}</td><td class="n">${x.views}</td><td class="n">${x.accepts}</td><td class="n">${x.wins}／${x.loses}</td></tr>`).join("")}</tbody></table>`
    : '<p class="empty">還沒分享過。打完一局後按「產生挑戰連結」，就能傳給朋友挑戰你。</p>'}</section>`;

  $("#out").onclick = async () => { await logout(); location.href = "/"; };
  let confirmChange = false;
  $("#nick").addEventListener("input", () => { confirmChange = false; $("#nickForm button.main").textContent = "儲存"; });
  $("#nickForm").onsubmit = async (e) => {
    e.preventDefault();
    const nick = $("#nick").value.trim(), btn = $("#nickForm button.main");
    if (!nick || nick === d.user.nick) return;
    // 已經有暱稱、這次是「改」：先提醒 7 天內不能再改，再按一次才送出
    if (d.user.nick && !confirmChange) {
      confirmChange = true; btn.textContent = "確定修改";
      $("#nickMsg").innerHTML = `<b>改成「${esc(nick)}」之後，7 天內不能再改。</b>確定的話再按一次「確定修改」。`;
      return;
    }
    const r = await fetch("/api/me/nick", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nick }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { toast(j.error || "存不起來，等一下再試"); $("#nickMsg").textContent = j.error || ""; confirmChange = false; btn.textContent = "儲存"; return; }
    toast("暱稱已儲存");
    d.user.nick = nick; d.user.nickNext = j.nickNext || 0;
    if (j.nickNext) { $("#nick").disabled = true; btn.disabled = true; }
    $("#nickMsg").textContent = j.nickNext ? `暱稱已改成「${nick}」，${fmtTime(j.nickNext)} 以後才能再改。` : `暱稱已設定為「${nick}」。之後可以改，但每改一次，7 天內不能再改。`;
    btn.textContent = "儲存"; confirmChange = false;
  };
  if (!t.done) return;
  let cat = cats[0];
  const svg = $("#chart svg");
  const draw = () => {
    const pts = d.trend.filter((x) => x.c === cat), W = svg.clientWidth, H = svg.clientHeight, P = { l: 40, r: 12, t: 12, b: 24 };
    if (!pts.length || !W) { svg.innerHTML = ""; return; }
    const max = Math.max(10, ...pts.map((x) => x.speed)) * 1.1;
    const X = (i) => P.l + (pts.length === 1 ? (W - P.l - P.r) / 2 : (i / (pts.length - 1)) * (W - P.l - P.r)), Y = (v) => H - P.b - (v / max) * (H - P.t - P.b);
    const ticks = [0, 0.5, 1].map((f) => Math.round(max * f));
    svg.innerHTML = ticks.map((v) => `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${P.l - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="12" fill="var(--todo)">${v}</text>`).join("")
      + `<polyline fill="none" stroke="var(--gin)" stroke-width="3" stroke-linejoin="round" points="${pts.map((x, i) => `${X(i)},${Y(x.speed)}`).join(" ")}"/>`
      + pts.map((x, i) => `<circle cx="${X(i)}" cy="${Y(x.speed)}" r="4" fill="var(--gin)"><title>${tw(x.ts)} ${setName(x.c, x.l, x.m)}：${Math.round(x.speed)} ${unitOf(x.c)}，正確率 ${pct(x.acc)}</title></circle>`).join("")
      + `<text x="${P.l}" y="${H - 6}" font-size="12" fill="var(--todo)">${tw(pts[0].ts)}</text><text x="${W - P.r}" y="${H - 6}" font-size="12" text-anchor="end" fill="var(--todo)">${tw(pts[pts.length - 1].ts)}</text>`;
    const first = pts.slice(0, 5), last = pts.slice(-5), avg = (a) => a.reduce((s, x) => s + x.speed, 0) / a.length;
    $("#chartNote").textContent = pts.length >= 6 ? `最早 5 局平均 ${Math.round(avg(first))}，最近 5 局平均 ${Math.round(avg(last))} ${unitOf(cat)}（${CAT_NAME[cat]}，各種長度混在一起）` : `${CAT_NAME[cat]} 共 ${pts.length} 局，單位 ${unitOf(cat)}`;
  };
  new ResizeObserver(draw).observe(svg);
  $("#tcat")?.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; cat = b.dataset.v; document.querySelectorAll("#tcat button").forEach((x) => x.setAttribute("aria-pressed", x === b)); draw(); });
}
main().then(() => { window.__mtReady = true; });
