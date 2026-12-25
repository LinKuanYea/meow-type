// 「學一下」卡片：打完之後的教學內容
// - 程式（句子、整段）：先考「這段程式會輸出什麼？」（可跳過），答完或跳過才看一句話說明與逐行註解
// - 程式（單詞）：每一行在做什麼
// - 英文：單字與片語（中文、詞性、程度、例句）；字表的單字附例句、🔊、劍橋辭典；每日新聞附來源與單字
// - 中文（單詞）：成語意思；人物誌的句子、段落：人物小卡與詞彙
import { itemsOf } from "/shared/bank.js";
import { esc } from "/shared/analyze.js";
import { dictUrl } from "/shared/dict.js";

const LV = { 1: "國中", 2: "高中" };
const lv = (n) => (n ? `<span class="lv lv${n}">${LV[n]}</span>` : "");
const VLV = (n) => `<span class="lv lv${n <= 2 ? 1 : 2}">${n ? `第 ${n} 級` : "國中附錄"}</span>`; // 英文島字表的級別（大考中心 1～6 級）
const NLV = (n) => (n ? `<span class="lv lv${n === 1 ? 1 : 2}">${["", "國中", "高中", "進階"][n] || ""}</span>` : ""); // 每日新聞的單字程度
const dictA = (t) => `<a class="dict" href="${dictUrl(t)}" target="_blank" rel="noopener noreferrer" title="在劍橋辭典查 ${esc(t)}（另開分頁）">📖 劍橋</a>`;
/* 朗讀（瀏覽器內建的語音）：按一下念、再按一下停 */
const TTS = typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance === "function";
const sayBtn = (text, label) => (TTS ? `<button type="button" class="say" data-say="${esc(text)}" aria-label="${esc(label)}" title="${esc(label)}">🔊</button>` : "");
function say(text, btn) {
  const playing = btn.classList.contains("on");
  speechSynthesis.cancel();
  document.querySelectorAll(".say.on").forEach((b) => b.classList.remove("on"));
  if (playing) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US"; u.rate = 0.9;
  const v = speechSynthesis.getVoices().find((x) => /en[-_]US/i.test(x.lang)); if (v) u.voice = v;
  btn.classList.add("on"); u.onend = u.onerror = () => btn.classList.remove("on");
  speechSynthesis.speak(u);
}
const bindSay = (root) => { if (TTS) root.querySelector(".learn")?.addEventListener("click", (e) => { const b = e.target.closest(".say"); if (b) say(b.dataset.say, b); }); };
/** 新聞單字有沒有出現在這一段（字尾變化也算） */
const stemOf = (w) => w.toLowerCase().replace(/(e|y|ies|es|s|ed|ing)$/, "").slice(0, Math.max(3, Math.min(w.length, 6)));
const inPara = (w, t) => new RegExp(`\\b${w.split(/\s+/).map((x) => stemOf(x).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\w*\\s+")}`, "i").test(t);
const pre = (s) => `<pre class="out">${esc(s === "" ? "（沒有輸出）" : s)}</pre>`;

/** 洗牌（固定種子，同一題每次選項順序一樣） */
function shuffle(arr, seed) {
  const a = arr.slice(); let s = [...seed].reduce((x, c) => (x * 31 + c.charCodeAt(0)) >>> 0, 7);
  for (let i = a.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) >>> 0; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function codeHTML(it) {
  return it.t.split("\n").map((line, i) => {
    const note = it.notes[i];
    const code = esc(line) || " ";
    return note ? `<details class="ln"><summary><code>${code}</code></summary><p>${esc(note)}</p></details>` : `<div class="ln"><code>${code}</code></div>`;
  }).join("");
}

/** 一整題程式的卡片：先考「會輸出什麼」，再看說明和逐行註解（note：標題旁邊的小字，限時活動的程式不是老師的作答） */
export function codeCard(it, note = "老師的寫法") {
  const opts = shuffle([it.quiz.out, ...it.quiz.wrong], it.id);
  return {
    html: `<section class="learn" id="learn"><h3>學一下：${esc(it.title)} <small>${esc(it.unit)}・${esc(note)}</small></h3>
      <div class="quiz" id="quiz"><p class="q"><b>考考你</b>　${it.quiz.input ? "輸入下面的資料，" : ""}這段程式會輸出什麼？</p>
        ${it.quiz.input ? `<p class="inl">輸入</p>${pre(it.quiz.input)}` : ""}
        <div class="opts2">${opts.map((o, k) => `<button type="button" class="opt" data-k="${k}">${pre(o)}</button>`).join("")}</div>
        <button type="button" class="link" id="qskip">跳過，直接看說明</button></div>
      <div class="explain" id="explain" hidden><p class="sum">${esc(it.summary)}</p>
        <div class="codebox"><div class="cbh"><span>點有 ▸ 的那一行看說明</span><button type="button" class="link" id="openAll">全部展開</button></div>${codeHTML(it)}</div></div></section>`,
    bind(root, log) {
      const reveal = () => { root.querySelector("#explain").hidden = false; root.querySelector("#qskip").hidden = true; };
      root.querySelectorAll(".opt").forEach((b) => b.addEventListener("click", () => {
        if (log.answered || log.skipped) return;
        const right = opts[+b.dataset.k] === it.quiz.out;
        log.answered = 1; log.correct = right ? 1 : 0;
        root.querySelectorAll(".opt").forEach((x) => { x.disabled = true; if (opts[+x.dataset.k] === it.quiz.out) x.classList.add("right"); });
        if (!right) b.classList.add("wrong");
        root.querySelector("#quiz").insertAdjacentHTML("beforeend", `<p class="verdict ${right ? "ok" : "no"}">${right ? "答對了！" : "不是這個。綠色的才是正確的輸出，看看下面的說明想想為什麼。"}</p>`);
        reveal(); log.onAnswer?.(right);
      }));
      root.querySelector("#qskip").addEventListener("click", () => { if (!log.answered) log.skipped = 1; reveal(); });
      root.querySelector("#explain").addEventListener("toggle", (e) => { if (e.target.open) log.opened++; }, true);
      root.querySelector("#openAll").addEventListener("click", () => root.querySelectorAll("#explain details").forEach((d) => { d.open = true; }));
    },
  };
}

/** 回傳 { html, bind(root, log) }；沒有可教的內容回傳 null */
export function learnCard(spec, cat, len) {
  const items = spec && itemsOf(spec);
  if (!items) return null;
  const it = items[0];
  if ((cat === "cpp" || cat === "py") && len !== "word" && it.quiz) return codeCard(it);
  if ((cat === "cpp" || cat === "py") && len === "word") {
    return { html: `<section class="learn"><h3>學一下：這幾行在做什麼</h3><dl class="vocab">${items.map((x) =>
      `<div><dt><code>${esc(x.t)}</code></dt><dd>${esc(x.note)}<small>出自「${esc(x.from)}」</small></dd></div>`).join("")}</dl></section>`, bind() {} };
  }
  if (cat === "en" && len === "word") {
    return { html: `<section class="learn"><h3>學一下：這次打的單字</h3><dl class="vocab">${items.map((x) =>
      `<div><dt>${esc(x.t)} <i>${esc(x.pos)}</i> ${x.vid ? VLV(x.vlv) : lv(x.lv)} ${sayBtn(x.t, "念 " + x.t)} ${dictA(x.t)}</dt><dd>${esc(x.zh)}${x.ex ? `<small>${esc(x.ex)}${x.exZh ? `　${esc(x.exZh)}` : ""}</small>` : ""}</dd></div>`).join("")}</dl></section>`, bind: bindSay };
  }
  if (cat === "en" && it.word) { // 字表單字的例句
    const w = it.word;
    return { html: `<section class="learn"><h3>學一下：這句的單字</h3><p class="sum">${esc(it.t)} ${sayBtn(it.t, "念這句")}${it.exZh ? `<br><small>${esc(it.exZh)}</small>` : ""}</p>
      <dl class="vocab"><div><dt>${esc(w.t)} <i>${esc(w.pos)}</i> ${VLV(w.vlv)} ${sayBtn(w.t, "念 " + w.t)} ${dictA(w.t)}</dt><dd>${esc(w.zh)}</dd></div></dl></section>`, bind: bindSay };
  }
  if (cat === "en" && it.news) { // 每日新聞的一段
    const n = it.news, here = n.vocab.filter((v) => inPara(v.w, it.t)), list = here.length ? here : n.vocab;
    return { html: `<section class="learn"><h3>學一下：每日新聞 <small>${esc(n.date)}・${esc(n.topic)}・第 ${it.para + 1} 段</small></h3>
      <p class="sum"><b>${esc(n.title)}</b> ${sayBtn(it.t, "念這一段")}</p>
      <h4>${here.length ? "這段的單字" : "這篇文章的單字"}</h4><dl class="vocab">${list.map((v) =>
        `<div><dt>${esc(v.w)} <i>${esc(v.pos)}</i> ${NLV(v.lv)} ${sayBtn(v.w, "念 " + v.w)} ${dictA(v.w)}</dt><dd>${esc(v.zh)}${v.ex ? `<small>${esc(v.ex)}${v.exZh ? `　${esc(v.exZh)}` : ""}</small>` : ""}</dd></div>`).join("")}</dl>
      <p class="hint">原始報導：${n.sources.map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.name)}</a>`).join("、")}（用自己的話改寫的練習文章；整篇和理解題在<a href="/quest">冒險模式</a>的每日新聞）</p></section>`, bind: bindSay };
  }
  if (cat === "en") {
    return { html: `<section class="learn"><h3>學一下：單字與片語</h3><dl class="vocab">${it.vocab.map((x) =>
      `<div><dt>${esc(x.w)} <i>${esc(x.pos)}</i> ${lv(x.lv)} ${dictA(x.w)}</dt><dd>${esc(x.zh)}${x.ex ? `<small>${esc(x.ex)}</small>` : ""}</dd></div>`).join("")}</dl></section>`, bind() {} };
  }
  if (cat === "zh" && it.person) { // 中文島人物誌
    const p = it.person, here = p.vocab.filter((v) => it.t.includes(v.w));
    return { html: `<section class="learn"><h3>學一下：人物誌・${esc(p.name)} <small>${len === "sent" ? "第 " + (it.para + 1) + " 段裡的一句" : "第 " + (it.para + 1) + " 段"}</small></h3>
      <dl class="vocab">${p.card.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
      ${here.length ? `<h4>詞彙</h4><dl class="vocab">${here.map((v) => `<div><dt>${esc(v.w)}</dt><dd>${esc(v.d)}${v.syn ? `<small>相近：${esc(v.syn)}${v.ant ? `　相反：${esc(v.ant)}` : ""}</small>` : ""}<small>例句：${esc(v.ex)}</small></dd></div>`).join("")}</dl>` : ""}
      <p class="hint">整篇文章、選擇題和易錯字在<a href="/quest">冒險模式</a>的中文島。</p></section>`, bind() {} };
  }
  if (cat === "zh" && len === "word") {
    const idioms = items.filter((x) => typeof x === "object");
    if (!idioms.length) return null;
    return { html: `<section class="learn"><h3>學一下：成語</h3><dl class="vocab">${idioms.map((x) => `<div><dt>${esc(x.t)}</dt><dd>${esc(x.zh)}</dd></div>`).join("")}</dl></section>`, bind() {} };
  }
  return null;
}
