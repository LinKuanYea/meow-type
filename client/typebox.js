// 打字框：顯示題目、游標、打對打錯的顏色，接收鍵盤與輸入法（一般練習與冒險模式共用）
// 判定一律交給 shared/judge.js 的 Typist；這裡只負責把鍵盤事件變成 [時間, 種類, …] 交給 h.event()
import { show, esc } from "/shared/analyze.js";
import { VKeyboard } from "/vkb.js";

/**
 * els：{ box, txt, ta, comp }
 * h：{ ty(): 目前的 Typist 或 null、active(): 還在打（沒結束）、started(): 已經開始計時、
 *      isCode()、cat()、rule()、event(ev)、escape()、pasted()、ime()：輸入法在中文模式（打程式時）、
 *      mask(i)：第 i 個字要藏起來（英文島「看中文拼英文」：只給首尾字母），可以不給、
 *      vkb：手機、平板用喵打的螢幕鍵盤（client/vkb.js；指法入門不用）、touch()：這一局用觸控打了一下、
 *      hintOk()：現在可以按提示鍵（英文島）、toast(msg) }
 */
export function TypeBox({ box, txt, ta, comp }, h) {
  let spans = [], composing = false, lastComp = { t: 0, d: "" };
  // 螢幕鍵盤：按鍵直接送事件（一個鍵一個事件）；觸控打的每一下都通知 h.touch()（排行榜依輸入方式分開）
  const VK = h.vkb ? VKeyboard({
    box, ta, send: (ev) => { if (h.active()) E([0, ...ev, ...(ev[0] === "i" ? [0] : [])]); },
    next: () => { const ty = h.ty(); return (ty && ty.text[ty.typed.length]) || ""; },
    lineIndent: () => { const ty = h.ty(); if (!ty) return false; const i = ty.typed.length; return ty.text.substr(i, 4) === "    " && ty.lineStart(i); },
    isCode: () => h.isCode(), ok: () => h.cat() !== "zh", cjk: () => { const ty = h.ty(); return !!ty && h.cat() !== "zh" && /[\u3000-\u9fff\uff00-\uffef]/.test(ty.text); },
    active: () => h.active(), hintOk: () => !!h.hintOk?.(), hint: () => h.tab?.(), composing: () => composing,
    toast: (m) => h.toast?.(m), cursor: () => spans[Math.min(h.ty()?.typed.length ?? 0, spans.length - 1)],
  }) : null;
  /** 送出一個事件（觸控打的另外通知） */
  function E(ev) { if (VK && VK.touch() && h.active()) h.touch?.(); h.event(ev); }
  // 手機鍵盤（Android 的 Gboard 等）打英文也會用「組字」：一個字還沒打完就是一段組字。
  // latin＝這段組字是英文字母，邊組字邊把新多出來的字母當成一個一個按鍵送出去（時間才對，也不會被當成一次湧進很多字）
  let latin = false, sent = "", imeWarned = false;
  const ASCII = /^[\x20-\x7e]*$/;
  // 手機輸入的特殊情況記到伺服器 log（每頁最多 8 筆），方便查「為什麼被判定貼上」
  let reports = 0;
  const report = (kind, detail) => {
    if (reports++ >= 8) return;
    try { fetch("/api/client-error", { method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true, body: JSON.stringify({ v: document.documentElement.getAttribute("data-v") || "", msg: `[手機輸入] ${kind} ${String(detail).slice(0, 80)}`, ua: navigator.userAgent }) }); } catch {}
  };
  /** 組字內容從 sent 變成 d：刪掉不一樣的部分、送出新多的字母（每個字母算一個按鍵） */
  function diffTo(d) {
    let p = 0; while (p < sent.length && p < d.length && sent[p] === d[p]) p++;
    for (let k = sent.length; k > p; k--) E([0, "b"]);
    for (const c of d.slice(p)) E([0, "i", c, 0]);
    sent = d;
  }

  function build() {
    const ty = h.ty();
    txt.className = h.cat() === "zh" ? "zh" : "";
    const t = ty.text; let s = "", ls = true;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (c === "\n") { s += `<span class="nl">↵</span><br>`; ls = true; continue; }
      if (c === " " && ls && h.isCode()) { s += `<span class="ind">·</span>`; continue; }
      ls = false;
      s += h.mask?.(i) && c !== " " ? `<span class="hid">_</span>` : `<span>${esc(c)}</span>`;
    }
    txt.innerHTML = s; spans = [...txt.querySelectorAll("span")]; txt.scrollTop = 0;
    VK?.update();
  }
  function paint() {
    const ty = h.ty(), fb = h.rule() === "back" ? ty.firstBad() : -1, n = ty.typed.length;
    spans.forEach((s, i) => {
      const t = ty.typed[i], base = s.classList.contains("ind") ? "ind" : s.classList.contains("nl") ? "nl" : s.classList.contains("hid") ? "hid" : "";
      let c = base;
      const tip = base === "hid" && t === undefined && h.reveal?.(i); // 打錯過或按了提示：亮出正確的字母
      if (base === "hid") s.textContent = t === undefined ? (tip ? ty.text[i] : "_") : t === ty.text[i] ? ty.text[i] : t; // 藏起來的字：打了才顯示
      if (t === undefined) { if (i === n) c += " cur"; delete s.dataset.got; }
      else {
        const ok = t === ty.text[i] && (fb < 0 || i < fb);
        c += ok ? " ok" : " bad";
        if (!ok && t !== ty.text[i]) s.dataset.got = show(t); else delete s.dataset.got;
      }
      if (base === "hid" && t === undefined && h.reveal?.(i)) c += " tip";
      s.className = c.trim();
    });
    const cur = spans[Math.min(n, spans.length - 1)];
    if (cur) {
      const b = box.getBoundingClientRect(), r = cur.getBoundingClientRect();
      const x = (n >= spans.length ? r.right : r.left) - b.left, y = r.top - b.top;
      ta.style.left = x + "px"; ta.style.top = y + "px"; comp.style.left = x + "px"; comp.style.top = y - 4 + "px";
      const tr = txt.getBoundingClientRect();
      if (r.bottom > tr.bottom - 10 || r.top < tr.top) cur.scrollIntoView({ block: "center" });
    }
    if (VK) { VK.update(); VK.keepVisible(); }
  }

  ta.addEventListener("keydown", (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === "Tab") { e.preventDefault(); if (h.isCode()) E([0, "t"]); else h.tab?.(); }
    else if (e.key === "Escape") { e.preventDefault(); h.escape(); }
    // 倒退鍵在 keydown 就處理：輸入欄一直是空的，Safari 在空欄位按倒退鍵不會送 beforeinput，原本刪不掉打錯的字
    // Option（Mac）／Ctrl（Windows）＋倒退＝刪一個字詞、⌘＋倒退＝刪到行首，跟原本 beforeinput 的 delete…Backward 一樣算 "w"
    else if (e.key === "Backspace") { e.preventDefault(); E([0, e.altKey || e.ctrlKey || e.metaKey ? "w" : "b"]); }
  });
  ta.addEventListener("beforeinput", (e) => {
    const t = e.inputType || "";
    if (composing || e.isComposing || t.includes("Composition")) return;
    e.preventDefault();
    if (t === "insertText") {
      const d = e.data || "";
      if (Date.now() - lastComp.t < 80 && d === lastComp.d) return;
      if (Array.from(d).length > 3) report("一次多字 insertText", `${d.length} 字`); // 多半是手機鍵盤的建議字（預測文字）
      E([0, "i", d, 0]);
    } else if (t === "insertLineBreak" || t === "insertParagraph") E([0, "i", "\n", 0]);
    else if (t === "deleteContentBackward") E([0, "b"]);
    else if (t.startsWith("delete") && t.endsWith("Backward")) E([0, "w"]);
    else if (t.startsWith("insertFrom")) { report("被當成貼上 " + t, (e.data || "").length + " 字"); h.pasted(); }
    else if (t) report("沒處理的輸入 " + t, (e.data || "").length + " 字");
  });
  ta.addEventListener("compositionstart", () => {
    composing = true; sent = ""; imeWarned = false;
    latin = h.cat() !== "zh"; // 中文題一定是注音／倉頡等輸入法；其他題庫先當成手機鍵盤打英文，出現中文才改
    // 開始組字就開始計時（不然注音整句組好再按 Enter，時間幾乎是 0，速度會變成好幾百）
    if (h.active() && !h.started()) E([0, "c"]);
  });
  /** 組字裡出現中文（注音、拼音選字）：打程式、英文時提醒切換成英文輸入（字串裡本來就要打中文的不提醒） */
  function imeCheck() {
    if (imeWarned || h.cat() === "zh" || !h.active()) return;
    const ty = h.ty(), next = (ty && ty.text[ty.typed.length]) || "";
    if (!/[　-鿿＀-￯]/.test(next)) { imeWarned = true; h.ime(); }
  }
  ta.addEventListener("compositionupdate", (e) => {
    const d = e.data || "";
    if (latin && ASCII.test(d)) { comp.textContent = ""; if (h.active()) diffTo(d); return; }
    if (latin) { if (h.active()) diffTo(""); latin = false; } // 原來是輸入法在選字：剛剛送出的字母收回來，等選好字再一次送
    comp.textContent = d; imeCheck();
  });
  ta.addEventListener("compositionend", (e) => {
    composing = false; comp.textContent = "";
    const d = e.data || ""; lastComp = { t: Date.now(), d };
    setTimeout(() => { ta.value = ""; }, 0);
    if (latin && ASCII.test(d)) { if (h.active()) diffTo(d); sent = ""; return; }
    if (latin && sent) diffTo("");
    latin = false; sent = "";
    if (d) E([0, "i", d, 1]);
  });
  ta.addEventListener("input", () => { if (!composing) ta.value = ""; });
  ta.addEventListener("paste", (e) => { e.preventDefault(); h.pasted(); });
  ta.addEventListener("drop", (e) => { e.preventDefault(); h.pasted(); });
  ["copy", "cut", "contextmenu", "dragstart"].forEach((ev) => box.addEventListener(ev, (e) => e.preventDefault()));
  ta.addEventListener("focus", () => box.classList.add("on"));
  ta.addEventListener("blur", () => box.classList.remove("on"));
  box.addEventListener("mousedown", (e) => { e.preventDefault(); if (h.active()) ta.focus({ preventScroll: true }); });
  box.addEventListener("touchend", () => { if (h.active()) ta.focus({ preventScroll: true }); });

  return {
    build, paint, focus: () => { ta.value = ""; ta.focus({ preventScroll: true }); },
    /** 使用者明確要開始打（按了「同一題再一次」等）：觸控裝置叫出螢幕鍵盤 */
    engage: () => VK?.engage(),
    /** 現在是不是觸控輸入（排行榜預設看這個） */
    touch: () => !!VK?.touch(),
  };
}
