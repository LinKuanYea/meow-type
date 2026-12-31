// 聖誕活動期間整個頁面下雪（時間照 shared/event-info.js，活動結束自己消失）
// 互動：滑鼠靠近雪花會被推開、滑鼠移動帶起風、點一下雪花往外炸開、畫面底部會積雪（滑鼠掃過可以撥開）
// 不擋操作（畫布 pointer-events:none）；打字時雪變淡；手機螢幕鍵盤打開時不下；左下角 ❄ 按鈕可以關（記在瀏覽器）
// 網址加 ?snow=1 可以在活動以外的時間預覽
import { eventOpen } from "/shared/event-info.js";

const KEY = "mt-snow";
const preview = new URLSearchParams(location.search).get("snow") === "1";
if (eventOpen() || preview) start();

function start() {
  let pref = null;
  try { pref = localStorage.getItem(KEY); } catch {}
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let on = pref ? pref === "on" : !reduce; // 系統設定「減少動態效果」的人預設不下雪

  const cv = document.createElement("canvas");
  cv.className = "snowcv"; cv.setAttribute("aria-hidden", "true");
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "snowbtn"; btn.textContent = "❄"; // 關閉時的斜線用 CSS 畫（組合字元在有些字型會變成方框）
  const label = () => { btn.classList.toggle("off", !on); btn.title = btn.ariaLabel = on ? "關掉下雪" : "打開下雪"; btn.setAttribute("aria-pressed", String(on)); };
  label();
  document.body.append(cv, btn);
  const ctx = cv.getContext("2d");

  let W = 0, H = 0, dpr = 1, flakes = [], pile = [], raf = 0, last = 0, wind = 0;
  const COL = 6; // 積雪每一格的寬度（px）
  const mouse = { x: -999, y: -999, vx: 0, t: 0 };
  const dark = matchMedia("(prefers-color-scheme: dark)");

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + "px"; cv.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(160, Math.max(50, (W * H) / 9000)));
    while (flakes.length < n) flakes.push(flake(true));
    flakes.length = n;
    const cols = Math.ceil(W / COL) + 1, old = pile;
    pile = Array.from({ length: cols }, (_, i) => old[i] || 0);
  }
  function flake(anywhere) {
    const r = 1 + Math.random() * 2.6; // 大的近、落得快
    return { x: Math.random() * W, y: anywhere ? Math.random() * H : -10 - Math.random() * 40, r, vx: 0, vy: 0, fall: 18 + r * 16, ph: Math.random() * 6.3, sw: 8 + Math.random() * 14 };
  }

  function step(t) {
    raf = requestAnimationFrame(step);
    const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
    // 滑鼠移動帶起的風，慢慢回到微風
    wind += (mouse.vx * 0.15 - wind) * Math.min(1, dt * 1.5); mouse.vx *= Math.max(0, 1 - dt * 4);
    const typing = !!document.querySelector(".box.on, #box.on");
    const alpha = typing ? 0.35 : 1;
    ctx.clearRect(0, 0, W, H);
    const col = dark.matches ? "255,255,255" : "120,160,200";
    ctx.fillStyle = `rgba(${col},${0.85 * alpha})`;
    ctx.beginPath();
    for (const f of flakes) {
      f.ph += dt * 1.3;
      // 被滑鼠推開
      const dx = f.x - mouse.x, dy = f.y - mouse.y, d2 = dx * dx + dy * dy;
      if (d2 < 9000 && d2 > 0.01) { const d = Math.sqrt(d2), k = (1 - d / 95) * 900 * dt; f.vx += (dx / d) * k; f.vy += (dy / d) * k; }
      f.vx *= Math.max(0, 1 - dt * 2.2); f.vy *= Math.max(0, 1 - dt * 2.2);
      f.x += (f.vx + wind * (f.r / 3) + Math.sin(f.ph) * f.sw * 0.5) * dt;
      f.y += (f.fall + f.vy) * dt;
      if (f.x < -10) f.x += W + 20; else if (f.x > W + 10) f.x -= W + 20;
      // 落到積雪上：積起來，再從上面落一片新的
      const c = Math.max(0, Math.min(pile.length - 1, Math.round(f.x / COL)));
      if (f.y > H - pile[c] - f.r) {
        if (f.vy > -5) addSnow(c, f.r * 2.2);
        Object.assign(f, flake(false));
      } else if (f.y < -60) f.y = -10;
      ctx.moveTo(f.x + f.r, f.y); ctx.arc(f.x, f.y, f.r, 0, 6.2832);
    }
    ctx.fill();
    // 積雪：慢慢融化、滑鼠靠近底部會撥開
    const near = mouse.y > H - 70 && performance.now() - mouse.t < 300;
    for (let i = 0; i < pile.length; i++) {
      pile[i] = Math.max(0, pile[i] - dt * 0.03);
      if (near && Math.abs(i * COL - mouse.x) < 40) pile[i] = Math.max(0, pile[i] - dt * 60);
    }
    ctx.fillStyle = `rgba(${dark.matches ? "245,248,255" : "205,225,240"},${0.9 * alpha})`;
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let i = 0; i < pile.length; i++) ctx.lineTo(i * COL, H - pile[i]);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  }
  function addSnow(c, h) {
    const MAX = 24;
    pile[c] = Math.min(MAX, pile[c] + h);
    // 往旁邊塌：比鄰居高太多就分一點過去，積雪才會圓圓的
    for (const n of [c - 1, c + 1]) if (pile[n] !== undefined && pile[c] - pile[n] > 3) { const m = (pile[c] - pile[n]) / 3; pile[c] -= m; pile[n] += m; }
  }

  function burst(x, y) {
    for (const f of flakes) {
      const dx = f.x - x, dy = f.y - y, d = Math.hypot(dx, dy);
      if (d < 220 && d > 0.01) { const k = (1 - d / 220) * 420; f.vx += (dx / d) * k; f.vy += (dy / d) * k - 60; }
    }
    // 點的地方多噴出幾片雪
    for (let i = 0; i < 10; i++) {
      const f = flakes[(Math.random() * flakes.length) | 0], a = Math.random() * 6.28, s = 120 + Math.random() * 220;
      Object.assign(f, { x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 80 });
    }
  }

  // 事件都掛在 window、passive，不影響頁面原本的操作
  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" && e.buttons === 0) return;
    const now = performance.now(), dt = Math.max(16, now - mouse.t);
    if (mouse.x > -999 && dt < 200) mouse.vx = Math.max(-1500, Math.min(1500, ((e.clientX - mouse.x) / dt) * 1000));
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.t = now;
  }, { passive: true });
  addEventListener("pointerdown", (e) => { if (on && e.target !== btn) burst(e.clientX, e.clientY); }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { mouse.x = mouse.y = -999; });
  addEventListener("resize", resize);

  function run() {
    const want = on && !document.hidden && !document.body.classList.contains("vkon");
    cv.hidden = !want;
    if (want && !raf) { last = performance.now(); raf = requestAnimationFrame(step); }
    if (!want && raf) { cancelAnimationFrame(raf); raf = 0; }
  }
  btn.addEventListener("click", () => {
    on = !on; label();
    try { localStorage.setItem(KEY, on ? "on" : "off"); } catch {}
    run();
  });
  document.addEventListener("visibilitychange", run);
  new MutationObserver(run).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  resize(); run();
}
