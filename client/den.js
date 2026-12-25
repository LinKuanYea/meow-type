// 喵打冒險模式：貓窩（像素房間、擺家具、書櫃複習、獎盃、剪報牆、擴建、牆紙地板）
// 房間和家具的資料在 /shared/den.js（和伺服器共用）；這裡只負責畫圖和操作。
import { ROOM, PX, DEN, DEN_ITEM, artH, layoutError, ROOMS, THEMES, THEME, wallColor, floorColor, DEFAULT_WALL, DEFAULT_FLOOR, maxPlacedOf, maxCatsOf } from "/shared/den.js";
import { ISLANDS, LEVELS, learnItem } from "/shared/quest.js";
import { esc } from "/shared/analyze.js";
import { Cats } from "/den-cats.js";

const K = 12; // canvas 上每個像素畫成 K × K（CSS 再縮放）
let RM = { ...ROOM }; // 現在的房間大小（擴建後比較寬）
let AW = RM.w * PX; const AH = RM.h * PX; // 房間的像素大小（沒擴建是 96 × 64）
const FLOOR_Y = RM.wall * PX;
const CELL_MIN = 26; // 小螢幕上每一格至少幾個 CSS 像素：房間比螢幕寬就左右捲動，不會擠成一小條
const $ = (s) => document.querySelector(s);
const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

let C = null; // quest.js 傳進來的 { show, api, toast, ST }
const EMPTY = { login: false, fish: 0, owned: [], unlocked: [], layout: [], books: [], trophies: [], news: 0, cats: ["fur-orange"], main: "fur-orange", catOutfits: {}, level: 0, room: { ...ROOM }, maxPlaced: maxPlacedOf(ROOM), maxCats: maxCatsOf(ROOM), wall: DEFAULT_WALL, floor: DEFAULT_FLOOR };
const D = { ...EMPTY };
let tab = "furn", filt = "all"; // 商店的分類、家具的篩選
let focus = null; // 右邊面板正在看的家具 id
let hold = null; // 正在移動的家具：{ id, from: { x, y } | null }
let hover = null; // 滑鼠在房間的哪個像素：{ ax, ay }
let openChap = null; // 書櫃裡打開的章
let raf = 0, last = 0, saving = Promise.resolve();
let sprites = new Map(), bg = null, bgKey = "";

/* ---------- 開啟貓窩 ---------- */
export async function openDen(ctx) {
  C = ctx;
  C.show("den");
  if (!$("#denCv")) build();
  const r = await C.api("/api/quest/den");
  if (r.error) C.toast(r.error);
  Object.assign(D, r.login ? r : { ...EMPTY, main: C.ST.outfit?.fur || "fur-orange" });
  if (D.login) setFish(D.fish);
  focus = null; hold = null; openChap = null;
  applyRoom();
  refresh();
  resetCats();
  start();
}
const resetCats = () => cats.reset(D.cats || ["fur-orange"], D.main, D.catOutfits, RM, reduce());
/** 房間大小改了（擴建）：canvas 跟著變寬 */
function applyRoom() {
  RM = { ...(D.room || ROOM) }; AW = RM.w * PX;
  const cv = $("#denCv"); if (!cv) return;
  if (cv.width !== AW * K) { cv.width = AW * K; cv.height = AH * K; }
  cv.style.aspectRatio = `${AW} / ${AH}`;
  cv.style.minWidth = RM.w * CELL_MIN + "px";
}

function build() {
  $("#denBody").innerHTML = `<p class="hint" id="denHint"></p>
    <div class="denwrap">
      <div class="denstage"><div class="denscroll"><canvas id="denCv" width="${AW * K}" height="${AH * K}" tabindex="0" role="img" aria-label="你的貓窩：房間裡的家具列在右邊和下面。選到房間時，方向鍵可以讓你的貓走一格"></canvas></div>
        <p class="denstat"><span id="denTip"></span><span id="denSave" role="status"></span></p></div>
      <div class="denside" id="denSide" aria-live="polite"></div>
    </div>
    <h3 class="denh">貓窩商店與收藏</h3><div class="seg dentabs" id="denTabs" role="group" aria-label="分類"></div><div class="denlist" id="denList"></div>`;
  const cv = $("#denCv");
  cv.addEventListener("pointermove", (e) => { hover = toArt(e); if (hold) draw(); });
  cv.addEventListener("pointerleave", () => { hover = null; if (hold) draw(); });
  cv.addEventListener("click", (e) => clickRoom(toArt(e)));
  cv.addEventListener("keydown", (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d || hold) return;
    e.preventDefault();
    const r = cats.step(...d);
    if (r) blocked(r); else if (reduce()) draw();
  });
  $("#denList").addEventListener("click", onButton);
  $("#denTabs").addEventListener("click", (e) => { const b = e.target.closest("button[data-tab]"); if (!b) return; tab = b.dataset.tab; renderList(); });
  $("#denSide").addEventListener("click", onButton);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && hold && !$("#den").hidden) cancelHold(); });
}
const toArt = (e) => { const r = e.currentTarget.getBoundingClientRect(); return { ax: ((e.clientX - r.left) / r.width) * AW, ay: ((e.clientY - r.top) / r.height) * AH }; };
function setFish(n) { D.fish = n; C.ST.fish = n; const f = $("#fish"); if (f) f.textContent = `🐟 ${n}`; }

/* ---------- 狀態 ---------- */
const have = () => new Set([...D.owned, ...D.unlocked]);
const placed = (id) => D.layout.find((e) => e.id === id);
const available = (it) => (it.learn ? D.unlocked.includes(it.id) : D.owned.includes(it.id));
const themeHave = (t) => t.price === 0 || D.owned.includes(t.id);
/** 狀態改變後：重做圖片快取、重畫清單和面板 */
function refresh() {
  sprites = new Map();
  renderHint(); renderList(); renderSide(); cats.fix(); draw();
}
function renderHint() {
  $("#denHint").innerHTML = D.login
    ? `🐟 ${D.fish} 條小魚乾。打倒 Boss、完成每日新聞會解鎖學習家具；其他家具、牆紙地板、擴建房間用小魚乾買。房間 ${RM.w} 格寬，擺了 ${D.layout.length} / ${D.maxPlaced} 件家具，最多 ${D.maxCats} 隻貓出來玩。`
    : `<b>登入才能布置貓窩。</b><button type="button" class="link dologin">用 Google 登入</button>`;
  const sc = $(".denscroll"), wide = sc && sc.scrollWidth > sc.clientWidth + 4;
  $("#denTip").textContent = (wide && !hold ? "↔ 房間比螢幕寬，左右滑動看整個房間。" : "") + (hold ? `點房間裡的位置放下「${DEN_ITEM.get(hold.id).name}」（Esc 取消）` : D.login ? "點家具可以移動或收起來，擺好會自動儲存。" : "");
}

/* ---------- 商店與收藏（也是不用滑鼠的操作方式）：分類分頁，不會擠成一團 ---------- */
const TABS = [["furn", "家具"], ["room", "房間（擴建、牆紙、地板）"], ["learn", "學習家具"], ["boss", "🌍 限定家具"]];
const FILTS = [["all", "全部"], ["floor", "地板"], ["wall", "牆上"], ["mine", "已擁有"], ["buy", "還沒買"]];
function renderList() {
  const shop = DEN.filter((x) => !x.learn && !x.from);
  const n = (list) => `${list.filter(available).length}/${list.length}`;
  $("#denTabs").innerHTML = TABS.map(([k, t]) => {
    const c = k === "furn" ? n(shop) : k === "learn" ? n(DEN.filter((x) => x.learn)) : k === "boss" ? n(DEN.filter((x) => x.from)) : `${D.level + THEMES.filter((x) => x.price && D.owned.includes(x.id)).length}/${ROOMS.length - 1 + THEMES.filter((x) => x.price).length}`;
    return `<button type="button" data-tab="${k}" aria-pressed="${tab === k}">${t}<small>（${c}）</small></button>`;
  }).join("");
  let html = "";
  if (tab === "furn") {
    const list = shop.filter((it) => filt === "all" || (filt === "mine" ? available(it) : filt === "buy" ? !available(it) : it.zone === filt));
    html = `<div class="seg denfilt" role="group" aria-label="篩選">${FILTS.map(([k, t]) => `<button type="button" data-filt="${k}" aria-pressed="${filt === k}">${t}</button>`).join("")}</div>
      <div class="denitems">${list.map(card).join("") || '<p class="empty">沒有符合的家具</p>'}</div>`;
  } else if (tab === "learn") html = `<p class="hint">跟著學習進度解鎖，不能買。</p><div class="denitems">${DEN.filter((x) => x.learn).map(card).join("")}</div>`;
  else if (tab === "boss") html = `<p class="hint">打倒那一週的世界 Boss、或參加限時活動才拿得到，不能買。</p><div class="denitems">${DEN.filter((x) => x.from).map(card).join("")}</div>`;
  else html = roomHTML();
  $("#denList").innerHTML = html;
  document.querySelectorAll("#denList canvas[data-id]").forEach((cv) => preview(cv, DEN_ITEM.get(cv.dataset.id)));
  document.querySelectorAll("#denList canvas[data-theme]").forEach((cv) => swatch(cv, THEME.get(cv.dataset.theme)));
  document.querySelectorAll("#denList canvas[data-room]").forEach((cv) => roomPic(cv, +cv.dataset.room));
}
/** 房間分頁：擴建（照順序）、牆紙、地板 */
function roomHTML() {
  const ex = ROOMS.map((r, k) => {
    const done = D.level >= k, next = D.level === k - 1;
    let act = "";
    if (D.login && !done && next) act = `<button type="button" class="main" data-buy="${r.id}"${D.fish < r.price ? " disabled" : ""}>🐟 ${r.price} 擴建</button>`;
    const st = k === 0 ? "一開始的房間" : done ? "已擴建" : next ? `🐟 ${r.price}` : "🔒 要先完成前一次擴建";
    return `<div class="denitem wide${done ? " on" : next ? "" : " no"}"><canvas width="200" height="80" data-room="${k}" aria-hidden="true"></canvas>
      <b>${k === 0 ? "12 格寬的房間" : esc(r.name)}</b><small>${st}</small><small class="how">${k === 0 ? `最多擺 ${r.max} 件家具、${r.cats} 隻貓` : esc(r.how)}</small><div class="denact">${act}</div></div>`;
  }).join("");
  const th = (kind) => THEMES.filter((t) => t.kind === kind).map((t) => {
    const ok = themeHave(t), on = D[kind] === t.id;
    let act = "";
    if (D.login) act = on ? '<span class="denon">使用中</span>' : ok ? `<button type="button" class="main" data-theme="${t.id}">換上</button>` : `<button type="button" data-buy="${t.id}"${D.fish < t.price ? " disabled" : ""}>🐟 ${t.price} 買</button>`;
    return `<div class="denitem${ok ? "" : " no"}${on ? " on" : ""}"><canvas width="96" height="64" data-theme="${t.id}" aria-hidden="true"></canvas>
      <b>${esc(t.name)}</b><small>${on ? "使用中" : ok ? "已擁有" : `🐟 ${t.price}`}</small><small class="how">${esc(t.how)}</small><div class="denact">${act}</div></div>`;
  }).join("");
  return `<h4>擴建房間</h4><p class="hint">房間會往右邊加寬，家具和貓都不用搬。要照順序擴建。</p><div class="denitems">${ex}</div>
    <h4>牆紙</h4><div class="denitems">${th("wall")}</div><h4>地板</h4><div class="denitems">${th("floor")}</div>`;
}
/** 牆紙、地板的小圖 */
function swatch(cv, t) {
  const c = cv.getContext("2d"), W = 24, H = 16, s = cv.width / W;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    c.fillStyle = t.kind === "wall" ? wallColor(t.id, x, y + 2, 40) : floorColor(t.id, x, y + 1);
    c.fillRect(x * s, y * s, s + 0.5, s + 0.5);
  }
}
/** 擴建的小圖：灰色是原本的房間，亮的是加寬的部分 */
function roomPic(cv, k) {
  const c = cv.getContext("2d"), s = cv.width / 20 / PX * 0.95, w = ROOMS[k].w, prev = k ? ROOMS[k - 1].w : 0, oy = (cv.height - RM.h * PX * s) / 2;
  c.clearRect(0, 0, cv.width, cv.height);
  for (let y = 0; y < RM.h * PX; y++) for (let x = 0; x < w * PX; x++) {
    c.globalAlpha = x < prev * PX ? 0.35 : 1;
    c.fillStyle = y < FLOOR_Y ? wallColor(D.wall, x, y, FLOOR_Y) : floorColor(D.floor, x, y - FLOOR_Y);
    c.fillRect(x * s, oy + y * s, s + 0.3, s + 0.3);
  }
  c.globalAlpha = 1; c.strokeStyle = "#6b4524"; c.lineWidth = 2; c.strokeRect(1, oy, w * PX * s, RM.h * PX * s);
}
function card(it) {
  const ok = available(it), on = placed(it.id);
  let st, act = "";
  if (it.learn) st = ok ? "已解鎖" : `🔒 ${esc(it.how)}`;
  else if (it.from) st = ok ? "已擁有" : it.from.startsWith("event:") ? "🔒 限時活動限定" : "🔒 世界 Boss 限定";
  else st = ok ? "已擁有" : `🐟 ${it.price}`;
  if (D.login) {
    if (ok) act = (on ? `<button type="button" data-off="${it.id}">收起來</button>` : `<button type="button" class="main" data-put="${it.id}">擺進房間</button>`)
      + (it.learn ? `<button type="button" data-look="${it.id}">打開看看</button>` : "");
    else if (!it.learn && !it.from) act = `<button type="button" data-buy="${it.id}"${D.fish < it.price ? " disabled" : ""}>🐟 ${it.price} 買</button>`;
  }
  return `<div class="denitem${ok ? "" : " no"}${on ? " on" : ""}"><canvas width="144" height="144" data-id="${it.id}" aria-hidden="true"></canvas>
    <b>${esc(it.name)}</b><small>${on ? "擺在房間裡" : ok && !it.learn ? "✓ 已擁有" : st}</small><small class="how">${it.learn ? "" : esc(it.how) + "・"}${it.zone === "wall" ? "牆上" : "地板"}・${it.w}×${it.h} 格</small><div class="denact">${act}</div></div>`;
}
function preview(cv, it) {
  const c = cv.getContext("2d"), s = sprite(it), w = it.w * PX, h = artH(it) * PX;
  const k = Math.min(cv.width / w, cv.height / h) * 0.9;
  c.imageSmoothingEnabled = false; c.clearRect(0, 0, cv.width, cv.height);
  if (!available(it) && (it.learn || it.from)) c.globalAlpha = 0.35;
  c.drawImage(s, (cv.width - w * k) / 2, (cv.height - h * k) / 2, w * k, h * k);
  c.globalAlpha = 1;
}

/* ---------- 右邊面板：選到的家具、書櫃複習、獎盃、剪報 ---------- */
function renderSide() {
  const el = $("#denSide");
  if (hold) {
    const it = DEN_ITEM.get(hold.id);
    el.innerHTML = `<h3>移動「${esc(it.name)}」</h3><p>點房間裡${it.zone === "wall" ? "牆上" : "地板上"}的位置放下。綠框可以放、紅框不行。</p>
      <div class="denact"><button type="button" data-cancel="1">取消（Esc）</button></div>`;
    return;
  }
  const it = focus && DEN_ITEM.get(focus);
  if (!it) {
    el.innerHTML = `<h3>我的貓窩</h3><p>${D.login ? `房間裡有 ${D.layout.length} 件家具。點房間裡的家具可以移動、收起來；書櫃、獎盃架和剪報牆點了可以打開看看。` : `登入後就能用小魚乾買家具、布置自己的貓窩。<button type="button" class="link dologin">用 Google 登入</button>`}</p>
      <p class="hint">讀完一章、打倒 Boss，書櫃就多一本書，可以回來複習那一章的程式。</p>`;
    return;
  }
  const on = placed(it.id), ok = available(it);
  const btns = !D.login || !ok ? "" : on ? `<button type="button" data-move="${it.id}">移動</button><button type="button" data-off="${it.id}">收起來</button>` : `<button type="button" class="main" data-put="${it.id}">擺進房間</button>`;
  el.innerHTML = `<h3>${esc(it.name)}</h3>${btns ? `<div class="denact">${btns}</div>` : ""}${it.learn ? (ok ? learnHTML(it) : `<p>🔒 ${esc(it.how)}</p>`) : `<p>${esc(it.how)}</p>`}
    <p><button type="button" class="link" data-close="1">關閉</button></p>`;
}
const chapOf = (id) => { for (const is of ISLANDS) for (const ch of is.chapters) if (ch.id === id) return { is, ch }; return null; };
function learnHTML(it) {
  if (it.learn === "books") {
    return `<p>每一本書是一章打倒 Boss 的紀錄。點書名複習那一章的程式。</p><ul class="denbooks">${D.books.map((id) => {
      const x = chapOf(id); if (!x) return "";
      const open = openChap === id;
      const lvs = x.ch.levels.filter((lv) => lv.learn);
      return `<li><button type="button" class="link" data-chap="${id}" aria-expanded="${open}">📘 ${esc(x.is.name)}・${esc(x.ch.name)}</button>${open ? `<ol class="denlearn">${lvs.length ? lvs.map((lv) => {
        const c = learnItem(lv);
        return `<li><small>${lv.chapter.split("-")[1]}-${lv.index + 1} ${esc(lv.name)}</small><b>${esc(c.title)}</b><p>${esc(c.summary)}</p></li>`;
      }).join("") : "<li>這一章沒有整題的程式可以複習。</li>"}</ol>` : ""}</li>`;
    }).join("")}</ul>`;
  }
  if (it.learn === "trophies") {
    return `<p>打倒的大 Boss：</p><ul class="dentrophy">${D.trophies.map((id) => {
      const lv = LEVELS.get(id); if (!lv) return "";
      const x = chapOf(lv.chapter);
      return `<li><span class="glyph" style="background:${lv.boss.color}">${esc(lv.boss.glyph)}</span><b>${esc(lv.boss.name)}</b><small>${esc(x.is.name)}・${esc(x.ch.name)}</small></li>`;
    }).join("")}</ul>`;
  }
  return `<p>你已經完成 <b>${D.news}</b> 篇每日新聞。剪報牆上會貼最近的 5 張，小牌子寫著總篇數。</p>`;
}

/* ---------- 按鈕 ---------- */
async function onButton(e) {
  const b = e.target.closest("button"); if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.buy) return buy(d.buy);
  if (d.filt) { filt = d.filt; return renderList(); }
  if (d.theme) { const t = THEME.get(d.theme); D[t.kind] = t.id; bg = null; refresh(); C.toast(`換上「${t.name}」了`); return save(); }
  if (d.put) return put(d.put);
  if (d.off) { D.layout = D.layout.filter((x) => x.id !== d.off); if (focus === d.off) focus = null; refresh(); return save(); }
  if (d.look) { focus = d.look; renderSide(); $("#denSide").scrollIntoView({ block: "nearest", behavior: reduce() ? "auto" : "smooth" }); return; }
  if (d.move) { const p = placed(d.move); hold = { id: d.move, from: { x: p.x, y: p.y } }; D.layout = D.layout.filter((x) => x.id !== d.move); refresh(); return; }
  if (d.cancel) return cancelHold();
  if (d.close) { focus = null; openChap = null; return renderSide(); }
  if (d.chap) { openChap = openChap === d.chap ? null : d.chap; return renderSide(); }
}
async function buy(id) {
  const it = DEN_ITEM.get(id) || THEME.get(id) || ROOMS.find((r) => r.id === id);
  if (!confirm(`用 ${it.price} 條小魚乾${ROOMS.includes(it) ? "" : "買"}「${it.name}」？`)) return;
  const r = await C.api("/api/quest/den/buy", { item: id });
  if (r.error) return C.toast(r.error);
  const grew = r.level !== D.level;
  Object.assign(D, r); setFish(r.fish);
  if (grew) { applyRoom(); bg = null; resetCats(); C.toast(`擴建好了！房間變成 ${RM.w} 格寬`); }
  else if (it.kind) C.toast(`買到了「${it.name}」！按「換上」就會換掉`);
  else C.toast(`買到了「${it.name}」！按「擺進房間」放進貓窩`);
  refresh();
}
/** 擺進房間：自動找第一個空位（鍵盤也能用），之後可以再點它移動 */
function put(id) {
  const it = DEN_ITEM.get(id), spot = freeSpot(it);
  if (D.layout.length >= D.maxPlaced) return C.toast(`最多擺 ${D.maxPlaced} 件家具${D.level < ROOMS.length - 1 ? "，擴建房間可以擺更多" : ""}`);
  if (!spot) return C.toast("房間擺不下了，先收起一些家具");
  D.layout.push({ id, ...spot }); focus = id;
  refresh(); save();
}
function freeSpot(it) {
  const h = have(), y0 = it.zone === "wall" ? it.minY || 0 : RM.wall, y1 = it.zone === "wall" ? RM.wall - it.h : RM.h - it.h;
  const ok = [];
  for (let y = y0; y <= y1; y++) for (let x = 0; x + it.w <= RM.w; x++) if (!layoutError([...D.layout, { id: it.id, x, y }], h, RM)) ok.push({ x, y });
  // 先找圖不會被別的家具擋住的位置（例如窗戶不要掛在高書櫃後面）
  return ok.find((s) => !D.layout.some((e) => overlapArt({ id: it.id, ...s }, e))) || ok[0] || null;
}
/** 兩件家具的圖有沒有疊在一起 */
function overlapArt(a, b) {
  const r = (e) => { const it = DEN_ITEM.get(e.id), top = e.y + it.h - artH(it); return [e.x, top, e.x + it.w, top + artH(it)]; };
  const [a0, a1, a2, a3] = r(a), [b0, b1, b2, b3] = r(b);
  return a0 < b2 && b0 < a2 && a1 < b3 && b1 < a3;
}
function cancelHold() {
  if (!hold) return;
  if (hold.from) D.layout.push({ id: hold.id, ...hold.from });
  hold = null; refresh();
}
/** 存到伺服器（一次一個，照順序） */
function save() {
  const layout = D.layout.map((e) => ({ ...e }));
  $("#denSave").textContent = "儲存中…";
  saving = saving.then(async () => {
    const r = await C.api("/api/quest/den/save", { layout, wall: D.wall, floor: D.floor });
    if (r.error) { C.toast("沒存到：" + r.error); const s = await C.api("/api/quest/den"); if (!s.error && s.login) Object.assign(D, s); $("#denSave").textContent = ""; refresh(); return; }
    $("#denSave").textContent = "✓ 已儲存";
  });
}

/* ---------- 點房間 ---------- */
/** 拿著家具時，滑鼠位置 → 要放的格子（夾在房間和對的區域裡） */
function spotAt(it, p) {
  const tx = Math.floor(p.ax / PX), ty = Math.floor(p.ay / PX);
  const x = Math.max(0, Math.min(RM.w - it.w, tx));
  const y = it.zone === "wall" ? Math.max(it.minY || 0, Math.min(RM.wall - it.h, ty)) : Math.max(RM.wall, Math.min(RM.h - it.h, ty));
  return { x, y };
}
function clickRoom(p) {
  if (hold) {
    const it = DEN_ITEM.get(hold.id), s = spotAt(it, p), next = [...D.layout, { id: it.id, ...s }];
    const err = layoutError(next, have(), RM);
    if (err) return C.toast(err);
    D.layout = next; focus = it.id; hold = null;
    refresh(); return save();
  }
  const hit = hitTest(p);
  if (!hit) { // 空的地板：主貓走過去
    const tx = Math.floor(p.ax / PX), ty = Math.floor(p.ay / PX);
    if (ty >= RM.wall) { const r = cats.commandTile(tx, ty); if (r) blocked(r); else if (reduce()) draw(); }
  } else { const r = cats.commandUse(hit.id); if (r) blocked(r); else if (r === "" && reduce()) draw(); }
  if (!D.login) return;
  focus = hit ? hit.id : null; openChap = null;
  renderSide();
}
/** 點到哪件家具（看圖上不透明的像素，畫在上面的先算） */
function hitTest(p) {
  const order = drawOrder().filter((d) => d.e).reverse();
  for (const { e } of order) {
    const it = DEN_ITEM.get(e.id), top = (e.y + DEN_ITEM.get(e.id).h - artH(it)) * PX;
    const i = Math.floor(p.ax - e.x * PX), j = Math.floor(p.ay - top);
    if (i >= 0 && j >= 0 && i < it.w * PX && j < it.art.length && it.art[j][i] !== ".") return e;
  }
  return null;
}

/* ---------- 圖片快取 ---------- */
const BOOK = ["#3f6fd1", "#d64545", "#4caf50", "#f5c542", "#8f7cd6", "#e6845a", "#5aa9e6", "#c9693a"];
const DIGIT = {
  0: ["kkk", "k.k", "k.k", "k.k", "kkk"], 1: [".k.", "kk.", ".k.", ".k.", "kkk"], 2: ["kkk", "..k", "kkk", "k..", "kkk"], 3: ["kkk", "..k", ".kk", "..k", "kkk"],
  4: ["k.k", "k.k", "kkk", "..k", "..k"], 5: ["kkk", "k..", "kkk", "..k", "kkk"], 6: ["kkk", "k..", "kkk", "k.k", "kkk"], 7: ["kkk", "..k", ".k.", ".k.", ".k."],
  8: ["kkk", "k.k", "kkk", "k.k", "kkk"], 9: ["kkk", "k.k", "kkk", "..k", "kkk"],
};
const TROPHY = [".bbb.", "bwbwb", "bbbbb", ".ggg.", "ggggg"];
const night = () => { const h = new Date().getHours(); return h >= 18 || h < 6; };
/** 一件家具的圖（含書、獎盃、剪報），畫成 K 倍大的 canvas */
function sprite(it) {
  if (sprites.has(it.id)) return sprites.get(it.id);
  const w = it.w * PX, h = it.art.length, cv = document.createElement("canvas");
  cv.width = w * K; cv.height = h * K;
  const c = cv.getContext("2d"), dot = (x, y, col) => { c.fillStyle = col; c.fillRect(x * K, y * K, K, K); };
  const pal = (it.id === "den-window" || it.id === "den-bigwindow") && night() ? { ...it.pal, s: "#24345e", u: "#f5e27a" } : it.pal;
  it.art.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== ".") dot(x, y, pal[ch]); }));
  if (it.learn === "books") D.books.slice(0, it.slots.length).forEach((id, n) => {
    const [x, y] = it.slots[n], col = BOOK[n % BOOK.length], tall = n % 3 === 1 ? 1 : 0;
    for (let j = tall; j < 5; j++) for (let i = 0; i < 2; i++) dot(x + i, y + j, j === tall ? "#fff3e0" : col);
    dot(x, y + 3, "#ffffffaa");
  });
  if (it.learn === "trophies") D.trophies.slice(0, it.slots.length).forEach((id, n) => {
    const [x, y] = it.slots[n], b = LEVELS.get(id)?.boss.color || "#d65a5a";
    TROPHY.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== ".") dot(x + i, y + j, ch === "b" ? b : ch === "g" ? "#d9b44a" : "#ffffff"); }));
  });
  if (it.learn === "news" && D.news > 0) {
    it.slots.slice(0, Math.min(D.news, it.slots.length)).forEach(([x, y]) => {
      for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) dot(x + i, y + j, (j === 2 || j === 4) && i > 0 && i < 5 ? "#9a9aa8" : "#fff8ec");
      dot(x + 2, y, "#d64545");
    });
    const [tx, ty] = it.countAt, s = String(Math.min(99, D.news));
    for (let j = 0; j < 7; j++) for (let i = 0; i < 8; i++) dot(tx + i, ty + j, "#fff3e0");
    [...s].forEach((d, k) => DIGIT[d].forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== ".") dot(tx + 1 + (s.length === 1 ? 2 : 0) + k * 4 + i, ty + 1 + j, "#3b2418"); })));
  }
  sprites.set(it.id, cv);
  return cv;
}
/** 牆壁和地板（換牆紙、地板或擴建時才重畫）：圖案在 shared/den.js 的 wallColor、floorColor */
function background() {
  const key = [RM.w, D.wall, D.floor].join("|");
  if (bg && bgKey === key) return bg;
  const cv = document.createElement("canvas"); cv.width = AW * K; cv.height = AH * K;
  const c = cv.getContext("2d"), dot = (x, y, col) => { c.fillStyle = col; c.fillRect(x * K, y * K, K, K); };
  for (let y = 0; y < FLOOR_Y; y++) for (let x = 0; x < AW; x++) dot(x, y, wallColor(D.wall, x, y, FLOOR_Y));
  for (let y = FLOOR_Y; y < AH; y++) for (let x = 0; x < AW; x++) dot(x, y, floorColor(D.floor, x, y - FLOOR_Y));
  bg = cv; bgKey = key;
  return cv;
}
/** 會動的家具：魚缸的魚、串燈閃爍、晚上的燈光 */
function drawLive(c, e, t) {
  const it = DEN_ITEM.get(e.id), ox = e.x * PX, oy = (e.y + it.h - artH(it)) * PX, dot = (x, y, col) => { c.fillStyle = col; c.fillRect((ox + x) * K, (oy + y) * K, K, K); };
  if (it.fish) for (const [x0, y0, x1, y1] of it.fish) for (let n = 0; n < 2; n++) {
    const sp = n ? 5200 : 3700, k = ((t / sp) + n * 0.37) % 1, back = k > 0.5, u = back ? 2 - k * 2 : k * 2;
    const fx = Math.round(x0 + u * (x1 - x0 - 2)), fy = n ? y0 + 1 : y0 + 4, col = n ? "#f5c542" : "#e8892f";
    dot(fx, fy, col); dot(fx + 1, fy, col); dot(back ? fx + 2 : fx - 1, fy, col); // 魚身、尾巴
    if (Math.floor(t / 900 + n) % 3 === 0) dot(fx + (back ? -1 : 2), fy - 2 - (Math.floor(t / 300) % 2), "#ffffff"); // 泡泡
  }
  if (it.twinkle) it.twinkle.forEach(([x, y], n) => { if ((Math.floor(t / 500) + n) % 3 === 0) { dot(x, y, "#fffbe0"); dot(x, y + 1, "#fffbe0"); } });
  if (it.glow && night()) {
    const [gx, gy] = it.glow, cx = (ox + gx) * K, cy = (oy + gy) * K, r = 26 * K;
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, "rgba(255,224,138,.35)"); g.addColorStop(1, "rgba(255,224,138,0)");
    c.fillStyle = g; c.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
}

/* ---------- 貓（client/den-cats.js） ---------- */
const cats = new Cats(() => D.layout, (e, row) => drawItem($("#denCv").getContext("2d"), e, 1, row), (m) => blocked(m));
/** 貓走不過去：跳出提示，房間下面也寫一下 */
let tipT = 0;
function blocked(m) {
  C.toast(m);
  $("#denTip").textContent = "🐾 " + m; clearTimeout(tipT);
  tipT = setTimeout(renderHint, 3000);
}
const zOf = (id) => { const e = placed(id), it = e && DEN_ITEM.get(e.id); return e ? (e.y + it.h) * PX - 0.5 : 0; };

/* ---------- 畫房間 ---------- */
/** 要畫的東西，照前後排好：牆上的、地毯，然後地板家具和貓依腳的位置 */
function drawOrder() {
  const L = D.layout;
  const it = (e) => DEN_ITEM.get(e.id);
  const out = [];
  for (const e of L) {
    const x = it(e), z = x.zone === "wall" ? -2 : x.flat ? -1 : (e.y + x.h) * PX - 0.5;
    out.push({ e, z });
  }
  for (const k of cats.drawables(K, zOf)) out.push({ cat: k, z: k.z });
  return out.sort((a, b) => a.z - b.z);
}
function drawItem(c, e, alpha = 1, rows = null) {
  const it = DEN_ITEM.get(e.id), s = sprite(it), top = e.y + it.h - artH(it);
  c.globalAlpha = alpha;
  const y0 = rows ? rows : 0, h = it.art.length - y0;
  c.drawImage(s, 0, y0 * K, it.w * PX * K, h * K, e.x * PX * K, (top * PX + y0) * K, it.w * PX * K, h * K);
  c.globalAlpha = 1;
}
function draw(t = performance.now()) {
  const cv = $("#denCv"); if (!cv) return;
  const c = cv.getContext("2d"); c.imageSmoothingEnabled = false;
  c.drawImage(background(), 0, 0);
  if (hold) { // 可以放的區域
    const it = DEN_ITEM.get(hold.id);
    c.fillStyle = "rgba(109,174,79,.12)";
    if (it.zone === "wall") c.fillRect(0, 0, AW * K, FLOOR_Y * K); else c.fillRect(0, FLOOR_Y * K, AW * K, (AH - FLOOR_Y) * K);
    c.strokeStyle = "rgba(59,36,24,.18)"; c.lineWidth = 2;
    for (let x = 0; x <= RM.w; x++) { c.beginPath(); c.moveTo(x * PX * K, 0); c.lineTo(x * PX * K, AH * K); c.stroke(); }
    for (let y = 0; y <= RM.h; y++) { c.beginPath(); c.moveTo(0, y * PX * K); c.lineTo(AW * K, y * PX * K); c.stroke(); }
  }
  for (const d of drawOrder()) {
    if (d.cat) d.cat.draw(c, t);
    else { drawItem(c, d.e); drawLive(c, d.e, t); }
    if (focus && d.e?.id === focus && !hold) outline(c, d.e, "#d9741a");
  }
  if (hold && hover) {
    const it = DEN_ITEM.get(hold.id), s = spotAt(it, hover), e = { id: it.id, ...s };
    const okk = !layoutError([...D.layout, e], have(), RM);
    drawItem(c, e, 0.65);
    c.strokeStyle = okk ? "#3f8f2f" : "#d4302f"; c.lineWidth = 6;
    c.strokeRect(s.x * PX * K + 3, s.y * PX * K + 3, it.w * PX * K - 6, it.h * PX * K - 6);
  }
}
function outline(c, e, col) {
  const it = DEN_ITEM.get(e.id), top = e.y + it.h - artH(it);
  c.strokeStyle = col; c.lineWidth = 4; c.setLineDash([12, 8]);
  c.strokeRect(e.x * PX * K + 2, top * PX * K + 2, it.w * PX * K - 4, artH(it) * PX * K - 4);
  c.setLineDash([]);
}
function start() {
  cancelAnimationFrame(raf);
  if (reduce()) { draw(); return; }
  last = performance.now();
  const loop = (t) => {
    if ($("#den").hidden) { raf = 0; return; }
    cats.update(t, Math.min(0.1, (t - last) / 1000)); last = t;
    draw(t);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
}
