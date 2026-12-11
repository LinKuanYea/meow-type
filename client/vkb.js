// 螢幕鍵盤（手機、平板）：擋掉系統鍵盤（預測文字、自動修正、組字常被誤判），改用喵打自己畫的鍵盤。
// 由打字框（client/typebox.js）建立；按鍵直接變成 [時間, 種類, …] 交給打字框，判定照樣在 shared/judge.js。
//
// 什麼時候出現：觸控裝置（pointer: coarse）、沒偵測到實體鍵盤、這一題不是中文（中文要用注音選字）、
//   沒有選「改用系統鍵盤」、正在打字（點過打字框、還沒結束）。
// 實體鍵盤：螢幕鍵盤出現時偵測到真的按鍵（keydown），就收起螢幕鍵盤改回一般輸入；再點一下打字框會再叫出來。
// 程式題字串裡的中文：按「中」暫時換成系統鍵盤打中文，打完中文自動換回來。

const LS_SYS = "mt-syskb"; // "1"＝改用系統鍵盤（設定，存在 localStorage）
const LS_NEXT = "mt-vkb-next"; // "0"＝不要標出下一個要按的鍵
const SS_PHYS = "mt-physkb"; // 這個分頁偵測到實體鍵盤（sessionStorage）
const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch {} },
};
const ss = {
  get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch {} },
};
export const isTouchDevice = () => matchMedia("(pointer: coarse)").matches;
const CJK = /[　-鿿＀-￯]/;

/* ---------- 版面：三層（英文字母／123／#+=），字母排列跟指法入門的 QWERTY 一樣 ---------- */
// 每個鍵：字串＝打出這個字；物件＝特殊鍵 { k, w（寬度，一般鍵 = 1）, label }
const sp = (k, w, label) => ({ k, w, label });
const LAYERS = {
  abc: [
    [..."qwertyuiop"],
    [sp("gap", 0.5), ..."asdfghjkl", sp("gap", 0.5)],
    [sp("shift", 1.5, "⇧"), ..."zxcvbnm", sp("bs", 1.5, "⌫")],
  ],
  n123: [
    [..."1234567890"],
    [..."-+=*/();:\""],
    [sp("sym", 1.5, "#+="), ...".,'!?", sp("bs", 1.5, "⌫")],
  ],
  sym: [
    [..."[]{}<>#%&|"],
    [..."_\\~^`@$=\";"],
    [sp("n123", 1.5, "123"), ...".,'!?", sp("bs", 1.5, "⌫")],
  ],
};
const ROW4_CHARS = { abc: [",", ".", "'"], n123: [], sym: [] };
/** 每一層有哪些字（第 4 排的字也算） */
const CHARS = Object.fromEntries(Object.entries(LAYERS).map(([id, rows]) => [id, new Set([...rows.flat().filter((x) => typeof x === "string"), ...ROW4_CHARS[id]])]));
/** 這個字要到哪一層打（目前這層有就用目前這層） */
function layerOf(ch, cur) {
  if (/^[a-zA-Z]$/.test(ch)) return "abc";
  if (CHARS[cur].has(ch)) return cur;
  for (const id of ["abc", "n123", "sym"]) if (CHARS[id].has(ch)) return id;
  return null;
}
export const VKB_LAYERS = LAYERS; // 測試用

/**
 * o：{ box, ta, send(ev)：送出 ["i", 字]／["b"]／["t"]（打字框補上時間）、
 *      next()：下一個要打的字（沒有回傳 ""）、lineIndent()：游標在行首的縮排（Tab 可以用）、
 *      isCode()、ok()：這一題可以用螢幕鍵盤（不是中文）、cjk()：題目裡有中文（程式題的字串）、
 *      active()：正在打（還沒結束）、hintOk()／hint()：英文島的提示鍵、composing()：系統鍵盤正在組字、
 *      toast(msg)、cursor()：游標的 span（捲動用） }
 */
export function VKeyboard(o) {
  let physical = ss.get(SS_PHYS) === "1";
  let sysPref = ls.get(LS_SYS) === "1";
  let showNext = ls.get(LS_NEXT) !== "0";
  let tmp = false; // 暫時用系統鍵盤打中文
  let engaged = false; // 點過打字框（像系統鍵盤一樣：點了才出現）
  let layer = "abc", shift = 0, lastShift = 0; // shift：0 小寫、1 下一個字大寫、2 鎖定大寫
  let shown = false, timer = 0, repT = 0, engagedAt = 0;

  /* ---------- 畫面 ---------- */
  const kb = document.createElement("div");
  kb.className = "vkb"; kb.hidden = true;
  kb.setAttribute("role", "group"); kb.setAttribute("aria-label", "螢幕鍵盤");
  const pop = document.createElement("div"); pop.className = "vkpop"; pop.hidden = true; pop.setAttribute("aria-hidden", "true");
  const gear = document.createElement("button");
  gear.type = "button"; gear.className = "vkgear"; gear.hidden = true;
  const panel = document.createElement("div"); panel.className = "vkpanel"; panel.hidden = true;
  panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "螢幕鍵盤設定");
  document.body.append(kb, pop, panel);
  o.box.append(gear);

  const touchOn = () => isTouchDevice() && !physical;
  /** 螢幕鍵盤現在該不該出現 */
  const want = () => touchOn() && !sysPref && !tmp && o.ok() && o.active() && engaged && o.box.getClientRects().length > 0;

  function keyHTML(x) {
    if (typeof x === "string") {
      const c = layer === "abc" && shift ? x.toUpperCase() : x;
      return `<button type="button" class="vk" tabindex="-1" data-c="${esc(c)}" aria-label="${esc(c)}">${esc(c)}</button>`;
    }
    if (x.k === "gap") return `<span class="vkgap" style="--w:${x.w}"></span>`;
    const lab = x.k === "shift" ? (shift === 2 ? "⇪" : "⇧") : x.label;
    const name = { shift: "Shift", bs: "倒退", sym: "更多符號", n123: "數字和符號", abc: "英文字母", enter: "Enter", tab: "Tab", space: "空白", hint: "提示", cjk: "切換系統鍵盤打中文" }[x.k] || x.label;
    return `<button type="button" class="vk vks vk-${x.k}${x.k === "shift" && shift ? " on" : ""}${x.k === "shift" && shift === 2 ? " lock" : ""}" tabindex="-1" data-k="${x.k}" style="--w:${x.w}" aria-label="${name}">${lab}</button>`;
  }
  function row4() {
    const r = [sp(layer === "abc" ? "n123" : "abc", 1.5, layer === "abc" ? "123" : "ABC")];
    if (o.isCode()) r.push(sp("tab", 1.3, "Tab ⇥"));
    if (o.hintOk?.()) r.push(sp("hint", 1.6, "💡 提示"));
    if (o.cjk?.()) r.push(sp("cjk", 1.1, "中"));
    const chars = ROW4_CHARS[layer];
    const used = r.reduce((a, x) => a + x.w, 0) + chars.length + 1.5;
    const space = sp("space", Math.max(2.5, 10 - used), "空白");
    if (chars.length) r.push(chars[0], space, ...chars.slice(1)); else r.push(space);
    r.push(sp("enter", 1.5, "↵"));
    return r;
  }
  function render() {
    kb.innerHTML = `<div class="vkin">${[...LAYERS[layer], row4()].map((row) => `<div class="vkrow">${row.map(keyHTML).join("")}</div>`).join("")}</div>`;
    mark();
  }
  /** 標出下一個要按的鍵（要換層、要按 Shift 的話標那個鍵） */
  function mark() {
    kb.querySelectorAll(".nx").forEach((b) => b.classList.remove("nx"));
    if (!showNext || !shown) return;
    const ch = o.next();
    if (!ch) return;
    let sel = null;
    if (ch === "\n") sel = '[data-k="enter"]';
    else if (ch === " ") sel = o.isCode() && o.lineIndent() ? '[data-k="tab"]' : '[data-k="space"]';
    else if (CJK.test(ch)) sel = '[data-k="cjk"]';
    else {
      const to = layerOf(ch, layer);
      if (!to) return;
      if (to !== layer) sel = layer === "abc" ? '[data-k="n123"]' : to === "abc" ? '[data-k="abc"]' : to === "sym" ? '[data-k="sym"]' : '[data-k="n123"]';
      else if (/^[A-Z]$/.test(ch) && !shift) sel = '[data-k="shift"]';
      else if (/^[a-z]$/.test(ch) && shift) sel = '[data-k="shift"]';
      else sel = `[data-c="${CSS.escape(ch)}"]`;
    }
    kb.querySelector(sel)?.classList.add("nx");
  }

  /* ---------- 按鍵 ---------- */
  function press(b) {
    const c = b.dataset.c, k = b.dataset.k;
    if (c != null) {
      o.send(["i", c]);
      if (layer === "abc" && shift === 1) { shift = 0; render(); }
      popAt(b, c);
      return;
    }
    if (k === "bs") { o.send(["b"]); repT = setTimeout(function again() { o.send(["b"]); repT = setTimeout(again, 70); }, 450); return; } // 長按連續刪
    if (k === "space" || k === "enter") {
      o.send(["i", k === "space" ? " " : "\n"]);
      if (layer !== "abc") { layer = "abc"; render(); } // 符號打完按空白、Enter：回到字母（跟手機鍵盤一樣）
      return;
    }
    if (k === "tab") { o.send(["t"]); return; }
    if (k === "hint") { o.hint?.(); return; }
    if (k === "shift") {
      const t = performance.now();
      shift = shift === 0 ? 1 : shift === 1 && t - lastShift < 400 ? 2 : 0; // 快速按兩下＝鎖定大寫
      lastShift = t; render(); return;
    }
    if (k === "n123" || k === "sym" || k === "abc") { layer = k; render(); return; }
    if (k === "cjk") { useSystem(true); return; }
  }
  function popAt(b, c) {
    const r = b.getBoundingClientRect();
    pop.textContent = c; pop.hidden = false;
    pop.style.left = r.left + r.width / 2 + "px"; pop.style.top = r.top + "px";
    clearTimeout(pop._t); pop._t = setTimeout(() => { pop.hidden = true; }, 160);
  }
  const down = new Map(); // pointerId → 按著的鍵
  kb.addEventListener("pointerdown", (e) => {
    const b = e.target.closest(".vk"); e.preventDefault();
    if (!b || !shown) return;
    try { b.setPointerCapture(e.pointerId); } catch {}
    down.set(e.pointerId, b); b.classList.add("dn");
    press(b);
  });
  const up = (e) => {
    const b = down.get(e.pointerId); if (!b) return;
    down.delete(e.pointerId); b.classList.remove("dn");
    if (b.dataset.k === "bs") clearTimeout(repT);
  };
  ["pointerup", "pointercancel", "lostpointercapture"].forEach((t) => kb.addEventListener(t, up));
  // 擋掉雙擊縮放、長按選取、捲動、系統選單；也不讓打字框失去焦點
  kb.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
  kb.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });
  ["mousedown", "contextmenu", "dblclick", "selectstart"].forEach((t) => kb.addEventListener(t, (e) => e.preventDefault()));

  /* ---------- 顯示、收起 ---------- */
  function setInputMode(none) {
    const was = o.ta.getAttribute("inputmode");
    if (none) { o.ta.setAttribute("inputmode", "none"); o.ta.setAttribute("virtualkeyboardpolicy", "manual"); }
    else { o.ta.removeAttribute("inputmode"); o.ta.removeAttribute("virtualkeyboardpolicy"); }
    return was !== o.ta.getAttribute("inputmode");
  }
  /** 改用系統鍵盤（暫時：程式題的中文；或是設定）。要在點擊裡呼叫，系統鍵盤才叫得出來 */
  function useSystem(temp) {
    if (temp) tmp = true;
    update();
    o.ta.blur(); o.ta.focus({ preventScroll: true });
  }
  function update() {
    const on = want();
    // 觸控裝置、還沒偵測到實體鍵盤、不是中文：打字框一律不叫出系統鍵盤（就算螢幕鍵盤暫時收著）
    const none = touchOn() && !sysPref && !tmp && o.ok();
    setInputMode(none);
    gear.hidden = !(touchOn() && o.ok() && o.active());
    gear.textContent = tmp ? "⌨️ 回喵打鍵盤" : "⚙️";
    gear.setAttribute("aria-label", tmp ? "回到喵打的螢幕鍵盤" : "螢幕鍵盤設定");
    gear.classList.toggle("wide", tmp);
    o.box.classList.toggle("vk", on);
    if (on !== shown) {
      shown = on; kb.hidden = !on;
      document.body.classList.toggle("vkon", on);
      if (on) { layer = "abc"; shift = 0; render(); }
      else { pop.hidden = true; clearTimeout(repT); }
      clearInterval(timer);
      if (on) timer = setInterval(() => { if (!want()) update(); }, 300); // 離開這一關、回地圖：自己收起來
    }
    if (shown) {
      document.documentElement.style.setProperty("--vkh", kb.offsetHeight + "px");
      const r4 = kb.querySelector(".vkrow:last-child");
      const has = (k) => !!r4?.querySelector(`[data-k="${k}"]`);
      if (has("tab") !== o.isCode() || has("hint") !== !!o.hintOk?.() || has("cjk") !== !!o.cjk?.()) render();
      else mark();
    }
    // 暫時的系統鍵盤：中文打完（下一個字不是中文、沒在組字）就換回螢幕鍵盤
    if (tmp && !o.composing() && o.active() && !CJK.test(o.next() || "")) { tmp = false; o.ta.blur(); update(); }
  }
  /** 游標保持在螢幕鍵盤上面看得到的地方（下面至少留兩行；跑出去就捲到可視範圍上面三分之一） */
  function keepVisible(force) {
    if (!shown) return;
    const cur = o.cursor(); if (!cur) return;
    const r = cur.getBoundingClientRect(), vh = window.visualViewport?.height || innerHeight;
    const bottom = vh - kb.offsetHeight, top = 8;
    if (force === true || r.bottom > bottom - 70 || r.top < top) scrollBy({ top: r.top - (top + (bottom - top) * 0.33) });
  }

  /* ---------- 點打字框、點外面、實體鍵盤 ---------- */
  function tapBox(e) {
    if (e.pointerType && e.pointerType !== "touch" && e.pointerType !== "pen") return;
    if (physical && isTouchDevice()) { physical = false; ss.set(SS_PHYS, null); } // 拔掉實體鍵盤：點一下打字框就叫回螢幕鍵盤
    engaged = true; engagedAt = performance.now(); const was = shown; update(); if (!was) keepVisible(true);
  }
  o.box.addEventListener("pointerdown", (e) => { if (!gear.contains(e.target)) tapBox(e); });
  document.addEventListener("click", (e) => {
    if (!engaged || performance.now() - engagedAt < 600 || o.box.contains(e.target) || kb.contains(e.target) || panel.contains(e.target)) return;
    engaged = false; update(); // 點了打字框以外的地方：螢幕鍵盤收起來（像系統鍵盤一樣）
  });
  document.addEventListener("keydown", (e) => {
    if (physical || !isTouchDevice() || !e.isTrusted || sysPref || tmp || !o.ok()) return;
    if (!e.key || e.key === "Unidentified" || e.key === "Process" || e.keyCode === 229 || e.isComposing) return;
    physical = true; ss.set(SS_PHYS, "1");
    const had = shown;
    update();
    if (had) o.toast?.("偵測到實體鍵盤，螢幕鍵盤先收起來（點一下打字框可以再叫出來）");
  }, true);
  addEventListener("resize", () => { if (shown) { document.documentElement.style.setProperty("--vkh", kb.offsetHeight + "px"); keepVisible(); } });

  /* ---------- 設定：改用系統鍵盤、標出下一個鍵 ---------- */
  gear.addEventListener("pointerdown", (e) => e.stopPropagation());
  gear.addEventListener("mousedown", (e) => { e.preventDefault(); e.stopPropagation(); });
  gear.addEventListener("click", (e) => {
    e.stopPropagation();
    if (tmp) { tmp = false; engaged = true; o.ta.blur(); update(); return; }
    openPanel();
  });
  function openPanel() {
    panel.innerHTML = `<h3>螢幕鍵盤</h3>
      <label class="vkopt"><input type="radio" name="vkmode" value="vkb"${sysPref ? "" : " checked"}> <span><b>用喵打的螢幕鍵盤</b>（建議）<small>不會跑出預測文字、自動修正，判定比較準。</small></span></label>
      <label class="vkopt"><input type="radio" name="vkmode" value="sys"${sysPref ? " checked" : ""}> <span><b>改用手機的系統鍵盤</b><small>手機鍵盤的預測文字、建議字會被擋，打字會比較不順。</small></span></label>
      <label class="vkopt"><input type="checkbox" id="vkNext"${showNext ? " checked" : ""}> <span>標出下一個要按的鍵</span></label>
      <p class="vknote">接上實體鍵盤直接打就好，螢幕鍵盤會自己收起來。不管用哪一種，觸控打的成績都排在「📱 觸控」排行榜。</p>
      <div class="btns"><button type="button" class="main" id="vkOk">好</button></div>`;
    panel.hidden = false;
    panel.querySelector("#vkOk").focus({ preventScroll: true });
    panel.querySelectorAll('input[name="vkmode"]').forEach((r) => r.addEventListener("change", () => {
      sysPref = r.value === "sys" && r.checked;
      ls.set(LS_SYS, sysPref ? "1" : null);
      if (sysPref) o.toast?.("改用系統鍵盤：手機鍵盤的預測文字、建議字會被擋，打字會比較不順");
    }));
    panel.querySelector("#vkNext").addEventListener("change", (e) => { showNext = e.target.checked; ls.set(LS_NEXT, showNext ? null : "0"); });
    panel.querySelector("#vkOk").addEventListener("click", () => {
      panel.hidden = true; engaged = true; update();
      if (sysPref) { o.ta.blur(); o.ta.focus({ preventScroll: true }); } // 在點擊裡叫出系統鍵盤
    });
  }

  return {
    update, keepVisible,
    /** 這一下是不是用觸控打的（螢幕鍵盤，或觸控裝置的系統鍵盤；接了實體鍵盤不算） */
    touch: () => touchOn(),
    shown: () => shown,
    /** 使用者明確要開始打（例如按了「同一題再一次」）：觸控裝置直接叫出螢幕鍵盤 */
    engage() { engaged = true; engagedAt = performance.now(); update(); requestAnimationFrame(() => keepVisible(true)); },
  };
}
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]); }
