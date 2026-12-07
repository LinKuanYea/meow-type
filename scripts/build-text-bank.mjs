// 英文、中文題庫：content/en/*.json、content/zh/*.json → shared/bank-text.js
// 用法：node scripts/build-text-bank.mjs          產生
//       node scripts/build-text-bank.mjs --check  只檢查（測試用：資料檔改了卻沒重新產生就失敗）
//
// 規則（檢查不過就不產生）：
// - 每一題一行；只能「加在最後面」或「修錯字」，不能刪除或調換順序。
//   排行榜、分享連結存的是題目編號，刪掉或換順序會讓舊的挑戰變成別的題目。
//   要拿掉一題：在那一題加 "retired": true（不會再出題，但編號保留）。
// - 英文只能用半形英文字、數字、標點；中文句子的標點要全形。
// - 英文單字要有詞性、中文意思、程度（1 = 國中，2 = 高中）。
//
// 每日新聞（content/news/YYYY-MM-DD.json，格式見 content/news/README.md）也在這裡檢查，
// 複製到 shared/news/日期.json，並產生 shared/news/index.json（日期、標題、主題）。
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const SRC = {
  en: { word: "content/en/words.json", sent: "content/en/sentences.json", para: "content/en/paragraphs.json" },
  zh: { word: "content/zh/words.json", sent: "content/zh/sentences.json", para: "content/zh/paragraphs.json" },
};
const OUT = "shared/bank-text.js", LOCK = "content/text-bank.lock.json";
const errs = [];
const err = (where, msg) => errs.push(`${where}：${msg}`);
const textOf = (x) => (typeof x === "string" ? x : x?.t);

/** 編輯距離比例（判斷是「修錯字」還是「換成別題」） */
function diffRatio(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n] / Math.max(m, n);
}

const EN_OK = /^[A-Za-z0-9 .,;:!?'"()\-]+$/;
const ZH_HALF_PUNCT = /[,.;:!?()]/;
const POS = /^(n|v|adj|adv|prep|conj|pron|ph|int|aux)\.(\/(n|v|adj|adv|prep|conj|pron)\.)*$/;

function checkEn(l, x, where) {
  const t = textOf(x);
  if (typeof t !== "string" || !t.trim()) return err(where, "沒有文字");
  if (!EN_OK.test(t)) err(where, `有不該出現的字元：${JSON.stringify(t.replace(/[A-Za-z0-9 .,;:!?'"()\-]/g, ""))}`);
  if (/\s{2,}|^\s|\s$/.test(t)) err(where, "多餘的空白");
  if (l === "word") {
    if (/\s/.test(t)) err(where, "單字不能有空白");
    if (!POS.test(x.pos || "")) err(where, `詞性格式不對：${x.pos}`);
    if (!x.zh) err(where, "缺中文意思");
    if (![1, 2].includes(x.lv)) err(where, "程度要是 1（國中）或 2（高中）");
  } else {
    if (!Array.isArray(x.vocab) || !x.vocab.length) err(where, "缺單字片語說明 vocab");
    for (const [k, vb] of (x.vocab || []).entries()) {
      const w2 = `${where} vocab[${k}]`;
      if (!vb.w || !vb.zh) err(w2, "缺 w 或 zh");
      if (!POS.test(vb.pos || "")) err(w2, `詞性格式不對：${vb.pos}`);
      if (![1, 2].includes(vb.lv)) err(w2, "程度要是 1 或 2");
      if (vb.ex && !EN_OK.test(vb.ex)) err(w2, "例句有不該出現的字元");
    }
  }
}
function checkZh(l, x, where) {
  const t = textOf(x);
  if (typeof t !== "string" || !t.trim()) return err(where, "沒有文字");
  if (/\s/.test(t)) err(where, "中文題目不能有空白");
  if (/[A-Za-z]/.test(t)) err(where, "中文題目不能有英文字母（打字時要切輸入法）");
  if (l === "word") {
    if (/[，。、；：！？]/.test(t)) err(where, "詞語不能有標點");
    if (typeof x !== "string" && !x.zh) err(where, "成語要有解釋 zh");
  } else {
    if (ZH_HALF_PUNCT.test(t)) err(where, "標點要全形");
    if (!/[。！？]$/.test(t)) err(where, "句子要用。！？結尾");
  }
}

const bank = {};
const lock = existsSync(root + LOCK) ? JSON.parse(readFileSync(root + LOCK, "utf8")) : {};
const newLock = {};
for (const [c, ls] of Object.entries(SRC)) {
  bank[c] = {};
  for (const [l, file] of Object.entries(ls)) {
    let arr;
    try { arr = JSON.parse(readFileSync(root + file, "utf8")); } catch (e) { err(file, "JSON 格式錯誤：" + e.message); continue; }
    if (!Array.isArray(arr)) { err(file, "要是陣列"); continue; }
    const seen = new Map();
    arr.forEach((x, i) => {
      const where = `${file} 第 ${i + 1} 題`;
      (c === "en" ? checkEn : checkZh)(l, x, where);
      const t = textOf(x);
      if (seen.has(t)) err(where, `和第 ${seen.get(t) + 1} 題重複`);
      seen.set(t, i);
    });
    const old = lock[`${c}.${l}`] || [];
    if (arr.length < old.length) err(file, `題目變少了（原本 ${old.length} 題）：不能刪除，請改成 "retired": true`);
    old.forEach((ot, i) => {
      const t = textOf(arr[i]);
      if (typeof t === "string" && diffRatio(ot, t) > 0.3) err(`${file} 第 ${i + 1} 題`, `跟原本差太多（原本：${ot.slice(0, 30)}…）。新題目請加在最後面，不要換順序`);
    });
    if (arr.filter((x) => !x?.retired).length < (l === "word" ? 15 : 1)) err(file, "可以出的題目太少");
    bank[c][l] = arr;
    newLock[`${c}.${l}`] = arr.map(textOf);
  }
}

/* ---------- 每日新聞 ---------- */
const NEWS_DIR = "content/news", NEWS_OUT = "shared/news";
const news = {};
const words = (t) => (t.match(/[A-Za-z0-9'-]+/g) || []).length;
const KEY = /^(\d{4}-\d{2}-\d{2})(-[1-9])?$/; // 2026-11-27（最早只有一篇）或 2026-11-28-1、-2、-3（每天 3 篇）
for (const f of existsSync(root + NEWS_DIR) ? readdirSync(root + NEWS_DIR).filter((x) => x.endsWith(".json")).sort() : []) {
  const where = `${NEWS_DIR}/${f}`, key = f.slice(0, -5), km = KEY.exec(key), date = km ? km[1] : "", short = !!km?.[2];
  let n;
  try { n = JSON.parse(readFileSync(root + where, "utf8")); } catch (e) { err(where, "JSON 格式錯誤：" + e.message); continue; }
  if (!km || n.date !== date) err(where, "檔名要是 YYYY-MM-DD-編號.json，date 要跟檔名的日期一樣");
  if (typeof n.title !== "string" || !n.title.trim() || n.title.length > 60) err(where, "title：中文標題，60 字以內");
  if (typeof n.topic !== "string" || !n.topic.trim()) err(where, "缺 topic");
  const [pMin, pMax] = short ? [1, 3] : [2, 5];
  if (!Array.isArray(n.paras) || n.paras.length < pMin || n.paras.length > pMax) err(where, `paras：${pMin}～${pMax} 段`);
  for (const [i, t] of (n.paras || []).entries()) {
    if (typeof t !== "string" || !EN_OK.test(t)) err(`${where} 第 ${i + 1} 段`, `有不該出現的字元（彎引號、破折號、全形…）：${JSON.stringify(String(t).replace(/[A-Za-z0-9 .,;:!?'"()\-]/g, ""))}`);
    else if (/\s{2,}|^\s|\s$/.test(t)) err(`${where} 第 ${i + 1} 段`, "多餘的空白");
  }
  const wc = (n.paras || []).reduce((a, t) => a + words(String(t)), 0);
  const [wMin, wMax] = short ? [70, 140] : [120, 280]; // 短篇目標 80～120 字，留一點彈性
  if (wc < wMin || wc > wMax) err(where, `全文 ${wc} 字，要 ${wMin}～${wMax} 字`);
  const [vMin, vMax] = short ? [3, 8] : [5, 12];
  if (!Array.isArray(n.vocab) || n.vocab.length < vMin || n.vocab.length > vMax) err(where, `vocab：${vMin}～${vMax} 個`);
  for (const [k, vb] of (n.vocab || []).entries()) {
    const w2 = `${where} vocab[${k}]`;
    if (!vb.w || !vb.zh || !POS.test(vb.pos || "") || ![1, 2, 3].includes(vb.lv)) err(w2, "要有 w、pos、zh、lv（1 國中、2 高中、3 進階）");
    else if (!(n.paras || []).join(" ").toLowerCase().includes(vb.w.toLowerCase().split(" ")[0])) err(w2, `文章裡找不到「${vb.w}」`);
    // 例句（ex、exZh）：2026-11-29 起的新聞必填（之前的只顯示文中的句子）
    if (vb.ex != null || (short && date >= "2026-11-29")) {
      const ex = String(vb.ex || ""), wc2 = ex.split(/\s+/).filter(Boolean).length;
      if (!/^[\x20-\x7e]+$/.test(ex) || wc2 < 5 || wc2 > 25) err(w2, "ex：另外寫一句英文例句（5～25 字、只能半形字元），不要照抄文章");
      else if (!ex.toLowerCase().includes(vb.w.toLowerCase().split(" ")[0].slice(0, 4))) err(w2, `ex 例句裡要用到「${vb.w}」`);
      else if ((n.paras || []).join(" ").includes(ex.replace(/[.!?]$/, ""))) err(w2, "ex 不要照抄文章裡的句子");
      if (!/[\u4e00-\u9fff]/.test(vb.exZh || "")) err(w2, "exZh：例句的中文翻譯");
    }
  }
  if (!Array.isArray(n.questions) || n.questions.length < 2 || n.questions.length > 3) err(where, "questions：2～3 題");
  for (const [k, q] of (n.questions || []).entries()) {
    const w2 = `${where} questions[${k}]`;
    if (!q.q || !Array.isArray(q.options) || q.options.length !== 4 || !Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3 || !q.why) err(w2, "要有 q、4 個 options、answer（0～3）、why（中文說明）");
    else if (new Set(q.options).size !== 4) err(w2, "選項重複");
  }
  if (!Array.isArray(n.sources) || !n.sources.length || n.sources.some((x) => !x.name || !/^https:\/\/[^\s"<>]+$/.test(x.url || ""))) err(where, "sources：至少 1 個 { name, url（https） }");
  news[key] = { key, date, title: n.title, topic: n.topic, paras: n.paras, vocab: n.vocab, questions: n.questions, sources: n.sources };
}
// 同一天的主題要錯開
const byDay = {};
for (const n of Object.values(news)) (byDay[n.date] ||= []).push(n);
for (const [d, ns] of Object.entries(byDay)) {
  const t = ns.map((n) => String(n.topic).trim().toLowerCase());
  if (new Set(t).size !== t.length) err(`${NEWS_DIR}/${d}`, `同一天的主題重複了：${ns.map((n) => n.topic).join("、")}`);
}
// 新的日期在前；同一天照編號
const newsIndex = Object.values(news).sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.key < b.key ? -1 : 1))
  .map(({ key, date, title, topic, paras }) => ({ key, date, title, topic, chars: paras.reduce((x, t) => x + t.length, 0) }));

/* ---------- 中文島人物誌（content/people/zh-章-關.json）→ shared/people.js ---------- */
const PEOPLE_DIR = "content/people", PEOPLE_OUT = "shared/people.js";
const people = {};
for (const f of (existsSync(root + PEOPLE_DIR) ? readdirSync(root + PEOPLE_DIR) : []).filter((f) => f.endsWith(".json")).sort()) {
  const where = `${PEOPLE_DIR}/${f}`;
  let x; try { x = JSON.parse(readFileSync(root + where, "utf8")); } catch (e) { err(where, "JSON 格式錯誤：" + e.message); continue; }
  if (x.id !== f.slice(0, -5) || !/^zh-\d+-\d+$/.test(x.id)) err(where, "id 要跟檔名一樣（zh-章-關）");
  if (!x.name) err(where, "缺 name（人物）");
  if (!Array.isArray(x.paras) || !x.paras.length) err(where, "缺 paras");
  for (const [k, t] of (x.paras || []).entries()) {
    const w = `${where} paras[${k}]`;
    if (/\s/.test(t)) err(w, "不能有空白");
    if (/[A-Za-z0-9０-９]/.test(t)) err(w, "不能有英文字母或阿拉伯數字（數字用國字，打字時不用切輸入法）");
    if (ZH_HALF_PUNCT.test(t)) err(w, "標點要全形");
    if (/[○〇（）]/.test(t)) err(w, "避免「○」和括號：不好打");
    if (!/[。！？」]$/.test(t)) err(w, "段落要用句號等結尾");
  }
  const chars = (x.paras || []).join("").length;
  if (chars < 200 || chars > 500) err(where, `全文 ${chars} 字，要 200～500 字`);
  if (!Array.isArray(x.card) || !x.card.every((c) => Array.isArray(c) && c.length === 2)) err(where, "card：[[標題, 內容], …]");
  if (!Array.isArray(x.vocab) || x.vocab.length < 3) err(where, "vocab：至少 3 個");
  for (const [k, v] of (x.vocab || []).entries()) if (!v.w || !v.d || !v.ex || !(x.paras || []).join("").includes(v.w)) err(`${where} vocab[${k}]`, "要有 w、d（解釋）、ex（例句），而且 w 要出現在文章裡");
  if (!Array.isArray(x.questions) || x.questions.length < 2) err(where, "questions：至少 2 題");
  for (const [k, q] of (x.questions || []).entries()) if (!q.q || !Array.isArray(q.options) || q.options.length !== 4 || !(q.answer >= 0 && q.answer < 4) || !q.why) err(`${where} questions[${k}]`, "要有 q、4 個 options、answer（0～3）、why");
  if (!Array.isArray(x.sources) || !x.sources.length || !x.sources.every((s) => s.name && (!s.url || /^https:\/\//.test(s.url)))) err(where, "sources：至少 1 個，連結要 https");
  people[x.id] = x;
}

/* ---------- 英文島單字（content/vocab/words.json＋gloss.json）→ shared/vocab.js ---------- */
const VOCAB_OUT = "shared/vocab.js";
const vocab = [];
{
  const words = JSON.parse(readFileSync(root + "content/vocab/words.json", "utf8"));
  const gl = existsSync(root + "content/vocab/gloss.json") ? JSON.parse(readFileSync(root + "content/vocab/gloss.json", "utf8")) : [];
  const byId = new Map(words.map((w) => [w.id, w]));
  words.forEach((w, i) => { if (w.id !== i + 1) err("content/vocab/words.json", `第 ${i + 1} 個的 id 是 ${w.id}：編號不能改、不能刪，新字加在最後`); });
  const seen = new Set();
  for (const g of gl) {
    const where = `content/vocab/gloss.json id ${g.id}`, w = byId.get(g.id);
    if (!w) { err(where, "words.json 沒有這個編號"); continue; }
    if (seen.has(g.id)) err(where, "重複"); seen.add(g.id);
    const vars = w.w.replace(/\(.*?\)/g, "").split("/").map((x) => x.trim()).filter(Boolean);
    if (!vars.includes(g.t)) err(where, `t 要是 ${vars.join("、")} 其中一個`);
    if (!g.zh || g.zh.length > 14 || /[A-Za-z]/.test(g.zh)) err(where, "zh：1～14 字、不要英文");
    if (!/^[\x20-\x7e]+$/.test(g.ex || "")) err(where, "ex 只能半形字元");
    const wc = (g.ex || "").split(/\s+/).filter(Boolean).length;
    if (wc < 5 || wc > 16) err(where, `ex ${wc} 個字，要 5～16`);
    if (!new RegExp(`(^|[^A-Za-z'])${g.t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z])`, "i").test(g.ex || "")) err(where, `ex 要原封不動用到「${g.t}」`);
    if (!/[\u4e00-\u9fff]/.test(g.exZh || "")) err(where, "exZh 要中文");
    vocab.push({ id: g.id, t: g.t, w: w.w, pos: w.pos, lv: w.lv, jh: w.jh, zh: g.zh, ex: g.ex, exZh: g.exZh, ...(g.retired ? { retired: true } : {}) });
  }
  vocab.sort((a, b) => a.id - b.id);
  // 已經開放的級別每個字都要有中文和例句（單元是照字母順序每 25 個切的，缺字會讓單元的內容跑掉）
  const OPEN_LV = [1, 2, 3, 4, 5, 6, null];
  const missing = words.filter((w) => OPEN_LV.includes(w.lv) && !seen.has(w.id));
  if (missing.length) err("content/vocab/gloss.json", `開放的級別還有 ${missing.length} 個字沒有中文和例句：${missing.slice(0, 10).map((w) => w.w).join("、")}`);
}

if (errs.length) {
  console.error("題庫檢查沒過：\n" + errs.map((e) => "  ✗ " + e).join("\n"));
  process.exit(1);
}
const out = `// 由 scripts/build-text-bank.mjs 從 content/en、content/zh 產生，不要手改。\n` +
  `export const TEXT = ${JSON.stringify(bank, null, 0).replace(/\],"/g, '],\n"').replace(/\},\{/g, "},\n{")};\n`;
const lockOut = JSON.stringify(newLock, null, 1) + "\n";
const vocabOut = `// 由 scripts/build-text-bank.mjs 從 content/vocab 產生，不要手改。英文島單字：級別來自大考中心《高中英文參考詞彙表》，中文意思與例句由 Claude 撰寫。\nexport const VOCAB = [\n${vocab.map((v) => JSON.stringify(v)).join(",\n")}\n];\n`;
const peopleOut = `// 由 scripts/build-text-bank.mjs 從 content/people 產生，不要手改。中文島人物誌：文章、人物小卡、詞彙、選擇題、易錯字、查證來源。\nexport const PEOPLE = ${JSON.stringify(people)};\n`;
const newsFiles = { "index.json": JSON.stringify(newsIndex) + "\n" };
for (const n of Object.values(news)) newsFiles[n.key + ".json"] = JSON.stringify(n) + "\n";
if (process.argv.includes("--check")) {
  const cur = existsSync(root + OUT) ? readFileSync(root + OUT, "utf8") : "";
  const curLock = existsSync(root + LOCK) ? readFileSync(root + LOCK, "utf8") : "";
  const have = existsSync(root + NEWS_OUT) ? readdirSync(root + NEWS_OUT).sort() : [];
  const newsOk = JSON.stringify(have) === JSON.stringify(Object.keys(newsFiles).sort()) && Object.entries(newsFiles).every(([f, c]) => readFileSync(`${root}${NEWS_OUT}/${f}`, "utf8") === c);
  const curPeople = existsSync(root + PEOPLE_OUT) ? readFileSync(root + PEOPLE_OUT, "utf8") : "";
  const curVocab = existsSync(root + VOCAB_OUT) ? readFileSync(root + VOCAB_OUT, "utf8") : "";
  if (cur !== out || curLock !== lockOut || !newsOk || curPeople !== peopleOut || curVocab !== vocabOut) { console.error("content/ 改過了，請執行 node scripts/build-text-bank.mjs 重新產生"); process.exit(1); }
  console.log("英文、中文題庫、每日新聞：檢查通過");
} else {
  writeFileSync(root + OUT, out);
  writeFileSync(root + LOCK, lockOut);
  writeFileSync(root + PEOPLE_OUT, peopleOut);
  writeFileSync(root + VOCAB_OUT, vocabOut);
  rmSync(root + NEWS_OUT, { recursive: true, force: true }); mkdirSync(root + NEWS_OUT, { recursive: true });
  for (const [f, c] of Object.entries(newsFiles)) writeFileSync(`${root}${NEWS_OUT}/${f}`, c);
  const n = (c) => Object.entries(bank[c]).map(([l, a]) => `${l} ${a.length}`).join("、");
  console.log(`已產生 ${OUT}（英文：${n("en")}；中文：${n("zh")}）、每日新聞 ${newsIndex.length} 篇、人物誌 ${Object.keys(people).length} 篇、英文單字 ${vocab.length} 個`);
}
