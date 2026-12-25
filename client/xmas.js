// 限時活動頁（冒險模式的「🎄 聖誕活動」分頁）：全站共用的聖誕樹、目標、5 個關卡、掛燈排行。
// 活動設定與關卡在 /shared/event.js；燈數、排行從 GET /api/event 來（伺服器從過關紀錄算）。
import { EVENT, EVENT_LEVELS } from "/shared/event.js";
import { esc } from "/shared/analyze.js";
import { drawDressed } from "/cat.js";

const U = 5, GW = 128, GH = 84; // 畫布 640 × 420，每個像素格 5 × 5
const CX = 64, TOP = 13, BOT = 67;
const COL = ["#ffd84a", "#ff6b5c", "#6fc3ff", "#ff9ad0", "#a4f07a"];
/** 樹在第 y 列的半寬（四層，越下面越寬） */
function half(y) {
  if (y < TOP || y > BOT) return -1;
  const tier = [[13, 26, 2, 11], [23, 40, 6, 18], [36, 54, 11, 26], [50, 67, 17, 33]];
  let h = 0;
  for (const [a, b, p, q] of tier) if (y >= a && y <= b) h = Math.max(h, Math.round(p + ((q - p) * (y - a)) / (b - a)));
  return h;
}
/** 100 顆燈泡的位置：先在樹上排格子，再用固定的亂數挑順序（每次打開都一樣，亮的燈才會散開） */
function bulbs(n) {
  const all = [];
  for (let y = TOP + 4, r = 0; y <= BOT - 2; y += 4, r++) { const h = half(y) - 2; for (let x = -h + (r % 2 ? 2 : 0); x <= h; x += 4) all.push([CX + x, y]); }
  let s = 20261225;
  for (let i = all.length - 1; i > 0; i--) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; const j = (s >>> 8) % (i + 1); [all[i], all[j]] = [all[j], all[i]]; }
  return all.slice(0, n);
}
const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function drawTree(cv, E, outfit, t) {
  const c = cv.getContext("2d"), px = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x * U, y * U, w * U, h * U); };
  c.imageSmoothingEnabled = false;
  const g = c.createLinearGradient(0, 0, 0, cv.height); g.addColorStop(0, "#131e38"); g.addColorStop(1, "#3f5f8c"); c.fillStyle = g; c.fillRect(0, 0, cv.width, cv.height);
  for (let i = 0; i < 34; i++) px((i * 47) % GW, (i * 29) % 46, 1, 1, `rgba(255,255,225,${0.3 + 0.3 * Math.sin(t / 800 + i)})`);
  for (let x = 0; x < GW; x++) { const h = 6 + Math.round(3 * Math.sin(x / 11) + 2 * Math.sin(x / 5)); px(x, 74 - h, 1, h, "#7f9ac0"); }
  px(0, 72, GW, 12, "#eef5fc"); for (let x = 0; x < GW; x += 6) px(x, 74 + ((x / 6) % 3), 3, 1, "#c9d9ec");
  px(CX - 3, BOT + 1, 7, 6, "#6b4426"); px(CX - 5, BOT + 6, 11, 5, "#b5452f"); px(CX - 5, BOT + 6, 11, 1, "#d6675a");
  for (let y = TOP; y <= BOT; y++) { const h = half(y); px(CX - h, y, h * 2 + 1, 1, y % 5 === 4 ? "#256b38" : "#2f7d43"); px(CX + h - Math.ceil(h / 3), y, Math.ceil(h / 3) + 1, 1, "#235f33"); }
  const on = Math.min(E.lights, E.full), full = E.lights >= E.full;
  // 樹頂的星星：點滿才會亮
  const sc = full ? (Math.floor(t / 500) % 2 ? "#fff2a8" : "#ffd84a") : "#6d7690";
  if (full) { c.fillStyle = "rgba(255,220,90,.25)"; c.beginPath(); c.arc((CX + 0.5) * U, 9.5 * U, 9 * U, 0, 7); c.fill(); }
  px(CX, 5, 1, 9, sc); px(CX - 1, 7, 3, 5, sc); px(CX - 4, 8, 9, 2, sc);
  bulbs(E.full).forEach(([x, y], i) => {
    if (i >= on) return px(x, y, 1, 1, "#17452a");
    const tw = 0.72 + 0.28 * Math.sin(t / 420 + i * 2.1), col = COL[i % COL.length];
    c.globalAlpha = 0.28 * tw; px(x - 1, y - 1, 4, 4, col); c.globalAlpha = tw; px(x, y, 2, 2, col); c.globalAlpha = 1;
  });
  // 達成一個目標，樹下多一個禮物
  E.goals.forEach((gl, i) => { if (!gl.done) return; const x = 84 + i * 13, w = 10, col = ["#d6675a", "#4a8bd6", "#5fae4c"][i]; px(x, 69, w, 9, col); px(x + 4, 69, 2, 9, "#ffe9a8"); px(x, 72, w, 1, "#ffe9a8"); px(x + 2, 67, 2, 2, "#ffe9a8"); px(x + 6, 67, 2, 2, "#ffe9a8"); });
  drawDressed(c, 12 * U, (78 - 14) * U + 2, U * 1.4, Math.floor(t / 900) % 5 === 0 ? 1 : 0, outfit);
  c.fillStyle = "rgba(255,255,255,.9)";
  for (let i = 0; i < 60; i++) { const v = 0.012 + (i % 4) * 0.005; c.fillRect(((i * 83 + Math.sin(t / 1100 + i) * 9) % cv.width + cv.width) % cv.width, (i * 71 + t * v) % cv.height, i % 3 ? 3 : 5, i % 3 ? 3 : 5); }
}

const left = (ms) => { if (ms <= 0) return "活動結束了"; const d = Math.floor(ms / 86400000), h = Math.floor((ms % 86400000) / 3600000); return d ? `還有 ${d} 天 ${h} 小時` : h ? `還有 ${h} 小時` : "最後一小時"; };
let raf = 0;
/**
 * ctx：{ el, hint, ST, starsTxt, etaHTML, leftChars, unlocked, api, visible() }；關卡卡片的 data-lv 由 quest.js 接手點擊
 */
export async function renderXmas(ctx) {
  const { el, hint, ST } = ctx;
  hint.innerHTML = `打 5 個聖誕關卡，每過一關，就在<b>全站共用的聖誕樹</b>上點亮一盞燈。同一關每天可以再點一盞。★ 正確率 85%・★★ 95%・★★★ 再加上速度達標。${ST.login ? "" : `<b>沒登入也能玩，登入才能點燈、拿小魚乾和聖誕帽。</b><button type="button" class="link dologin">用 Google 登入</button>`}`;
  if (!el.querySelector("#xmTree")) el.innerHTML = '<p class="empty">載入中…</p>';
  const E = await ctx.api("/api/event");
  if (!ctx.visible()) return;
  if (E.error) { el.innerHTML = `<p class="empty">${esc(E.error)}</p>`; return; }
  const lvs = [...EVENT_LEVELS.values()], pct = Math.min(100, (E.lights / E.full) * 100);
  el.innerHTML = `<div class="xm">
    <div class="xm-top"><canvas id="xmTree" class="xm-tree" width="${GW * U}" height="${GH * U}" role="img" aria-label="全站的聖誕樹，已經點亮 ${E.lights} 盞燈"></canvas>
      <div class="xm-side"><p class="wb-tag">${esc(left(EVENT.end - E.now))}・12/31 晚上結束</p><h3>${esc(EVENT.title)}</h3>
        <p class="xm-n"><strong>${E.lights}</strong> 盞燈${E.people ? `<small>（${E.people} 個人一起點的）</small>` : ""}</p>
        ${E.me ? `<p>你點了 <b>${E.me.lights}</b> 盞。${E.me.lights ? "達成目標時，禮物會自動送到你這裡。" : "先過任一關，點亮你的第一盞燈！"}</p>` : ""}
        <ol class="xm-goals">${E.goals.map((g) => `<li class="${g.done ? "done" : ""}"><b>${g.done ? "✓" : "🎁"} ${g.n} 盞</b> ${esc(g.name)}</li>`).join("")}</ol>
        <p class="hint">目標達成後，有點過燈的人都有禮物，晚一點加入也拿得到。</p></div></div>
    <div class="xm-bar" role="progressbar" aria-label="全站點燈進度" aria-valuemin="0" aria-valuemax="${E.full}" aria-valuenow="${Math.min(E.lights, E.full)}"><i style="width:${pct.toFixed(1)}%"></i>${E.goals.slice(0, -1).map((g) => `<em style="left:${(g.n / E.full) * 100}%"></em>`).join("")}</div>
    <ol class="lvls xm-lvls">${lvs.map((lv) => {
      const s = ST.stars[lv.id] || 0, open = ctx.unlocked(lv, ST.stars);
      return `<li><button type="button" class="lvl${lv.big ? " big" : ""}${s ? " done" : ""}" data-lv="${lv.id}"${open ? "" : " disabled"}><span class="lvn">${esc(lv.tag)}</span><span class="lvt">${esc(lv.name)}</span>
        <span class="lvs" aria-label="${s} 顆星">${open ? ctx.starsTxt(s) : "🔒"}</span>${open ? ctx.etaHTML(lv, ctx.leftChars(lv)) : `<span class="lve">先過任意 ${lv.anyN} 關</span>`}${lv.drop ? `<span class="lvd">掉落：聖誕帽</span>` : ""}</button></li>`;
    }).join("")}</ol>
    <div class="board"><h4>點燈排行</h4>${E.top.length ? `<table class="lb"><tbody>${E.top.map((r, i) => `<tr class="${r.me ? "me" : ""}"><td class="rk">${i + 1}</td><td>${esc(r.name)}${r.me ? "（你）" : ""}</td><td class="n">${r.n} 盞</td></tr>`).join("")}</tbody></table>` : '<p class="empty">還沒有人點燈，第一盞等你！</p>'}</div>
    <p class="hint">這 5 關是活動特製的（故事由 Claude 查證改寫，程式是 Claude 寫的），不是 MeowJudge 的題目。</p></div>`;
  const cv = el.querySelector("#xmTree");
  cancelAnimationFrame(raf);
  if (reduce()) return drawTree(cv, E, ST.outfit, 0);
  let last = 0;
  const loop = (t) => { if (!cv.isConnected || !ctx.visible()) return; if (t - last > 60) { last = t; drawTree(cv, E, ST.outfit, t); } raf = requestAnimationFrame(loop); };
  raf = requestAnimationFrame(loop);
}
