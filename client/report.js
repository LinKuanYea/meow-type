// 打字分析的畫面：一般練習和冒險模式共用（分析本身在 shared/analyze.js）
import { baseKey, show, esc, tips } from "/shared/analyze.js";

/** 鍵盤熱區：哪些鍵打錯 */
export function kbHTML(A) {
  const cnt = {}; A.E.forEach((k) => { const b = baseKey(k.exp); cnt[b] = (cnt[b] || 0) + 1; });
  const mx = Math.max(1, ...Object.values(cnt));
  const cell = (k, l, cl = "") => { const n = cnt[k] || 0; return `<span class="${cl}" title="${esc(k)}：${n}" style="${n ? `background:color-mix(in srgb,var(--bad) ${20 + (60 * n) / mx}%,var(--soft));color:#fff` : ""}">${esc(l || k.toUpperCase())}</span>`; };
  const rows = ["`1234567890-=", "qwertyuiop[]\\", "asdfghjkl;'", "zxcvbnm,./"];
  return `<div class="kb">${rows.map((r, i) => `<div style="padding-left:${i * 10}px">${[...r].map((k) => cell(k)).join("")}${i === 2 ? cell("Enter", "↵") : ""}</div>`).join("")}<div style="padding-left:60px">${cell("空白", "空白鍵", "sp")}</div></div>`;
}

/** 冒險模式結算的「打字分析」：建議、錯誤分類、哪些鍵打錯、速度變化、停最久的地方 */
export function analysisHTML(A, lang, rule) {
  const T = tips(A, { cat: lang, rule, pastes: 0, ime: 0 }), c = A.cls, code = lang === "cpp" || lang === "py";
  const chip = (l, n) => `<span class="${n ? "hot" : ""}">${l} ${n}</span>`;
  const mx = Math.max(1, ...A.seg);
  return `<div class="cols"><div><h3>建議</h3><ul class="tips">${T.map(([b, t]) => `<li><b>${b}</b>${t}</li>`).join("") || "<li><b>很穩</b>這次沒有明顯的問題。</li>"}</ul></div>
   <div><h3>錯誤分類</h3><div class="chips">${chip("全形半形", c.width.length)}${code ? chip("縮排", c.indent.length) + chip("大小寫", c.kase.length) : ""}${lang === "cpp" ? chip("分號", c.semi.length) : ""}${code ? chip("Enter", c.enter.length) : ""}${chip("其他", c.other.length)}</div>
   ${lang !== "zh" ? (A.topKeys.length ? "<h3>哪些鍵打錯</h3>" + kbHTML(A) : "") : A.topKeys.length ? `<h3>常打錯的字</h3><p>${A.topKeys.slice(0, 8).map(([k, n]) => `<code>${esc(show(k))}</code>×${n}`).join("　")}</p>` : ""}
   <h3>速度變化</h3><div class="curve">${A.seg.map((v) => `<i style="height:${(v / mx) * 100}%" title="${Math.round(v)}"></i>`).join("")}</div><div class="cl"><span>開始</span><span>結束</span></div>
   ${A.pauses.length ? `<h3 style="margin-top:16px">停最久的地方</h3><ol class="pz">${A.pauses.map((k) => `<li><code>${esc(show(k.exp))}</code> 前停了 ${(k.gap / 1000).toFixed(1)} 秒</li>`).join("")}</ol>` : ""}</div></div>`;
}
