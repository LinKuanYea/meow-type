// 指法入門（/keys）：鍵盤圖標出手指、逐課練習、結算最常錯的鍵
// 判定用 shared/judge.js 的 Typist（擋下模式：打錯不會出現，要打對才往下）；課程資料在 shared/keys.js
import { Typist, summarize } from "/shared/judge.js";
import { esc } from "/shared/analyze.js";
import { TypeBox } from "/typebox.js";
import { setDoing, nudge } from "/online.js";
import { LESSONS, KEYBOARD, FINGERS, FINGER_ORDER, HOME_KEYS, keyFor, howTo, capOf, lessonText, learnedKeys, missedKeys, nextLesson, PASS_ACC } from "/shared/keys.js";

const $ = (s) => document.querySelector(s);
const store = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const PKEY = "mt-keys"; // { 課程 id: { pass, best: { acc, wpm }, last: { acc, wpm }, n } }
let tt;
function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("show"), 2200); }
const RULE = "block";
const now = () => performance.now();

/* ---------- 手機提示 ---------- */
if (matchMedia("(hover: none) and (pointer: coarse)").matches) $("#mobile").hidden = false;

/* ---------- 鍵盤圖 ---------- */
const keyEl = {};
function buildKeyboard() {
  $("#kbd").innerHTML = KEYBOARD.map((row) => `<div class="krow">${row.map((k) => {
    const sp = k.base.length > 1, top = !sp && k.shift && k.shift !== k.base.toUpperCase() ? `<small>${esc(k.shift)}</small>` : "";
    return `<span class="key f-${k.f}${sp ? " sp" : ""}${HOME_KEYS.includes(k.id) && "fj".includes(k.id) ? " home" : ""}" data-k="${esc(k.id)}" style="--w:${k.w}">${top}${esc(sp ? k.base : k.base.toUpperCase())}</span>`;
  }).join("")}</div>`).join("");
  for (const el of $("#kbd").querySelectorAll(".key")) keyEl[el.dataset.k] = el;
  $("#legend").innerHTML = FINGER_ORDER.map((f) => `<li class="f-${f}" data-f="${f}"><i></i>${FINGERS[f]}</li>`).join("");
}
function dimKeys(n) {
  const L = learnedKeys(n);
  for (const [id, el] of Object.entries(keyEl)) el.classList.toggle("dim", !L.has(id)); // 打錯不會出現（擋下模式），用不到 Backspace
}
/** 亮出下一個鍵（需要 Shift 也亮另一手的 Shift），並用 aria-live 念出來 */
let lastSay = "";
function showNext() {
  for (const el of $("#kbd").querySelectorAll(".next")) el.classList.remove("next");
  for (const el of $("#legend").querySelectorAll(".on")) el.classList.remove("on");
  const ty = R?.ty;
  if (!ty || R.ended) { $("#nextkey").textContent = ""; lastSay = ""; return; }
  const i = ty.typed.length, ch = ty.text[i];
  if (ch === undefined) return;
  let k = keyFor(ch), say = howTo(ch);
  // 程式課：行首縮排可以按 Tab
  if (ch === " " && R.lesson.id === "code" && ty.lineStart(i)) { k = keyFor("\t"); say = "縮排：左手小指按 Tab（或按空白鍵）"; }
  if (k) {
    keyEl[k.key]?.classList.add("next");
    if (k.shift) keyEl[k.shift]?.classList.add("next");
    $(`#legend [data-f="${k.finger}"]`)?.classList.add("on");
    if (k.shiftFinger) $(`#legend [data-f="${k.shiftFinger}"]`)?.classList.add("on");
  }
  const cap = k?.key === "Tab" ? "Tab" : capOf(ch);
  if (say !== lastSay || i === 0) $("#nextkey").innerHTML = `<b>${esc(cap)}</b>${esc(say)}`;
  lastSay = say;
}
function flash(ch) {
  const k = keyFor(ch), el = k && keyEl[k.key];
  if (!el) return;
  el.classList.add("miss");
  setTimeout(() => el.classList.remove("miss"), 350);
}

/* ---------- 課程列表 ---------- */
function progress() { return store.get(PKEY, {}); }
function renderList() {
  const P = progress(), nx = nextLesson(P), nDone = LESSONS.filter((l) => P[l.id]?.pass).length;
  $("#kprog").textContent = nDone === LESSONS.length ? `${LESSONS.length} 課全部打勾了！可以回一般練習挑戰程式題。` : `已打勾 ${nDone} / ${LESSONS.length} 課${nx >= 0 ? `・建議下一課：第 ${nx + 1} 課` : ""}`;
  $("#lessons").innerHTML = LESSONS.map((l, i) => {
    const p = P[l.id], rec = p?.best ? `最佳 ${Math.round(p.best.wpm)} WPM・${Math.round(p.best.acc * 100)}%` : "還沒練";
    return `<li><button type="button" class="lvl${p?.pass ? " done" : ""}${i === nx ? " next" : ""}" data-i="${i}">
      <span class="lvn">第 ${i + 1} 課${i === nx ? '<span class="nexttag">建議下一課</span>' : ""}</span>
      <span class="lvt">${esc(l.title)}</span>
      <span class="rec">${p?.pass ? '<span class="tick">✓ 已打勾</span>・' : ""}${rec}</span></button></li>`;
  }).join("");
}
$("#lessons").addEventListener("click", (e) => { const b = e.target.closest("button[data-i]"); if (b) start(+b.dataset.i); });

/* ---------- 練習 ---------- */
let R = null, liveT = 0;
const TB = TypeBox({ box: $("#box"), txt: $("#txt"), ta: $("#ta"), comp: $("#comp") }, {
  ty: () => R && R.ty, active: () => !!R && !R.ended, started: () => !!R && !!R.start,
  isCode: () => R?.lesson.id === "code", cat: () => "en", rule: () => RULE,
  event, pasted: () => toast("這裡不能貼上，要自己打喔"),
  escape: () => showList(),
  ime: () => toast("輸入法在中文模式，請切到英數"),
  tab: () => $("#back").focus(), // 不是程式課：Tab 離開打字框（鍵盤操作用）
});

function start(i) {
  const lesson = LESSONS[i];
  R = { i, lesson, ty: new Typist(RULE), start: 0, ended: false, endT: 0 };
  R.ty.setText(lessonText(i));
  $("#list").hidden = true; $("#play").hidden = false; $("#res").hidden = true; $("#res").innerHTML = "";
  $("#box").classList.remove("end");
  $("#lname").textContent = `第 ${i + 1} 課・${lesson.title}`;
  $("#ltip").textContent = lesson.tip;
  dimKeys(i);
  TB.build(); TB.paint(); lastSay = ""; showNext(); live();
  clearInterval(liveT); liveT = setInterval(live, 200);
  TB.focus();
  history.replaceState(null, "", `/keys?l=${i + 1}`);
}
function showList() {
  if (R && !R.ended) R.ended = true;
  clearInterval(liveT);
  R = null;
  $("#play").hidden = true; $("#list").hidden = false;
  renderList();
  history.replaceState(null, "", "/keys");
  ($("#lessons .next") || $("#lessons button"))?.focus();
}
$("#back").addEventListener("click", () => { showList(); nudge(); });
// 大家正在打什麼：正在練（開始打了、還沒打完、60 秒內有按鍵）就回報「指法入門」，不含名字
setDoing(() => (R && R.start && !R.ended && now() - R.lastKey < 60000 ? { kind: "keys" } : null));

function event(ev) {
  if (!R || R.ended) return;
  const t0 = now();
  if (!R.start) { R.start = t0; R.lastKey = t0; nudge(); } // 開始打：馬上告訴「大家正在打什麼」
  R.lastKey = t0;
  ev[0] = Math.round(t0 - R.start); R.endT = ev[0];
  const before = R.ty.keys.length;
  const r = R.ty.apply(ev);
  if (r.rejected) toast("一次湧進太多字，已擋下");
  // 打錯的鍵閃紅色
  for (const k of R.ty.keys.slice(before)) if (!k.ok) flash(k.got);
  TB.paint(); showNext();
  if (R.ty.chunkDone()) finish();
}
function live() {
  if (!R) return;
  const ms = R.ended ? R.endT : R.start ? now() - R.start : 0;
  const s = summarize(R.ty, "en", Math.max(1, ms));
  $("#ls").textContent = R.start ? Math.round(s.speed) : 0;
  $("#la").textContent = s.keys ? Math.round(s.acc * 100) + "%" : "100%";
  $("#lt").textContent = (ms / 1000).toFixed(1);
  $("#lp").textContent = Math.floor((R.ty.typed.length / R.ty.text.length) * 100) + "%";
}

function finish() {
  R.ended = true; clearInterval(liveT); live(); showNext(); nudge();
  $("#box").classList.add("end"); $("#ta").blur();
  const A = summarize(R.ty, "en", Math.max(1, R.endT)), pass = A.acc >= PASS_ACC;
  const P = progress(), id = R.lesson.id, old = P[id] || { pass: false, best: null, n: 0 };
  const cur = { acc: A.acc, wpm: A.speed };
  const better = !old.best || A.acc > old.best.acc + 1e-9 || (Math.abs(A.acc - old.best.acc) < 1e-9 && A.speed > old.best.wpm);
  P[id] = { pass: old.pass || pass, best: better ? cur : old.best, last: cur, n: (old.n || 0) + 1 };
  store.set(PKEY, P);
  const nx = nextLesson(P), next = pass ? (R.i + 1 < LESSONS.length ? R.i + 1 : nx) : nx;
  const miss = missedKeys(R.ty.keys, 3);
  const missHtml = miss.length ? `<ul class="missed">${miss.map((m) => {
    const sh = m.shift ? `${FINGERS[m.shiftFinger]}按住 Shift＋` : "";
    return `<li class="f-${m.finger || "th"}"><span class="kc">${esc(capOf(m.ch))}</span><span>錯 ${m.n} 次・${sh}${m.finger ? FINGERS[m.finger] : ""}</span></li>`;
  }).join("")}</ul>` : `<p>一個都沒打錯，太強了！</p>`;
  $("#res").innerHTML = `<div class="res">
    <h2 id="resTitle" tabindex="-1">${pass ? '<span class="passmark">✓ 過關</span>　' : ""}第 ${R.i + 1} 課打完了</h2>
    <div class="big"><div><small>速度（WPM）</small><strong>${Math.round(A.speed)}</strong></div>
      <div class="s"><small>正確率</small><strong>${Math.round(A.acc * 100)}%</strong></div>
      <div class="s"><small>時間</small><strong>${(R.endT / 1000).toFixed(1)} 秒</strong></div></div>
    <p>${pass ? "正確率 90% 以上，這課打勾了。" : "正確率到 90% 就能打勾。放慢一點，用對的手指打，比打快重要。"}${A.speed < 10 && pass ? "速度慢沒關係，先把指法練熟，速度自然會上來。" : ""}</p>
    <div class="cols"><div><h3>最常錯的鍵</h3>${missHtml}</div>
      <div><h3>小提醒</h3><ul class="tips"><li>打字時眼睛看螢幕，手指打完回到基本列（F、J 有小凸點）。</li>${miss.some((m) => m.shift) ? "<li>大寫和上排符號要用<b>另一隻手</b>按 Shift。</li>" : ""}</ul></div></div>
    <div class="btns"><button type="button" class="${pass ? "" : "main"}" id="again">再練一次</button>${next >= 0 && next !== R.i ? `<button type="button" class="${pass ? "main" : ""}" id="goNext">下一課：第 ${next + 1} 課</button>` : ""}<button type="button" id="toList">課程列表</button></div>
  </div>`;
  $("#res").hidden = false;
  const i = R.i;
  $("#again").addEventListener("click", () => start(i));
  $("#goNext")?.addEventListener("click", () => start(next));
  $("#toList").addEventListener("click", showList);
  $("#resTitle").focus();
  $("#res").scrollIntoView({ block: "nearest" });
}

/* ---------- 開始 ---------- */
buildKeyboard();
renderList();
const l0 = +new URLSearchParams(location.search).get("l");
if (l0 >= 1 && l0 <= LESSONS.length) start(l0 - 1);
window.__mtReady = true;
