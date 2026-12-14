// 「現在 N 人在線上」＋「大家正在打什麼」（林老師 12-14）
// - 每個瀏覽器一個隨機代號（不是登入帳號、也不是遊玩數據的代號），閒置時每 40 秒報到一次；
//   正在打字時順便回報在做什麼（doing，不含名字），每 15 秒一次，開始打、換題時立刻回報（最快 3 秒一次）。
// - 伺服器只放在記憶體，90 秒沒報到就不算，不寫進資料庫。
// - 點線上人數打開小面板：列出大家正在打的分組（只有人數，不顯示名字），點一組就加入（各頁用 onPick 接手，沒接手就開 go 網址）。
let id = "";
try { id = localStorage.getItem("mt-online") || ""; if (!/^[0-9a-z]{12}$/.test(id)) { id = Math.random().toString(36).slice(2, 14).padEnd(12, "0"); localStorage.setItem("mt-online", id); } }
catch { id = Math.random().toString(36).slice(2, 14).padEnd(12, "0"); }
export const onlineId = id;
const online = /^https?:$/.test(location.protocol);
const IDLE_MS = 40000, BUSY_MS = 15000, MIN_GAP = 3000;

let getDoing = () => null; // 各頁設定：現在在做什麼（閒置回傳 null）
let pick = null; // 各頁設定：點了某一組要做什麼（回傳 true＝處理好了）
/** 設定「現在在做什麼」的函式，並馬上回報一次 */
export function setDoing(fn) { getDoing = fn; nudge(); }
/** 點了面板上的某一組：fn(group) 回傳 true 就不換頁 */
export function onPick(fn) { pick = fn; }

let timer = 0, nextAt = 0, last = 0, N = 0;
function schedule(ms) { clearTimeout(timer); nextAt = Date.now() + ms; timer = setTimeout(ping, ms); }
function doingNow() { try { return getDoing() || null; } catch { return null; } }
async function send(doing) {
  if (!online) return;
  last = Date.now();
  try {
    const r = await (await fetch("/api/online", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, doing }), keepalive: true })).json();
    if (r.n) { N = r.n; paintBtn(); }
  } catch {}
}
async function ping() {
  const d = doingNow();
  schedule(d ? BUSY_MS : IDLE_MS);
  if (document.hidden || !navigator.onLine) return;
  await send(d);
}
/** 狀態變了（開始打、換題、離開）：盡快回報，但兩次之間至少隔 3 秒 */
export function nudge() {
  const at = Math.max(Date.now(), last + MIN_GAP);
  if (!nextAt || at < nextAt) schedule(at - Date.now());
}
/** 馬上送一次指定的 doing（打完一局：告訴伺服器最後的速度，之後就算閒置） */
export function sendNow(doing) { send(doing); }

/* ---------- 線上人數按鈕與面板 ---------- */
const box = document.querySelector("#online");
let open = false, G = null, refreshT = 0;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
if (box) {
  box.innerHTML = `<button type="button" class="onl-btn" id="onlBtn" aria-expanded="false" aria-controls="onlPanel"></button>
    <div class="onl-panel" id="onlPanel" role="region" aria-label="大家正在打什麼" hidden></div>`;
  box.querySelector("#onlBtn").addEventListener("click", () => toggle(!open));
  document.addEventListener("click", (e) => { if (open && !e.composedPath().includes(box)) toggle(false); }); // composedPath：按鈕的字會重畫，e.target 可能已經不在頁面上
  document.addEventListener("keydown", (e) => { if (open && e.key === "Escape") { toggle(false); box.querySelector("#onlBtn").focus(); } });
  box.querySelector("#onlPanel").addEventListener("click", (e) => {
    const b = e.target.closest("[data-g]"); if (!b || !G) return;
    const g = G.groups.find((x) => x.key === b.dataset.g); if (!g) return;
    toggle(false);
    if (pick && pick(g)) return;
    if (g.go) location.href = g.go;
  });
}
function paintBtn() {
  if (!box || !N) return;
  const p = G?.playing;
  box.querySelector("#onlBtn").innerHTML = `🟢 現在 ${N} 人在線上${p ? `<span class="onl-p">・${p} 人正在打字</span>` : ""}<span class="onl-more">${open ? "▴" : "看大家在打什麼 ▾"}</span>`;
  box.hidden = false;
}
async function loadGroups() {
  if (!online) return;
  try { const r = await fetch("/api/online/doing?me=" + id, { cache: "no-store" }); if (r.ok) { G = await r.json(); N = G.n || N; } } catch {}
  paintBtn(); if (open) paintPanel();
}
function paintPanel() {
  const el = box.querySelector("#onlPanel");
  if (!G) { el.innerHTML = '<p class="onl-empty">載入中…</p>'; return; }
  const rows = G.groups.map((g) => {
    const sub = g.kind === "practice" ? (g.same ? `有人正在打，點了打同一題跟他比速度` : "點了用同樣的設定開一局")
      : g.go ? "點了一起去" : "要用老師給的連結";
    const inner = `<span class="onl-ic" aria-hidden="true">${g.icon}</span><span class="onl-t">${esc(g.label)}<small>${sub}</small></span><b class="onl-n">${g.count} 人</b>`;
    return g.go ? `<li><button type="button" class="onl-g" data-g="${esc(g.key)}">${inner}</button></li>` : `<li><div class="onl-g off">${inner}</div></li>`;
  }).join("");
  el.innerHTML = `<h3>大家正在打什麼</h3>${rows ? `<ul class="onl-list">${rows}</ul>` : '<p class="onl-empty">現在沒有人在打字（在選單、結算畫面的不算）。</p>'}
    <p class="onl-note">只顯示人數，不顯示名字；每 10 秒更新。</p>`;
}
function toggle(v) {
  open = v;
  const el = box.querySelector("#onlPanel");
  el.hidden = !v; box.querySelector("#onlBtn").setAttribute("aria-expanded", String(v));
  clearInterval(refreshT);
  if (v) { paintPanel(); loadGroups(); refreshT = setInterval(() => { if (!document.hidden) loadGroups(); }, 10000); }
  paintBtn();
}
/** 讀某一組（「打同一題」用）：回傳那一組，沒有人了回傳 null */
export async function groupOf(key) {
  if (!online) return null;
  try { const r = await fetch("/api/online/doing?me=" + id, { cache: "no-store" }); if (!r.ok) return null; G = await r.json(); return G.groups.find((g) => g.key === key) || null; } catch { return null; }
}

ping();
loadGroups();
setInterval(() => { if (!open && !document.hidden) loadGroups(); }, 60000); // 「M 人正在打字」偶爾更新
document.addEventListener("visibilitychange", () => { if (!document.hidden) ping(); });
// 關掉分頁、換頁：告訴伺服器不在打了（不然要等 90 秒才消失）
addEventListener("pagehide", () => { if (online && doingNow()) try { navigator.sendBeacon("/api/online", JSON.stringify({ id, doing: null })); } catch {} });
