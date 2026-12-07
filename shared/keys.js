// 指法入門（/keys）：鍵盤配置、手指對照、課程與練習文字（前端顯示與測試共用）
// 判定一律用 shared/judge.js；這裡只放「哪個鍵、哪根手指、每課練什麼」。
import { VOCAB } from "./vocab.js";

/* ---------- 手指 ---------- */
export const FINGERS = {
  lp: "左手小指", lr: "左手無名指", lm: "左手中指", li: "左手食指",
  ri: "右手食指", rm: "右手中指", rr: "右手無名指", rp: "右手小指", th: "大拇指",
};
export const FINGER_ORDER = ["lp", "lr", "lm", "li", "th", "ri", "rm", "rr", "rp"];
export const handOf = (f) => (f === "th" ? "" : f[0]); // "l"、"r"

/* ---------- 美式 QWERTY 鍵盤（每排：沒按 Shift 的字、按 Shift 的字） ---------- */
const ROW_CHARS = [
  ["`1234567890-=", "~!@#$%^&*()_+"],
  ["qwertyuiop[]\\", "QWERTYUIOP{}|"],
  ["asdfghjkl;'", 'ASDFGHJKL:"'],
  ["zxcvbnm,./", "ZXCVBNM<>?"],
];
// 每個鍵由哪根手指負責（標準指法：5 是左手食指、6 是右手食指）
const FINGER_KEYS = {
  lp: "`1qaz", lr: "2wsx", lm: "3edc", li: "45rtfgvb",
  ri: "67yuhjnm", rm: "8ik,", rr: "9ol.", rp: "0-=p[]\\;'/",
};
const BASE_FINGER = {};
for (const [f, ks] of Object.entries(FINGER_KEYS)) for (const k of ks) BASE_FINGER[k] = f;
const SHIFTED = {}; // 按 Shift 的字 → 鍵
for (const [b, s] of ROW_CHARS) for (let i = 0; i < b.length; i++) SHIFTED[s[i]] = b[i];

/** 特殊鍵 */
const SPECIAL = {
  Backspace: { label: "Backspace", f: "rp" }, Tab: { label: "Tab", f: "lp" }, Caps: { label: "Caps", f: "lp" },
  Enter: { label: "Enter", f: "rp" }, ShiftL: { label: "Shift", f: "lp" }, ShiftR: { label: "Shift", f: "rp" },
  Space: { label: "空白鍵", f: "th" },
};

/** 畫鍵盤用：每排的鍵 { id, base, shift, w（寬度，一般鍵 = 1）, f（手指） } */
export const KEYBOARD = [
  [...[...ROW_CHARS[0][0]].map((c, i) => key(c, ROW_CHARS[0][1][i])), sp("Backspace", 2)],
  [sp("Tab", 1.5), ...[...ROW_CHARS[1][0]].map((c, i) => key(c, ROW_CHARS[1][1][i], c === "\\" ? 1.5 : 1))],
  [sp("Caps", 1.75), ...[...ROW_CHARS[2][0]].map((c, i) => key(c, ROW_CHARS[2][1][i])), sp("Enter", 2.25)],
  [sp("ShiftL", 2.25), ...[...ROW_CHARS[3][0]].map((c, i) => key(c, ROW_CHARS[3][1][i])), sp("ShiftR", 2.75)],
  [sp("Space", 6.25)],
];
function key(c, s, w = 1) { return { id: c, base: c, shift: s, w, f: BASE_FINGER[c] }; }
function sp(id, w) { return { id, base: SPECIAL[id].label, shift: "", w, f: SPECIAL[id].f }; }

/** 基本列的定位鍵（F、J 有小凸點） */
export const HOME_KEYS = ["a", "s", "d", "f", "j", "k", "l", ";"];

/**
 * 打出一個字要按哪些鍵：{ key: 鍵的 id, finger, shift: "ShiftL"/"ShiftR"/null, shiftFinger }
 * 需要 Shift 時用另一隻手的 Shift。不認得的字回傳 null。
 */
export function keyFor(ch) {
  if (ch === " ") return { key: "Space", finger: "th", shift: null, shiftFinger: null };
  if (ch === "\n") return { key: "Enter", finger: "rp", shift: null, shiftFinger: null };
  if (ch === "\t") return { key: "Tab", finger: "lp", shift: null, shiftFinger: null };
  let k = ch, shifted = false;
  if (SHIFTED[ch]) { k = SHIFTED[ch]; shifted = true; }
  const f = BASE_FINGER[k];
  if (!f) return null;
  if (!shifted) return { key: k, finger: f, shift: null, shiftFinger: null };
  const sh = handOf(f) === "l" ? "ShiftR" : "ShiftL";
  return { key: k, finger: f, shift: sh, shiftFinger: SPECIAL[sh].f };
}
export const fingerOf = (ch) => keyFor(ch)?.finger ?? null;

/* ---------- 讀出來的名稱（aria-live、結算） ---------- */
const NAMES = {
  " ": "空白鍵", "\n": "Enter", "\t": "Tab", ";": "分號", ":": "冒號", ",": "逗號", ".": "句點", "/": "斜線", "?": "問號",
  "'": "單引號", '"': "雙引號", "(": "左小括號", ")": "右小括號", "[": "左中括號", "]": "右中括號", "{": "左大括號", "}": "右大括號",
  "<": "小於", ">": "大於", "=": "等號", "+": "加號", "-": "減號", "*": "星號", "_": "底線", "#": "井字號", "!": "驚嘆號",
  "&": "and 符號", "|": "直線", "%": "百分比", "\\": "反斜線", "@": "小老鼠", "$": "錢字號", "^": "次方符號", "~": "波浪號", "`": "反引號",
};
/** 字的念法：a → 「A」、A → 「大寫 A」、; → 「分號」 */
export function nameOf(ch) {
  if (NAMES[ch]) return NAMES[ch];
  if (/[a-z]/.test(ch)) return ch.toUpperCase();
  if (/[A-Z]/.test(ch)) return "大寫 " + ch;
  return ch;
}
/** 鍵帽上的字（顯示用） */
export const capOf = (ch) => (ch === " " ? "空白" : ch === "\n" ? "Enter" : ch === "\t" ? "Tab" : ch);
/** 一句話說明怎麼打：「大寫 A：右手小指按住 Shift，左手小指按 A」 */
export function howTo(ch) {
  const k = keyFor(ch);
  if (!k) return nameOf(ch);
  const keyName = k.key === "Space" ? "空白鍵" : k.key === "Enter" ? "Enter" : k.key === "Tab" ? "Tab" : nameOf(k.key);
  if (!k.shift) return `${nameOf(ch)}：${FINGERS[k.finger]}${ch === " " || ch === "\n" || ch === "\t" ? "" : "按 " + keyName}`;
  return `${nameOf(ch)}：${FINGERS[k.shiftFinger]}按住 Shift，${FINGERS[k.finger]}按 ${keyName}`;
}

/* ---------- 課程 ---------- */
// keys：這一課新學的字（"\n" = Enter、"\t" = Tab）；id 存在 localStorage，不能改
const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const LESSONS = [
  { id: "home", title: "基本列：ASDF JKL;", keys: "asdfjkl; ", tip: "左手四指放 A S D F，右手放 J K L ;，大拇指輕放空白鍵。F 和 J 上有小凸點，不看鍵盤也摸得到。" },
  { id: "gh", title: "食指往內：G H", keys: "gh", tip: "左手食指從 F 往右一格按 G，右手食指從 J 往左一格按 H，按完回到 F、J。" },
  { id: "ei", title: "中指往上：E I", keys: "ei", tip: "左手中指從 D 往上按 E，右手中指從 K 往上按 I。" },
  { id: "ru", title: "食指往上：R U", keys: "ru", tip: "左手食指從 F 往上按 R，右手食指從 J 往上按 U。" },
  { id: "ty", title: "食指斜上：T Y", keys: "ty", tip: "T 是左手食指往右上，Y 是右手食指往左上。打完記得回到 F、J。" },
  { id: "top", title: "上排其他：W O Q P", keys: "woqp", tip: "W 用左手無名指、O 用右手無名指；Q 用左手小指、P 用右手小指。" },
  { id: "bot1", title: "下排食指：V B N M", keys: "vbnm", tip: "V、B 是左手食指往下，N、M 是右手食指往下。" },
  { id: "bot2", title: "下排其他：C X Z , . /", keys: "cxz,./", tip: "C 左手中指、X 左手無名指、Z 左手小指；逗號右手中指、句點右手無名指、斜線右手小指。" },
  { id: "shift", title: "大寫：Shift 用另一隻手", keys: UPPER, tip: "要打左手的大寫字母，用右手小指按住右邊的 Shift；右手的字母就用左手小指按左邊的 Shift。" },
  { id: "num1", title: "數字 1～5", keys: "12345", tip: "手指從基本列往上兩排：1 左手小指、2 無名指、3 中指、4 和 5 食指。" },
  { id: "num2", title: "數字 6～0", keys: "67890", tip: "6 和 7 右手食指、8 中指、9 無名指、0 小指。" },
  { id: "ops", title: "運算符號：( ) = + - *", keys: "()=+-*", tip: "( ) 是 Shift＋9、0；+ 是 Shift＋=；* 是 Shift＋8。程式裡最常用的一批符號。" },
  { id: "brackets", title: "括號與比較：{ } [ ] < >", keys: "{}[]<>", tip: "[ ] 在 P 的右邊（右手小指），加 Shift 變成 { }；< > 是 Shift＋逗號、句點。" },
  { id: "marks", title: "引號與其他：\" ' _ # : ! & | % ? \\", keys: "\"'_#:!&|%?\\", tip: "引號在 ; 的右邊，Shift＋' 是雙引號；_ 是 Shift＋-；# 是 Shift＋3。" },
  { id: "english", title: "綜合：英文句子", keys: "", tip: "大寫、數字、標點全部一起來。慢慢打、打對比打快重要。" },
  { id: "code", title: "綜合：C++／Python 程式", keys: "\n\t", tip: "Enter 換行用右手小指；行首縮排可以按 Tab（左手小指），會補到 4 的倍數。" },
];
/** 第 n 課（從 0 算）可以用的字（包含之前學過的） */
export function allowedChars(n) {
  const s = new Set();
  for (let i = 0; i <= n && i < LESSONS.length; i++) for (const c of LESSONS[i].keys) s.add(c);
  return s;
}
/** 第 n 課要按到的所有鍵（新學的字 → 鍵的 id），畫鍵盤時把還沒學的鍵變淡 */
export function learnedKeys(n) {
  const s = new Set(["Space"]);
  for (const c of allowedChars(n)) { const k = keyFor(c); if (k) { s.add(k.key); if (k.shift) s.add(k.shift); } }
  return s;
}

/* ---------- 產生練習文字 ---------- */
// 單字：先用常用字（國中、第 1～2 級），不夠再用全部；林老師不出題（retired）和不適合的字不用
const SKIP = new Set(["kill", "killer", "drug", "die", "dead", "death", "drunk", "gun", "sex", "sexual", "hell", "stupid", "idiot", "fat", "ugly"]);
const ALL_WORDS = VOCAB.filter((v) => !v.retired && /^[a-z]+$/.test(v.t) && !SKIP.has(v.t));
const COMMON = ALL_WORDS.filter((v) => v.jh || (v.lv && v.lv <= 2)).map((v) => v.t);
const OTHER = ALL_WORDS.filter((v) => !(v.jh || (v.lv && v.lv <= 2))).map((v) => v.t);
// 前兩課可以用的字很少，補幾個常見的字
const EXTRA = ["dad", "lad", "fad", "add", "ads", "lass", "falls", "flask", "alas", "asks", "adds", "salads", "glad", "gals", "hash", "flags", "dash", "shall", "shell"];

const pick = (a, rnd) => a[Math.floor(rnd() * a.length) % a.length];
function shuffle(a, rnd) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const fits = (w, set) => [...w].every((c) => set.has(c));

/** 第 n 課可以用的英文單字（只用學過的字母），maxLen 以內 */
export function wordsFor(n, maxLen = 7) {
  const set = allowedChars(n);
  const ok = (w) => w.length <= maxLen && fits(w, set);
  let w = COMMON.filter(ok);
  if (w.length < 40) w = [...new Set([...w, ...EXTRA.filter(ok), ...OTHER.filter((x) => ok(x) && x.length <= 5)])];
  return w;
}

/** 新鍵的暖身：「ff jj fj jf」這種，每個新鍵配一個基本列的鍵 */
function warmup(newKeys, rnd) {
  const ks = [...newKeys].filter((c) => /[a-z;]/.test(c));
  if (!ks.length) return [];
  const out = [];
  for (const k of ks) out.push(k + k + k);
  for (let i = 0; i < Math.min(3, ks.length); i++) out.push(pick(ks, rnd) + pick(ks, rnd) + pick(ks, rnd));
  return out;
}

/** 單字序列：大部分要有這課的新字母 */
function wordRun(n, count, rnd) {
  const words = wordsFor(n), news = [...LESSONS[n].keys].filter((c) => /[a-z]/.test(c));
  const withNew = news.length ? words.filter((w) => news.some((c) => w.includes(c))) : words;
  const out = [];
  let last = "";
  for (let i = 0; i < count; i++) {
    const pool = withNew.length && rnd() < 0.7 ? withNew : words;
    let w = pick(pool, rnd);
    if (w === last) w = pick(words, rnd);
    out.push(w); last = w;
  }
  return out;
}
const cap1 = (w) => w[0].toUpperCase() + w.slice(1);
const numTok = (digits, rnd, len) => { let s = ""; for (let i = 0; i < len; i++) s += pick(digits, rnd); return s.length > 1 && s[0] === "0" ? "1" + s.slice(1) : s; };

const TARGET = 150; // 一課大約幾個字（約 30 個英文字）
const VARS = ["x", "y", "n", "i", "a", "b", "sum", "total", "score", "count", "age", "speed", "price", "cats", "fish", "max", "min", "step"];
const FUNCS = ["print", "max", "min", "abs", "len", "sqrt", "show", "feed"];
const SAY = ["hi", "meow", "cat", "fish", "yes", "no", "ok", "done", "hello"];

// 第 12～14 課：程式片段樣板（{v}、{w}：變數；{n}、{m}、{k}：數字；{f}：函式；{s}：字串）
const SNIP = {
  ops: [
    "{v} = {n};", "{v} = {w} + {n};", "{v} = {w} - {n};", "{v} = {w} * {n};", "{v} = ({w} + {n}) * {m};", "{v} += {n};", "{v} -= {n};", "{v} *= {m};",
    "{v}++;", "{v}--;", "{f}({v});", "{v} = {f}({w}) + {n};", "{v} = -{n};", "{v} = {n} * ({m} - {k});",
  ],
  brackets: [
    "if ({v} < {n}) { {v}++; }", "if ({v} > {n}) { {v}--; }", "a[i] = {n};", "{v} = a[i] + a[i + 1];", "{v} = [{n}, {m}, {k}]",
    "while ({v} > 0) { {v} -= {n}; }", "for (i = 0; i < {n}; i++) { sum += a[i]; }", "cin >> {v};", "cout << {v};",
    "if ({v} <= {n}) { {v} = {n}; }", "if ({v} >= {m}) { {v} = {m}; }", "b[{n}] = { {n}, {m} };",
  ],
  marks: [
    "#include <iostream>", "print(\"{s}\")", "{v} = '{s}'", "if {v} % 2 == 0:", "if ({v} != {w} && {v} > 0) {", "if ({v} == {n} || {w} == {m}) {",
    "my_{v} = {n}", "cout << \"{s}!\\n\";", "printf(\"%d\\n\", {v});", "# {s}", "{v} = ({w} > {n}) ? {w} : {n};", "is_{v} = True", "if not ({v} > {n}):", "for i in range({n}):",
  ],
};
function fillSnip(t, rnd, set) {
  const v = pick(VARS, rnd); let w = pick(VARS, rnd); if (w === v) w = "x" === v ? "y" : "x";
  const digits = [...set].filter((c) => /\d/.test(c));
  const num = () => numTok(digits, rnd, 1 + Math.floor(rnd() * 2));
  return t.replace(/\{([vwnmkfs])\}/g, (_, c) => ({ v, w, n: num(), m: num(), k: num(), f: pick(FUNCS, rnd), s: pick(SAY, rnd) })[c]);
}

/** 綜合：英文句子（原創） */
export const SENTENCES = [
  "My cat Mimi sleeps 14 hours a day.",
  "Is it 7:30 already? Let's go to school!",
  "Tom has 3 cats, 2 dogs and 1 fish.",
  "The cat said: \"I want fish & milk.\"",
  "We have IT class on Monday and Friday.",
  "Type slowly; speed comes later.",
  "Keep your fingers on the home row.",
  "I got 95% on the quiz. Not bad!",
  "Our class has 36 students (18 boys, 18 girls).",
  "Press Enter at the end of each line.",
  "Ken's cat jumps onto the desk at 10 p.m.",
  "Do you like C++ or Python more?",
  "Look at the keys? No, look at the screen!",
  "The bus leaves at 6:45, so we wake up early.",
  "Save your file as hello_world.py first.",
  "A good typist uses all 10 fingers.",
];
/** 綜合：程式片段（原創；縮排 4 個空白） */
export const CODE_SNIPPETS = [
  "#include <iostream>\nusing namespace std;\nint main() {\n    int n;\n    cin >> n;\n    cout << n * 2 << endl;\n    return 0;\n}",
  "n = int(input())\nfor i in range(1, n + 1):\n    print(i * i)",
  "int sum = 0;\nfor (int i = 1; i <= 10; i++) {\n    sum += i;\n}\ncout << sum << \"\\n\";",
  "name = input(\"Name: \")\nif name == \"Mimi\":\n    print(\"Meow!\")\nelse:\n    print(\"Hi, \" + name)",
  "scores = [90, 85, 77]\ntotal = 0\nfor s in scores:\n    total += s\nprint(total / len(scores))",
  "if (a > b && a > c) {\n    cout << a;\n} else {\n    cout << max(b, c);\n}",
  "def area(w, h):\n    return w * h\n\nprint(area(3, 4))",
  "while (n > 0) {\n    cnt++;\n    n /= 10;\n}",
  "cats = {\"Mimi\": 3, \"Lucky\": 5}\nfor k in cats:\n    print(k, cats[k])",
  "int a[5] = {3, 1, 4, 1, 5};\nint mx = a[0];\nfor (int i = 1; i < 5; i++) {\n    if (a[i] > mx) mx = a[i];\n}",
];

/** 把一串詞接起來，接到大約 TARGET 個字 */
function joinUpTo(tokens, target = TARGET) {
  let s = "";
  for (const t of tokens) { if (s && s.length + 1 + t.length > target) break; s += (s ? " " : "") + t; }
  return s;
}

/** 第 n 課的練習文字（rnd：亂數函式，測試時可以固定） */
export function lessonText(n, rnd = Math.random) {
  const L = LESSONS[n], set = allowedChars(n);
  let text;
  if (n <= 7) {
    // 字母課：暖身＋單字；第 1 課加分號、第 8 課加逗號、句點、斜線
    const wu = warmup(L.keys.replace(" ", ""), rnd), tok = [...wu, ...wordRun(n, 40, rnd)];
    if (L.id === "home") for (let i = wu.length + 3; i < tok.length; i += 4) tok[i] += ";";
    if (L.id === "bot2") {
      // 前幾個字一定有逗號、句點、斜線，後面隨機
      const b = wu.length;
      tok[b + 1] += ","; tok[b + 3] += "."; tok[b + 5] += "/" + tok[b + 6]; tok.splice(b + 6, 1);
      for (let i = b + 7; i < tok.length; i++) {
        const r = rnd();
        if (r < 0.15) tok[i] += ","; else if (r < 0.28) tok[i] += "."; else if (r < 0.36 && i + 1 < tok.length) { tok[i] += "/" + tok[i + 1]; tok.splice(i + 1, 1); }
      }
    }
    text = joinUpTo(tok);
  } else if (L.id === "shift") {
    // 大寫：每句第一個字大寫、句點結尾，中間穿插大寫開頭的字（左右手的大寫都要有）
    const ws = wordRun(n, 60, rnd), out = [];
    let i = 0;
    while (i < ws.length) {
      const len = 3 + Math.floor(rnd() * 3), s = ws.slice(i, i + len);
      i += len;
      if (!s.length) break;
      s[0] = cap1(s[0]);
      for (let j = 1; j < s.length; j++) if (rnd() < 0.3) s[j] = cap1(s[j]);
      out.push(s.join(" ") + ".");
    }
    text = joinUpTo(out.join(" ").split(" "));
  } else if (L.id === "num1" || L.id === "num2") {
    // 數字：單字和數字交錯，數字以這課新學的為主
    const news = [...L.keys], digits = [...set].filter((c) => /\d/.test(c)), ws = wordRun(n, 30, rnd), tok = [];
    for (const k of news) tok.push(k + k + k);
    for (const w of ws) {
      tok.push(rnd() < 0.3 ? cap1(w) : w);
      const len = 1 + Math.floor(rnd() * 3);
      let num = ""; for (let j = 0; j < len; j++) num += pick(rnd() < 0.7 ? news : digits, rnd);
      tok.push(num);
    }
    text = joinUpTo(tok);
  } else if (SNIP[L.id]) {
    // 符號：程式片段，這課的樣板占大部分，也會複習前面的符號
    const pools = ["ops", "brackets", "marks"].slice(0, ["ops", "brackets", "marks"].indexOf(L.id) + 1);
    // 先挑幾個片段把這課的新符號都練到，再隨機補
    const must = [], left = new Set(L.keys);
    for (const t of shuffle(SNIP[L.id], rnd)) {
      const f = fillSnip(t, rnd, set);
      if ([...f].some((c) => left.has(c))) { must.push(f); for (const c of f) left.delete(c); }
      if (!left.size) break;
    }
    const tok = shuffle(must, rnd);
    for (let i = 0; i < 30; i++) {
      const p = rnd() < 0.75 ? L.id : pick(pools, rnd);
      tok.push(fillSnip(pick(SNIP[p], rnd), rnd, set));
    }
    text = joinUpTo(tok, Math.max(TARGET + 20, must.join(" ").length));
  } else if (L.id === "english") {
    text = joinUpTo(shuffle(SENTENCES, rnd), TARGET + 30);
  } else {
    // 程式：挑一段（太短就再接一段）
    const sn = shuffle(CODE_SNIPPETS, rnd);
    text = sn[0];
    if (text.length < 90) text += "\n" + sn[1];
  }
  return text;
}

/* ---------- 結算：最常錯的鍵 ---------- */
/**
 * keys：Typist 的按鍵判定紀錄。回傳 [{ ch: 該打的字, n: 錯幾次, key, finger, shift }]，錯最多的在前
 */
export function missedKeys(keys, top = 3) {
  const m = new Map();
  for (const k of keys) if (!k.ok && !k.after && !k.hint) m.set(k.exp, (m.get(k.exp) || 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]).slice(0, top).map(([ch, n]) => ({ ch, n, ...(keyFor(ch) || { key: ch, finger: null, shift: null }) }));
}

/** 過關門檻：正確率 90% */
export const PASS_ACC = 0.9;
/** 建議的下一課：照順序第一個還沒打勾的（都打勾了回傳 -1） */
export function nextLesson(done) {
  return LESSONS.findIndex((l) => !done?.[l.id]?.pass);
}
