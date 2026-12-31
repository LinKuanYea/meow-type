// 喵打測試：題庫、判定、驗算、伺服器 API。deploy.sh 會在新映像檔上跑這個，沒過就不換版本。
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, mkdirSync, readdirSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BANK, CATS, LENS, textOf, randomSpec, itemText, itemsOf, itemOf, poolOf, setNewsSource, newsKeysOf, DIFFS, DIFF_NAME, levelOf, levelOfItem, levelOfSpecs, majorityLevel, diffsOf, effDiff, newsDiff, unitDiff, NEWS_HARD_MIN, CODE_EASY_UNITS, CODE_UNITS } from "../shared/bank.js";
import { VOCAB_POOL_SIZE } from "../shared/bank-vocab.js";
import { PEOPLE_POOL_SIZE, zhSentences } from "../shared/bank-people.js";
import { PEOPLE } from "../shared/people.js";
import { CODE } from "../shared/bank-code.js";
import { Typist, replay, summarize, MAX_AHEAD, TOUCH_MAX_WPM } from "../shared/judge.js";
import { analyze, tips, classify, drillText } from "../shared/analyze.js";
import { ISLANDS, LEVELS, starsOf, fishFor, FISH, withSegs, segmentsOf, mergeSums, etaMin, SEG_MAX } from "../shared/quest.js";
import { ITEMS, ITEM, cleanOutfit } from "../shared/items.js";
import { EVENT, GOALS, TREE_LIGHTS, EVENT_LEVELS, eventOpen, eventPlayable, eventClaimable } from "../shared/event.js";
import { dressedPixels } from "../shared/catpix.js";
import { customLevel, cleanCustom } from "../shared/custom.js";
import { hiddenAt, customVocabLevel, reviewLevel, wordsOfLevel, dictUrl } from "../shared/vocabq.js";
import { VOCAB } from "../shared/vocab.js";
import { DEN_ITEM as DEN_ITEM0 } from "../shared/den.js";
import { BOSSES, BOSS, BOSS_ART, weekOf, bossOfWeek, bossOfIndex, piecesOf, pieceOf, randomPiece, damageOf, accBonus, baseHp, hpWith, DAILY_CAP, BOSS_FISH, HP_RULE, avgChars, autoMultOf } from "../shared/boss.js";
import { newsLevel, newsFishFor, streakOf, twDate, addDays, NEWS_FISH, monthWeeks, addMonth, searchNews, newsTerms } from "../shared/news.js";
import { MODES, MODE_NAME, limitOf, minCorrectOf, MAX_SPECS } from "../shared/modes.js";
import { TIERS, TIER_MIN, tierOf, tierInfo, rankEligible } from "../shared/rank.js";
import { dailyOf, dailyKind, sameSpec, DAILY_PLAN, DAILY_GRACE, DAILY_FRI_DIFF } from "../shared/daily.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) pass++; else { fail++; console.log("✗ " + name); } }
function eq(a, b, name) { ok(JSON.stringify(a) === JSON.stringify(b), `${name}：得到 ${JSON.stringify(a)}，應該是 ${JSON.stringify(b)}`); }

/* ---------- 題庫 ---------- */
for (const c of CATS) for (const l of LENS) {
  for (let k = 0; k < 20; k++) ok(typeof textOf(randomSpec(c, l)) === "string", `題庫 ${c}/${l} 能出題`);
  for (const t of BANK[c][l].map(itemText)) {
    if (c === "cpp" || c === "py") {
      ok(!/\t/.test(t), `程式題不能有 Tab：${t.slice(0, 20)}`);
      ok(!/ +\n| +$/.test(t), `程式題行尾不能有空白：${t.slice(0, 20)}`);
      ok(t.split("\n").every((line) => (line.match(/^ */)[0].length % 4) === 0), `縮排要是 4 的倍數：${t.slice(0, 20)}`);
    }
    if (c === "en") ok(/^[\x20-\x7e\n]*$/.test(t), `英文題目只能有半形字元：${t.slice(0, 20)}`);
    if (c === "cpp" || c === "py") ok(!/[；（），：　]/.test(t.replace(/(["'])(?:\\.|(?!\1).)*\1/g, "")), `程式題字串以外不能有全形標點：${t.slice(0, 20)}`);
    if (c === "zh") ok(!/[,.;:!?]/.test(t), `中文題目標點要全形：${t.slice(0, 20)}`);
  }
}
for (const lang of ["cpp", "py"]) for (const it of CODE[lang]) {
  ok(it.title && it.unit && it.summary, `${it.id}：要有題目名稱、單元、說明`);
  ok(it.quiz && typeof it.quiz.out === "string" && it.quiz.wrong.length >= 2 && !it.quiz.wrong.includes(it.quiz.out), `${it.id}：預測輸出要有答案和至少 2 個不同的錯誤選項`);
  const n = it.t.split("\n").length;
  ok(Object.keys(it.notes).every((k) => +k >= 0 && +k < n), `${it.id}：逐行說明的行號要在程式範圍內`);
}
for (const it of BANK.en.word) ok(it.zh && it.pos && [1, 2].includes(it.lv), `英文單字 ${it.t} 要有中文、詞性、程度`);
for (const it of [...BANK.en.sent, ...BANK.en.para]) ok(it.vocab.length >= 3 && it.vocab.every((x) => x.w && x.zh && x.pos), `英文題目 ${it.t.slice(0, 15)} 要有 3 個以上單字片語`);
ok(itemsOf({ c: "cpp", l: "para", i: [0] })[0].quiz, "itemsOf 拿得到程式題的說明");
ok(randomSpec("cpp", "para", null, Math.random, "Sort").i.every((k) => BANK.cpp.para[k].unit === "Sort"), "可以只出某個單元的題目");
ok(textOf({ c: "cpp", l: "para", i: [999] }) === null, "不存在的題目要回 null");
const CPP_HARD = BANK.cpp.para.findIndex((x) => !x.retired && !["Basic Input and Output", "Operators", "Selection Structure", "Conditional Loop"].includes(x.unit)); // 第一題進階的 C++ 整段（測試用）
ok(textOf({ c: "en", l: "word", i: [1, 2] }) === null, "單詞題數量不對要回 null");

/* ---------- 判定 ---------- */
function typeAll(rule, text, evs) { const ty = new Typist(rule); ty.setText(text); let t = 0; for (const e of evs) ty.apply([(t += 100), ...e]); return ty; }
{
  const ty = typeAll("block", "ab;", [["i", "a"], ["i", "x"], ["i", "b"], ["i", "；"], ["i", ";"]]);
  eq(ty.typed.join(""), "ab;", "擋下：錯字不會出現"); ok(ty.chunkDone(), "擋下：打完");
  const s = summarize(ty, "cpp", 500); eq([s.keys, s.errs, s.correct], [5, 2, 3], "擋下：按鍵、錯誤、打對");
  eq(classify(ty.keys.filter((k) => !k.ok)).width.length, 1, "全形分號算全形半形錯誤");
  ty.apply([600, "b"]); eq(ty.typed.length, 3, "擋下：不能倒退");
}
{
  const ty = typeAll("back", "abc", [["i", "a"], ["i", "x"], ["i", "c"]]);
  eq(ty.firstBad(), 1, "倒退修：錯字留著"); ok(!ty.chunkDone(), "倒退修：有錯字不算打完");
  eq(ty.correctNow(), 1, "倒退修：錯字後面都不算");
  ty.apply([400, "b"]); ty.apply([500, "b"]); ty.apply([600, "i", "b"]); ty.apply([700, "i", "c"]);
  ok(ty.chunkDone(), "倒退修：刪掉重打就打完");
  const s = summarize(ty, "en", 700); eq([s.keys, s.errs], [4, 1], "倒退修：錯字後面那一下不算錯誤");
  const t2 = typeAll("back", "a".repeat(30), [["i", "x"], ...Array(20).fill(["i", "a"])]);
  eq(t2.typed.length, MAX_AHEAD, "倒退修：錯字後最多往後帶 10 個字");
}
{
  const ty = typeAll("free", "abc", [["i", "a"], ["i", "x"], ["i", "c"]]);
  ok(ty.chunkDone(), "帶錯：照樣打完"); eq(ty.totalCorrect(), 2, "帶錯：只算打對的字");
}
{
  const ty = typeAll("back", "if x:\n    y", [["i", "i"], ["i", "f"], ["i", " "], ["i", "x"], ["i", ":"], ["i", "\n"], ["t"], ["i", "y"]]);
  ok(ty.chunkDone(), "Tab 補 4 個空白");
  const t2 = typeAll("back", "a\n        b", [["i", "a"], ["i", "\n"], ["t"], ["t"], ["i", "b"]]);
  ok(t2.chunkDone(), "兩層縮排按兩次 Tab");
  const t3 = typeAll("back", "a\nb", [["i", "a"], ["i", "\n"], ["t"]]);
  eq(classify(t3.keys.filter((k) => !k.ok && !k.after)).indent.length, 1, "多縮排算縮排錯誤");
}
{
  const ty = typeAll("block", "貓咪跳", [["i", "貓米跳", 1]]);
  eq(ty.typed.join(""), "貓", "擋下＋選字：從第一個錯字之後都不算"); eq(ty.keys.filter((k) => !k.ok).length, 1, "選字一次只算一個錯");
  const t2 = typeAll("back", "貓咪跳", [["i", "貓咪跳", 1]]); ok(t2.chunkDone(), "選字一次送出好幾個字");
  const t3 = typeAll("back", "abcdef", [["i", "abcd", 0]]); eq([t3.typed.length, t3.bursts], [0, 1], "非選字一次湧進 4 個字要擋下");
}
{
  const ty = typeAll("back", "cout << x;", [..."Cout << x；"].map((c) => ["i", c]));
  const A = analyze(ty, "cpp", 2000), T = tips(A, { cat: "cpp", rule: "back" });
  ok(Array.isArray(T) && T.length > 0, "有錯時要有建議");
  ok(typeof drillText(A, "cpp") === "string", "弱點練習能出題");
}

/* ---------- 伺服器驗算 ---------- */
function rnd(seed) { let s = seed; return () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648); }
/** 模擬人打字：間隔隨機、偶爾打錯再倒退 */
function human(texts, { seed = 1, gap = [70, 260], errRate = 0.03, limitMs = null, rule = "back" } = {}) {
  const r = rnd(seed), evs = []; let t = 0;
  const step = () => (t += gap[0] + Math.floor(r() * (gap[1] - gap[0])));
  for (const text of texts) {
    for (const ch of text) {
      if (limitMs && t > limitMs - 300) return { evs, t };
      if (r() < errRate) { evs.push([step(), "i", "q", 0]); if (rule !== "free") evs.push([step(), "b"]); }
      evs.push([step(), "i", ch, 0]);
    }
  }
  return { evs, t };
}
/* ---------- QR code ---------- */
{
  const { qrMatrix, qrSVG } = await import("../client/qr.js");
  const M = qrMatrix("https://meow-type.otlab.org/v/Ab3dE9xY");
  const finderOk = (x0, y0) => [0, 1, 2, 3, 4, 5, 6].every((i) => M[y0][x0 + i] && M[y0 + 6][x0 + i] && M[y0 + i][x0] && M[y0 + i][x0 + 6]) && !M[y0 + 1][x0 + 1] && M[y0 + 3][x0 + 3];
  ok(M.length === 29 && finderOk(0, 0) && finderOk(M.length - 7, 0) && finderOk(0, M.length - 7), "QR code：大小與三個定位方塊（版本 3）");
  ok(qrSVG("hi").startsWith("<svg") && qrMatrix("hi").length === 21, "QR code：SVG、短字串用版本 1");
  let tooLong = false; try { qrMatrix("x".repeat(200)); } catch { tooLong = true; }
  ok(tooLong, "QR code：太長會報錯");
}
/* ---------- 縮時影片的 MP4 封裝 ---------- */
{
  const { muxMp4 } = await import("../client/mp4.js");
  const blob = muxMp4({ chunks: [{ data: new Uint8Array([0, 0, 0, 2, 9, 16]), key: true }, { data: new Uint8Array([0, 0, 0, 1, 1]), key: false }], width: 1080, height: 1920, fps: 30, avcC: new Uint8Array([1, 100, 0, 40, 255, 225]) });
  const u = new Uint8Array(await blob.arrayBuffer()), dv = new DataView(u.buffer), td = new TextDecoder();
  const boxes = []; for (let o = 0; o < u.length; o += dv.getUint32(o)) boxes.push(td.decode(u.subarray(o + 4, o + 8)));
  eq(boxes, ["ftyp", "mdat", "moov"], "MP4：ftyp、mdat、moov");
  const s = td.decode(u);
  ok(["avc1", "avcC", "stts", "stss", "stsz", "stco"].every((x) => s.includes(x)) && blob.type === "video/mp4", "MP4：索引齊全");
  const stco = s.indexOf("stco"), off = dv.getUint32(stco + 12);
  eq([...u.subarray(off, off + 6)], [0, 0, 0, 2, 9, 16], "MP4：stco 指到第一格的資料");
}
/* ---------- 冒險模式 ---------- */
{
  ok(LEVELS.size >= 10, "冒險模式有關卡");
  for (const lv of LEVELS.values()) {
    ok(lv.texts.length && lv.texts.every((t) => t && !/\t/.test(t)), `${lv.id}：關卡文字`);
    ok(lv.boss && lv.boss.name && lv.boss.glyph && /^#[0-9a-f]{6}$/i.test(lv.boss.color), `${lv.id}：怪物設定`);
    ok(lv.target > 0, `${lv.id}：三星速度`);
    if (lv.drop) ok(ITEM.get(lv.drop)?.from === lv.id, `${lv.id}：掉落的裝扮對得上`);
  }
  for (const it of ITEMS) {
    ok(it.from ? (it.from.startsWith("boss:") ? BOSS.get(it.from.slice(5))?.item === it.id && !("price" in it) : it.from.startsWith("event:") ? GOALS.some((g) => g.item === it.id) && !("price" in it) : (LEVELS.get(it.from) || EVENT_LEVELS.get(it.from))?.drop === it.id) : it.price >= 0, `${it.id}：取得方式`);
    if (it.art) ok(it.art.every((r) => r.length === 16 && [...r].every((c) => c === "." || it.pal[c])) && it.y + it.art.length <= 14, `${it.id}：像素圖格式`);
    if (it.fur) ok(["k", "o", "w", "e", "p"].every((c) => it.fur[c]), `${it.id}：毛色`);
  }
  ok(new Set(ITEMS.map((x) => x.id)).size === ITEMS.length, "裝扮 id 不重複");
  const lv = LEVELS.get("cpp-1-1");
  eq([starsOf(lv, { acc: 0.8, speed: 99 }), starsOf(lv, { acc: 0.9, speed: 99 }), starsOf(lv, { acc: 0.96, speed: 1 }), starsOf(lv, { acc: 0.96, speed: 99 })], [0, 1, 2, 3], "星星的條件");
  eq([fishFor(lv, 0, 3, 0), fishFor(lv, 1, 3, 0), fishFor(lv, 3, 3, 0), fishFor(lv, 3, 3, FISH.replayPerDay), fishFor(LEVELS.get("cpp-1-5"), 0, 1, 0)], [30, 20, 2, 0, 30], "小魚乾的算法");
  for (const lv of LEVELS.values()) {
    ok(lv.segs.flat().join("") === lv.texts.join("") && lv.segs.every((sg) => sg.every((t) => t.length)), `${lv.id}：分段後文字不變`);
    if (lv.segs.length > 1) ok(lv.segs.every((sg) => sg.reduce((a, t) => a + t.length, 0) <= SEG_MAX * 1.25), `${lv.id}：每段不會太長`);
  }
  ok(LEVELS.get("cpp-7-5").segs.length === 3 && LEVELS.get("cpp-1-1").segs.length === 1, "長的關卡才分段");
  eq(segmentsOf(["a\nb"]), [["a\nb"]], "短的不分段");
  const mg = mergeSums("cpp", [{ correct: 100, keys: 110, errs: 10, ms: 60000 }, { correct: 50, keys: 50, errs: 0, ms: 30000 }]);
  ok(mg.correct === 150 && Math.abs(mg.acc - 150 / 160) < 1e-9 && mg.speed === 20, "分段成績合起來");
  eq([etaMin(1000, 20, "cpp"), etaMin(10, 20, "cpp")], [10, 1], "預估時間");
  eq(cleanOutfit({ fur: "fur-black", hat: "hat-cap", neck: "nope" }, new Set(["hat-cap"])), { fur: "fur-orange", hat: "hat-cap" }, "沒擁有的裝扮穿不上");
  eq(streakOf(["2026-11-25", "2026-11-26", "2026-11-27"], "2026-11-27"), 3, "連續天數");
  eq(streakOf(["2026-11-25", "2026-11-26"], "2026-11-27"), 2, "今天還沒打：從昨天算");
  eq(streakOf(["2026-11-24", "2026-11-26"], "2026-11-27"), 1, "中斷就重算");
  eq(addDays("2026-12-31", 1), "2027-01-01", "日期加一天");
  eq([newsFishFor(true, 0, 3, 0, 1, 2, 10), newsFishFor(true, 0, 1, 0, 3, 2, 10), newsFishFor(false, 0, 3, 0, 5, 2, 10), newsFishFor(false, 3, 3, 0, 0, 2, 10)], [30, 15, 12, 2], "每日新聞的小魚乾");
  for (const is of ISLANDS.filter((x) => x.open)) ok(is.chapters.length && is.chapters[0].login === false && is.chapters.slice(1).every((c) => c.login), `${is.name}：只有第 1 章不用登入`);
  ok(ISLANDS.find((x) => x.id === "py").chapters.length === 5, "Python 島：5 章（照 MeowJudge 單元）");
}
/* ---------- 世界 Boss：輪替、週次（台灣時間）、出擊的文字、傷害、血量 ---------- */
{
  ok(BOSSES.length >= 4 && new Set(BOSSES.map((b) => b.id)).size === BOSSES.length, "世界 Boss：至少 4 隻、id 不重複");
  ok(BOSSES.every((b, i) => b.theme !== BOSSES[(i + 1) % BOSSES.length].theme) && ["cpp", "py", "en"].every((t) => BOSSES.some((b) => b.theme === t)), "世界 Boss：主題輪流 C++、Python、英文");
  for (const b of BOSSES) {
    ok(b.name && b.glyph && b.intro && /^#[0-9a-f]{6}$/i.test(b.color), `${b.id}：名字、符號、介紹、顏色`);
    const it = ITEM.get(b.item) || DEN_ITEM0.get(b.item);
    ok(it && it.from === "boss:" + b.id && !("price" in it), `${b.id}：限定獎勵 ${b.item} 存在、from 對得上、不能買`);
  }
  ok(BOSS_ART.length === 14 && BOSS_ART.every((r) => r.length === 16 && /^[.bdpwem]+$/.test(r)), "世界 Boss：像素圖 16 × 14");
  const tw = (s) => Date.parse(s + "+08:00");
  const w0 = weekOf(tw("2026-11-23T00:00:00")), w0e = weekOf(tw("2026-11-29T23:59:59")), w1 = weekOf(tw("2026-11-30T00:00:00")), wm = weekOf(tw("2026-11-22T23:59:59"));
  eq([w0.key, w0.index, w0e.key, w0e.index, w1.key, w1.index, wm.key, wm.index], ["2026-11-23", 0, "2026-11-23", 0, "2026-11-30", 1, "2026-11-16", -1], "世界 Boss：週一 00:00 到週日 23:59（台灣時間）");
  ok(w0.start === tw("2026-11-23T00:00:00") && w0.end === tw("2026-11-30T00:00:00") && w0.end - w0.start === 7 * 86400000, "世界 Boss：一週的開始與結束");
  eq(weekOf(Date.parse("2026-11-29T16:00:00Z")).key, "2026-11-30", "世界 Boss：UTC 週日 16:00＝台灣週一 00:00");
  ok(bossOfWeek(tw("2026-11-25T12:00:00")) === BOSSES[0] && bossOfWeek(tw("2026-12-01T12:00:00")) === BOSSES[1] && bossOfIndex(-1) === BOSSES.at(-1) && bossOfIndex(BOSSES.length) === BOSSES[0], "世界 Boss：每週照順序換（往前的週次也對得上）");
  for (const t of ["cpp", "py", "en"]) {
    const ps = piecesOf(t);
    ok(ps.length >= 8 && ps.every((p) => p.texts.length && p.chars > 0 && p.lang === t && p.from), `世界 Boss：${t} 有出擊的文字`);
    ok(new Set(ps.map((p) => p.id)).size === ps.length && pieceOf(t, ps[3].id) === ps[3] && pieceOf(t, "nope") === null, `世界 Boss：${t} 每段的 id`);
    ok(randomPiece(t, ps[0].id, () => 0) !== ps[0], `世界 Boss：${t} 不會連續抽到同一段`);
  }
  const allSegs = new Set([...LEVELS.values()].flatMap((lv) => lv.segs.map((sg) => sg.join("\u0000"))));
  ok(["cpp", "py"].every((t) => piecesOf(t).every((p) => allSegs.has(p.texts.join("\u0000")))), "世界 Boss：程式題都來自冒險模式的關卡");
  const enAll = new Set([...BANK.en.sent, ...BANK.en.para].map(itemText));
  ok(piecesOf("en").every((p) => p.texts.length === 1 && enAll.has(p.texts[0])), "世界 Boss：英文都來自題庫");
  eq([1, 0.98, 0.96, 0.9, 0.85, 0.7].map((acc) => damageOf({ correct: 100, acc })), [150, 150, 120, 100, 100, 50], "世界 Boss：傷害＝打對的字數 × 正確率加成");
  eq([accBonus(0.99), accBonus(0.95), accBonus(0.94)], [1.5, 1.2, 1], "世界 Boss：正確率加成");
  ok(baseHp(0, "en") === baseHp(HP_RULE.minPlayers, "en") && baseHp(30, "en") > baseHp(10, "en") && baseHp(20, "cpp") % 100 === 0, "世界 Boss：血量依上週人數（有下限、取整到百位）");
  ok(Math.abs(baseHp(30, "py") - 30 * avgChars("py") * HP_RULE.sortiesPerPlayer) <= 50, "世界 Boss：每人份＝平均一段 × 4 次");
  eq([hpWith(1000, 2), hpWith(1000, 0.5), hpWith(1000, 0)], [2000, 500, 1000], "世界 Boss：血量倍率");
  ok(BOSS_FISH.hit * DAILY_CAP < FISH.replay * FISH.replayPerDay, "世界 Boss：每天出擊的小魚乾比冒險模式重打少");
}
// 英文、中文題庫：content/ 的資料檔和產生的 shared/bank-text.js 一致（部署的映像檔裡沒有 content/，就跳過）
if (existsSync(path.join(ROOT, "content/en"))) {
  const r = spawnSync(process.execPath, [path.join(ROOT, "scripts/build-text-bank.mjs"), "--check"], { encoding: "utf8" });
  ok(r.status === 0, "英文、中文題庫的資料檔已重新產生 " + (r.stderr || "").trim());
}
for (const c of ["en", "zh"]) for (const l of LENS) for (let n = 0; n < 50; n++) {
  const sp = randomSpec(c, l, null);
  ok(sp.i.every((k) => !itemOf(c, l, k).retired), `不出已退休的題目 ${c}/${l}`);
}

/* ---------- 一般模式接上冒險模式的內容（英文字表、每日新聞、人物誌） ---------- */
{
  // 舊的整數編號完全不變（和 content/text-bank.lock.json 一致）
  const lockF = path.join(ROOT, "content/text-bank.lock.json");
  if (existsSync(lockF)) {
    const lock = JSON.parse(readFileSync(lockF, "utf8"));
    for (const c of ["en", "zh"]) for (const l of LENS) ok(lock[`${c}.${l}`].every((t, k) => itemText(itemOf(c, l, k)) === t), `舊的題目編號不變 ${c}/${l}`);
  }
  eq(textOf({ c: "en", l: "sent", i: [0] }), itemText(BANK.en.sent[0]), "舊的整數編號照樣找得到");
  // 英文單詞、句子：字表，依難度出題（簡單＝原本的題目＋國中附錄、第 1～2 級；進階＝第 3～6 級）
  const V = new Map(VOCAB.map((v) => [v.id, v])), retired = VOCAB.filter((v) => v.retired);
  ok(retired.length > 0, "字表有 retired 的字（測試用）");
  for (const l of ["word", "sent"]) for (const d of DIFFS) for (let n = 0; n < 15; n++) {
    const sp = randomSpec("en", l, null, Math.random, "", d), t = textOf(sp);
    ok(typeof t === "string" && /^[\x20-\x7e]+$/.test(t), `英文 ${l} ${DIFF_NAME[d]}能出題、只有半形字元`);
    ok(sp.i.every((k) => (Number.isInteger(k) ? d === "easy" : ((V.get(+k.split(":")[1]).lv ?? 0) <= 2) === (d === "easy"))), `英文 ${l} 選${DIFF_NAME[d]}：只出那個難度的字 ${JSON.stringify(sp.i.slice(0, 4))}`);
    eq(levelOf(sp), d, `英文 ${l} 選${DIFF_NAME[d]}：題目判定也是${DIFF_NAME[d]}`);
    ok(sp.i.every((k) => Number.isInteger(k) || (l === "word" ? /^v:\d+$/ : /^vx:\d+$/).test(k)), `英文 ${l} 的編號格式`);
  }
  ok(VOCAB_POOL_SIZE.word.all.length > 6000 && VOCAB_POOL_SIZE.sent.lv1.length > 900, "字表的單字、例句都接上了");
  ok(VOCAB_POOL_SIZE.word.easy.length > 1000 && VOCAB_POOL_SIZE.word.hard.length > 1000 && VOCAB_POOL_SIZE.sent.easy.length > 1000 && VOCAB_POOL_SIZE.sent.hard.length > 1000, "字表兩個難度都有足夠的題目");
  for (const v of retired) {
    ok(!poolOf("en", "word", "all").includes("v:" + v.id) && !poolOf("en", "sent", "all").includes("vx:" + v.id), `retired 的字不會被抽到：${v.id}`);
    ok(itemOf("en", "word", "v:" + v.id)?.t === v.t, `retired 的字編號還找得到（舊連結）：${v.id}`);
  }
  ok(!poolOf("en", "sent", "all").some((k) => typeof k === "string" && retired.some((v) => new RegExp(`\\b${v.t}\\b`, "i").test(itemOf("en", "sent", k).t))), "例句裡有 retired 的字也不抽");
  // 編號穩定、可以反查
  const w1 = VOCAB.find((v) => v.id === 100);
  eq([itemOf("en", "word", "v:100").t, itemOf("en", "sent", "vx:100").t], [w1.t, w1.ex], "v:、vx: 用字表的 id 反查");
  eq([itemOf("en", "sent", "v:100"), itemOf("en", "word", "vx:100"), itemOf("en", "word", "v:abc"), itemOf("en", "word", "v:999999"), itemOf("zh", "word", "v:100"), itemOf("en", "word", "x".repeat(80))], Array(6).fill(undefined), "前綴和題庫、長度對不上、亂寫的編號：找不到");
  ok(textOf({ c: "en", l: "word", i: [0, 1, 2, 3, 4, 5, 6, "v:1", "v:2", "v:3", "v:4", "v:5", "v:6", "v:7", "v:8"] }) !== null, "英文單詞可以混原本的題目和字表");
  // 中文：人物誌的段落與句子
  ok(PEOPLE_POOL_SIZE.para >= 10 && PEOPLE_POOL_SIZE.sent >= 30, "人物誌的段落、句子接上了 " + JSON.stringify(PEOPLE_POOL_SIZE));
  for (const l of ["sent", "para"]) for (let n = 0; n < 30; n++) {
    const sp = randomSpec("zh", l, null), t = textOf(sp);
    ok(typeof t === "string" && !/[,.;:!?A-Za-z\s]/.test(t) && /[。！？」]$/.test(t), `中文 ${l} 能出題、標點全形 ${t?.slice(0, 10)}`);
  }
  const mz = PEOPLE["zh-1-1"];
  eq([itemOf("zh", "para", "p:zh-1-1:1").t, itemOf("zh", "sent", "ps:zh-1-1:0:2").t, itemOf("zh", "para", "p:zh-1-1:1").person.name], [mz.paras[1], zhSentences(mz.paras[0])[2], "孟子"], "p:、ps: 用人物 id 和段、句反查");
  eq([itemOf("zh", "para", "p:zh-9-9:0"), itemOf("zh", "para", "p:zh-1-1:9"), itemOf("zh", "sent", "ps:zh-1-1:0:99")], [undefined, undefined, undefined], "不存在的人物、段、句：找不到");
  ok(poolOf("zh", "sent").filter((k) => typeof k === "string").every((k) => { const t = itemOf("zh", "sent", k).t; return t.length >= 12 && (t.match(/「/g) || []).length === (t.match(/」/g) || []).length; }), "人物誌的句子：12 字以上、引號成對");
  // 每日新聞：只出 get 拿得到的（伺服器的 getNews 會擋掉未來的日期和下架的；這裡用假的來源）
  const FN = { "2026-12-01-1": { key: "2026-12-01-1", paras: ["One two three.", "Four five six."], vocab: [] }, "2099-01-01-1": { key: "2099-01-01-1", paras: ["Future story."], vocab: [] } };
  setNewsSource({ get: (k) => (k.startsWith("2099") ? null : FN[k] || null), keys: () => Object.keys(FN) });
  const np = poolOf("en", "para", "").filter((k) => typeof k === "string");
  eq(np, ["n:2026-12-01-1:0", "n:2026-12-01-1:1"], "新聞：只抽拿得到的（未來的、下架的不抽）");
  eq([textOf({ c: "en", l: "para", i: ["n:2026-12-01-1:1"] }), textOf({ c: "en", l: "para", i: ["n:2099-01-01-1:0"] }), textOf({ c: "en", l: "para", i: ["n:2026-12-01-1:5"] })], ["Four five six.", null, null], "n: 用新聞 key 和段反查");
  ok(poolOf("en", "para", "").length === BANK.en.para.length + 2, "英文整段：全部＝原本＋新聞");
  // 新聞的難度：單字表裡 lv 3 的比例 ≥ NEWS_HARD_MIN 算進階
  const vb = (lvs) => ({ vocab: lvs.map((lv) => ({ w: "x", lv })) });
  eq([newsDiff(vb([3, 2, 2, 2, 2, 2])), newsDiff(vb([3, 2, 2, 2, 2, 2, 2])), newsDiff(vb([1, 2, 2])), newsDiff(vb([])), newsDiff(null), NEWS_HARD_MIN], ["hard", "easy", "easy", "easy", "easy", 0.15], "新聞難度：進階字 1/6 算進階、1/7 算簡單、沒有單字算簡單");
  const FN2 = { ...FN, "2026-12-02-1": { key: "2026-12-02-1", paras: ["Hard one.", "Hard two."], vocab: [{ w: "a", lv: 3 }, { w: "b", lv: 2 }] } };
  setNewsSource({ get: (k) => (k.startsWith("2099") ? null : FN2[k] || null), keys: () => Object.keys(FN2) });
  eq([poolOf("en", "para", "hard"), poolOf("en", "para", "easy").filter((k) => typeof k === "string")], [["n:2026-12-02-1:0", "n:2026-12-02-1:1"], np], "新聞依單字難度分到簡單、進階；原本的整段只在簡單");
  ok(poolOf("en", "para", "easy").filter(Number.isInteger).length === BANK.en.para.length && !poolOf("en", "para", "hard").some(Number.isInteger), "原本 content/en 的整段算簡單");
  eq([levelOfItem("en", "para", "n:2026-12-02-1:1"), levelOfItem("en", "para", "n:2026-12-01-1:0"), levelOfItem("en", "para", 0), levelOfItem("en", "para", "n:2099-01-01-1:0")], ["hard", "easy", "easy", null], "新聞段落的難度、找不到的回 null");
  setNewsSource({ get: (k) => (k.startsWith("2099") ? null : FN[k] || null), keys: () => Object.keys(FN) });
  // 正式的新聞：兩個難度都要有足夠的篇數（分界值合理）
  const realNews = readdirSync(path.join(ROOT, "shared/news")).filter((f) => /^\d{4}-\d{2}-\d{2}(-\d)?\.json$/.test(f)).map((f) => JSON.parse(readFileSync(path.join(ROOT, "shared/news", f), "utf8")));
  const nd = { easy: 0, hard: 0 }; for (const n of realNews) nd[newsDiff(n)]++;
  ok(nd.easy >= realNews.length / 4 && nd.hard >= realNews.length / 4, `每日新聞兩個難度都有足夠的篇數 ${JSON.stringify(nd)}`);
  eq(newsKeysOf([{ c: "en", l: "para", i: ["n:2026-12-01-1:0"] }, { c: "en", l: "para", i: [1] }]), ["2026-12-01-1"], "找出規格用到的新聞");
  eq([diffsOf("en", "para"), diffsOf("zh", "word"), diffsOf("zh", "sent"), diffsOf("cpp", "para"), diffsOf("cpp", "para", "Sort"), diffsOf("py", "word", "Selection Structure"), diffsOf("cpp", "word", "沒有這個單元")],
    [DIFFS, ["easy"], DIFFS, DIFFS, ["hard"], ["easy"], DIFFS], "可以選的難度：中文單詞只有簡單、選了程式單元由單元決定");
  eq([effDiff("zh", "word", "hard"), effDiff("zh", "sent", "hard"), effDiff("cpp", "para", "easy", "Sort"), effDiff("en", "word", "hard")], ["easy", "hard", "hard", "hard"], "實際出題的難度：沒有那個難度就換另一個（不會抽不到題）");
}
{
  const spec = { c: "cpp", l: "para", i: [BANK.cpp.para.findIndex((x) => x.id === "cpp-bubble")] }, text = textOf(spec);
  const { evs } = human([text], { seed: 3 });
  const r = replay({ texts: [text], rule: "back", cat: "cpp", events: evs, limitMs: null });
  ok(r.ok, "人打的整段：驗算通過 " + (r.reason || "")); eq(r.flags, [], "人打的整段：不可疑");
  ok(r.sum.acc > 0.9 && r.sum.correct === text.length, "人打的整段：正確率與字數");
  const bot = human([text], { gap: [3, 6], errRate: 0 }).evs;
  const rb = replay({ texts: [text], rule: "back", cat: "cpp", events: bot, limitMs: null });
  ok(rb.ok && rb.flags.includes("too-fast-keys"), "5ms 一個字：標成可疑");
  const reg = human([text], { gap: [150, 151], errRate: 0 }).evs;
  ok(replay({ texts: [text], rule: "back", cat: "cpp", events: reg, limitMs: null }).flags.includes("too-regular"), "每個字間隔都一樣：標成可疑");
  ok(!replay({ texts: [text], rule: "back", cat: "cpp", events: evs.slice(0, -5), limitMs: null }).ok, "沒打完：不收");
  ok(!replay({ texts: [text], rule: "back", cat: "cpp", events: [[5, "i", "a"], [1, "i", "b"]], limitMs: null }).ok, "時間倒流：不收");
  const paste = [[100, "i", text.slice(0, 30), 0], ...evs];
  ok(!replay({ texts: [text], rule: "back", cat: "cpp", events: paste, limitMs: null }).flags.includes("burst"), "一次湧進一大段（擋下了、不算分）：偶爾一次不算可疑（手機鍵盤的建議字）");
  const paste3 = [[100, "i", text.slice(0, 30), 0], [110, "i", text.slice(0, 30), 0], [120, "i", text.slice(0, 30), 0], ...evs.map(([t, ...r]) => [t + 200, ...r])];
  ok(replay({ texts: [text], rule: "back", cat: "cpp", events: paste3, limitMs: null }).flags.includes("burst"), "一次湧進一大段三次以上：標成可疑");
}
{
  // 中文：注音組好一整句才按 Enter。計時要從開始組字（"c"）算起，不是從第一次送出字
  const spec = { c: "zh", l: "sent", i: [0] }, text = textOf(spec);
  const late = replay({ texts: [text], rule: "back", cat: "zh", events: [[0, "i", text, 1]], limitMs: null });
  ok(late.ok && late.flags.includes("too-fast"), "沒有組字事件、一次送出整句：速度爆表，標成可疑 " + Math.round(late.sum.speed));
  const ime = replay({ texts: [text], rule: "back", cat: "zh", events: [[0, "c"], [9000, "i", text, 1]], limitMs: null });
  ok(ime.ok && !ime.flags.includes("too-fast") && Math.abs(ime.sum.speed - text.length / 0.15) < 1, "從開始組字計時：速度正常 " + Math.round(ime.sum.speed));
  ok(!replay({ texts: [text], rule: "back", cat: "zh", events: [[0, "x"], [9000, "i", text, 1]], limitMs: null }).ok, "未知的事件：不收");
}
{
  // 1 分鐘、好幾段
  const texts = [0, 1, 2, 3, 4, 5].map((k) => itemText(BANK.en.sent[k]));
  const { evs } = human(texts, { seed: 5, gap: [60, 200], limitMs: 60000 });
  const used = []; let n = 0; const ty = new Typist("back", (t) => { n++; t.setText(texts[n]); }); ty.setText(texts[0]);
  for (const e of evs) ty.apply(e);
  const r = replay({ texts: texts.slice(0, n + 1), rule: "back", cat: "en", events: evs, limitMs: 60000 });
  ok(r.ok && r.flags.length === 0, "1 分鐘多段：驗算通過 " + (r.reason || r.flags));
  ok(r.ok && r.sum.ms === 60000 && r.sum.correct === ty.totalCorrect(), "1 分鐘多段：字數和前端一樣");
  void used;
}

/* ---------- 老師自訂題組 ---------- */
{
  const c = cleanCustom({ title: " 迴圈 ", lang: "cpp", text: "for (int i=0;i<3;i++) {  \n\tcout << i;\n}\n---\nint x;\n" });
  eq([c.title, c.texts, c.target], ["迴圈", ["for (int i=0;i<3;i++) {\n    cout << i;\n}", "int x;"], 15], "自訂題組：程式 Tab 換空白、去行尾空白、--- 分段");
  eq([cleanCustom({ title: "", lang: "en", text: "a" }).error, cleanCustom({ title: "x", lang: "jp", text: "a" }).error, cleanCustom({ title: "x", lang: "zh", text: "  \n " }).error, cleanCustom({ title: "x", lang: "zh", text: "字".repeat(7000) }).error].map(Boolean), [true, true, true, true], "自訂題組：擋掉沒標題、語言不對、沒內容、太長");
  eq(cleanCustom({ title: "x", lang: "zh", text: "床前明月光，\n疑是地上霜。", target: "30" }).texts.length, 2, "自訂題組：中文每行一段");
}

/* ---------- 世界 Boss：跨週、停權（直接呼叫伺服器函式，用假的時間） ---------- */
{
  const bdir = mkdtempSync(path.join(tmpdir(), "meow-boss-unit-"));
  const st = await import("../server/stats.js");
  st.initStats(path.join(bdir, "b.db"));
  (await import("../server/quest.js")).initAdventure();
  const bs = await import("../server/boss.js");
  bs.initBoss();
  const db = st.dbh();
  db.prepare("INSERT INTO users (id, sub, created, last_login) VALUES (1, 'u1', 0, 0), (2, 'u2', 0, 0)").run();
  const U = { id: 1, banned: 0 }, BAN = { id: 2, banned: 1 };
  const w0 = weekOf(Date.parse("2026-12-06T12:00:00+08:00")), w1 = weekOf(w0.end + 1000); // 週日、下一週
  const prevPiece = randomPiece(bossOfIndex(w0.index).theme);
  const ev = human(prevPiece.texts, { seed: 11, gap: [60, 120], errRate: 0 }).evs;
  const dur = ev[ev.length - 1][0] - ev[0][0];
  // 換週前 1 秒還在打、換週後 (打字時間) 送出：算在上一週
  const hit = bs.bossHit(U, { piece: prevPiece.id, week: w0.key, rule: "back", events: ev }, w1.start + Math.max(0, dur - 60000));
  ok(hit.ok && hit.lastWeek === w0.key && hit.dmg > 0, "跨週：換週前開始打的，算在上一週 " + JSON.stringify({ ok: hit.ok, lastWeek: hit.lastWeek, dmg: hit.dmg, error: hit.error }));
  eq(db.prepare("SELECT week FROM boss_hits ORDER BY id DESC LIMIT 1").get().week, w0.key, "跨週：記在上一週的血條");
  // 換週後才開始打的（打字時間比換週後經過的時間短）：不能算上一週
  const late = bs.bossHit(U, { piece: prevPiece.id, week: w0.key, rule: "back", events: ev }, w1.start + dur + 60000);
  ok(late.status === 400 || (late.ok && !late.lastWeek), "跨週：換週後才開始打的不能算上一週");
  // 超過寬限時間
  const tooLate = bs.bossHit(U, { piece: prevPiece.id, week: w0.key, rule: "back", events: ev }, w1.start + bs.GRACE + 60000);
  ok(tooLate.status === 400 || (tooLate.ok && !tooLate.lastWeek), "跨週：換週超過 15 分鐘就不算上一週");
  // 停權
  const bh = bs.bossHit(BAN, { piece: prevPiece.id, week: w0.key, rule: "back", events: ev }, w0.start + 3600000);
  ok(bh.status === 403 && bs.bossState(BAN, w0.start + 3600000).banned, "停權的人不能打世界 Boss");
  // 追擊：Boss 倒下後還能打，傷害記在追擊榜；還沒拿到獎勵的人追擊一次補發
  db.prepare("INSERT INTO users (id, sub, created, last_login) VALUES (3, 'u3', 0, 0)").run();
  const W2 = weekOf(Date.parse("2026-12-15T12:00:00+08:00")), t2 = W2.start + 3600000, C = { id: 3, banned: 0 };
  const row2 = bs.weekRow(t2), pc2 = randomPiece(row2.info.theme), ev2 = human(pc2.texts, { seed: 12, gap: [60, 120], errRate: 0 }).evs;
  bs.setManualHp(row2.week, 50);
  const k1 = bs.bossHit(U, { piece: pc2.id, rule: "back", events: ev2 }, t2);
  ok(k1.ok && k1.killed && !k1.chase, "低血量一擊打倒");
  const c1 = bs.bossHit(C, { piece: pc2.id, rule: "back", events: ev2 }, t2 + 60000);
  ok(c1.ok && c1.chase && c1.counted && c1.raw > 0 && c1.dmg === 0 && c1.joined && c1.fish === 2, "追擊：沒扣血、記在追擊榜、小魚乾照拿、補發獎勵 " + JSON.stringify({ chase: c1.chase, raw: c1.raw, dmg: c1.dmg, joined: c1.joined }));
  const rw = db.prepare("SELECT * FROM boss_rewards WHERE week=? AND user_id=3").get(row2.week);
  ok(rw && rw.fish === 30 && db.prepare("SELECT 1 FROM items WHERE user_id=3 AND item=?").get(row2.info.item), "追擊補發：30 條小魚乾＋限定物品");
  const c2 = bs.bossHit(C, { piece: pc2.id, rule: "back", events: ev2 }, t2 + 120000), c3 = bs.bossHit(U, { piece: pc2.id, rule: "back", events: ev2 }, t2 + 180000);
  ok(c2.chase && !c2.joined && c3.chase && !c3.joined, "已經拿過獎勵的不會再發");
  const st2 = bs.bossState(C, t2 + 200000);
  ok(st2.chase.top.length === 2 && st2.chase.top[0].dmg > 0 && st2.top.length === 1 && st2.me.rewarded && st2.me.chase > 0 && st2.recent.some((x) => x.chase), "追擊榜、主排行只有打倒前的、最近攻擊顯示追擊");
  // 自動調血量：上週很快打倒，這週血量變多
  const row3 = bs.weekRow(W2.end + 3600000);
  ok(row3.auto_mult === 1.5 && /天打倒/.test(row3.auto_note), "自動調血量：上週不到 2 天打倒 → ×1.5（" + row3.auto_note + "）");
  rmSync(bdir, { recursive: true, force: true });
}
{
  const S = Date.parse("2026-12-07T00:00:00+08:00"), D = 86400000;
  eq([autoMultOf(null).mult, autoMultOf({ auto: 1, start: S, defeatedTs: S + 1.5 * D, hp: 100, dealt: 100 }).mult, autoMultOf({ auto: 2, start: S, defeatedTs: S + 3 * D, hp: 100, dealt: 100 }).mult,
    autoMultOf({ auto: 1, start: S, defeatedTs: S + 6 * D, hp: 100, dealt: 100 }).mult, autoMultOf({ auto: 1, start: S, defeatedTs: null, hp: 100, dealt: 30 }).mult,
    autoMultOf({ auto: 1, start: S, defeatedTs: null, hp: 100, dealt: 0 }).mult, autoMultOf({ auto: 4, start: S, defeatedTs: S, hp: 100, dealt: 100 }).mult, autoMultOf({ auto: 0.35, start: S, defeatedTs: null, hp: 100, dealt: 1 }).mult],
    [1, 1.5, 2.5, 1, 0.7, 1, 5, 0.3], "自動倍率：很快打倒變多、剛好不動、逃走變少、沒人打不動、上下限");
}



/* ---------- 大家正在打什麼（server/together.js，用假的時間） ---------- */
{
  const tdir = mkdtempSync(path.join(tmpdir(), "meow-together-unit-"));
  const st = await import("../server/stats.js");
  st.initStats(path.join(tdir, "t.db"));
  const qs = await import("../server/quest.js");
  qs.initAdventure(); (await import("../server/custom.js")).initCustom();
  const T = await import("../server/together.js");
  T.resetTogether(); T.setQuestWhere(qs.questWhere);
  const t0 = 1_800_000_000_000, A = "aaaaaaaaaaa1", B = "bbbbbbbbbbb2", C = "ccccccccccc3", D = "ddddddddddd4", E = "eeeeeeeeeee5";
  const sp = randomSpec("en", "sent", null, rnd(4), "", "easy");
  const prac = (o = {}) => ({ kind: "practice", c: "en", l: "sent", m: "full", d: "easy", i: "kb", spec: sp, run: "run0000001", n: 50, ms: 20000, nick: "小橘", name: "小橘", ...o });
  eq(T.report(A, prac(), t0), 1, "正在打什麼：回報一次就算線上");
  T.report(B, { kind: "quest", level: "cpp-4-2" }, t0 + 1000);
  T.report(C, null, t0 + 1000);
  T.report(D, { kind: "daily" }, t0 + 1000); T.report(E, { kind: "boss" }, t0 + 1000);
  T.report("fffffffffff6", { kind: "keys" }, t0 + 1000);
  T.report("ggggggggggg7", { kind: "hack", level: "x" }, t0 + 1000);
  const g1 = T.doingGroups(C, t0 + 2000), pg = g1.groups.find((g) => g.key === "p:en:sent:easy");
  ok(g1.n === 7 && g1.playing === 5, "正在打什麼：線上 7 人、正在打 5 人（閒置、不認得的不算） " + JSON.stringify({ n: g1.n, p: g1.playing }));
  ok(pg && pg.label === "英文・句子・簡單" && pg.count === 1 && pg.m === "full" && pg.go === "/?join=p%3Aen%3Asent%3Aeasy", "正在打什麼：英文・句子・簡單：1 人 " + JSON.stringify(pg));
  ok(pg.same && JSON.stringify(pg.same.spec) === JSON.stringify(sp) && pg.same.speed === 30 && pg.same.m === "full" && /^[A-Za-z0-9_-]{12}$/.test(pg.same.token), "打同一題：拿得到題目與即時速度（50 字／20 秒＝30 WPM）");
  const qg = g1.groups.find((g) => g.kind === "quest");
  eq([qg?.label, qg?.go, qg?.count], ["冒險 C++ 島 第 4 章", "/quest?map=cpp-4", 1], "正在打什麼：冒險依章分組");
  eq(["daily", "boss", "keys"].map((k) => g1.groups.find((g) => g.key === k)?.count), [1, 1, 1], "正在打什麼：今日挑戰、世界 Boss、指法入門");
  eq([g1.groups.find((g) => g.key === "boss").go, g1.groups.find((g) => g.key === "keys").go, g1.groups.find((g) => g.key === "daily").go], ["/quest?boss", "/keys", "/?daily=1"], "正在打什麼：各組的網址");
  const js = JSON.stringify(g1);
  ok(![A, B, C, "小橘", "nick", "run0000001"].some((x) => js.includes(x)), "正在打什麼：不含名字、瀏覽器代號、前端的局代號");
  ok(!T.doingGroups(A, t0 + 2000).groups.find((g) => g.key === "p:en:sent:easy").same, "打同一題：不會挑到自己");
  eq(T.doingGroups(C, t0 + 2000).groups[0].count >= T.doingGroups(C, t0 + 2000).groups.at(-1).count, true, "正在打什麼：人多的組排前面");
  // 題目不對（類別不同、難度不同）：照樣算人數，但沒有「打同一題」
  T.report(C, prac({ spec: { c: "py", l: "sent", i: [0] }, run: "run0000003" }), t0 + 3000);
  eq(T.doingGroups(D, t0 + 3000).groups.find((g) => g.key === "p:en:sent:easy").count, 2, "題目格式不對：照樣算人數");
  eq(T.cleanDoing(prac({ spec: { c: "py", l: "sent", i: [0] } })).spec, null, "題目格式不對：不記題目");
  eq(T.cleanDoing(prac({ d: "nope" })), null, "難度不對：當作閒置");
  eq(T.cleanDoing({ kind: "quest", level: "zzz-9" }), null, "不存在的關卡：當作閒置");
  ok(T.cleanDoing({ kind: "quest", level: "news-1999-01-01" }) === null && T.cleanDoing({ kind: "quest", level: "set-ZZZZZZ" }) === null, "不存在的新聞、題組：當作閒置");
  // 即時進度、打完
  const tok = pg.same.token;
  T.report(A, prac({ n: 100, ms: 30000 }), t0 + 15000);
  eq(T.runLive(tok, t0 + 15000).speed, 40, "即時速度：跟著回報更新");
  T.report(A, prac({ n: 120, ms: 32000, done: true }), t0 + 17000);
  const lv1 = T.runLive(tok, t0 + 17000);
  ok(lv1.done && lv1.speed === 45 && !T.doingGroups(C, t0 + 17000).groups.find((g) => g.key === "p:en:sent:easy" && g.same?.token === tok), "打完：記下最後的速度、之後算閒置");
  T.report(A, prac({ n: 1, ms: 1000, run: "run0000001" }), t0 + 18000);
  eq(T.runLive(tok, t0 + 18000).speed, 45, "打完以後同一局的回報不會改掉成績");
  // 沒打完就換別的事：那一局標成離開
  T.report(C, prac({ run: "run0000004", spec: sp, n: 10, ms: 10000 }), t0 + 20000);
  const tokC = T.doingGroups(A, t0 + 20000).groups.find((g) => g.key === "p:en:sent:easy").same.token;
  T.report(C, { kind: "keys" }, t0 + 25000);
  ok(T.runLive(tokC, t0 + 25000).gone && !T.runLive(tokC, t0 + 25000).done, "沒打完就離開：標成離開（用離開前的速度比）");
  // 過期：90 秒沒回報就不算，打完的一局 5 分鐘後丟掉
  const g9 = T.doingGroups("", t0 + 25000 + T.ONLINE_MS + 1);
  eq([g9.n, g9.groups.length], [0, 0], "正在打什麼：90 秒沒回報就消失");
  eq(T.runLive(tok, t0 + 17000 + T.RUN_KEEP_MS + 1), null, "打完的一局 5 分鐘後丟掉");
  eq(T.report("<bad>", prac(), t0), 0, "亂寫的瀏覽器代號不算");
  T.resetTogether();
  rmSync(tdir, { recursive: true, force: true });
}

/* ---------- 冒險模式：地圖上的人數、進度榜、成績榜（server/questboard.js，用假的時間） ---------- */
{
  const qdir = mkdtempSync(path.join(tmpdir(), "meow-qboard-unit-"));
  const st = await import("../server/stats.js");
  st.initStats(path.join(qdir, "q.db"));
  const db = st.dbh();
  // 舊資料：adv 還沒有 star_ts（升級時用 adv_runs 補上）
  db.exec(`CREATE TABLE adv (user_id INTEGER NOT NULL, level TEXT NOT NULL, stars INTEGER NOT NULL, speed REAL, acc REAL, clears INTEGER NOT NULL DEFAULT 0, first_ts INTEGER NOT NULL, last_ts INTEGER NOT NULL, PRIMARY KEY (user_id, level));
    CREATE TABLE adv_runs (id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, user_id INTEGER, level TEXT, stars INTEGER, speed REAL, acc REAL, ms INTEGER, fish INTEGER, flag TEXT NOT NULL DEFAULT '');`);
  db.prepare("INSERT INTO users (id, sub, nick, created, last_login) VALUES (99, 'old', '舊玩家', 0, 0)").run();
  db.prepare("INSERT INTO adv VALUES (99, 'cpp-1-1', 3, 20, 0.97, 2, 1000, 9000)").run();
  db.prepare("INSERT INTO adv_runs (ts, user_id, level, stars, speed, acc, ms, fish) VALUES (1000, 99, 'cpp-1-1', 1, 10, 0.9, 1, 0), (5000, 99, 'cpp-1-1', 3, 20, 0.97, 1, 0), (9000, 99, 'cpp-1-1', 3, 18, 0.96, 1, 0)").run();
  const qs = await import("../server/quest.js");
  qs.initAdventure();
  eq(db.prepare("SELECT star_ts FROM adv WHERE user_id=99").get().star_ts, 5000, "升級：star_ts 補成拿到目前星數的那一次");
  db.exec("DELETE FROM adv; DELETE FROM adv_runs; DELETE FROM users");
  const QB = await import("../server/questboard.js");
  QB.resetQuestBoards();
  const W = weekOf(Date.parse("2026-12-16T12:00:00+08:00")), before = W.start - 86400000, NOW = W.start + 2 * 86400000;
  // 1 小明、2 小華、3 新同學（這週才開始）、4 停權、5 暱稱不雅
  db.prepare(`INSERT INTO users (id, sub, nick, created, last_login, banned) VALUES (1,'s1','小明',0,0,0),(2,'s2','小華',0,0,0),(3,'s3','新同學',0,0,0),(4,'s4','停權貓',0,0,1),(5,'s5','壞名字',0,0,0)`).run();
  db.prepare("INSERT INTO scores (ts, cid, name, cat, len, mode, rule, speed, acc, correct, ms, user_id, name_hidden) VALUES (1, 'x', '壞名字', 'en', 'sent', 'full', 'back', 10, 1, 30, 1000, 5, 1)").run();
  const run = (uid, level, stars, speed, acc, ts, flag = "") => {
    db.prepare("INSERT INTO adv_runs (ts, user_id, level, stars, speed, acc, ms, fish, flag) VALUES (?,?,?,?,?,?,1000,0,?)").run(ts, uid, level, stars, speed, acc, flag);
    if (flag || !stars) return;
    db.prepare(`INSERT INTO adv (user_id, level, stars, speed, acc, clears, first_ts, last_ts, star_ts) VALUES (?,?,?,?,?,1,?,?,?)
      ON CONFLICT(user_id, level) DO UPDATE SET stars=MAX(stars, excluded.stars), speed=MAX(speed, excluded.speed), acc=MAX(acc, excluded.acc), last_ts=excluded.last_ts,
      star_ts=CASE WHEN excluded.stars>stars THEN excluded.star_ts ELSE star_ts END`).run(uid, level, stars, speed, acc, ts, ts, ts);
  };
  // 小明：上週 cpp 第 1 章全部三星（15 顆），這週沒新星星；cpp-1-1 速度 30
  ["cpp-1-1", "cpp-1-2", "cpp-1-3", "cpp-1-4", "cpp-1-5"].forEach((id, k) => run(1, id, 3, id === "cpp-1-1" ? 30 : 20, 0.97, before - 50000 + k));
  // 小華：上週 cpp-1-1 一星，這週 cpp-1-1 變三星（+2）、cpp-1-2 兩星（+2）＝本週 4 顆；總共 5 顆；cpp-1-1 速度 35 但正確率 89%（不算）、另一次 25
  run(2, "cpp-1-1", 1, 15, 0.86, before);
  run(2, "cpp-1-1", 3, 35, 0.89, W.start + 1000);
  run(2, "cpp-1-1", 3, 25, 0.96, W.start + 2000);
  run(2, "cpp-1-2", 2, 18, 0.96, W.start + 3000);
  // 新同學：這週 cpp-1-1 三星＋cpp-1-2 一星＝4 顆，比小華晚達到 → 同分排在小華後面；cpp-1-1 有一次可疑的 99（不算）
  run(3, "cpp-1-1", 3, 28, 0.95, W.start + 5000);
  run(3, "cpp-1-1", 0, 99, 0.99, W.start + 5500, "bot");
  run(3, "cpp-1-2", 1, 12, 0.88, W.start + 6000);
  // 停權貓：很多星星，但不能上榜；壞名字：顯示隱藏的名字
  ["cpp-1-1", "cpp-1-2", "cpp-1-3"].forEach((id, k) => run(4, id, 3, 60, 1, W.start + 7000 + k));
  run(5, "cpp-1-1", 2, 22, 0.93, W.start + 8000);
  // 英文島單字關卡：先比正確率
  run(1, "en-1-1", 3, 40, 0.97, W.start + 9000);
  run(2, "en-1-1", 3, 20, 0.99, W.start + 9100);
  run(3, "en-1-1", 3, 50, 0.99, W.start + 9200);
  // 冒險之外的關卡（新聞、自訂題組）不算
  run(3, "news-2026-12-15-1", 3, 80, 1, W.start + 9300);

  const U1 = { id: 1 }, U2 = { id: 2 }, U3 = { id: 3 }, U4 = { id: 4, banned: 1 };
  const cr = QB.questCrowd(U2, NOW);
  eq([cr.levels["cpp-1-1"], cr.levels["cpp-1-2"], cr.levels["cpp-1-5"]], [4, 3, 1], "每關過關人數：有星星的登入玩家（停權不算）");
  eq([cr.chapters["cpp-1"], cr.chapters["en-1"]], [4, 3], "每章人數：最遠進度停在這一章（各島分開）");
  ok(!("cpp-2" in cr.chapters) && !Object.keys(cr.levels).some((k) => k.startsWith("news-")), "人數：不算新聞、沒人的章不列");
  eq(cr.mine["cpp-1-1"], 3, "關卡卡片：我的名次（小華 cpp-1-1：第 3 名）");
  const nums = (b) => b.rows.map((r) => [r.name, r.stars ?? Math.round(r.speed)]);
  const pa = QB.progressBoard("all", "all", U3, NOW);
  eq(nums(pa), [["小明", 18], ["小華", 8], ["新同學", 7], ["（暱稱不雅，已隱藏）", 2]], "進度榜（全部）：比總星星數，停權的不上榜、不雅暱稱隱藏");
  ok(pa.me.rank === 3 && pa.me.stars === 7 && pa.rows.find((r) => r.me).name === "新同學" && !JSON.stringify(pa).includes('"uid"'), "進度榜：我的名次，不外流使用者編號");
  const pw = QB.progressBoard("cpp", "week", U3, NOW);
  eq(nums(pw), [["小華", 4], ["新同學", 4], ["（暱稱不雅，已隱藏）", 2]], "本週進度榜＝本週新拿到的星星；同分先達到的排前面；上週拿的不算");
  const pz = QB.progressBoard("zh", "all", U1, NOW);
  ok(pz.rows.length === 0 && pz.me === null, "進度榜：每座島分開");
  eq(QB.progressBoard("cpp", "week", U4, NOW).me, null, "停權的人沒有名次");
  eq(QB.progressBoard("mars", "all", U1, NOW), null, "沒有這座島");
  // 同分先達到：小明這週在 py 拿 3 顆、新同學更早拿 3 顆
  run(1, "py-1-1", 3, 20, 0.97, W.start + 20000); run(3, "py-1-1", 3, 20, 0.97, W.start + 10000);
  QB.questBoardsChanged();
  eq(nums(QB.progressBoard("py", "week", U1, NOW)), [["新同學", 3], ["小明", 3]], "進度榜同分：先達到的排前面");
  const lb = QB.levelBoard("cpp-1-1", "all", U2, NOW);
  eq(nums(lb), [["小明", 30], ["新同學", 28], ["小華", 25], ["（暱稱不雅，已隱藏）", 22]], "成績榜：每人最好的一次，正確率 90% 以上、可疑的不算、停權不上榜");
  ok(lb.by === "speed" && lb.me.rank === 3 && Math.round(lb.me.speed) === 25, "成績榜：我的名次（結算畫面用）");
  eq(nums(QB.levelBoard("cpp-1-1", "week", U2, NOW)), [["新同學", 28], ["小華", 25], ["（暱稱不雅，已隱藏）", 22]], "成績榜本週：只算週一 00:00 以後");
  const ev = QB.levelBoard("en-1-1", "all", null, NOW);
  ok(ev.by === "acc" && ev.rows.map((r) => r.name).join() === "新同學,小華,小明" && ev.me === null, "單字關卡：先比正確率再比速度；沒登入沒有名次");
  eq(QB.levelBoard("news-2026-12-15-1", "all", U1, NOW), null, "每日新聞不在冒險成績榜（有自己的排行榜）");
  rmSync(qdir, { recursive: true, force: true });
}

/* ---------- 3、5 分鐘模式、打字段位、每日挑戰（v0.34） ---------- */
/** 計時模式的一局：題目照順序一直接下去，回傳實際用到的題目規格和按鍵紀錄 */
function timedRun(c, l, m, { seed = 3, gap = [60, 200], errRate = 0.03 } = {}) {
  const keys = l === "word" ? null : poolOf(c, l, "easy").filter(Number.isInteger), r = rnd(seed + 100);
  const specs = Array.from({ length: MAX_SPECS }, (_, k) => (l === "word" ? randomSpec(c, l, null, r) : { c, l, i: [keys[k % keys.length]] }));
  const texts = specs.map(textOf);
  const { evs } = human(texts, { seed, gap, errRate, limitMs: limitOf(m) });
  let n = 0; const ty = new Typist("back", (t) => { n++; t.setText(texts[n]); }); ty.setText(texts[0]);
  for (const e of evs) ty.apply(e);
  return { specs: specs.slice(0, n + 1), texts: texts.slice(0, n + 1), evs, correct: ty.totalCorrect() };
}
{
  eq(MODES, ["full", "t60", "t180", "t300"], "模式：打完一題、1、3、5 分鐘");
  eq([limitOf("full"), limitOf("t60"), limitOf("t180"), limitOf("t300"), limitOf("x")], [null, 60000, 180000, 300000, null], "模式：時間上限");
  eq([minCorrectOf("full", 20), minCorrectOf("t60", 20), minCorrectOf("t180", 20), minCorrectOf("t300", 20), minCorrectOf("t300", 10)], [20, 20, 60, 100, 50], "模式：上榜最少打對字數依時間放大");
  ok(MODES.every((m) => MODE_NAME[m]), "模式：每個模式都有名稱");
  for (const [m, lim] of [["t180", 180000], ["t300", 300000]]) {
    const R3 = timedRun("en", "sent", m, { seed: 7 });
    const r = replay({ texts: R3.texts, rule: "back", cat: "en", events: R3.evs, limitMs: lim });
    ok(r.ok && r.flags.length === 0 && r.sum.ms === lim && r.sum.correct === R3.correct, `${MODE_NAME[m]}多段：驗算通過、時間算滿、字數和前端一樣（${r.reason || r.flags}）`);
    ok(R3.specs.length > 5 && R3.specs.length < MAX_SPECS, `${MODE_NAME[m]}：接了 ${R3.specs.length} 段`);
    const late = R3.evs.concat([[lim + 5000, "i", "x", 0]]);
    eq(replay({ texts: R3.texts, rule: "back", cat: "en", events: late, limitMs: lim }).sum.correct, r.sum.correct, `${MODE_NAME[m]}：時間到之後的按鍵不算`);
    ok(!replay({ texts: R3.texts.concat(["extra text"]), rule: "back", cat: "en", events: R3.evs, limitMs: lim }).ok, `${MODE_NAME[m]}：題目段數比紀錄多不收`);
    const bot = timedRun("en", "sent", m, { seed: 8, gap: [3, 6], errRate: 0 });
    ok(replay({ texts: bot.texts, rule: "back", cat: "en", events: bot.evs, limitMs: lim }).flags.length > 0, `${MODE_NAME[m]}：機器人節奏一樣標成可疑`);
  }
  // 段位：門檻邊界
  eq(TIERS.length, TIER_MIN.wpm.length, "段位：名稱和門檻數量一樣");
  eq(TIERS.map((t) => t.name), ["小貓", "銅貓", "銀貓", "金貓", "白金貓", "鑽石貓"], "段位名稱");
  eq([0, 14.99, 15, 24.9, 25, 35, 49.9, 50, 69.99, 70, 300].map((v) => tierOf("en", v)), [-1, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5], "段位：英文 WPM 邊界");
  eq([10, 15, 70].map((v) => [tierOf("cpp", v), tierOf("py", v)]), [[0, 0], [1, 1], [5, 5]], "段位：程式跟英文同一套 WPM 門檻");
  eq([19.9, 20, 34.9, 35, 50, 70, 89.9, 90].map((v) => tierOf("zh", v)), [0, 1, 1, 2, 3, 4, 4, 5], "段位：中文字/分邊界");
  eq([tierOf("en", null), tierOf("en", NaN), tierOf("zh", undefined)], [-1, -1, -1], "段位：沒有成績＝未定段");
  eq([tierInfo("en", 20).next.need, tierInfo("en", 24.2).next.need, tierInfo("en", 80).next, tierInfo("zh", 36).next.name], [5, 1, null, "金貓"], "段位：還差多少升下一段");
  const base = { mode: "full", drill: false, acc: 0.95, correct: 50, flags: [] };
  eq([rankEligible(base), rankEligible({ ...base, mode: "t300" }), rankEligible({ ...base, mode: "t180" }), rankEligible({ ...base, acc: 0.9 }), rankEligible({ ...base, acc: 0.899 }),
    rankEligible({ ...base, correct: 19 }), rankEligible({ ...base, drill: true }), rankEligible({ ...base, flags: ["too-regular"] }), rankEligible({ ...base, mode: "drill" })],
    [true, true, true, true, false, false, false, false, false], "段位：哪些成績能算（可疑、弱點練習、正確率不到 90% 不算）");
  // 每日挑戰：題目由日期決定
  const days = Array.from({ length: 70 }, (_, k) => addDays("2026-12-01", k));
  const A = days.map(dailyOf), B = days.map(dailyOf);
  ok(A.every((x, k) => sameSpec(x.spec, B[k].spec)), "每日挑戰：同一天一定算出同一題");
  ok(A.every((x) => typeof textOf(x.spec) === "string" && textOf(x.spec).length >= 30), "每日挑戰：每天都出得了題，而且不會太短");
  ok(A.every((x) => x.spec.c === x.c && x.spec.l === x.l && (x.l === "word" || x.spec.i.length === 1)), "每日挑戰：題目規格對得上題庫和長度");
  eq(days.slice(6, 13).map((d) => { const k = dailyKind(d); return k.c + "/" + k.l; }), ["cpp/para", "py/para", "en/sent", "zh/sent", "py/sent", "en/word", "zh/para"], "每日挑戰：12/7（一）～12/13（日）輪替題庫");
  eq([dailyKind("2026-12-11").c, dailyKind("2026-12-18").c, dailyKind("2026-12-25").c], ["py", "cpp", "py"], "每日挑戰：週五程式句子單雙週輪流");
  // 分難度後週二的 Python 整段只出簡單（3 題），每 3 週會重複，所以 70 天裡大約 60 天不同題
  ok(new Set(A.map((x) => JSON.stringify(x.spec))).size >= 58, "每日挑戰：不同天大多是不同題 " + new Set(A.map((x) => JSON.stringify(x.spec))).size);
  const mons = Array.from({ length: poolOf("cpp", "para", dailyKind("2026-12-07").d).length }, (_, k) => dailyOf(addDays("2026-12-07", 7 * k)).spec.i[0]);
  eq(new Set(mons).size, mons.length, "每日挑戰：題目少的（週一 C++ 整段）每週輪流，全部出過才重複");
  eq([dailyOf("2026-13-01"), dailyOf("abc")], [null, null], "每日挑戰：日期格式不對回 null");
  ok(DAILY_PLAN.length === 7, "每日挑戰：一週七天都有安排");
  // 難度：每天都有難度，題目真的是那個難度；一週內進階、簡單交錯
  ok(A.every((x) => DIFFS.includes(x.d) && x.d === dailyKind(x.day).d && levelOf(x.spec) === x.d), "每日挑戰：每天的題目都是當天的難度");
  eq(days.slice(6, 13).map((d) => dailyKind(d).d), ["hard", "easy", "easy", "hard", "easy", "easy", "hard"], "每日挑戰：12/7（一）～12/13（日）進階、簡單交錯（一、四、日進階）");
  eq(DAILY_FRI_DIFF, "easy", "每日挑戰：週五程式句子是簡單");
  for (const [dow, x] of DAILY_PLAN.entries()) if (x) ok(diffsOf(x[0], x[1]).includes(x[2]) && poolOf(x[0], x[1], x[2]).length >= 3, `每日挑戰：週${"日一二三四五六"[dow]}的題庫有這個難度的題目`);
}

/* ---------- 難度（v0.35）：判定、抽題 ---------- */
{
  // 程式：依單元
  eq(CODE_EASY_UNITS, ["Basic Input and Output", "Operators", "Selection Structure", "Conditional Loop"], "程式題簡單的單元（12-08 條件迴圈改成簡單）");
  eq([unitDiff("Operators"), unitDiff("Conditional Loop"), unitDiff("Sort"), unitDiff("List and Iteration")], ["easy", "easy", "hard", "hard"], "程式題：計數迴圈、陣列、排序、串列是進階");
  for (const c of ["cpp", "py"]) for (const l of LENS) BANK[c][l].forEach((x, k) => eq(levelOfItem(c, l, k), CODE_EASY_UNITS.includes(x.unit) ? "easy" : "hard", `${c}/${l}/${k} 的難度看單元`));
  // 英文、中文
  eq([levelOfItem("en", "word", 0), levelOfItem("en", "sent", 3), levelOfItem("zh", "word", 0), levelOfItem("zh", "sent", 0), levelOfItem("zh", "para", 0)], ["easy", "easy", "easy", "easy", "easy"], "原本的英文、中文題目都是簡單");
  const vEasy = VOCAB.find((v) => !v.retired && (v.lv ?? 0) === 2 && v.ex), vHard = VOCAB.find((v) => !v.retired && v.lv === 3 && v.ex), v0 = VOCAB.find((v) => v.lv == null);
  eq([levelOfItem("en", "word", "v:" + vEasy.id), levelOfItem("en", "word", "v:" + vHard.id), levelOfItem("en", "sent", "vx:" + vEasy.id), levelOfItem("en", "sent", "vx:" + vHard.id), levelOfItem("en", "word", "v:" + v0.id)],
    ["easy", "hard", "easy", "hard", "easy"], "字表：第 1～2 級和國中附錄是簡單、第 3 級以上是進階（例句看那個字）");
  eq([levelOfItem("zh", "para", "p:zh-1-1:0"), levelOfItem("zh", "sent", poolOf("zh", "sent", "hard")[0]), levelOfItem("en", "word", "v:999999"), levelOfItem("cpp", "para", 999)], ["hard", "hard", null, null], "人物誌是進階；找不到的題目回 null");
  // 抽題只抽那個難度（每個題庫、長度、能選的難度）；新聞用假的來源（一篇簡單、一篇進階）
  const FN3 = { "2026-12-01-1": { key: "2026-12-01-1", paras: ["Easy news one.", "Easy news two."], vocab: [{ w: "a", lv: 1 }] }, "2026-12-02-1": { key: "2026-12-02-1", paras: ["Hard news one."], vocab: [{ w: "b", lv: 3 }] } };
  setNewsSource({ get: (k) => FN3[k] || null, keys: () => Object.keys(FN3) });
  for (const c of CATS) for (const l of LENS) for (const d of diffsOf(c, l)) for (let n = 0; n < 25; n++) {
    const sp = randomSpec(c, l, null, Math.random, "", d);
    ok(sp && typeof textOf(sp) === "string" && levelOf(sp) === d, `${c}/${l} 選${DIFF_NAME[d]}：只抽${DIFF_NAME[d]}的題目 ${JSON.stringify(sp?.i).slice(0, 60)}`);
  }
  eq(randomSpec("zh", "word", null, Math.random, "", "hard"), null, "中文單詞沒有進階：抽不到就回 null（前端會先換成簡單）");
  for (const c of ["cpp", "py"]) for (const u of CODE_UNITS[c]) for (const l of LENS) {
    const sp = randomSpec(c, l, null, Math.random, u, unitDiff(u));
    ok(levelOf(sp) === unitDiff(u), `${c}/${l} 選單元 ${u}：難度跟著單元`);
  }
  // 混在一起：一個規格裡、一局的好幾段裡
  const e1 = { c: "en", l: "sent", i: [0] }, h1 = { c: "en", l: "sent", i: ["vx:" + vHard.id] }, mixW = { c: "en", l: "word", i: [0, 1, 2, 3, 4, 5, 6, 7, "v:" + vHard.id, 9, 10, 11, 12, 13, 14] };
  eq([levelOf(mixW), levelOfSpecs([e1, e1]), levelOfSpecs([h1, h1]), levelOfSpecs([e1, h1]), levelOfSpecs([]), levelOfSpecs(null), levelOfSpecs([{ c: "en", l: "sent", i: [999] }])], [null, "easy", "hard", null, null, null, null], "難度混在一起、找不到題目：判定不出來（伺服器拒收）");
  // 舊資料：取多數，平手算簡單
  eq([majorityLevel([mixW]), majorityLevel([e1, h1]), majorityLevel([h1, h1, e1]), majorityLevel(null), majorityLevel([]), majorityLevel([{ c: "en", l: "sent", i: [999] }]), majorityLevel([{ c: "cpp", l: "para", i: [CPP_HARD] }])],
    ["easy", "easy", "hard", "easy", "easy", "easy", "hard"], "舊資料的難度：每題一票取多數、平手算簡單、沒有題目算簡單");
}

/* ---------- 每日挑戰、段位：伺服器函式（用假的時間） ---------- */
{
  const ddir = mkdtempSync(path.join(tmpdir(), "meow-daily-unit-"));
  const st = await import("../server/stats.js");
  st.initStats(path.join(ddir, "d.db"));
  const dy = await import("../server/daily.js");
  const db = st.dbh();
  db.prepare("INSERT INTO users (id, sub, created, last_login, nick) VALUES (1, 'd1', 0, 0, '每日貓'), (2, 'd2', 0, 0, '對手貓')").run();
  const T0 = Date.parse("2026-12-08T10:00:00+08:00"), H = 3600000, D = 24 * H, day0 = "2026-12-08";
  const p0 = dy.dailyPick(day0, T0);
  ok(sameSpec(p0.spec, dailyOf(day0).spec) && db.prepare("SELECT COUNT(*) n FROM daily_picks").get().n === 1, "每日挑戰：第一次用到就把題目存起來");
  db.prepare("UPDATE daily_picks SET spec=? WHERE day=?").run(JSON.stringify({ c: "cpp", l: "para", i: [0] }), day0);
  ok(sameSpec(dy.dailyPick(day0, T0).spec, { c: "cpp", l: "para", i: [0] }), "每日挑戰：存起來之後以資料庫為準（題庫改版當天也不換題）");
  db.prepare("DELETE FROM daily_picks").run();
  const pk = dy.dailyPick(day0, T0).spec;
  ok(!dy.dailyCheck(day0, [pk], T0).error, "每日挑戰：今天的題目收");
  eq(dy.dailyCheck(day0, [{ ...pk, i: pk.l === "word" ? pk.i.slice().reverse() : [pk.i[0] === 0 ? 1 : 0] }], T0).error, "這不是今天的挑戰題", "每日挑戰：不是今天的題目不收");
  eq(dy.dailyCheck(day0, [pk, pk], T0).error, "這不是今天的挑戰題", "每日挑戰：只能有一題");
  const tomorrow = addDays(day0, 1), pT = dailyOf(tomorrow).spec;
  ok(dy.dailyCheck(tomorrow, [pT], T0).error && dy.dailyCheck("2026-12-05", [dailyOf("2026-12-05").spec], T0).error, "每日挑戰：明天和前幾天的題目不收");
  const midnight = Date.parse("2026-12-09T00:00:00+08:00");
  ok(!dy.dailyCheck(day0, [pk], midnight + 10 * 60000).error, "每日挑戰：剛過午夜 10 分鐘，昨天的挑戰還收");
  ok(dy.dailyCheck(day0, [pk], midnight + DAILY_GRACE + 60000).error, "每日挑戰：午夜 15 分鐘後昨天的挑戰不收");
  ok(sameSpec(dy.dailyState(null, null, midnight + 60000).spec, dailyOf(tomorrow).spec), "每日挑戰：過了午夜就換題");
  // 連續天數：12/5、12/6、12/7、12/8 連續，12/3 中斷
  const U = { id: 1 }, sum = { speed: 30, acc: 0.95 };
  for (const d of ["2026-12-03", "2026-12-05", "2026-12-06", "2026-12-07"]) dy.recordDailyPlay({ day: d, userId: 1, c: "py", sum }, Date.parse(d + "T12:00:00+08:00"));
  eq(dy.userStreak(1, T0), 3, "連續天數：今天還沒打，從昨天往回數");
  eq(dy.recordDailyPlay({ day: day0, userId: 1, c: "py", sum }, T0).streak, 4, "連續天數：今天打完接上");
  eq(dy.recordDailyPlay({ day: day0, userId: 1, c: "py", sum }, T0 + H).streak, 4, "連續天數：同一天打兩次還是算一天");
  eq(dy.userStreak(1, T0 + 2 * D), 0, "連續天數：中斷一天就歸零");
  dy.recordDailyPlay({ day: day0, cid: "e".repeat(24), c: "py", sum }, T0);
  // 當天排行與名次
  const sc = (o) => st.recordScore({ cid: "f".repeat(24), name: "x", c: pk.c, l: pk.l, m: "full", rule: "back", speed: 30, acc: 0.95, correct: 100, ms: 60000, specs: [pk], daily: day0, ts: T0, ...o });
  const a1 = sc({ userId: 1, speed: 40 }), a2 = sc({ userId: 2, cid: "g".repeat(24), speed: 50 }), a3 = sc({ userId: 1, speed: 35 }), a4 = sc({ userId: null, cid: "h".repeat(24), name: "路人", speed: 99, flag: "too-regular" });
  eq([a1.dailyRank, a2.dailyRank, a3.dailyRank, a4.dailyRank], [1, 1, null, null], "當天排行：比較快的排前面、比較慢的不更新名次、可疑的不上榜");
  const sU = dy.dailyState(U, null, T0 + H);
  eq([sU.me.rank, sU.me.best, sU.me.played, sU.me.streak, sU.ranked, sU.people, sU.rows.map((r) => r.name)], [2, 40, true, 4, 2, 2, 2, ["對手貓", "每日貓"]].filter((_, k) => k !== 6), "當天排行：我的名次、最好成績、連續天數、參加人數");
  const sA = dy.dailyState(null, "e".repeat(24), T0 + H);
  eq([sA.me.rank, sA.me.played, sA.me.streak], [null, true, null], "沒登入：伺服器只回答有沒有參加，連續天數存在瀏覽器");
  ok(sU.rows.every((r) => !("specs" in r) && !("id" in r) && !("cid" in r)), "當天排行不外流編號");
  eq(dy.dailyState(U, null, T0 + D).rows.length, 0, "當天排行：隔天是新的排行");
  const old = st.board(pk.c, pk.l, "full", majorityLevel([pk]), "all", null, 20, null);
  ok(old.some((r) => r.name === "對手貓"), "每日挑戰的成績也列入一般排行榜");
  // 段位：伺服器以排行榜成績算，可疑的不算（管理員放行的算）
  st.recordScore({ cid: "f".repeat(24), name: "x", c: "en", l: "sent", m: "t300", rule: "back", speed: 36, acc: 0.93, correct: 900, ms: 300000, userId: 1 });
  st.recordScore({ cid: "f".repeat(24), name: "x", c: "zh", l: "para", m: "full", rule: "back", speed: 95, acc: 0.99, correct: 60, ms: 30000, userId: 1, flag: "too-fast-keys" });
  const t1 = st.userTiers(1);
  eq([t1.py.tier, t1.en.tier, t1.en.best, t1.zh.tier, t1.cpp.tier], [3, 3, 36, -1, -1], "段位：每個題庫各自算，可疑成績不算");
  db.prepare("UPDATE scores SET approved=1 WHERE cat='zh' AND user_id=1").run();
  eq(st.userTiers(1).zh.tier, 5, "段位：管理員放行的成績算");
  eq(st.bestOf("py", null, "h".repeat(24)), null, "段位：沒登入的人可疑成績不算");
  eq(st.dailyBoard(day0, pk.c, null, 20, 1).find((r) => r.name === "每日貓").tier, tierOf(pk.c, 40), "排行榜每一列帶段位徽章");
  ok(st.renderStatsBody().includes("每日挑戰（最近 14 天）") && st.renderStatsBody().includes(day0), "管理頁統計有每日挑戰的參加人數");
  // 難度（v0.35）：排行榜依難度分開
  const cE = { c: "cpp", l: "para", i: [0] }, cH = { c: "cpp", l: "para", i: [CPP_HARD] };
  const rs = (o) => st.recordScore({ cid: "9".repeat(24), name: "難度貓", c: "cpp", l: "para", m: "t60", rule: "back", speed: 30, acc: 0.95, correct: 100, ms: 60000, ts: T0, ...o });
  rs({ specs: [cE], speed: 20 }); rs({ specs: [cH], speed: 40, cid: "a".repeat(24), name: "進階貓" }); rs({ specs: [cH], d: "hard", speed: 45, cid: "b".repeat(24), name: "進階貓2" });
  eq([st.board("cpp", "para", "t60", "easy", "all", null).map((r) => r.name), st.board("cpp", "para", "t60", "hard", "all", null).map((r) => r.name)], [["難度貓"], ["進階貓2", "進階貓"]], "排行榜依難度分開（沒給難度就用題目推算）");
  const bsAll = st.boards("all", null).filter((g) => g.c === "cpp" && g.l === "para" && g.m === "t60");
  eq(bsAll.map((g) => g.d), ["easy", "hard"], "所有排行：同一個題庫長度模式，簡單、進階各一組");
  // 舊成績遷移：diff 是 NULL 的依題目補上（不刪資料）
  const ins = db.prepare("INSERT INTO scores (ts,cid,name,cat,len,mode,rule,speed,acc,correct,ms,flag,specs) VALUES (?,?,?,?,?,?,?,?,?,?,?,'',?)");
  const oldRow = (name, c, l, specs) => Number(ins.run(T0, "c".repeat(24), name, c, l, "full", "back", 25, 0.95, 50, 30000, specs === undefined ? null : JSON.stringify(specs)).lastInsertRowid);
  const vH = VOCAB.find((v) => !v.retired && v.lv === 4);
  const ids = {
    easy: oldRow("舊簡單", "cpp", "para", [cE]), hard: oldRow("舊進階", "cpp", "para", [cH]),
    tie: oldRow("舊平手", "en", "sent", [{ c: "en", l: "sent", i: [0] }, { c: "en", l: "sent", i: ["vx:" + vH.id] }]),
    most: oldRow("舊多數", "en", "word", [{ c: "en", l: "word", i: [0, 1, 2, ...Array.from({ length: 12 }, (_, k) => "v:" + VOCAB.filter((v) => !v.retired && v.lv === 5)[k].id)] }]),
    none: oldRow("沒存題目", "zh", "para"), gone: oldRow("題目找不到", "en", "para", [{ c: "en", l: "para", i: ["n:2001-01-01-1:0"] }]), people: oldRow("人物誌", "zh", "sent", [{ c: "zh", l: "sent", i: [poolOf("zh", "sent", "hard")[0]] }]),
  };
  const nBefore = db.prepare("SELECT COUNT(*) n FROM scores").get().n;
  const mg = st.migrateScoreDiffs(), dOf = (id) => db.prepare("SELECT diff FROM scores WHERE id=?").get(id).diff;
  eq(Object.fromEntries(Object.entries(ids).map(([k, id]) => [k, dOf(id)])), { easy: "easy", hard: "hard", tie: "easy", most: "hard", none: "easy", gone: "easy", people: "hard" }, "舊成績遷移：依題目算難度，混合取多數、平手算簡單、沒題目算簡單");
  eq([mg, db.prepare("SELECT COUNT(*) n FROM scores").get().n, db.prepare("SELECT COUNT(*) n FROM scores WHERE diff IS NULL").get().n], [{ easy: 4, hard: 3 }, nBefore, 0], "舊成績遷移：不刪資料、全部都有難度");
  eq(st.migrateScoreDiffs(), { easy: 0, hard: 0 }, "舊成績遷移：再跑一次不會動到");
  ok(st.board("en", "word", "full", "hard", "all", null).some((r) => r.name === "舊多數") && st.board("cpp", "para", "full", "hard", "all", null).some((r) => r.name === "舊進階"), "遷移後的舊成績出現在對應難度的排行榜");
  // 舊分享沒有難度：讀的時候用題目推算
  db.prepare("INSERT INTO shares (id,ts,cid,name,cat,len,mode,rule,specs,speed,acc,correct,ms) VALUES ('OLDshare',?,?,?,?,?,?,?,?,?,?,?,?)").run(T0, "c".repeat(24), "舊分享", "cpp", "para", "full", "back", JSON.stringify([cH]), 30, 0.9, 50, 30000);
  const nsid = st.createShare({ cid: "c".repeat(24), name: "新分享", c: "cpp", l: "para", m: "full", d: "easy", rule: "back", specs: [cE], speed: 30, acc: 0.9, correct: 50, ms: 30000 });
  eq([st.getShare("OLDshare", false).d, st.getShare(nsid, false).d, db.prepare("SELECT diff FROM shares WHERE id='OLDshare'").get().diff], ["hard", "easy", null], "舊分享連結沒有難度也打得開（用題目推算）；新的有存");
  // 分難度以前存的今日挑戰（題目混了兩種難度）：題目不變，難度取多數
  const mixW = { c: "en", l: "word", i: [0, 1, 2, 3, 4, 5, 6, 7, "v:" + vH.id, 9, 10, 11, 12, 13, 14] };
  db.prepare("INSERT OR REPLACE INTO daily_picks (day, spec, ts) VALUES (?,?,?)").run("2026-12-20", JSON.stringify(mixW), T0);
  const oldPick = dy.dailyPick("2026-12-20", T0);
  ok(sameSpec(oldPick.spec, mixW) && oldPick.d === "easy", "已經存在 daily_picks 的日子不改題，難度用題目推算");
  eq(dy.dailyPick(day0, T0).d, levelOf(dy.dailyPick(day0, T0).spec), "今日挑戰的難度跟題目一致");
  // 練習紀錄存難度，管理頁統計依難度分
  st.recordRun({ c: "en", l: "word", m: "full", rule: "back", d: "hard", ms: 1000, finished: 1 });
  st.recordRun({ c: "en", l: "drill", m: "full", rule: "back", d: "hard", ms: 1000, finished: 1 });
  eq(db.prepare("SELECT diff FROM runs ORDER BY id DESC LIMIT 2").all().map((r) => r.diff), [null, "hard"], "練習紀錄存難度（弱點練習沒有難度）");
  ok(st.renderStatsBody().includes("題庫 × 長度 × 模式 × 難度") && st.renderStatsBody().includes("<td>進階</td>"), "管理頁統計依難度分");
  rmSync(ddir, { recursive: true, force: true });
}

/* ---------- 伺服器 API ---------- */
const dir = mkdtempSync(path.join(tmpdir(), "meow-type-test-"));
// 測試用的新聞：正式的新聞加上「今天」的 3 篇短文
const NT = twDate(), newsDir = path.join(dir, "news");
mkdirSync(newsDir);
for (const f of readdirSync(path.join(ROOT, "shared/news"))) copyFileSync(path.join(ROOT, "shared/news", f), path.join(newsDir, f));
{
  // 正式的新聞如果已經有今天的，先拿掉（測試要用自己的 3 篇「今天」，不然每篇會出現兩次）
  const idx = JSON.parse(readFileSync(path.join(newsDir, "index.json"), "utf8")).filter((n) => n.date !== NT);
  const topics = ["科學", "運動", "環境"];
  for (let k = 1; k <= 3; k++) {
    const key = `${NT}-${k}`, paras = [`Test story number ${k} is short. Cats like to read the news every morning.`, `This is the second part of story ${k}. It has only a few words.`];
    writeFileSync(path.join(newsDir, key + ".json"), JSON.stringify({ key, date: NT, title: "測試新聞 " + k, topic: topics[k - 1], paras,
      vocab: [{ w: "morning", pos: "n.", zh: "早上", lv: 1 }], questions: [{ q: "Who reads?", options: ["Cats", "Dogs", "Fish", "Birds"], answer: 0, why: "貓" }], sources: [{ name: "Test", url: "https://example.com/" }] }));
    idx.unshift({ key, date: NT, title: "測試新聞 " + k, topic: topics[k - 1], chars: paras.join("").length });
  }
  // 明天的新聞（還不能出現）
  const FUT = addDays(NT, 1) + "-1", fp = ["Tomorrow story is not ready yet. Cats wait for the morning paper."];
  writeFileSync(path.join(newsDir, FUT + ".json"), JSON.stringify({ key: FUT, date: addDays(NT, 1), title: "明天的新聞", topic: "測試", paras: fp,
    vocab: [{ w: "morning", pos: "n.", zh: "早上", lv: 1 }], questions: [{ q: "Who waits?", options: ["Cats", "Dogs", "Fish", "Birds"], answer: 0, why: "貓" }], sources: [{ name: "Test", url: "https://example.com/" }] }));
  idx.unshift({ key: FUT, date: addDays(NT, 1), title: "明天的新聞", topic: "測試", chars: fp.join("").length });
  writeFileSync(path.join(newsDir, "index.json"), JSON.stringify(idx));
}
/* ---------- 每隻貓各自換裝、新商品、貓窩擴建與牆紙地板（直接呼叫伺服器函式） ---------- */
{
  const wdir = mkdtempSync(path.join(tmpdir(), "meow-wardrobe-unit-"));
  const st = await import("../server/stats.js");
  st.initStats(path.join(wdir, "w.db"));
  const qs = await import("../server/quest.js"), dn = await import("../server/den.js");
  const den = await import("../shared/den.js"), items = await import("../shared/items.js");
  qs.initAdventure(); dn.initDen();
  const db = st.dbh();
  // 舊資料：只有 users.outfit（主貓穿著帽子和斗篷），還沒有 cat_outfits
  db.prepare("INSERT INTO users (id, sub, created, last_login, fish, outfit) VALUES (1, 'w1', 0, 0, 10000, ?), (2, 'w2', 0, 0, 0, NULL), (3, 'w3', 0, 0, 0, ?)").run(JSON.stringify({ fur: "fur-gray", hat: "hat-cap", back: "back-cout" }), JSON.stringify({ fur: "fur-orange", face: "face-shades" }));
  db.prepare("INSERT INTO items (user_id, item, ts, how) VALUES (1,'fur-gray',0,'buy'), (1,'hat-cap',0,'buy'), (1,'back-cout',0,'drop:cpp-1-5'), (3,'face-shades',0,'buy')").run();
  eq(items.readWardrobe(JSON.stringify({ fur: "fur-gray", hat: "hat-cap" }), null, new Set(["fur-gray", "hat-cap"])), { main: "fur-gray", cats: { "fur-gray": { hat: "hat-cap" } } }, "衣櫃：還沒遷移的舊資料，讀的時候也認得");
  qs.initAdventure(); // 再跑一次：遷移舊資料（跑幾次都一樣）
  qs.initAdventure();
  eq(JSON.parse(db.prepare("SELECT cat_outfits FROM users WHERE id=1").get().cat_outfits), { "fur-gray": { hat: "hat-cap", back: "back-cout" } }, "衣櫃：舊的 outfit 配件搬到那隻主貓身上");
  eq(db.prepare("SELECT cat_outfits FROM users WHERE id=2").get().cat_outfits, null, "衣櫃：沒換過裝的人不用遷移");
  const U = { id: 1 }, U2 = { id: 2 };
  const s0 = qs.advState(U);
  eq([s0.main, s0.outfit, s0.cats], ["fur-gray", { fur: "fur-gray", hat: "hat-cap", back: "back-cout" }, { "fur-gray": { hat: "hat-cap", back: "back-cout" } }], "衣櫃：遷移後主貓的裝扮不變");
  eq(qs.advState({ id: 3 }).outfit, { fur: "fur-orange", face: "face-shades" }, "衣櫃：舊資料（橘貓主貓）也遷移");
  // 新商品：至少 20 件裝扮、15 件家具可以買，價格分層
  const newOutfit = ["fur-tabby", "fur-calico", "fur-tuxedo", "fur-siamese", "fur-tortie", "hat-sprout", "hat-party", "hat-bow", "hat-headphones", "hat-wizard", "face-blush", "face-round", "face-mustache", "face-brace", "face-vr", "neck-bowtie", "neck-keyboard", "neck-pearl", "neck-medal", "back-balloon", "back-guitar", "back-bat", "back-jetpack"];
  ok(newOutfit.length >= 20 && newOutfit.every((id) => items.ITEM.get(id)?.price > 0 && !items.ITEM.get(id).from), "新裝扮：至少 20 件可以買");
  ok(["hat", "face", "neck", "back"].every((sl) => newOutfit.filter((id) => items.ITEM.get(id).slot === sl).length >= 3) && newOutfit.filter((id) => id.startsWith("fur-")).length >= 4, "新裝扮：新毛色 4 種以上，每個部位 3 件以上");
  const pr = newOutfit.map((id) => items.ITEM.get(id).price);
  ok(pr.some((p) => p <= 80) && pr.some((p) => p >= 100 && p <= 200) && pr.some((p) => p >= 300 && p <= 500), "新裝扮：價格分便宜、中等、高價");
  for (const id of newOutfit.filter((x) => x.startsWith("fur-"))) {
    const f = items.ITEM.get(id).fur;
    ok(dressedPixels(0, { fur: id }).every(([, , c]) => /^#[0-9a-f]{6}$/i.test(c)) && (!f.pat || ["tabby", "calico", "tux", "points", "tortie"].includes(f.pat)), `${id}：花紋畫得出來`);
  }
  ok(new Set(dressedPixels(0, { fur: "fur-tabby" }).map((p) => p[2])).has(items.ITEM.get("fur-tabby").fur.a), "虎斑貓：有條紋");
  const newDen = ["den-photo", "den-yarnbasket", "den-bowl", "den-walllamp", "den-poster", "den-lamp", "den-tunnel", "den-bigplant", "den-lights", "den-bed", "den-catshelf", "den-fountain", "den-bigwindow", "den-hammock", "den-sofa", "den-tank", "den-desk"];
  ok(newDen.length >= 15 && newDen.every((id) => { const it = den.DEN_ITEM.get(id); return it && it.price >= 30 && it.price <= 400 && !it.learn && !it.from; }), "新家具：至少 15 件可以買、30～400 條");
  ok(den.DEN.filter((it) => it.use).every((it) => ["sides", "front", "on", "below"].includes(it.use.at) && it.use.act) && den.DEN.filter((it) => it.sit).every((it) => it.sit[0] >= 0 && it.sit[0] <= it.w * den.PX && it.sit[1] <= it.art.length), "新家具：貓的互動設定");
  // 買新商品：小魚乾扣對
  let f0 = db.prepare("SELECT fish FROM users WHERE id=1").get().fish;
  for (const id of ["fur-calico", "fur-tuxedo", "hat-party", "neck-keyboard", "neck-medal", "back-jetpack"]) {
    const r = qs.advBuy(U, { item: id });
    ok(r.ok && r.fish === f0 - items.ITEM.get(id).price && r.owned.includes(id), `買新裝扮 ${id}：小魚乾扣對`);
    f0 = r.fish;
  }
  ok(qs.advBuy(U, { item: "hat-antenna" }).status === 400 && qs.advBuy(U, { item: "hat-crown" }).status === 400, "世界 Boss、關卡 Boss 掉落的裝扮仍然不能買");
  ok(dn.denBuy(U, { item: "den-yarn" }).status === 400 && dn.denBuy(U, { item: "den-blocks" }).status === 400, "世界 Boss 限定家具仍然不能買");
  // 每隻貓各自換裝
  const w1 = qs.advWear(U, { cat: "fur-calico", outfit: { hat: "hat-party", neck: "neck-keyboard" } });
  ok(w1.ok && w1.main === "fur-gray" && JSON.stringify(w1.cats["fur-calico"]) === JSON.stringify({ hat: "hat-party", neck: "neck-keyboard" }) && w1.outfit.hat === "hat-cap" && !w1.moved.length, "每隻貓各自換裝：三花貓穿派對帽、鍵盤圍巾，主貓不變 " + JSON.stringify(w1));
  const w2 = qs.advWear(U, { cat: "fur-tuxedo", outfit: { hat: "hat-cap", neck: "neck-medal" } });
  ok(w2.ok && w2.cats["fur-tuxedo"].hat === "hat-cap" && !w2.cats["fur-gray"].hat && w2.outfit.hat === undefined && w2.cats["fur-gray"].back === "back-cout", "一件配件只能一隻貓穿：棒球帽從灰貓身上脫下來 " + JSON.stringify(w2.cats));
  eq(w2.moved, [{ item: "hat-cap", from: "fur-gray" }], "換給別隻貓穿：告訴前端從哪隻貓脫下");
  eq(JSON.parse(db.prepare("SELECT outfit FROM users WHERE id=1").get().outfit), { fur: "fur-gray", back: "back-cout" }, "users.outfit 跟著主貓的裝扮更新");
  const all = Object.values(qs.advState(U).cats).flatMap((o) => Object.values(o));
  eq(all.length, new Set(all).size, "同一件配件不會同時穿在兩隻貓身上");
  const w3 = qs.advWear(U, { main: "fur-tuxedo" });
  ok(w3.ok && w3.main === "fur-tuxedo" && JSON.stringify(w3.outfit) === JSON.stringify({ fur: "fur-tuxedo", hat: "hat-cap", neck: "neck-medal" }), "設為主貓：主貓的裝扮就是那隻貓的");
  eq(JSON.parse(db.prepare("SELECT outfit FROM users WHERE id=1").get().outfit), w3.outfit, "設為主貓：users.outfit（分享圖片、排行榜用）也更新");
  eq(qs.advWear(U, { cat: "fur-siamese", outfit: {} }).status, 400, "沒有的貓不能換裝");
  eq(qs.advWear(U, { main: "fur-siamese" }).status, 400, "沒有的貓不能設為主貓");
  eq(qs.advWear(U, { cat: "fur-calico", outfit: { hat: "hat-wizard" } }).status, 400, "沒買的配件不能穿");
  eq(qs.advWear(U, { cat: "fur-calico", outfit: { hat: "neck-medal" } }).status, 400, "部位對不上不能穿");
  eq(qs.advWear(U, { cat: "hat-cap", outfit: {} }).status, 400, "貓要是毛色");
  eq(qs.advWear(U, {}).status, 400, "什麼都沒給：格式不對");
  eq(qs.advWear(null, { main: "fur-orange" }).status, 401, "沒登入不能換裝");
  const w4 = qs.advWear(U, { outfit: { fur: "fur-calico", hat: "hat-party", back: "back-jetpack" } });
  ok(w4.ok && w4.main === "fur-calico" && JSON.stringify(w4.outfit) === JSON.stringify({ fur: "fur-calico", hat: "hat-party", back: "back-jetpack" }), "舊的換裝寫法：換那隻貓、設為主貓（neck 沒給就脫下）");
  // 貓窩：擴建
  const d0 = dn.denState(U);
  ok(d0.level === 0 && d0.room.w === 12 && d0.maxPlaced === 30 && d0.maxCats === 5 && d0.wall === den.DEFAULT_WALL && d0.floor === den.DEFAULT_FLOOR, "擴建：一開始 12 格、30 件、5 隻貓");
  eq(d0.catOutfits["fur-calico"], { hat: "hat-party", back: "back-jetpack" }, "貓窩：每隻貓的裝扮也給前端畫");
  eq(dn.denBuy(U, { item: "den-room-20" }).status, 400, "擴建要照順序：不能直接買 20 格");
  eq(dn.denBuy(U2, { item: "den-room-16" }).error, "小魚乾不夠", "擴建：小魚乾不夠");
  let fb = db.prepare("SELECT fish FROM users WHERE id=1").get().fish;
  const e1 = dn.denBuy(U, { item: "den-room-16" });
  ok(e1.ok && e1.level === 1 && e1.room.w === 16 && e1.maxPlaced === 40 && e1.maxCats === 7 && e1.fish === fb - 200, "擴建到 16 格：200 條，40 件、7 隻貓 " + JSON.stringify({ ...e1, layout: 0 }));
  eq(dn.denBuy(U, { item: "den-room-16" }).status, 400, "擴建：已經擴建過的不能再買");
  const e2 = dn.denBuy(U, { item: "den-room-20" });
  ok(e2.ok && e2.level === 2 && e2.room.w === 20 && e2.maxPlaced === 50 && e2.maxCats === 9 && e2.fish === fb - 600, "擴建到 20 格：再 400 條，50 件、9 隻貓");
  ok([12, 16, 20].map((w) => den.maxCatsOf({ ...den.ROOM, w })).join() === "5,7,9" && [12, 16, 20].map((w) => den.maxPlacedOf({ ...den.ROOM, w })).join() === "30,40,50", "擴建：家具數、貓數上限隨房間變大");
  // 擴建後的擺設邊界與件數
  for (const id of ["den-sofa", "den-desk", "den-catshelf", "den-tank", "den-bed", "den-lights"]) { const r = dn.denBuy(U, { item: id }); ok(r.ok && r.owned.includes(id), `買新家具 ${id}`); }
  const R20 = den.roomOf(2), have1 = new Set(dn.denState(U).owned);
  eq(den.layoutError([{ id: "den-sofa", x: 17, y: 5 }], have1, R20), "", "擴建後：20 格寬的房間右邊可以擺");
  eq(den.layoutError([{ id: "den-sofa", x: 17, y: 5 }], have1), "「沙發」超出房間了", "沒擴建：12 格放不下");
  eq(den.layoutError([{ id: "den-sofa", x: 18, y: 5 }], have1, R20), "「沙發」超出房間了", "擴建後：超出 20 格也不行");
  eq([den.layoutError([{ id: "den-catshelf", x: 0, y: 1 }], have1, R20), den.layoutError([{ id: "den-catshelf", x: 0, y: 2 }], have1, R20)], ["「貓咪跳板」要掛在最下面一列，貓才跳得上去", ""], "貓咪跳板只能掛在最下面一列牆");
  ok(dn.denSave(U, { layout: [{ id: "den-sofa", x: 17, y: 5 }, { id: "den-desk", x: 13, y: 3 }, { id: "den-catshelf", x: 18, y: 2 }] }).ok, "擴建後：存右邊的擺設");
  eq(dn.denState(U).layout.length, 3, "擴建後：擺設存起來");
  const many = (n) => Array.from({ length: n }, () => ({ id: "den-sofa", x: 0, y: 3 }));
  ok(den.layoutError(many(41), have1, R20) !== "最多擺 50 件家具" && den.layoutError(many(51), have1, R20) === "最多擺 50 件家具" && den.layoutError(many(31), have1) === "最多擺 30 件家具", "件數上限跟著房間：12 格 30 件、20 格 50 件");
  eq(dn.denSave(U2, { layout: [{ id: "den-sofa", x: 17, y: 5 }] }).status, 400, "沒擴建的人不能擺到 12 格外面");
  // 找路：擴建後走得到右邊
  const p20 = den.findPath({ tx: 0, ty: 4 }, { tx: 19, ty: 7 }, () => false, R20);
  ok(p20 && p20.length === 22 && den.findPath({ tx: 0, ty: 4 }, { tx: 19, ty: 7 }, () => false) === null, "找路：20 格的房間走得到最右邊，12 格的不行");
  // 牆紙地板
  eq(dn.denSave(U, { layout: [], wall: "den-wall-night" }).status, 400, "牆紙：還沒買不能換");
  eq(dn.denSave(U, { layout: [], floor: "den-wall-cream" }).status, 400, "牆紙不能當地板");
  eq(dn.denBuy(U, { item: "den-wall-cream" }).status, 400, "一開始就有的牆紙不能買");
  fb = db.prepare("SELECT fish FROM users WHERE id=1").get().fish;
  const t1 = dn.denBuy(U, { item: "den-wall-night" }), t2 = dn.denBuy(U, { item: "den-floor-tatami" });
  ok(t1.ok && t2.ok && t2.fish === fb - 150 - 140, "牆紙地板：買星空壁紙、榻榻米，小魚乾扣對");
  const t3 = dn.denSave(U, { layout: [{ id: "den-sofa", x: 17, y: 5 }], wall: "den-wall-night", floor: "den-floor-tatami" });
  ok(t3.ok && t3.wall === "den-wall-night" && t3.floor === "den-floor-tatami", "牆紙地板：換上");
  const t4 = dn.denSave(U, { layout: [] });
  ok(t4.wall === "den-wall-night" && t4.floor === "den-floor-tatami", "存擺設沒給牆紙地板：不會改掉");
  ok(den.THEMES.every((t) => /^#[0-9a-f]{6}$/i.test(t.kind === "wall" ? den.wallColor(t.id, 5, 10, 24) : den.floorColor(t.id, 5, 10))), "牆紙地板：顏色都算得出來");
  // 舊的 users.den（只有擺設的陣列）還認得
  db.prepare("UPDATE users SET den=? WHERE id=1").run(JSON.stringify([{ id: "den-sofa", x: 0, y: 3 }]));
  const old = dn.denState(U);
  ok(old.layout.length === 1 && old.wall === den.DEFAULT_WALL && old.floor === den.DEFAULT_FLOOR, "舊的貓窩資料（陣列）照樣讀得到");
  // 貓數：擁有的貓都列出來，前端依房間上限畫
  for (const id of ["fur-tabby", "fur-siamese", "fur-tortie", "fur-black", "fur-white", "fur-cream"]) qs.advBuy(U, { item: id });
  const d9 = dn.denState(U);
  ok(d9.cats.length === 10 && d9.maxCats === 9, "貓數：10 隻貓，20 格的房間最多 9 隻出來玩");
}

/* ---------- 限時活動（shared/event.js）：關卡格式與時間（這裡都不看今天是幾號，活動過了也要會過） ---------- */
{
  const lvs = [...EVENT_LEVELS.values()], { unlocked } = await import("../shared/quest.js");
  ok(EVENT.start <= EVENT.show && EVENT.show < EVENT.end && lvs.length >= 3, "限時活動：時間順序、有關卡");
  eq([eventOpen(EVENT.show - 1), eventOpen(EVENT.show), eventOpen(EVENT.end - 1), eventOpen(EVENT.end)], [false, true, true, false], "限時活動：開放與自己收起來");
  eq([eventPlayable(EVENT.end + 29 * 60000), eventPlayable(EVENT.end + 31 * 60000), eventClaimable(EVENT.end + 13 * 86400000), eventClaimable(EVENT.end + 15 * 86400000)], [true, false, true, false], "限時活動：結束後的寬限、補發期限");
  ok(GOALS.every((g, i) => (!i || g.n > GOALS[i - 1].n) && (g.fish > 0 || ITEM.has(g.item) || DEN_ITEM0.has(g.item)) && g.name) && TREE_LIGHTS === GOALS.at(-1).n, "限時活動：全站目標的禮物都存在");
  for (const lv of lvs) {
    ok(lv.id.startsWith(EVENT.id + "-") && !LEVELS.has(lv.id) && lv.texts.length && lv.target > 0 && lv.chars === lv.segs.flat().join("").length, `${lv.id}：編號與文字`);
    ok(lv.boss.name && (lv.boss.art || lv.boss.glyph), `${lv.id}：怪物設定`);
    if (lv.boss.art) ok(lv.boss.art.every((r) => r.length === lv.boss.art[0].length && /^[.a-z]+$/.test(r)), `${lv.id}：怪物像素圖`);
    const t = lv.texts.join("\n");
    ok(lv.lang === "zh" ? !/[a-zA-Z,.?!:;]/.test(t) : /^[\x20-\x7e\n]+$/.test(t), `${lv.id}：${lv.lang === "zh" ? "中文用全形標點" : "只用打得出來的半形字元"}`);
    ok(!/\t| $/m.test(t) && !/ {2}/.test(lv.lang === "en" ? t : ""), `${lv.id}：沒有 Tab、行尾空白、連續空白`);
    if (lv.drop) ok(ITEM.get(lv.drop)?.from === lv.id, `${lv.id}：掉落的裝扮對得上`);
    const opts = lv.quiz ? [[lv.quiz.quiz.out, ...lv.quiz.quiz.wrong]] : lv.story.questions.map((q) => q.options);
    ok(opts.length && opts.every((o) => o.length >= 3 && new Set(o).size === o.length) && (lv.quiz || lv.story.questions.every((q) => q.options[q.answer] && q.why)), `${lv.id}：題目的選項不重複、答案存在`);
    if (lv.quiz) ok(lv.quiz.t === lv.texts[0], `${lv.id}：結算的程式就是剛剛打的`);
  }
  const bs = lvs.find((x) => x.anyOf);
  ok(bs && bs.anyOf.every((id) => EVENT_LEVELS.has(id) && id !== bs.id) && !unlocked(bs, { [bs.anyOf[0]]: 3 }) && unlocked(bs, { [bs.anyOf[0]]: 1, [bs.anyOf[1]]: 1 }), "限時活動：Boss 任意過 2 關就解鎖");
  const evDir = path.join(ROOT, "content/event");
  if (existsSync(evDir)) for (const [f, id] of [["tree.cpp", "xmas26-3"], ["tree.py", "xmas26-4"]]) ok(readFileSync(path.join(evDir, f), "utf8").replace(/\r/g, "").trimEnd() === EVENT_LEVELS.get(id).texts[0], `${id}：關卡的程式跟原始檔一樣`);
  const force = (env) => spawnSync(process.execPath, ["--disable-warning=ExperimentalWarning", "--input-type=module", "-e", 'import("./server/event.js").then((m) => console.log(m.playable(9e12)))'], { cwd: ROOT, encoding: "utf8", env: { ...process.env, EVENT_OPEN: "1", ...env } }).stdout.trim();
  eq([force({ NODE_ENV: "production" }), force({ NODE_ENV: "test" })], ["false", "true"], "限時活動：正式環境一定照日期，EVENT_OPEN 只有測試用");
}

const srv = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", path.join(ROOT, "server/index.js")], {
  env: { ...process.env, PORT: "0", HOST: "127.0.0.1", STATS_DB: path.join(dir, "t.db"), NEWS_DIR: newsDir, STATS_PASSWORD: "pw", APP_VERSION: "abc1234", AUTH_FAKE: "1", EVENT_OPEN: "1", NODE_ENV: "test" }, stdio: ["ignore", "pipe", "pipe"],
});
let log = "";
srv.stderr.on("data", (d) => { log += d; });
const base = await new Promise((resolve, reject) => {
  const to = setTimeout(() => reject(new Error("伺服器沒啟動：" + log)), 8000);
  srv.stdout.on("data", (d) => { log += d; const m = /http:\/\/127\.0\.0\.1:(\d+)/.exec(log); if (m) { clearTimeout(to); resolve(`http://127.0.0.1:${m[1]}`); } });
});
const get = (p, h) => fetch(base + p, { headers: h });
// 測試這邊也登記測試用的新聞（和伺服器同一個資料夾；未來的日期不算），才算得出題目文字
setNewsSource({ get: (k) => { const f = path.join(newsDir, k + ".json"); return existsSync(f) && k.slice(0, 10) <= NT ? JSON.parse(readFileSync(f, "utf8")) : null; }, keys: () => [] });
const textOfSrv = (sp) => textOf(sp);
/** 中文：每個字先組字再送出（像注音輸入法） */
function zhEvents(text) { const ev = []; let t = 0; for (const ch of text) { ev.push([(t += 300 + (t % 7) * 40), "c"], [(t += 250 + (t % 5) * 30), "i", ch, 1]); } return ev; }
const postJ = (p, b) => fetch(base + p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
try {
  const home = await get("/"); const html = await home.text();
  ok(home.status === 200 && html.includes("喵打") && html.includes("abc1234") && !html.includes("__APP_VERSION"), "首頁與版本號");
  ok(home.headers.get("content-security-policy")?.includes("script-src 'self'"), "首頁有 CSP");
  ok((await get("/app.js")).status === 200 && (await get("/shared/judge.js")).status === 200, "前端與共用程式");
  const appJs = await (await get("/app.js")).text(), anJs = await (await get("/shared/analyze.js")).text();
  ok(appJs.includes('from "/shared/bank.js?v=abc1234"') && appJs.includes('from "/learn.js?v=abc1234"'), "前端 import 網址帶版本號");
  ok(anJs.includes('from "./bank.js?v=abc1234"'), "共用程式 import 網址帶版本號");
  ok((await get("/shared/bank.js?v=abc1234")).status === 200, "帶版本號的網址讀得到");
  ok((await get("/shared/../server/index.js")).status === 404 && (await get("/%2e%2e/server/index.js")).status === 404, "不能讀到伺服器程式");
  const sid = "a".repeat(24), cid = "b".repeat(24);
  eq((await (await get("/healthz")).json()).playing, 0, "一開始沒人在打字");
  await postJ("/api/start", { sid });
  eq((await (await get("/healthz")).json()).playing, 1, "開始打字後 playing=1");
  await postJ("/api/end", { sid });
  eq((await (await get("/healthz")).json()).playing, 0, "打完後 playing=0");
  eq((await postJ("/api/visit", { cid, sid, device: "desktop", sw: 1920, sh: 1080 })).status, 204, "記錄造訪");
  eq((await postJ("/api/run", { cid, sid, device: "desktop", c: "cpp", l: "para", m: "full", rule: "back", ms: 30000, correct: 300, keys: 320, errs: 20, acc: 0.94, speed: 12, width: 2, finished: true })).status, 204, "記錄一局");
  eq((await postJ("/api/run", { c: "xx" })).status, 400, "格式不對的練習紀錄");
  eq((await postJ("/api/learn", { cid, sid, c: "cpp", l: "para", item: "3", quiz: 1, answered: 1, correct: 1, opened: 2 })).status, 204, "記錄學一下");
  eq((await postJ("/api/learn", { c: "cpp", l: "x" })).status, 400, "格式不對的學一下紀錄");
  eq((await postJ("/api/client-error", { msg: "測試", ua: "x" })).status, 204, "前端錯誤回報");
  ok((await get("/boot.js")).status === 200, "開機檢查程式");
  ok((await get("/share.js")).status === 200 && (await get("/cat.js")).status === 200, "分享與貓咪程式");
  ok((await get("/learn.js")).status === 200 && (await get("/shared/bank-code.js")).status === 200, "學一下與程式題庫");

  const spec = { c: "cpp", l: "para", i: [CPP_HARD] }, text = textOf(spec);
  const { evs } = human([text], { seed: 9 });
  const r0 = replay({ texts: [text], rule: "back", cat: "cpp", events: evs, limitMs: null });
  const body = { cid, name: "小橘", c: "cpp", l: "para", m: "full", rule: "back", specs: [spec], events: evs, ms: r0.sum.ms, speed: r0.sum.speed };
  const s1 = await (await postJ("/api/score", body)).json();
  ok(s1.ok && !s1.flagged && s1.rank === 1, "送出成績：上榜第 1 名 " + JSON.stringify(s1));
  const b1 = await (await get(`/api/board?c=cpp&l=para&m=full&d=hard&p=day&me=${cid}`)).json();
  ok(b1.length === 1 && b1[0].name === "小橘" && b1[0].me === true && !("cid" in b1[0]), "排行榜看得到，而且不外流編號");
  ok(JSON.stringify(b1[0].specs) === JSON.stringify([spec]), "排行榜存了題目（挑戰時打同一題）");
  const slower = human([text], { seed: 11, gap: [200, 400] }).evs;
  const s2 = await (await postJ("/api/score", { ...body, events: slower, speed: replay({ texts: [text], rule: "back", cat: "cpp", events: slower }).sum.speed })).json();
  ok(s2.ok && s2.rank === null, "比之前慢：收下但不更新名次");
  eq((await (await get(`/api/board?c=cpp&l=para&m=full&d=hard&p=day`)).json()).length, 1, "每人只留最好的一次");
  const all = await (await get(`/api/boards?p=all&me=${cid}`)).json();
  ok(all.length === 1 && all[0].c === "cpp" && all[0].l === "para" && all[0].m === "full" && all[0].d === "hard" && all[0].rows[0].me && !("cid" in all[0].rows[0]) && !("id" in all[0].rows[0]), "所有排行");
  const bot = human([text], { gap: [3, 6], errRate: 0 }).evs;
  const s3 = await (await postJ("/api/score", { ...body, cid: "c".repeat(24), name: "機器人", events: bot, speed: replay({ texts: [text], rule: "back", cat: "cpp", events: bot }).sum.speed })).json();
  ok(s3.ok && s3.flagged, "機器人成績：標成可疑");
  eq((await (await get(`/api/board?c=cpp&l=para&m=full&d=hard&p=all`)).json()).length, 1, "可疑成績不上榜");
  eq((await postJ("/api/score", { ...body, rule: "free" })).status, 400, "打錯規則只剩要倒退修：其他規則不收");
  const s4 = await postJ("/api/score", { ...body, speed: 999 }); ok((await s4.json()).flagged, "前端報的速度和驗算不同：可疑");
  eq((await postJ("/api/score", { ...body, name: "幹你" })).status, 400, "不適合的暱稱");
  // 分享挑戰
  const sh = await (await postJ("/api/share", { ...body, name: "分享貓" })).json();
  ok(sh.ok && /^[0-9A-Za-z]{8}$/.test(sh.id), "產生分享連結 " + JSON.stringify(sh));
  const got = await (await get("/api/share/" + sh.id)).json();
  ok(got.name === "分享貓" && got.c === "cpp" && got.specs[0].i[0] === spec.i[0] && !("cid" in got) && Math.abs(got.speed - r0.sum.speed) < 0.01, "讀分享內容（不外流編號）");
  const page = await (await get("/c/" + sh.id)).text();
  ok(page.includes('og:title" content="分享貓 向你挑戰喵打！"') && page.includes("/app.js?v=abc1234"), "挑戰連結的網頁與預覽文字");
  ok(page.includes(`/c/${sh.id}.png"`) && page.includes('og:image:width" content="1200"'), "挑戰連結有預覽圖");
  const ogr = await get(`/c/${sh.id}.png`), ogb = Buffer.from(await ogr.arrayBuffer());
  ok(ogr.headers.get("content-type") === "image/png" && ogb.subarray(1, 4).toString() === "PNG" && ogb.readUInt32BE(16) === 1200 && ogb.readUInt32BE(20) === 630 && ogb.length < 200000, "預覽圖是 1200×630 的 PNG（" + ogb.length + " bytes）");
  eq([(await get("/c/AAAAAAAA.png")).status, (await get("/")).headers.get("content-type").includes("html") && !(await (await get("/")).text()).includes("og:image")], [404, true], "不存在的分享沒有預覽圖、首頁沒有 og:image");
  ok(!(await (await get("/")).text()).includes("<!--OG-->"), "首頁的 OG 標記有換掉");
  eq((await get("/api/share/zzzzzzzz")).status, 404, "不存在的分享");
  eq((await postJ(`/api/share/${sh.id}/accept`, {})).status, 204, "接受挑戰");
  eq((await postJ(`/api/share/${sh.id}/win`, {})).status, 204, "挑戰結果");
  eq((await postJ("/api/share", { ...body, name: "機器人", events: bot, speed: replay({ texts: [text], rule: "back", cat: "cpp", events: bot }).sum.speed })).status, 400, "可疑成績不能分享");
  eq((await postJ("/api/share", { ...body, name: "<x>" })).status, 200, "分享暱稱過濾符號");
  eq((await postJ("/api/score", { ...body, events: evs.slice(0, 10) })).status, 400, "沒打完的成績不收");
  eq((await postJ("/api/score", { ...body, specs: [{ c: "py", l: "para", i: [1] }] })).status, 400, "題目和類別對不上");
  eq((await postJ("/api/score", { ...body, name: "<b>x</b>" }).then((r) => r.json())).ok, true, "暱稱的 HTML 符號會被去掉");
  const b2 = await (await get(`/api/board?c=cpp&l=para&m=full&d=hard&p=all`)).json();
  ok(b2.every((r) => !/[<>]/.test(r.name)), "排行榜暱稱沒有 HTML 符號");
  // Google 登入（測試用假登入）
  ok((await (await get("/api/me")).json()).user === null, "沒登入時 /api/me 沒有使用者");
  const lg = await fetch(base + "/auth/fake?sub=g-123&email=cat@example.com", { redirect: "manual" });
  const sess = /mt_sess=([^;]+)/.exec(lg.headers.get("set-cookie") || "")?.[1];
  ok(lg.status === 200 && sess && /HttpOnly/.test(lg.headers.get("set-cookie")), "登入後拿到 HttpOnly 的 session cookie");
  const H = { Cookie: "mt_sess=" + sess, "Content-Type": "application/json" };
  const me1 = await (await fetch(base + "/api/me", { headers: H })).json();
  ok(me1.login === true && me1.user && me1.user.email === "cat@example.com", "登入後 /api/me 有使用者");
  const ls = await (await fetch(base + "/api/score", { method: "POST", headers: H, body: JSON.stringify({ ...body, cid: "d".repeat(24), name: "登入貓" }) })).json();
  ok(ls.ok && !ls.flagged, "登入後送排行榜");
  const lb = await (await fetch(base + "/api/board?c=cpp&l=para&m=full&d=hard&p=all", { headers: H })).json();
  ok(lb.some((r) => r.name === "登入貓" && r.login && r.me) && lb.some((r) => r.name === "小橘" && !r.login && !r.me), "排行榜標出有登入的人與自己");
  await fetch(base + "/api/run", { method: "POST", headers: H, body: JSON.stringify({ cid, sid, device: "desktop", c: "en", l: "sent", m: "full", rule: "back", ms: 20000, correct: 50, keys: 52, errs: 2, acc: 0.96, speed: 30, finished: true }) });
  const hist = await (await fetch(base + "/api/me/history", { headers: H })).json();
  ok(hist.total.done === 1 && hist.best[0].c === "en" && hist.user.nick === "登入貓", "個人頁紀錄（只算登入後的練習）");
  eq((await get("/api/me/history")).status, 401, "沒登入看不到個人頁資料");
  eq((await fetch(base + "/api/me/nick", { method: "POST", headers: H, body: JSON.stringify({ nick: "新名字" }) })).status, 200, "改暱稱");
  eq((await fetch(base + "/api/me/nick", { method: "POST", headers: H, body: JSON.stringify({ nick: "白癡" }) })).status, 400, "改暱稱也擋不適合的字");
  const n2 = await fetch(base + "/api/me/nick", { method: "POST", headers: H, body: JSON.stringify({ nick: "再改一次" }) });
  ok(n2.status === 400 && (await n2.json()).error.includes("7 天"), "改過暱稱 7 天內不能再改");
  ok((await (await fetch(base + "/api/me", { headers: H })).json()).user.nickNext > Date.now() + 6 * 86400000, "/api/me 告訴前端什麼時候能再改");
  const ls2 = await (await fetch(base + "/api/score", { method: "POST", headers: H, body: JSON.stringify({ ...body, cid: "d".repeat(24), name: "偷改名字" }) })).json();
  ok(ls2.ok, "登入後再送排行榜");
  const lb2 = await (await get("/api/board?c=cpp&l=para&m=full&d=hard&p=all")).json();
  ok(lb2.some((r) => r.name === "新名字") && !lb2.some((r) => r.name === "偷改名字"), "登入的人上排行榜一律用帳號暱稱（不能從表單偷改）");
  const pv = await (await get("/privacy")).text(), tm = await get("/terms");
  ok(pv.includes("隱私權政策") && pv.includes("openid") && tm.status === 200, "隱私權政策與服務條款");
  ok((await get("/me")).status === 200 && (await get("/auth-done.js")).status === 200 && (await get("/account.js")).status === 200, "個人頁與登入程式");
  await fetch(base + "/api/logout", { method: "POST", headers: H, body: "{}" });
  ok((await (await fetch(base + "/api/me", { headers: H })).json()).user === null, "登出後 session 失效");
  // 管理頁
  eq((await fetch(base + "/stats", { redirect: "manual" })).headers.get("location"), "/admin", "舊統計網址導到管理頁");
  const host = base.replace(/^http:\/\//, ""), O = { Origin: base, "Content-Type": "application/x-www-form-urlencoded" };
  const a0 = await (await get("/admin")).text();
  ok(a0.includes('name="password"') && !a0.includes("上課檢查"), "沒登入只看到管理密碼表單");
  eq((await get("/admin")).headers.get("referrer-policy"), "same-origin", "管理頁的 Referrer-Policy 要讓表單帶 Origin");
  eq((await fetch(base + "/admin/login", { method: "POST", headers: O, body: "password=wrong" })).status, 401, "管理密碼錯誤");
  eq((await fetch(base + "/admin/login", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "password=pw" })).status, 403, "沒有 Origin 的登入要擋");
  const al = await fetch(base + "/admin/login", { method: "POST", headers: O, body: "password=pw", redirect: "manual" });
  const adm = /mt_admin=([^;]+)/.exec(al.headers.get("set-cookie") || "")?.[1];
  ok(al.status === 303 && adm && /SameSite=Strict/.test(al.headers.get("set-cookie")) && /Path=\/admin/.test(al.headers.get("set-cookie")), "管理登入拿到 cookie");
  const AC = { Cookie: "mt_admin=" + adm };
  const st = await get("/admin", AC);
  const stHtml = await st.text();
  ok(st.status === 200 && stHtml.includes("上課檢查") && stHtml.includes("學一下"), "管理頁的統計");
  const ex = await (await get("/admin/export.json", AC)).json();
  ok(ex.runs.length === 2 && ex.scores.length >= 4 && ex.learn.length === 1 && ex.shares.length === 2 && ex.shares.some((x) => x.views >= 1 && x.accepts === 1 && x.wins === 1), "匯出資料");
  ok(!("settings" in ex), "匯出資料不含管理設定");
  ok(stHtml.includes("分享挑戰"), "統計頁有分享挑戰");
  ok((await (await get("/admin/google", AC)).text()).includes("未開啟"), "Google 登入一開始未開啟");
  const g1 = await fetch(base + "/admin/google", { method: "POST", headers: { ...O, ...AC }, redirect: "manual",
    body: new URLSearchParams({ client_id: "1234567890-abcdef.apps.googleusercontent.com", client_secret: "GOCSPX-secretvalue1234", public_url: "https://meow-type.otlab.org" }).toString() });
  ok(g1.status === 303 && g1.headers.get("location").includes("m=saved"), "儲存 Google 登入設定");
  const gp = await (await get("/admin/google", AC)).text();
  ok(gp.includes("已開啟") && gp.includes("1234567890-abcdef.apps.googleusercontent.com") && !gp.includes("GOCSPX-secretvalue1234") && gp.includes("結尾 1234"), "設定生效，密鑰不會再顯示");
  const gr = await fetch(base + "/auth/google?back=/", { redirect: "manual" });
  ok(gr.status === 302 && gr.headers.get("location").startsWith("https://accounts.google.com/") && gr.headers.get("location").includes("redirect_uri=https%3A%2F%2Fmeow-type.otlab.org%2Fauth%2Fgoogle%2Fcallback"), "設定後導向 Google 登入");
  const g2 = await fetch(base + "/admin/google", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", ...AC }, redirect: "manual", body: "action=clear" });
  ok(g2.headers.get("location").includes("m=origin") && (await (await get("/admin/google", AC)).text()).includes("已開啟"), "沒有 Origin 的修改要擋");
  const g3 = await fetch(base + "/admin/google", { method: "POST", headers: { ...O, ...AC }, redirect: "manual", body: "client_id=not-a-client-id" });
  ok(g3.headers.get("location").includes("m=bad"), "格式不對的用戶端 ID 不收");
  await fetch(base + "/admin/google", { method: "POST", headers: { ...O, ...AC }, redirect: "manual", body: "action=clear" });
  ok((await (await get("/admin/google", AC)).text()).includes("未開啟"), "清除 Google 登入設定");
  // 帳號與管理員
  const up = await (await get("/admin/users", AC)).text();
  ok(up.includes("cat@example.com") && up.includes("設為管理員"), "帳號列表看得到登入過的人");
  const uid = Number(/name="id" value="(\d+)"><input type="hidden" name="action" value="grant">/.exec(up)?.[1]);
  const lg2 = await fetch(base + "/auth/fake?sub=g-123", { redirect: "manual" });
  const GC = { Cookie: "mt_sess=" + /mt_sess=([^;]+)/.exec(lg2.headers.get("set-cookie"))[1] };
  ok((await (await get("/admin", GC)).text()).includes('name="password"'), "不是管理員的 Google 帳號進不了管理頁");
  const post = (path, body, C) => fetch(base + path, { method: "POST", headers: { ...O, ...C }, redirect: "manual", body });
  ok((await post("/admin/security", "action=disable_password", AC)).headers.get("location").includes("m=needgoogle"), "用密碼登入時不能停用密碼登入");
  ok((await post("/admin/users", `id=${uid}&action=grant`, AC)).headers.get("location").includes("m=granted"), "設為管理員");
  ok((await (await get("/admin", GC)).text()).includes("上課檢查"), "管理員用 Google 帳號直接進管理頁");
  ok((await post("/admin/security", "action=disable_password", GC)).headers.get("location").includes("m=pwoff"), "停用密碼登入");
  eq((await fetch(base + "/admin/login", { method: "POST", headers: O, body: "password=pw" })).status, 403, "停用後密碼登入被擋");
  ok(!(await (await get("/admin", AC)).text()).includes("上課檢查"), "停用後原本的密碼登入失效");
  ok((await post("/admin/users", `id=${uid}&action=revoke`, GC)).headers.get("location").includes("m=last"), "密碼停用時不能取消最後一位管理員");
  ok((await post("/admin/security", "action=enable_password", GC)).headers.get("location").includes("m=pwon"), "重新啟用密碼登入");
  ok((await post("/admin/users", `id=${uid}&action=revoke`, GC)).headers.get("location") === "/admin", "取消自己的管理員");
  ok(!(await (await get("/admin", GC)).text()).includes("上課檢查"), "取消後就進不了管理頁");
  const al2 = await fetch(base + "/admin/login", { method: "POST", headers: O, body: "password=pw", redirect: "manual" });
  const AC2 = { Cookie: "mt_admin=" + /mt_admin=([^;]+)/.exec(al2.headers.get("set-cookie"))[1] };
  // 停權
  ok((await post("/admin/users", `id=${uid}&action=ban&reason=${encodeURIComponent("暱稱不雅")}`, AC2)).headers.get("location").includes("m=banned"), "停權");
  ok((await (await get("/admin/users", AC2)).text()).includes("暱稱不雅"), "管理頁看得到停權原因");
  ok((await (await get("/admin/users", AC2)).text()).includes("<!--email_off-->"), "管理頁請 Cloudflare 不要把 email 換成 [email protected]");
  ok(!(await (await get("/api/board?c=cpp&l=para&m=full&d=hard&p=all")).json()).some((r) => r.name === "新名字"), "停權後排行榜不顯示");
  const bn = await fetch(base + "/api/score", { method: "POST", headers: { ...GC, "Content-Type": "application/json" }, body: JSON.stringify({ ...body, cid: "d".repeat(24) }) });
  ok(bn.status === 403 && (await bn.json()).error.includes("停權"), "停權後不能上排行榜");
  ok((await (await fetch(base + "/api/me", { headers: GC })).json()).user.banned === true, "/api/me 告訴前端被停權");
  ok((await post("/admin/users", `id=${uid}&action=unban`, AC2)).headers.get("location").includes("m=unbanned"), "恢復");
  ok((await (await get("/api/board?c=cpp&l=para&m=full&d=hard&p=all")).json()).some((r) => r.name === "新名字"), "恢復後排行榜重新顯示");
  // 排行榜與分享：標記暱稱不雅（不刪除）、放行可疑成績
  const sp = await (await get("/admin/scores", AC2)).text();
  ok(sp.includes("排行榜與分享") && sp.includes("小橘") && sp.includes(sh.id), "管理頁列出排行榜成績和分享");
  const idOf = (html, name) => Number(new RegExp(`<tr><td>(\\d+)</td><td>[^<]*</td><td>${name}`).exec(html)?.[1]);
  const orange = idOf(sp, "小橘"), botId = idOf(sp, "機器人");
  ok(orange > 0 && botId > 0, "找得到成績編號");
  const before = (await (await get("/api/board?c=cpp&l=para&m=full&d=hard&p=all")).json()).findIndex((r) => r.name === "小橘");
  ok((await post("/admin/scores", `kind=score&id=${orange}&action=hide&all=1`, AC2)).headers.get("location").includes("m=hidden"), "標記暱稱不雅（同一台瀏覽器全部）");
  const bh = await (await get("/api/board?c=cpp&l=para&m=full&d=hard&p=all")).json();
  ok(!bh.some((r) => r.name === "小橘") && bh[before]?.name === "（暱稱不雅，已隱藏）", "標記後成績還在、名次不變，暱稱遮起來");
  ok((await (await get("/admin/scores?f=hidden", AC2)).text()).includes("小橘"), "管理頁看得到原本的暱稱");
  ok((await post("/admin/scores", `kind=score&id=${orange}&action=unhide&all=1`, AC2)).headers.get("location").includes("m=unhidden"), "取消標記");
  ok((await (await get("/api/board?c=cpp&l=para&m=full&d=hard&p=all")).json()).some((r) => r.name === "小橘"), "取消後暱稱重新顯示");
  const shh = await post("/admin/scores", `kind=share&id=${sh.id}&action=hide&all=1`, AC2);
  ok(String(shh.headers.get("location")).includes("m=hidden"), "分享：同一人全部標記 " + shh.status + (shh.status >= 400 ? await shh.text() : ""));
  ok((await (await get("/api/share/" + sh.id)).json()).name === "（暱稱不雅，已隱藏）", "分享頁的暱稱遮起來");
  ok(!(await (await get("/c/" + sh.id)).text()).includes("分享貓"), "挑戰連結預覽也不顯示");
  ok(!(await (await get("/api/board?c=cpp&l=para&m=full&d=hard&p=all")).json()).some((r) => r.name === "小橘"), "同一人的排行榜成績也一起標記");
  await post("/admin/scores", `kind=share&id=${sh.id}&action=unhide&all=1`, AC2);
  ok((await (await get("/api/share/" + sh.id)).json()).name === "分享貓", "同一人全部取消");
  ok((await post("/admin/scores", `kind=share&id=${sh.id}&action=approve`, AC2)).headers.get("location").includes("m=bad"), "分享不能放行（只有可疑成績可以）");
  ok((await (await get("/admin/scores?f=flag", AC2)).text()).includes("按鍵間隔太短"), "可疑清單列出原因");
  ok((await post("/admin/scores", `kind=score&id=${botId}&action=approve`, AC2)).headers.get("location").includes("m=approved"), "放行可疑成績");
  ok((await (await get("/api/board?c=cpp&l=para&m=full&d=hard&p=all")).json()).some((r) => r.name === "機器人"), "放行後上排行榜");
  await post("/admin/scores", `kind=score&id=${botId}&action=unapprove`, AC2);
  ok(!(await (await get("/api/board?c=cpp&l=para&m=full&d=hard&p=all")).json()).some((r) => r.name === "機器人"), "取消放行後下榜");
  eq((await fetch(base + "/admin/scores", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", ...AC2 }, body: `kind=score&id=${orange}&action=hide`, redirect: "manual" })).headers.get("location"), "/admin?m=origin", "沒有 Origin 的標記要擋");
  ok((await (await get("/admin/news", AC2)).text()).includes("太空望遠鏡"), "管理頁看得到每日新聞");
  ok((await post("/admin/news", "date=2026-11-27&action=hide", AC2)).headers.get("location").includes("m=newshid"), "下架每日新聞");
  eq((await get("/api/news/2026-11-27")).status, 404, "下架後學生看不到");
  ok((await post("/admin/news", "date=2026-11-27&action=show", AC2)).headers.get("location").includes("m=newsshow"), "恢復上架");
  eq((await get("/api/news/2026-11-27")).status, 200, "恢復後看得到");
  ok((await post("/admin/news", `key=${NT}-3&action=hide`, AC2)).headers.get("location").includes("m=newshid"), "下架其中一篇");
  ok((await get(`/api/news/${NT}-3`)).status === 404 && (await get(`/api/news/${NT}-2`)).status === 200, "下架一篇不影響同一天的其他篇");
  {
    const t3 = { c: "en", l: "para", i: [`n:${NT}-3:0`] }, tx = (await (await get(`/api/news/${NT}-2`)).json()).paras[0].replace("story 2", "story 3");
    const ev3 = human([tx], { seed: 23 }).evs, r3 = replay({ texts: [tx], rule: "back", cat: "en", events: ev3, limitMs: null });
    eq((await postJ("/api/score", { cid: "e".repeat(24), name: "新題貓", c: "en", l: "para", m: "full", rule: "back", specs: [t3], events: ev3, ms: r3.sum.ms, speed: r3.sum.speed })).status, 400, "下架的新聞：一般模式也不收成績");
    ok(!(await (await get("/api/practice-news")).json()).some((n) => n.key === NT + "-3"), "下架的新聞：一般模式不會抽到");
  }
  ok(!(await (await fetch(base + "/api/news")).json()).list.some((n) => n.key === NT + "-3"), "列表也不顯示下架的那篇");
  ok((await post("/admin/news", `key=${NT}-3&action=show`, AC2)).headers.get("location").includes("m=newsshow"), "恢復那一篇");
  // 老師自訂題組
  ok((await (await get("/admin/sets", AC2)).text()).includes("新增題組"), "管理頁：自訂題組");
  const setForm = (o) => new URLSearchParams({ action: "create", ...o }).toString();
  const badSet = await (await post("/admin/sets", setForm({ title: "壞的", lang: "en", text: "Hello \u00e9t\u00e9 world" }), AC2)).text();
  ok(badSet.includes("鍵盤打不出來") && badSet.includes("Hello"), "英文有打不出來的字元：提醒、保留剛剛貼的內容");
  const setRes = await post("/admin/sets", setForm({ title: "英文 B3 L5", lang: "en", target: "", text: "The cat\u2019s \u201cbig\u201d day \u2014 fun.\n\nIt sat on the mat.\n---\nSecond story here." }), AC2);
  const setId = /id=([0-9A-Za-z]{6})/.exec(setRes.headers.get("location") || "")?.[1];
  ok(setRes.headers.get("location").includes("m=setok") && setId, "新增題組 " + setId);
  ok((await (await get("/admin/sets", AC2)).text()).includes("/t/" + setId), "題組列表有連結");
  ok((await post("/admin/sets", `id=${setId}&action=hide`, AC2)).headers.get("location").includes("m=sethid") && (await get("/api/set/" + setId)).status === 404, "收起來的題組學生打不開");
  ok((await post("/admin/sets", `id=${setId}&action=show`, AC2)).headers.get("location").includes("m=setshow") && (await get("/api/set/" + setId)).status === 200, "恢復題組");
  const qp = await (await get("/admin/quest", AC2)).text();
  ok(qp.includes("冒險模式") && qp.includes("宣告與輸入") && qp.includes("卡關") && qp.includes("Python"), "管理頁的冒險模式統計");
  ok(qp.includes("各商品擁有人數") && qp.includes("鍵盤圍巾") && qp.includes("程式書桌") && qp.includes("擴建：加寬到 20 格") && qp.includes("榻榻米"), "管理頁：各商品擁有人數（含新商品、擴建、牆紙地板）");
  ok((await get("/admin/quest?d=7", AC2)).status === 200 && !(await (await get("/admin/quest")).text()).includes("卡關"), "冒險模式統計：最近 7 天、要登入管理頁");
  await fetch(base + "/admin/logout", { method: "POST", headers: { ...O, ...AC2 }, redirect: "manual" });
  ok(!(await (await get("/admin", AC2)).text()).includes("上課檢查"), "管理登出");
  void host;
  // 冒險模式
  ok((await get("/video.js")).status === 200 && (await get("/mp4.js")).status === 200 && /media-src 'self' blob:/.test((await get("/quest")).headers.get("content-security-policy")), "縮時影片的程式與 CSP（blob 影片）");
  ok((await get("/quest")).status === 200 && (await fetch(base + "/adv", { redirect: "manual" })).headers.get("location") === "/quest" && (await get("/quest.js")).status === 200 && (await get("/battle.js")).status === 200 && (await get("/typebox.js")).status === 200 && (await get("/shared/items.js")).status === 200, "冒險模式的網頁");
  eq(await (await get("/api/quest")).json(), { login: false }, "沒登入：沒有冒險進度");
  const xAdvpost = (p, b, C = {}) => fetch(base + p, { method: "POST", headers: { "Content-Type": "application/json", ...C }, body: JSON.stringify(b) });
  const xFast = (id, seed = 5) => human(LEVELS.get(id).texts, { seed, gap: [45, 130], errRate: 0 }).evs;
  const xA0 = await (await xAdvpost("/api/quest/clear", { level: "cpp-1-1", rule: "back", events: xFast("cpp-1-1") })).json();
  ok(xA0.ok && xA0.stars === 3 && xA0.fish === 0, "沒登入也能玩第 1 章（不給小魚乾） " + JSON.stringify(xA0));
  eq((await xAdvpost("/api/quest/clear", { level: "cpp-2-1", rule: "back", events: xFast("cpp-2-1") })).status, 401, "第 2 章要登入");
  const xPy = await (await xAdvpost("/api/quest/clear", { level: "py-1-1", rule: "back", events: xFast("py-1-1") })).json();
  ok(xPy.ok && xPy.stars === 3, "Python 島第 1 章：沒登入也能玩");
  eq((await xAdvpost("/api/quest/clear", { level: "cpp-1-1", rule: "block", events: xFast("cpp-1-1") })).status, 400, "冒險模式也只收要倒退修");
  eq((await xAdvpost("/api/quest/clear", { level: "cpp-1-1", rule: "back", events: xFast("cpp-1-1").slice(0, 5) })).status, 400, "沒打完不算");
  const xAl3 = await fetch(base + "/auth/fake?sub=adv-1&email=adv@example.com", { redirect: "manual" });
  const XAV = { Cookie: "mt_sess=" + /mt_sess=([^;]+)/.exec(xAl3.headers.get("set-cookie"))[1] };
  eq((await xAdvpost("/api/quest/clear", { level: "cpp-1-2", rule: "back", events: xFast("cpp-1-2") }, XAV)).status, 400, "還沒解鎖的關卡不能打");
  const xA1 = await (await xAdvpost("/api/quest/clear", { level: "cpp-1-1", rule: "back", events: xFast("cpp-1-1") }, XAV)).json();
  ok(xA1.stars === 3 && xA1.fish === 30 && xA1.total === 30, "第一次三星：30 條小魚乾 " + JSON.stringify(xA1));
  const xA2 = await (await xAdvpost("/api/quest/clear", { level: "cpp-1-1", rule: "back", events: xFast("cpp-1-1", 9) }, XAV)).json();
  ok(xA2.fish === FISH.replay && xA2.total === 30 + FISH.replay, "重打：少少的小魚乾");
  const xSlow = human(LEVELS.get("cpp-1-1").texts, { seed: 3, gap: [70, 260], errRate: 0.2 }).evs;
  const xA3 = await (await xAdvpost("/api/quest/clear", { level: "cpp-1-1", rule: "back", events: xSlow }, XAV)).json();
  ok(xA3.ok && xA3.stars < 3, "打得比較差：星星不會變少，也不會多拿");
  const xBotev = human(LEVELS.get("cpp-1-1").texts, { gap: [3, 6], errRate: 0 }).evs;
  const xA4 = await (await xAdvpost("/api/quest/clear", { level: "cpp-1-1", rule: "back", events: xBotev }, XAV)).json();
  ok(xA4.flagged && xA4.stars === 0 && xA4.fish === 0, "可疑的打字：不算過關、沒有小魚乾");
  for (const id of ["cpp-1-2", "cpp-1-3", "cpp-1-4"]) await xAdvpost("/api/quest/clear", { level: id, rule: "back", events: xFast(id) }, XAV);
  const xA5 = await (await xAdvpost("/api/quest/clear", { level: "cpp-1-5", rule: "back", events: xFast("cpp-1-5") }, XAV)).json();
  ok(xA5.stars === 3 && xA5.drops[0] === "back-cout" && xA5.fish === 50, "打倒第 1 章 Boss：掉落 cout 斗篷＋50 條 " + JSON.stringify(xA5));
  const xSt = await (await fetch(base + "/api/quest", { headers: XAV })).json();
  ok(xSt.login && xSt.stars["cpp-1-5"] === 3 && xSt.owned.includes("back-cout") && xSt.fish === xA5.total, "冒險進度");
  // 冒險模式：地圖人數、排行榜（API）
  {
    const cr = await (await fetch(base + "/api/quest/crowd", { headers: XAV })).json();
    ok(cr.levels["cpp-1-1"] >= 1 && cr.chapters["cpp-1"] >= 1 && cr.mine["cpp-1-1"] === 1, "地圖人數（API）：過關人數、章人數、我的名次 " + JSON.stringify(cr).slice(0, 200));
    const lb = await (await fetch(base + "/api/quest/board?type=level&level=cpp-1-1&p=week", { headers: XAV })).json();
    ok(lb.rows.length === 1 && lb.rows[0].me && lb.me.rank === 1 && lb.rows[0].acc >= 0.9 && !("uid" in lb.rows[0]), "成績榜（API）：過關馬上上榜、可疑的不算 " + JSON.stringify(lb.rows));
    const pb = await (await fetch(base + "/api/quest/board?type=progress&island=cpp&p=week", { headers: XAV })).json();
    ok(pb.me && pb.me.stars === 15 && pb.rows[0].me, "進度榜（API）：本週新拿到的星星 " + JSON.stringify(pb.me));
    ok((await (await get("/api/quest/board?type=progress&island=all&p=all")).json()).me === null, "排行榜（API）：沒登入沒有名次");
    eq([(await get("/api/quest/board?type=level&level=nope")).status, (await get("/api/quest/board?island=mars")).status], [404, 404], "排行榜（API）：不存在的關卡、島");
    eq((await get("/quest?map=cpp-4")).status, 200, "冒險地圖網址 /quest?map=章");
  }

  eq((await xAdvpost("/api/quest/buy", { item: "hat-crown" }, XAV)).status, 400, "Boss 掉落的裝扮不能買");
  eq((await xAdvpost("/api/quest/wear", { outfit: { hat: "hat-cap" } }, XAV)).status, 400, "沒買的不能穿");
  const xB1 = await (await xAdvpost("/api/quest/buy", { item: "hat-cap" }, XAV)).json();
  ok(xB1.ok && xB1.fish === xSt.fish - ITEM.get("hat-cap").price && xB1.owned.includes("hat-cap"), "用小魚乾買帽子");
  eq((await xAdvpost("/api/quest/buy", { item: "hat-cap" }, XAV)).status, 400, "已經有的不能再買");
  const xW1 = await (await xAdvpost("/api/quest/wear", { outfit: { hat: "hat-cap", back: "back-cout" } }, XAV)).json();
  eq(xW1.outfit, { fur: "fur-orange", hat: "hat-cap", back: "back-cout" }, "換裝");
  eq((await (await fetch(base + "/api/quest", { headers: XAV })).json()).outfit, xW1.outfit, "裝扮有存起來");
  { const q = await (await fetch(base + "/api/quest", { headers: XAV })).json(); eq([q.main, q.cats], ["fur-orange", { "fur-orange": { hat: "hat-cap", back: "back-cout" } }], "每隻貓的裝扮（API）"); }
  eq((await xAdvpost("/api/quest/wear", { cat: "fur-gray", outfit: { hat: "hat-cap" } }, XAV)).status, 400, "沒有的貓不能換裝（API）");
  let xPoor = 0; for (let k = 0; k < 20; k++) { const r = await xAdvpost("/api/quest/buy", { item: ["fur-black", "fur-white", "face-shades", "neck-red", "neck-blue", "fur-gray", "fur-cream", "hat-fisher"][k % 8] }, XAV); if (r.status === 400) xPoor++; }
  ok(xPoor > 0, "小魚乾不夠就買不了");
  ok((await (await fetch(base + "/api/quest", { headers: XAV })).json()).fish >= 0, "小魚乾不會變負的");
  // 貓窩：家具目錄、購買、擺設
  {
    const { DEN, DEN_ITEM, ROOM, PX, artH, unlockedOf, layoutError, findPath, floorBlocked } = await import("../shared/den.js");
    ok(new Set(DEN.map((x) => x.id)).size === DEN.length && DEN.every((x) => x.id.startsWith("den-") && x.name && x.how), "貓窩：家具 id 不重複、以 den- 開頭、有名稱和取得方式");
    for (const it of DEN) {
      ok(Number.isInteger(it.w) && Number.isInteger(it.h) && it.w > 0 && it.h > 0 && ["floor", "wall"].includes(it.zone), `${it.id}：大小與位置`);
      ok(it.art.length % PX === 0 && it.art.every((r) => r.length === it.w * PX && [...r].every((c) => c === "." || it.pal[c])), `${it.id}：像素圖格式`);
      ok(artH(it) >= it.h && (it.zone === "floor" ? ROOM.wall + it.h - artH(it) >= 0 : artH(it) === it.h && it.h <= ROOM.wall), `${it.id}：圖的高度放得進房間`);
      ok(it.learn || it.from ? !("price" in it) : Number.isInteger(it.price) && it.price >= 20 && it.price <= 400, `${it.id}：學習家具、世界 Boss 限定不能買，其他 20～400 條小魚乾`);
      if (it.from) ok(it.from.startsWith("event:") ? GOALS.some((g) => g.item === it.id) : it.from.startsWith("boss:") && BOSS.get(it.from.slice(5))?.item === it.id, `${it.id}：世界 Boss 限定家具對得上`);
      if (it.slots) ok(it.slots.every(([x, y]) => x >= 0 && y >= 0 && x + it.slotSize[0] <= it.w * PX && y + it.slotSize[1] <= it.art.length), `${it.id}：書、獎盃、剪報的位置在圖裡面`);
    }
    ok(DEN.filter((x) => !x.learn).length >= 8 && ["den-books", "den-trophy", "den-news"].every((id) => DEN_ITEM.get(id)?.learn), "貓窩：3 件學習家具、8 件以上商店家具");
    eq([unlockedOf({ books: [], trophies: [], news: 2 }), unlockedOf({ books: ["cpp-1"], trophies: ["cpp-1-5"], news: 3 })], [[], ["den-books", "den-trophy", "den-news"]], "貓窩：學習家具的解鎖條件");
    // 貓找路
    {
      const step1 = (p, from) => p.every((k, i) => { const q = i ? p[i - 1] : from; return Math.abs(k.tx - q.tx) + Math.abs(k.ty - q.ty) === 1; });
      const wall = new Set(["5,3", "5,4", "5,5", "5,6"]), bl = (x, y) => wall.has(x + "," + y);
      const p1 = findPath({ tx: 3, ty: 4 }, { tx: 7, ty: 4 }, bl);
      ok(p1 && step1(p1, { tx: 3, ty: 4 }) && p1.every((k) => !bl(k.tx, k.ty)) && p1.at(-1).tx === 7 && p1.at(-1).ty === 4, "貓找路：繞過擋住的格子 " + JSON.stringify(p1));
      eq(p1.length, 10, "貓找路：走最短的路");
      ok(p1.every((k) => k.ty >= ROOM.wall && k.ty < ROOM.h && k.tx >= 0 && k.tx < ROOM.w), "貓找路：只走地板");
      eq(findPath({ tx: 3, ty: 4 }, { tx: 7, ty: 4 }, (x, y) => x === 5), null, "貓找路：整排擋住就走不到");
      eq(findPath({ tx: 3, ty: 4 }, { tx: 7, ty: 4 }, (x, y) => x === 7 && y === 4), null, "貓找路：終點被佔住就走不到");
      eq(findPath({ tx: 3, ty: 4 }, { tx: 3, ty: 1 }, () => false), null, "貓找路：牆上走不到");
      eq(findPath({ tx: 3, ty: 4 }, { tx: 3, ty: 4 }, () => false), [], "貓找路：已經在那裡");
      const res = new Set(["4,4", "4,5", "3,5", "4,3"]), p2 = findPath({ tx: 3, ty: 4 }, { tx: 6, ty: 4 }, (x, y) => res.has(x + "," + y));
      ok(p2 && step1(p2, { tx: 3, ty: 4 }) && !p2.some((k) => res.has(k.tx + "," + k.ty)), "貓找路：不會踩到別隻貓預定的格子 " + JSON.stringify(p2));
      const fb = floorBlocked([{ id: "den-box", x: 0, y: 6 }, { id: "den-rug", x: 4, y: 5 }, { id: "den-cushion", x: 9, y: 7 }, { id: "den-window", x: 4, y: 0 }, { id: "den-tower", x: 7, y: 3 }]);
      eq([...fb].sort(), ["0,6", "1,6", "7,3", "8,3"], "貓找路：紙箱、貓跳台擋路，地毯、坐墊可以走過去，牆上的不算");
      const lay = [{ id: "den-books", x: 0, y: 3 }, { id: "den-trophy", x: 3, y: 3 }, { id: "den-tower", x: 6, y: 3 }, { id: "den-box", x: 8, y: 3 }];
      const fb2 = floorBlocked(lay), p3 = findPath({ tx: 0, ty: 7 }, { tx: 11, ty: 3 }, (x, y) => fb2.has(x + "," + y));
      ok(p3 && !p3.some((k) => fb2.has(k.tx + "," + k.ty)), "貓找路：靠牆一排家具也繞得過去");
    }
    const all = new Set(DEN.map((x) => x.id));
    eq([layoutError([{ id: "den-window", x: 0, y: 0 }, { id: "den-clock", x: 2, y: 2 }], all), layoutError([{ id: "den-clock", x: 0, y: 3 }], all), layoutError([{ id: "den-window", x: 0, y: 2 }], all)], ["", "「掛鐘」要掛在牆上", "「窗戶」要掛在牆上"], "貓窩：牆上的家具只能掛牆上");
    eq(await (await get("/api/quest/den")).json(), { login: false }, "貓窩：沒登入");
    eq((await xAdvpost("/api/quest/den/save", { layout: [] })).status, 401, "貓窩：沒登入不能存");
    const dLg = await fetch(base + "/auth/fake?sub=den-1&email=den@example.com", { redirect: "manual" });
    const DV = { Cookie: "mt_sess=" + /mt_sess=([^;]+)/.exec(dLg.headers.get("set-cookie"))[1] };
    const dGet = async () => (await fetch(base + "/api/quest/den", { headers: DV })).json();
    const d0 = await dGet();
    ok(d0.login && d0.fish === 0 && d0.owned.length === 0 && d0.unlocked.length === 0 && d0.layout.length === 0 && d0.books.length === 0 && d0.news === 0, "貓窩：一開始是空的 " + JSON.stringify(d0));
    eq(d0.cats, ["fur-orange"], "貓窩：一開始只有一隻橘貓");
    const dBuy0 = await xAdvpost("/api/quest/den/buy", { item: "den-box" }, DV);
    ok(dBuy0.status === 400 && (await dBuy0.json()).error.includes("不夠"), "貓窩：小魚乾不夠買不了");
    await xAdvpost("/api/quest/clear", { level: "cpp-1-1", rule: "back", events: xFast("cpp-1-1") }, DV);
    eq((await xAdvpost("/api/quest/den/buy", { item: "den-books" }, DV)).status, 400, "貓窩：學習家具不能買");
    eq((await xAdvpost("/api/quest/den/buy", { item: "hat-cap" }, DV)).status, 400, "貓窩：裝扮不能用這裡買");
    const dB1 = await (await xAdvpost("/api/quest/den/buy", { item: "den-box" }, DV)).json();
    ok(dB1.ok && dB1.fish === 30 - DEN_ITEM.get("den-box").price && dB1.owned.includes("den-box"), "貓窩：買紙箱 " + JSON.stringify(dB1));
    eq((await xAdvpost("/api/quest/den/buy", { item: "den-box" }, DV)).status, 400, "貓窩：已經有的不能再買");
    const dSave = async (layout) => xAdvpost("/api/quest/den/save", { layout }, DV);
    const dS1 = await (await dSave([{ id: "den-box", x: 0, y: 3 }])).json();
    ok(dS1.ok && JSON.stringify(dS1.layout) === JSON.stringify([{ id: "den-box", x: 0, y: 3 }]), "貓窩：存擺設");
    eq((await dGet()).layout, [{ id: "den-box", x: 0, y: 3 }], "貓窩：擺設有存起來");
    eq((await dSave([{ id: "den-box", x: 11, y: 5 }])).status, 400, "貓窩：超出房間不行");
    eq((await dSave([{ id: "den-box", x: 0, y: 8 }])).status, 400, "貓窩：超出房間下面不行");
    eq((await dSave([{ id: "den-box", x: -1, y: 4 }])).status, 400, "貓窩：負的座標不行");
    eq((await dSave([{ id: "den-box", x: 0.5, y: 4 }])).status, 400, "貓窩：座標要是整數");
    eq((await dSave([{ id: "den-box", x: 0, y: 1 }])).status, 400, "貓窩：地板家具不能掛牆上");
    eq((await dSave([{ id: "den-cushion", x: 4, y: 4 }])).status, 400, "貓窩：沒買的不能擺");
    eq((await dSave([{ id: "den-books", x: 4, y: 4 }])).status, 400, "貓窩：還沒解鎖的學習家具不能擺");
    eq((await dSave([{ id: "den-nope", x: 4, y: 4 }])).status, 400, "貓窩：沒有這個家具");
    eq((await dSave([{ id: "den-box", x: 0, y: 3 }, { id: "den-box", x: 4, y: 4 }])).status, 400, "貓窩：同一件不能擺兩個");
    eq((await dSave(Array.from({ length: 31 }, () => ({ id: "den-box", x: 0, y: 3 })))).status, 400, "貓窩：最多 30 件");
    eq((await dSave("nope")).status, 400, "貓窩：格式不對");
    for (const id of ["cpp-1-2", "cpp-1-3", "cpp-1-4", "cpp-1-5"]) await xAdvpost("/api/quest/clear", { level: id, rule: "back", events: xFast(id) }, DV);
    const d1 = await dGet();
    ok(d1.books.includes("cpp-1") && d1.trophies.includes("cpp-1-5") && d1.unlocked.includes("den-books") && d1.unlocked.includes("den-trophy") && !d1.unlocked.includes("den-news") && d1.news === 0, "貓窩：打倒第 1 章 Boss，書櫃多一本書、獎盃架多一座獎盃 " + JSON.stringify(d1));
    ok(!d1.books.includes("cpp-2") && d1.trophies.length === 1, "貓窩：沒打倒的章不算");
    const dF = await (await xAdvpost("/api/quest/buy", { item: "fur-gray" }, DV)).json();
    ok(dF.ok && dF.owned.includes("fur-gray"), "貓窩：用小魚乾買灰貓毛色");
    eq((await dGet()).cats, ["fur-orange", "fur-gray"], "貓窩：買了毛色就多一隻貓");
    ok(!(await dGet()).owned.includes("fur-gray"), "貓窩：毛色不算家具");
    const dB2 = await (await xAdvpost("/api/quest/den/buy", { item: "den-cushion" }, DV)).json();
    ok(dB2.ok && dB2.owned.includes("den-cushion"), "貓窩：買坐墊");
    eq((await dSave([{ id: "den-box", x: 0, y: 3 }, { id: "den-cushion", x: 1, y: 3 }])).status, 400, "貓窩：家具重疊不行");
    eq((await dSave([{ id: "den-books", x: 4, y: 4 }, { id: "den-trophy", x: 6, y: 4 }])).status, 400, "貓窩：學習家具也不能重疊");
    const good = [{ id: "den-box", x: 0, y: 3 }, { id: "den-cushion", x: 2, y: 3 }, { id: "den-books", x: 4, y: 3 }, { id: "den-trophy", x: 7, y: 3 }];
    const dS2 = await (await dSave(good)).json();
    ok(dS2.ok && dS2.layout.length === 4, "貓窩：擺學習家具和買來的家具");
    eq((await dGet()).layout, good, "貓窩：重新讀取擺設一樣");
    eq((await xAdvpost("/api/quest/den/save", { layout: good })).status, 401, "貓窩：別人（沒登入）不能改");
    ok(!(await (await fetch(base + "/api/quest/den", { headers: XAV })).json()).owned.includes("den-box"), "貓窩：每個人的家具分開");
    ok((await get("/den.js")).status === 200 && (await get("/den-cats.js")).status === 200 && (await get("/shared/den.js")).status === 200 && (await (await get("/quest")).text()).includes('id="goDen"'), "貓窩：前端程式與按鈕");
  }
  // 世界 Boss
  {
    const bGet = async (C = {}) => (await fetch(base + "/api/boss", { headers: C })).json();
    const bHit = (piece, events, C = {}, extra = {}) => xAdvpost("/api/boss/hit", { piece, rule: "back", events, ...extra }, C);
    const s0 = await bGet();
    const theme = s0.boss.theme, ps = piecesOf(theme), pc = ps.reduce((a, p) => (p.chars < a.chars ? p : a));
    ok(!s0.login && s0.boss.name && s0.boss.art.length === 14 && !("me" in s0) && s0.top.length === 0 && s0.end - s0.start === 7 * 86400000, "世界 Boss：沒登入也看得到血條和排行 " + JSON.stringify(s0).slice(0, 200));
    eq([s0.hp, s0.left, s0.defeated], [baseHp(0, theme), baseHp(0, theme), false], "世界 Boss：上週沒人打字，血量用下限人數算");
    ok((await get("/shared/boss.js")).status === 200, "世界 Boss：前端程式");
    eq((await bHit(pc.id, human(pc.texts, { seed: 1, gap: [45, 130], errRate: 0 }).evs)).status, 401, "世界 Boss：沒登入不能打");
    const bl = async (sub) => ({ Cookie: "mt_sess=" + /mt_sess=([^;]+)/.exec((await fetch(base + `/auth/fake?sub=${sub}`, { redirect: "manual" })).headers.get("set-cookie"))[1] });
    const B1 = await bl("boss-1"), B2 = await bl("boss-2");
    await fetch(base + "/api/me/nick", { method: "POST", headers: { ...B1, "Content-Type": "application/json" }, body: JSON.stringify({ nick: "打王貓" }) });
    const ev = (seed) => human(pc.texts, { seed, gap: [45, 130], errRate: 0 }).evs;
    const h1 = await (await bHit(pc.id, ev(1), B1)).json();
    ok(h1.ok && h1.counted && !h1.flagged && h1.bonus === 1.5 && h1.dmg === damageOf({ correct: pc.chars, acc: 1 }) && h1.fish === BOSS_FISH.hit && h1.today === 1, "世界 Boss：出擊造成傷害 " + JSON.stringify({ ...h1, state: 0 }));
    eq(h1.state.left, s0.hp - h1.dmg, "世界 Boss：共用血條扣血");
    ok(h1.state.me.dmg === h1.dmg && h1.state.me.rank === 1 && h1.state.top[0].name === "打王貓" && h1.state.top[0].me && h1.state.recent[0].dmg === h1.dmg, "世界 Boss：我的傷害、排行、最近的攻擊");
    const hb = await (await bHit(pc.id, human(pc.texts, { gap: [3, 6], errRate: 0 }).evs, B1)).json();
    ok(hb.ok && hb.flagged && hb.dmg === 0 && hb.fish === 0 && hb.today === 1 && hb.state.left === h1.state.left, "世界 Boss：驗算可疑不扣血、不算次數");
    eq((await bHit(pc.id, ev(2).slice(0, 3), B1)).status, 400, "世界 Boss：沒打完不收");
    eq((await bHit("q:nope:0", ev(2), B1)).status, 400, "世界 Boss：不是這週主題的文字不收");
    eq((await bHit(pc.id, ev(2), B1, { rule: "block" })).status, 400, "世界 Boss：只收要倒退修");
    eq((await bGet()).left, h1.state.left, "世界 Boss：驗算失敗的都沒扣血");
    let hk; for (let k = 0; k < DAILY_CAP - 1; k++) hk = await (await bHit(pc.id, ev(10 + k), B1)).json();
    ok(hk.counted && hk.today === DAILY_CAP, "世界 Boss：每天前 " + DAILY_CAP + " 次算傷害");
    const ho = await (await bHit(pc.id, ev(30), B1)).json();
    ok(ho.ok && !ho.counted && ho.over && ho.dmg === 0 && ho.raw > 0 && ho.fish === 0 && ho.state.left === hk.state.left, "世界 Boss：超過次數還能打，但不扣血、沒有小魚乾");
    const h2 = await (await bHit(pc.id, ev(40), B2)).json();
    ok(h2.counted && h2.dmg > 0 && h2.state.players === 2 && h2.state.top[1].name === "（還沒取暱稱）", "世界 Boss：第二個人一起打");
    const vb = await (await xAdvpost("/api/vlink", { kind: "boss", piece: pc.id, rule: "back", events: ev(1) }, B1)).json();
    const vbd = await (await get("/api/vlink/" + vb.id)).json();
    ok(vb.ok && vbd.scene === "battle" && vbd.boss.name === s0.boss.name && vbd.texts.join("") === pc.texts.join(""), "世界 Boss：出擊也能做縮時影片");
    // 管理頁
    const bal = await fetch(base + "/admin/login", { method: "POST", headers: O, body: "password=pw", redirect: "manual" });
    const BA = { Cookie: "mt_admin=" + /mt_admin=([^;]+)/.exec(bal.headers.get("set-cookie"))[1] };
    const bp = await (await get("/admin/boss", BA)).text();
    ok(bp.includes("世界 Boss") && bp.includes(s0.boss.name) && bp.includes("打王貓") && bp.includes("血量倍率"), "世界 Boss：管理頁");
    eq((await get("/admin/boss")).status, 200, "世界 Boss：管理頁沒登入只有登入表單");
    ok(!(await (await get("/admin/boss")).text()).includes("打王貓"), "世界 Boss：管理頁沒登入看不到排行");
    const hpNow = (await bGet()).hp;
    ok((await post("/admin/boss", "action=mult&value=2", BA)).headers.get("location").includes("m=bossmult"), "世界 Boss：調血量倍率");
    eq((await bGet()).hp, hpNow * 2, "世界 Boss：倍率馬上生效");
    ok((await post("/admin/boss", "action=mult&value=50", BA)).headers.get("location").includes("m=bad"), "世界 Boss：倍率超出範圍不收");
    ok((await fetch(base + "/admin/boss", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", ...BA }, body: "action=mult&value=3", redirect: "manual" })).headers.get("location").includes("m=origin"), "世界 Boss：沒有 Origin 不能改");
    await post("/admin/boss", "action=mult&value=1", BA);
    eq((await bGet()).hp, hpNow, "世界 Boss：倍率改回 1");
    // 打倒：管理員把血量設成只剩一點點，下一擊就打倒
    const st1 = await bGet(B1), dealt = st1.hp - st1.left, fish1 = (await (await fetch(base + "/api/quest", { headers: B1 })).json()).fish;
    ok((await post("/admin/boss", `action=hp&value=${dealt + 5}`, BA)).headers.get("location").includes("m=bosshp"), "世界 Boss：手動設定血量");
    eq((await bGet()).left, 5, "世界 Boss：手動血量馬上生效");
    const hkill = await (await bHit(pc.id, ev(50), B2)).json();
    ok(hkill.killed && hkill.dmg === 5 && hkill.state.defeated && hkill.state.left === 0, "世界 Boss：最後一擊打倒（只扣到 0） " + JSON.stringify({ ...hkill, state: 0 }));
    const item = s0.boss.item.id, isOutfit = !!ITEM.get(item);
    const st2 = await bGet(B1), q2 = await (await fetch(base + "/api/quest", { headers: B1 })).json(), d2 = await (await fetch(base + "/api/quest/den", { headers: B1 })).json();
    ok(st2.rewards.length === 1 && st2.rewards[0].rank === 1 && st2.rewards[0].fish === BOSS_FISH.clear + BOSS_FISH.top[0] && st2.rewards[0].item.id === item, "世界 Boss：第 1 名的獎勵 " + JSON.stringify(st2.rewards));
    eq(q2.fish, fish1 + BOSS_FISH.clear + BOSS_FISH.top[0], "世界 Boss：小魚乾已經發了");
    ok(isOutfit ? q2.owned.includes(item) : d2.owned.includes(item), "世界 Boss：拿到限定" + (isOutfit ? "裝扮" : "家具"));
    const r2 = (await bGet(B2)).rewards;
    ok(r2.length === 1 && r2[0].rank === 2 && r2[0].fish === BOSS_FISH.clear + BOSS_FISH.top[1], "世界 Boss：第 2 名的獎勵");
    const hlate = await (await bHit(pc.id, ev(60), B2)).json();
    ok(hlate.ok && hlate.late && hlate.dmg === 0 && !hlate.killed, "世界 Boss：打倒之後再打不扣血");
    await post("/admin/boss", "action=hp&value=1", BA);
    await bGet(B1); await bGet(B2);
    eq((await (await fetch(base + "/api/quest", { headers: B1 })).json()).fish, q2.fish, "世界 Boss：獎勵只發一次（血量再改也不會重發）");
    eq((await bGet(B1)).rewards.length, 1, "世界 Boss：獎勵通知只有一筆");
    eq((await xAdvpost("/api/boss/seen", {})).status, 401, "世界 Boss：沒登入不能收下");
    ok((await (await xAdvpost("/api/boss/seen", {}, B1)).json()).ok && (await bGet(B1)).rewards.length === 0 && (await bGet(B2)).rewards.length === 1, "世界 Boss：收下後通知就不見（別人的還在）");
    ok((await (await get("/admin/boss", BA)).text()).includes("2 人"), "世界 Boss：管理頁看得到發了幾個人");
    ok((await post("/admin/boss", "action=hp&value=", BA)).headers.get("location").includes("m=bosshpclear"), "世界 Boss：取消手動血量");
    ok((await bGet()).defeated, "世界 Boss：打倒了就一直是打倒");
    ok((await (await get("/privacy")).text()).includes("世界 Boss"), "世界 Boss：隱私權政策有寫");
  }
  // 每日新聞
  const nList = await (await fetch(base + "/api/news", { headers: XAV })).json();
  ok(nList.today === twDate() && nList.list.some((n) => n.date === "2026-11-27") && nList.list.every((n) => n.date <= nList.today), "每日新聞列表（不含未來的日期）");
  eq([monthWeeks("2026-12")[0].join(), monthWeeks("2026-12").length, monthWeeks("2026-12").flat().filter(Boolean).length, monthWeeks("2028-02").flat().filter(Boolean).length, monthWeeks("2026-02").length], [",,2026-12-01,2026-12-02,2026-12-03,2026-12-04,2026-12-05", 5, 31, 29, 4], "新聞月曆：週日開頭、天數、閏年");
  {
    const L = [{ key: "a", title: "太空裡的修理工", topic: "太空站" }, { key: "b", title: "機器人比賽", topic: "ＡＩ" }], N = { a: { paras: ["A long spacewalk in the rain near a station."], vocab: [{ w: "repair", zh: "修理" }] }, b: { paras: ["The train is fast. It costs $5 (cheap)."], vocab: [] } };
    const f = (q, full) => searchNews(L, q, full, (k) => N[k]).map((h) => h.key).join();
    eq([f("太空"), f("space"), f("space", true), f("RAIN", true), f("walk", true), f("太空 repair", true), f("太空 train", true), f("ai"), f("  "), f("$5 (", true), f(".*", true)], ["a", "", "a", "a", "", "a", "", "b", "", "b", ""], "新聞搜尋：標題、全文、英文字首、多個詞、全形半形、特殊符號");
    ok(newsTerms("a b c d e f g h").length === 6 && newsTerms("x".repeat(500))[0].source.length < 70, "新聞搜尋：字數和詞數有上限");
    const s0 = await (await get("/api/news/search?q=" + encodeURIComponent("太空望遠鏡"))).json(), s1 = await (await get("/api/news/search?full=1&q=quasar")).json();
    ok(s0.hits.some((h) => h.key === "2026-11-27") && s1.hits.some((h) => h.key === "2026-11-27") && !(await (await get("/api/news/search?q=quasar")).json()).hits.length, "新聞搜尋 API：標題、全文");
    eq((await (await get("/api/news/search")).json()).hits, [], "新聞搜尋：沒有輸入字");
  }
  eq([addMonth("2026-12", 1), addMonth("2027-01", -1), addMonth("2026-11", 1)], ["2027-01", "2026-12", "2026-12"], "新聞月曆：跨年換月");
  const nDay = await (await get("/api/news/2026-11-27")).json();
  ok(nDay.paras.length >= 2 && nDay.vocab.length >= 5 && nDay.sources[0].url.startsWith("https://"), "讀一天的新聞");
  eq((await get("/api/news/2099-01-01")).status, 404, "未來或不存在的日期");
  const nLv = withSegs(newsLevel(nDay)), nEv = human(nLv.segs[0], { seed: 4, gap: [45, 120], errRate: 0 }).evs;
  // 分段的關卡：一段一段打（沒登入時，前面幾段的成績由瀏覽器帶著）
  const playSegs = async (lv, C, seed = 4, gap = [45, 120]) => {
    const prior = []; let r;
    for (let k = 0; k < lv.segs.length; k++) {
      r = await (await xAdvpost("/api/quest/clear", { level: lv.id, rule: "back", seg: k, prior, events: human(lv.segs[k], { seed: seed + k, gap, errRate: 0 }).evs }, C)).json();
      if (r.part) prior.push(r.part);
    }
    return r;
  };
  // 限時活動：點燈、每天每關一盞、全站目標的禮物
  {
    const XL = (k) => EVENT_LEVELS.get(`${EVENT.id}-${k}`), day = 86400000;
    const ev0 = await (await get("/api/event")).json();
    ok(ev0.open && ev0.lights === 0 && ev0.me === null && ev0.goals.length === GOALS.length && ev0.goals.every((g) => !g.done), "限時活動：沒登入也看得到樹");
    const g0 = await playSegs(XL(1));
    ok(g0.ok && g0.stars === 3 && !g0.event && (await (await get("/api/event")).json()).lights === 0, "限時活動：沒登入能玩，不點燈");
    const lg = await fetch(base + "/auth/fake?sub=xmas-1&email=xmas@example.com", { redirect: "manual" });
    const C = { Cookie: "mt_sess=" + /mt_sess=([^;]+)/.exec(lg.headers.get("set-cookie"))[1] };
    const evOf = async () => (await fetch(base + "/api/event", { headers: C })).json(), qOf = async () => (await fetch(base + "/api/quest", { headers: C })).json();
    const boss = XL(5);
    eq((await xAdvpost("/api/quest/clear", { level: boss.id, rule: "back", seg: 0, events: human(boss.segs[0], { seed: 3, gap: [45, 120], errRate: 0 }).evs }, C)).status, 400, "限時活動：Boss 要先過任意 2 關");
    const g1 = await playSegs(XL(1), C), g1b = await playSegs(XL(1), C, 17);
    eq([g1.event.added, g1.event.lights, g1.event.mine, g1b.event.added, g1b.event.lights], [true, 1, 1, false, 1], "限時活動：同一天同一關只點一盞燈");
    const g2 = await (await xAdvpost("/api/quest/clear", { level: XL(2).id, rule: "back", seg: 0, events: zhEvents(XL(2).texts[0]) }, C)).json();
    ok(g2.ok && g2.stars > 0 && g2.event.lights === 2, "限時活動：中文關卡 " + JSON.stringify(g2).slice(0, 200));
    for (const k of [3, 4]) { const g = await playSegs(XL(k), C, 20 + k); ok(g.ok && g.stars > 0 && g.event.mine === k, `限時活動：第 ${k} 關（程式）`); }
    const g5 = await playSegs(boss, C, 50);
    ok(g5.stars === 3 && g5.drops.includes(boss.drop) && g5.event.lights === 5 && !g5.event.gifts.length, "限時活動：打倒 Boss 拿到聖誕帽");
    // 直接在資料庫補幾天的紀錄，把燈數推到目標
    const { DatabaseSync } = await import("node:sqlite"), db = new DatabaseSync(path.join(dir, "t.db"));
    const uid = db.prepare("SELECT id FROM users WHERE sub LIKE '%xmas-1'").get().id, add = db.prepare("INSERT INTO adv_runs (ts, user_id, level, stars, speed, acc, ms, fish, flag) VALUES (?,?,?,?,30,1,9999,0,?)");
    add.run(Date.now() - day, uid, XL(1).id, 0, ""); add.run(Date.now() - day, uid, XL(1).id, 3, "fast"); add.run(Date.now() - day, uid, "cpp-1-1", 3, "");
    eq((await evOf()).lights, 5, "限時活動：沒過關、可疑、別的關卡都不算燈");
    const fish0 = (await qOf()).fish;
    for (let d = 1; d <= 3; d++) for (let k = 1; k <= 5; k++) add.run(Date.now() - d * day, uid, XL(k).id, 1, "");
    const q1 = await qOf(), q2 = await qOf();
    ok(q1.gifts?.length === 1 && q1.fish === fish0 + GOALS[0].fish && !q2.gifts && q2.fish === q1.fish, "限時活動：到 20 盞發小魚乾，只發一次");
    for (let d = 4; d <= 20; d++) for (let k = 1; k <= 5; k++) add.run(Date.now() - d * day, uid, XL(k).id, 1, "");
    const g6 = await playSegs(XL(1), C, 61), q3 = await qOf(), den3 = await (await fetch(base + "/api/quest/den", { headers: C })).json();
    ok(g6.event.gifts.length === 2 && !g6.event.added && q3.owned.includes("hat-antler") && den3.owned.includes("den-xmastree"), "限時活動：50、100 盞的裝扮和家具都拿到");
    const e9 = await evOf();
    ok(e9.lights === 105 && e9.people === 1 && e9.goals.every((g) => g.done) && e9.top[0].me && e9.top[0].n === 105 && e9.me.lights === 105, "限時活動：排行與目標");
    const lg2 = await fetch(base + "/auth/fake?sub=xmas-2&email=xmas2@example.com", { redirect: "manual" }), C2 = { Cookie: "mt_sess=" + /mt_sess=([^;]+)/.exec(lg2.headers.get("set-cookie"))[1] };
    ok(!(await (await fetch(base + "/api/quest", { headers: C2 })).json()).gifts, "限時活動：沒點過燈的人沒有禮物");
    ok((await playSegs(XL(1), C2, 71)).event.gifts.length === 3, "限時活動：晚加入的人點一盞就拿到已達成的禮物");
    ok((await (await fetch(base + "/api/me/quest", { headers: C })).text()).includes(XL(1).name), "限時活動：我的紀錄有關卡名稱");
    db.close();
  }
  // 帶版本號的檔案可以一直留在瀏覽器；沒帶、版本不對的照舊
  {
    const cc = async (p) => (await get(p)).headers.get("cache-control") || "";
    ok((await cc("/shared/vocab.js?v=abc1234")).includes("immutable") && !(await cc("/shared/vocab.js")).includes("immutable") && !(await cc("/shared/vocab.js?v=old")).includes("immutable") && (await cc("/quest?v=abc1234")) === "no-store", "快取：只有網址帶著目前版本號的檔案可以長期快取");
  }
  ok(nLv.segs.length >= 2, "每日新聞會分段（" + nLv.chars + " 字，" + nLv.segs.length + " 段）");
  const nA = await playSegs(nLv);
  ok(nA.ok && nA.stars === 3 && nA.fish === 0, "沒登入也能打每日新聞（沒有小魚乾）");
  const nS0 = await (await xAdvpost("/api/quest/clear", { level: nLv.id, rule: "back", seg: 0, events: nEv }, XAV)).json();
  ok(nS0.ok && nS0.saved && nS0.seg === 0 && nS0.segs === nLv.segs.length && nS0.stars === undefined, "打完第 1 段：存檔，還沒結算");
  eq((await (await fetch(base + "/api/quest", { headers: XAV })).json()).segs[nLv.id], 1, "冒險進度記得打到第幾段");
  eq((await xAdvpost("/api/quest/clear", { level: nLv.id, rule: "back", seg: nLv.segs.length - 1, events: human(nLv.segs[nLv.segs.length - 1], { seed: 9, gap: [45, 120], errRate: 0 }).evs }, XAV)).status, nLv.segs.length > 2 ? 400 : 200, "中間的段落沒打不能結算");
  eq((await xAdvpost("/api/quest/clear", { level: nLv.id, rule: "back", seg: 99, events: nEv }, XAV)).status, 400, "段落編號不對");
  const nB = await playSegs(nLv, XAV, 20);
  ok(nB.stars === 3 && nB.speed > 0 && Math.abs(nB.acc - 1) < 1e-9, "最後一段：全部段落合起來算星星");
  ok(!(await (await fetch(base + "/api/quest", { headers: XAV })).json()).segs[nLv.id], "結算後分段紀錄清掉");
  eq(nB.fish, 3 * (nDay.date === twDate() ? NEWS_FISH.today : NEWS_FISH.history), "每日新聞第一次三星的小魚乾");
  eq((await xAdvpost("/api/quest/clear", { level: "news-2099-01-01", rule: "back", events: nEv })).status, 400, "不存在的新聞不能打");
  ok((await (await fetch(base + "/api/quest", { headers: XAV })).json()).avg.cpp > 0, "平均速度（估計時間用）");
  const nBoard = await (await fetch(base + "/api/news/2026-11-27/board", { headers: XAV })).json();
  ok(nBoard.length === 1 && nBoard[0].me && nBoard[0].stars === 3, "每日新聞排行榜");
  // 中文島人物誌
  const zl = LEVELS.get("zh-1-1"), zb = LEVELS.get("zh-1-5");
  ok(zl && zl.person.name === "孟子" && zl.segs.length >= 2 && zl.segs.every((g) => g.join("").length <= 220) && zl.lang === "zh" && !zl.login, "中文島 1-1 孟子：分段（約 150 字一段）、不用登入（" + zl.segs.map((g) => g.join("").length).join("、") + " 字）");
  ok(zb.big && ITEM.get(zb.drop)?.from === "zh-1-5" && zb.person.sources.length && zb.person.questions.length === 3, "中文島 Boss 孔子：掉落夫子頭巾、有查證來源和選擇題");
  {
    const zh = ISLANDS.find((x) => x.id === "zh"), names = zh.chapters.map((c) => c.levels.map((l) => l.person.name).join("、"));
    ok(zh.chapters.length === 7 && names.flatMap((n) => n.split("、")).length === 26, "中文島 7 章 26 人：" + names.join("｜"));
    for (const c of zh.chapters) for (const l of c.levels) {
      ok(l.name.replace("Boss：", "") === l.person.name && l.parts[0].person === l.id, `${l.id} ${l.name}：關卡和文章是同一個人`);
      ok(l.segs.length >= 2 && l.segs.every((g) => g.join("").length <= 220), `${l.id} 分段（${l.segs.map((g) => g.join("").length).join("、")} 字）`);
      ok(l.person.vocab.length === 4 && l.person.questions.length === 3 && l.person.questions.every((q) => new Set(q.options).size === 4) && l.person.typos.length === 2 && l.person.sources.length >= 1, `${l.id} 詞彙 4、選擇題 3、易錯字 2、有來源`);
    }
    ok(zh.chapters.every((c) => { const b = c.levels.at(-1); return b.big && c.levels.filter((l) => l.big).length === 1 && ITEM.get(b.drop)?.from === b.id; }), "中文島每章最後一關是 Boss，各掉一件裝扮");
  }
  const zr = await playSegs(zl, XAV, 61, [250, 600]); // 中文：每分鐘 260 字以上算可疑
  ok(zr.ok && zr.stars === 3 && zr.fish > 0, "中文島 1-1 打完（分段存檔、伺服器驗算、小魚乾）" + JSON.stringify({ stars: zr.stars, error: zr.error, flagged: zr.flagged }));
  // 英文島：單字單元（看字打、看中文拼、例句填空）、自選範圍、錯字本
  {
    const u1 = LEVELS.get("en-1-1");
    ok(u1 && u1.vocab && u1.segs.length === 3 && u1.segs.every((g) => g.length === u1.vocab.ids.length) && !u1.prev && u1.segs[1].join() !== u1.segs[0].join(), "英文島 Unit 1：三段、第 2、3 段順序打亂、不用照順序解鎖");
    ok(u1.vocab.items[0].every((v) => v.zh && v.ex.toLowerCase().includes(v.t.toLowerCase())), "每個字都有中文、例句用到那個字");
    {
      const t = new Typist("back"); t.setText("apple");
      t.apply([0, "i", "a", 0]); t.apply([100, "h"]); t.apply([150, "h"]);
      ok(t.keys.length === 2 && t.keys[1].hint && !t.keys[1].ok && t.typed.join("") === "a", "提示：亮出字母、不幫你打、同一個字母只算一次");
      t.apply([300, "i", "x", 0]); t.apply([400, "h"]);
      ok(t.keys.filter((k) => k.hint).length === 1, "提示：有打錯的字還沒刪掉時不能看提示");
    }
    eq([hiddenAt("apple", 0), hiddenAt("apple", 2), hiddenAt("apple", 4), hiddenAt("ice cream", 3)], [false, true, false, false], "只給首尾字母、空白不藏");
    ok(["cock", "ass", "nude", "sexy"].every((t) => VOCAB.some((v) => v.t === t && v.retired)) && [0, 1, 2, 3, 4, 5, 6].every((l) => wordsOfLevel(l).every((v) => !v.retired)), "不出題的字：留著編號、不放進單元");
    ok(dictUrl("ice cream").endsWith("/ice-cream") && dictUrl("Meow").endsWith("/meow"), "劍橋辭典網址");
    const vs = customVocabLevel("vs-1-1-10");
    ok(vs && vs.vocab.ids.length === 10 && !customVocabLevel("vs-1-1-51") && !customVocabLevel("vs-1-5-3") && !customVocabLevel("vs-1-0-3"), "自選範圍：1～50 個、範圍要對");
    // 打第 1 段（照打）、第 2 段故意把第一個字打錯一次再倒退、第 3 段照打
    const typeSeg = (texts, wrongFirst, hintFirst) => {
      const ev = human(texts, { seed: 77 + texts.length, gap: [120, 420], errRate: 0 }).evs;
      if (hintFirst) return [ev[0], [ev[1][0] - 1, "h"], ...ev.slice(1)]; // 第一個字的第 2 個字母按提示
      if (!wrongFirst) return ev;
      // 第一個字的第 2 個字母前，先打錯一次再倒退
      const t1 = ev[1][0], out = [ev[0], [t1 - 2, "i", "#"], [t1 - 1, "b"], ...ev.slice(1)];
      return out;
    };
    const C = { ...O, "Content-Type": "application/json", ...XAV };
    const send = async (seg, ev) => (await fetch(base + "/api/quest/clear", { method: "POST", headers: C, body: JSON.stringify({ level: "vs-1-1-10", rule: "back", seg, events: ev }) })).json();
    const s0 = await send(0, typeSeg(vs.segs[0])), s1 = await send(1, typeSeg(vs.segs[1], true)), s2 = await send(2, typeSeg(vs.segs[2], false, true));
    ok(s0.ok && s1.ok && s2.ok && s2.stars >= 2 && s2.fish === 0, "自選範圍三段打完：有星星、沒有小魚乾 " + JSON.stringify([s0, s1, s2]).slice(0, 600));
    eq(s1.vocabMiss, [vs.vocab.items[1][0].id], "第 2 段拼錯的字");
    eq(s2.vocabMiss, [vs.vocab.items[2][0].id], "第 3 段看了提示的字也收進錯字本");
    const rv = await (await fetch(base + "/api/vocab/review", { headers: XAV })).json();
    const missIds = [...new Set([vs.vocab.items[1][0].id, vs.vocab.items[2][0].id])];
    ok(rv.total === missIds.length && missIds.includes(rv.list[0].id) && rv.due.length === 0, "錯字本：收進去、明天才要複習 " + JSON.stringify(rv).slice(0, 200));
    ok(reviewLevel("vr-" + rv.list[0].id)?.vocab.ids.length === 1 && !reviewLevel("vr-abc"), "錯字本複習關卡");
    eq((await get("/api/vocab/review")).status, 401, "錯字本要登入（沒登入存在瀏覽器）");
  }
  const mq = await (await fetch(base + "/api/me/quest", { headers: XAV })).json();
  ok(mq.islands?.length >= 2 && mq.islands[0].cleared > 0 && mq.islands[0].next && mq.news.done >= 1 && mq.recent.length > 0 && mq.recent.some((r) => r.name.startsWith("📰")) && mq.fish >= 0, "我的紀錄：冒險模式摘要（各島過關、下一關、新聞、最近過關）");
  eq((await get("/api/me/quest")).status, 401, "我的紀錄：冒險模式要登入");
  // 每天 3 篇：打完任一篇就算今天完成，每篇各有排行榜
  const nL2 = await (await fetch(base + "/api/news", { headers: XAV })).json();
  const t3 = nL2.list.filter((n) => n.date === NT && n.key !== NT);
  eq(t3.map((n) => n.key), [1, 2, 3].map((k) => `${NT}-${k}`), "今天有 3 篇（照編號）");
  ok(t3.every((n) => n.stars === 0 && n.chars > 0), "每篇各自的星星、字數");
  const n1 = await (await get(`/api/news/${NT}-1`)).json();
  ok(n1.key === NT + "-1" && newsLevel(n1).id === `news-${NT}-1` && newsLevel(n1).news.date === NT, "讀一篇（日期-編號）");
  eq([(await get(`/api/news/${NT}-0`)).status, (await get(`/api/news/${NT}-12`)).status, (await get(`/api/news/${NT}-4`)).status], [404, 404, 404], "編號不對、不存在");
  const playOne = async (k, C) => { const lv = withSegs(newsLevel(await (await get(`/api/news/${NT}-${k}`)).json())); return playSegs(lv, C, 30 + k); };
  const r1 = await playOne(1, XAV), r2 = await playOne(2, XAV);
  ok(r1.ok && r1.stars === 3 && r2.ok && r2.stars === 3, "今天的第 1、2 篇都能打");
  eq([r1.fish, r2.fish], [3 * NEWS_FISH.today, 3 * NEWS_FISH.today], "多打的那篇一樣有小魚乾（連續天數加碼一天只給一次）");
  const nL3 = await (await fetch(base + "/api/news", { headers: XAV })).json();
  ok(nL3.streak === 1 && nL3.list.find((n) => n.key === NT + "-2").stars === 3 && nL3.list.find((n) => n.key === NT + "-3").stars === 0, "同一天打很多篇，連續天數還是 1 天");
  const nb2 = await (await fetch(base + `/api/news/${NT}-2/board`, { headers: XAV })).json(), nb3 = await (await fetch(base + `/api/news/${NT}-3/board`, { headers: XAV })).json();
  ok(nb2.length === 1 && nb2[0].me && nb3.length === 0, "每篇各有排行榜");
  // 學生打自訂題組
  const setD = await (await get("/api/set/" + setId)).json();
  eq([setD.texts, setD.target, setD.lang], [["The cat's \"big\" day - fun.", "It sat on the mat.", "Second story here."], 25, "en"], "題組內容（彎引號、破折號換掉，每行一段）");
  ok((await (await get("/t/" + setId)).text()).includes("quest.js"), "/t/編號 打開冒險模式的頁面");
  const setLv = withSegs(customLevel(setD));
  const sA = await playSegs(setLv, XAV, 40);
  ok(sA.ok && sA.stars === 3 && sA.fish === 0, "打自訂題組：有星星、沒有小魚乾");
  const sB = await (await fetch(base + `/api/set/${setId}/board`, { headers: XAV })).json();
  ok(sB.length === 1 && sB[0].me, "題組排行榜");
  eq([(await get("/api/set/zzzzzz")).status, (await get("/api/set/abc")).status], [404, 404], "不存在的題組");
  // 一般模式的新來源：伺服器用編號找回題目文字驗算
  {
    const pn = await (await get("/api/practice-news")).json();
    ok(Array.isArray(pn) && pn.some((n) => n.key === NT + "-1" && n.paras.length) && !pn.some((n) => n.date > NT), "一般模式的新聞：有今天的、沒有明天的");
    const sendNew = async (c, l, specs, path = "/api/score", extra = {}) => {
      const texts = specs.map(textOfSrv);
      const ev = c === "zh" ? zhEvents(texts[0]) : human(texts, { seed: 21 }).evs;
      const rr = replay({ texts, rule: "back", cat: c, events: ev, limitMs: null });
      return postJ(path, { cid: "e".repeat(24), name: "新題貓", c, l, m: "full", rule: "back", specs, events: ev, ms: rr.sum?.ms, speed: rr.sum?.speed, ...extra });
    };
    const nSpec = { c: "en", l: "para", i: [`n:${NT}-1:0`] };
    const ns = await (await sendNew("en", "para", [nSpec])).json();
    ok(ns.ok && !ns.flagged, "新聞段落的成績：驗算通過 " + JSON.stringify(ns));
    const nb = await (await get("/api/board?c=en&l=para&m=full&p=all")).json();
    ok(nb.some((r) => r.name === "新題貓" && JSON.stringify(r.specs) === JSON.stringify([nSpec])), "排行榜存新聞的編號（挑戰他用）");
    const nsh = await (await sendNew("en", "para", [nSpec], "/api/share", { name: "新聞貓" })).json();
    ok(nsh.ok && (await (await get("/api/share/" + nsh.id)).json()).specs[0].i[0] === `n:${NT}-1:0`, "分享連結存新聞的編號");
    const nv = await (await sendNew("en", "para", [nSpec], "/api/vlink", { kind: "practice" })).json();
    ok(nv.ok && (await (await get("/api/vlink/" + nv.id)).json()).texts[0] === textOfSrv(nSpec), "新聞段落可以做影片連結");
    eq((await sendNew("en", "para", [{ c: "en", l: "para", i: [`n:${NT}-1:0`] }], "/api/score", { specs: [{ c: "en", l: "para", i: [`n:${addDays(NT, 1)}-1:0`] }] })).status, 400, "明天的新聞：伺服器不收");
    const wSpec = { c: "en", l: "word", i: VOCAB_POOL_SIZE.word.hard.slice(0, 15).map((x) => "v:" + x) }; // 同一局要同一個難度（v:314 也是進階）
    ok((await (await sendNew("en", "word", [wSpec])).json()).ok, "字表單字的成績：驗算通過");
    ok((await (await sendNew("en", "sent", [{ c: "en", l: "sent", i: ["vx:1234"] }])).json()).ok, "字表例句的成績：驗算通過");
    ok((await (await sendNew("en", "word", [{ ...wSpec, i: [...wSpec.i.slice(0, 14), "v:314"] }])).json()).ok, "retired 的字：舊的編號照樣能驗算（只是不再抽到）");
    const zs = poolOf("zh", "sent").find((k) => typeof k === "string" && itemOf("zh", "sent", k).t.length >= 25);
    ok((await (await sendNew("zh", "sent", [{ c: "zh", l: "sent", i: [zs] }])).json()).ok, "人物誌句子的成績：驗算通過 " + zs);
    ok((await (await sendNew("zh", "para", [{ c: "zh", l: "para", i: ["p:zh-1-2:0"] }])).json()).ok, "人物誌段落的成績：驗算通過");
    eq((await sendNew("en", "para", [nSpec], "/api/score", { specs: [{ c: "en", l: "para", i: ["vx:1234"] }] })).status, 400, "前綴和長度對不上：不收");
    eq((await postJ("/api/learn", { cid, sid, c: "en", l: "para", item: `n:${NT}-1:0` })).status, 204, "學一下紀錄收新的編號");
  }
  // 影片連結（電腦打完、手機掃 QR code 做影片）
  ok(["/qr.js", "/vidui.js", "/v.js"].every(Boolean) && (await get("/qr.js")).status === 200 && (await get("/vidui.js")).status === 200 && (await get("/v.js")).status === 200, "影片連結的程式");
  const vq = await (await xAdvpost("/api/vlink", { kind: "quest", level: "cpp-1-1", rule: "back", events: xFast("cpp-1-1") }, XAV)).json();
  ok(vq.ok && /^[0-9A-Za-z]{8}$/.test(vq.id) && vq.days === 7, "冒險模式的影片連結");
  const vqd = await (await get("/api/vlink/" + vq.id)).json();
  ok(vqd.scene === "battle" && vqd.texts.length && vqd.boss.name && vqd.stars === 3 && vqd.outfit?.fur && vqd.events.length > 10, "影片連結的內容（題目、怪物、星星、裝扮）");
  eq((await get("/v/" + vq.id)).status, 200, "手機上的影片頁");
  ok(vqd.level === "cpp-1-1" && vqd.speed > 0 && vqd.acc > 0.9, "影片／挑戰連結記下關卡和驗算過的速度（挑戰用）");
  const on1 = await (await post("/api/online", JSON.stringify({ id: "abc123def456" }), { "Content-Type": "application/json" })).json();
  const on2 = await (await post("/api/online", JSON.stringify({ id: "abc123def456" }), { "Content-Type": "application/json" })).json();
  const on3 = await (await post("/api/online", JSON.stringify({ id: "zzz999zzz999" }), { "Content-Type": "application/json" })).json();
  const on4 = await (await post("/api/online", JSON.stringify({ id: "<bad>" }), { "Content-Type": "application/json" })).json();
  eq([on1.n, on2.n, on3.n, on4.n], [1, 1, 2, 2], "線上人數：同一個瀏覽器只算一次、亂寫的代號不算");
  ok((await (await get("/healthz")).json()).online === 2 && (await (await get("/")).text()).includes('id="online"'), "線上人數：healthz、首頁");
  ok((await get("/quest?ch=" + vq.id)).status === 200 && (await get("/quest?lv=cpp-1-2")).status === 200, "挑戰連結、關卡連結打開冒險模式頁");
  // 大家正在打什麼（API）：回報、分組、打同一題的即時速度；不含名字
  {
    const sp = { c: "en", l: "sent", i: [BANK.en.sent.findIndex((x) => !x.retired && levelOfItem("en", "sent", BANK.en.sent.indexOf(x)) === "easy")] };
    const d1 = await (await postJ("/api/online", { id: "pppppppppppp", doing: { kind: "practice", c: "en", l: "sent", m: "full", d: "easy", i: "kb", spec: sp, run: "abcdef123", n: 60, ms: 30000 } })).json();
    ok(d1.n >= 1, "正在打什麼（API）：回報");
    const dg = await (await get("/api/online/doing?me=qqqqqqqqqqqq")).json();
    const g = dg.groups.find((x) => x.key === "p:en:sent:easy");
    ok(g && g.count === 1 && g.label === "英文・句子・簡單" && g.same && g.same.speed === 24 && !JSON.stringify(dg).includes("pppppppppppp"), "正在打什麼（API）：英文・句子・簡單：1 人、打同一題 " + JSON.stringify(g));
    const lv = await (await get("/api/online/run?t=" + g.same.token)).json();
    ok(lv.speed === 24 && lv.done === false && lv.unit === "WPM", "正在打什麼（API）：即時速度");
    eq((await get("/api/online/run?t=nope")).status, 404, "正在打什麼（API）：不存在的一局");
    await postJ("/api/online", { id: "pppppppppppp", doing: { kind: "practice", c: "en", l: "sent", m: "full", d: "easy", i: "kb", spec: sp, run: "abcdef123", n: 90, ms: 30000, done: true } });
    ok((await (await get("/api/online/run?t=" + g.same.token)).json()).done && !(await (await get("/api/online/doing")).json()).groups.some((x) => x.key === "p:en:sent:easy"), "正在打什麼（API）：打完算閒置");
    ok((await (await get("/healthz")).json()).online >= 3, "正在打什麼（API）：線上人數照算");
  }

  const vp = await (await xAdvpost("/api/vlink", { kind: "practice", c: "cpp", l: "para", m: "full", rule: "back", specs: [spec], events: evs })).json();
  const vpd = await (await get("/api/vlink/" + vp.id)).json();
  ok(vp.ok && vpd.scene === "race" && vpd.texts[0] === text && vpd.nick === "" && vpd.outfit === null, "一般練習的影片連結（沒登入：沒有暱稱和裝扮）");
  eq((await xAdvpost("/api/vlink", { kind: "practice", c: "cpp", l: "para", m: "full", rule: "back", specs: [spec], events: human([text], { gap: [3, 6], errRate: 0 }).evs })).status, 400, "可疑的打字不能做影片連結");
  eq((await xAdvpost("/api/vlink", { kind: "practice", c: "cpp", l: "para", m: "full", rule: "back", specs: [{ c: "py", l: "para", i: [0] }], events: evs })).status, 400, "題目對不上不行");
  eq((await get("/api/vlink/AAAAAAAA")).status, 404, "不存在的影片連結");
  ok(!JSON.stringify(ex).includes(text.slice(0, 20)), "資料庫不存打字內容");
  ok(!JSON.stringify(ex).includes("cat@example.com") && !JSON.stringify(ex).includes("g-123"), "匯出資料不含 email 與 Google 編號");
  /* ---------- 3、5 分鐘模式、每日挑戰、段位（v0.34） ---------- */
  {
    const mk = (m, seed, o = {}) => { const R3 = timedRun("en", "sent", m, { seed, ...o }), rr = replay({ texts: R3.texts, rule: "back", cat: "en", events: R3.evs, limitMs: limitOf(m) });
      return { body: { cid: o.cid || "3".repeat(24), name: o.name || "三分貓", c: "en", l: "sent", m, rule: "back", specs: R3.specs, events: R3.evs, ms: limitOf(m), speed: rr.sum.speed }, sum: rr.sum }; };
    const t3 = mk("t180", 21), t5 = mk("t300", 22, { cid: "5".repeat(24), name: "五分貓" });
    const r3 = await (await postJ("/api/score", t3.body)).json(), r5 = await (await postJ("/api/score", t5.body)).json();
    ok(r3.ok && !r3.flagged && r3.rank === 1 && Math.abs(r3.speed - t3.sum.speed) < 0.01, "3 分鐘：成績驗算通過、上榜 " + JSON.stringify(r3).slice(0, 120));
    ok(r5.ok && !r5.flagged && r5.rank === 1, "5 分鐘：成績驗算通過、上榜 " + JSON.stringify(r5).slice(0, 120));
    const bd = async (m) => (await (await get(`/api/board?c=en&l=sent&m=${m}&p=day`)).json()).map((r) => r.name);
    eq([await bd("t180"), await bd("t300"), (await bd("t60")).includes("三分貓")], [["三分貓"], ["五分貓"], false], "3、5 分鐘的排行榜跟 1 分鐘分開");
    eq((await get("/api/board?c=en&l=sent&m=t90&p=day")).status, 400, "不認得的模式不收");
    const allB = await (await get("/api/boards?p=day")).json();
    ok(allB.some((g) => g.m === "t180") && allB.some((g) => g.m === "t300"), "所有排行也有 3、5 分鐘");
    // 3 分鐘只打 50 個字：1 分鐘夠上榜，3 分鐘不夠（要 60 字）
    const shortTexts = [textOf(t3.body.specs[0])];
    const fewEv = human(shortTexts, { seed: 4, gap: [150, 300], errRate: 0 }).evs.slice(0, 50);
    const sFew = replay({ texts: shortTexts, rule: "back", cat: "en", events: fewEv, limitMs: 180000 }).sum;
    const rFew = await (await postJ("/api/score", { ...t3.body, specs: [t3.body.specs[0]], events: fewEv, speed: sFew.speed })).json();
    ok(sFew.correct >= 20 && sFew.correct < 60 && /打對 60 個字以上/.test(rFew.error || ""), "3 分鐘：打對的字數要依時間放大（60 字） " + JSON.stringify(rFew));
    const sh5 = await (await postJ("/api/share", { ...t5.body, name: "五分分享" })).json(), gsh = await (await get("/api/share/" + sh5.id)).json();
    ok(sh5.ok && gsh.m === "t300" && gsh.specs.length === t5.body.specs.length, "5 分鐘：可以分享，挑戰連結照原本的題目順序");
    ok((await (await get("/c/" + sh5.id)).text()).includes("5 分鐘"), "5 分鐘：分享預覽文字寫模式");
    const v5 = await (await xAdvpost("/api/vlink", { kind: "practice", ...t5.body })).json(), v5d = await (await get("/api/vlink/" + v5.id)).json();
    ok(v5.ok && v5d.limitMs === 300000 && v5d.sub.includes("5 分鐘") && v5d.texts.length === t5.body.specs.length, "5 分鐘：縮時影片連結");
    eq((await postJ("/api/run", { cid: "3".repeat(24), sid: "3".repeat(24), device: "desktop", c: "en", l: "sent", m: "t300", rule: "back", ms: 300000, correct: 900, keys: 950, errs: 50, acc: 0.95, speed: 36, finished: true })).status, 204, "5 分鐘：練習紀錄");
    // 每日挑戰
    const today = twDate(), d0 = await (await get("/api/daily?me=" + "7".repeat(24))).json();
    ok(d0.day === today && sameSpec(d0.spec, dailyOf(today).spec) && d0.people === 0 && d0.me.rank === null && d0.next > 0 && d0.next <= 86400000, "每日挑戰：今天的題目由日期決定 " + JSON.stringify(d0).slice(0, 160));
    const dText = textOf(d0.spec), dEv = d0.c === "zh" ? zhEvents(dText) : human([dText], { seed: 31 }).evs;
    const dSum = replay({ texts: [dText], rule: "back", cat: d0.c, events: dEv }).sum;
    const dBody = { cid: "7".repeat(24), name: "每日喵", c: d0.c, l: d0.l, m: "full", rule: "back", specs: [d0.spec], events: dEv, ms: dSum.ms, speed: dSum.speed };
    const pl = await (await postJ("/api/daily/play", { ...dBody, day: today })).json();
    ok(pl.ok && pl.day === today && pl.streak === null, "每日挑戰：沒登入打完記一次參加（連續天數存在瀏覽器）" + JSON.stringify(pl));
    const other = d0.l === "word" ? { ...d0.spec, i: d0.spec.i.slice().reverse() } : { ...d0.spec, i: [poolOf(d0.c, d0.l, d0.d).find((k) => k !== d0.spec.i[0])] };
    eq((await postJ("/api/daily/play", { ...dBody, day: today, specs: [other] })).status, 400, "每日挑戰：伺服器拒收不是今天的題目");
    const old3 = addDays(today, -3);
    eq((await (await postJ("/api/daily/play", { ...dBody, day: old3, specs: [dailyOf(old3).spec] })).json()).error, "過了午夜，今日挑戰已經換題了，重新整理看看今天的題目", "每日挑戰：前幾天的挑戰不收");
    eq((await postJ("/api/daily/play", { ...dBody, day: today, m: "t60" })).status, 400, "每日挑戰：只有打完一題模式");
    const ds = await (await postJ("/api/score", { ...dBody, daily: today })).json();
    ok(ds.ok && ds.daily === today && ds.dailyRank === 1 && ds.tier === null, "每日挑戰：沒登入也能上當天排行 " + JSON.stringify(ds));
    eq((await (await postJ("/api/score", { ...dBody, daily: today, specs: [other], events: dEv })).json()).error, "這不是今天的挑戰題", "每日挑戰：排行榜也拒收不是今天的題目");
    eq((await postJ("/api/score", { ...dBody, daily: "2026-1-1" })).status, 400, "每日挑戰：日期格式不對");
    const dBot = d0.c === "zh" ? null : human([dText], { gap: [3, 6], errRate: 0 }).evs;
    if (dBot) { const rb = await (await postJ("/api/score", { ...dBody, cid: "8".repeat(24), name: "機器喵", events: dBot, speed: replay({ texts: [dText], rule: "back", cat: d0.c, events: dBot }).sum.speed, daily: today })).json(); ok(rb.flagged && rb.dailyRank === null, "每日挑戰：可疑成績不上當天排行"); }
    const DC = await (async () => ({ Cookie: "mt_sess=" + /mt_sess=([^;]+)/.exec((await fetch(base + "/auth/fake?sub=daily-1", { redirect: "manual" })).headers.get("set-cookie"))[1] }))();
    const dpl = await (await xAdvpost("/api/daily/play", { ...dBody, cid: null, day: today }, DC)).json();
    eq(dpl.streak, 1, "每日挑戰：登入的人連續天數存在伺服器");
    const dsl = await (await xAdvpost("/api/score", { ...dBody, name: "登入喵", daily: today, speed: dSum.speed + 0 }, DC)).json();
    ok(dsl.ok && dsl.tier && dsl.tier.before === -1 && dsl.tier.after === tierOf(d0.c, dSum.speed), "段位：登入的人送出成績後回傳升段前後 " + JSON.stringify(dsl.tier));
    const d1 = await (await get("/api/daily", { ...DC })).json();
    ok(d1.people === 2 && d1.ranked === 2 && d1.me.played && d1.me.streak === 1 && d1.me.rank >= 1 && d1.rows.every((r) => !("cid" in r) && !("specs" in r)), "每日挑戰：參加人數、上榜人數、我的名次 " + JSON.stringify(d1.me));
    ok(d1.rows.every((r) => r.tier === tierOf(d0.c, r.speed)), "每日挑戰排行榜有段位徽章");
    const mt = await (await get("/api/me/tiers", DC)).json(), mh = await (await get("/api/me/history", DC)).json();
    ok(mt[d0.c].tier === tierOf(d0.c, dSum.speed) && mh.tiers[d0.c].tier === mt[d0.c].tier && mh.streak === 1, "我的紀錄：段位與連續天數");
    eq((await get("/api/me/tiers")).status, 401, "段位 API 沒登入不能用");
    { // 段位：登入的人打完自動驗算升段（不用送出成績、不上排行榜）
      const TC = { Cookie: "mt_sess=" + /mt_sess=([^;]+)/.exec((await fetch(base + "/auth/fake?sub=tier-auto-1", { redirect: "manual" })).headers.get("set-cookie"))[1] };
      const tb = { c: t3.body.c, l: t3.body.l, m: t3.body.m, rule: "back", specs: t3.body.specs, events: t3.body.events, ms: t3.body.ms, speed: t3.body.speed };
      eq((await postJ("/api/tier", tb)).status, 401, "自動段位：沒登入不能用");
      const ta = await (await xAdvpost("/api/tier", tb, TC)).json();
      ok(ta.ok && !ta.flagged && ta.tier.before === -1 && ta.tier.after === tierOf(tb.c, t3.sum.speed), "自動段位：打完驗算就升段 " + JSON.stringify(ta));
      eq((await (await get("/api/me/tiers", TC)).json())[tb.c].tier, tierOf(tb.c, t3.sum.speed), "自動段位：我的紀錄看得到");
      const bd = await (await get(`/api/board?c=${tb.c}&l=${tb.l}&m=${tb.m}&p=all`)).json();
      ok(!bd.some((r) => r.name === "tier-auto-1"), "自動段位：不會上排行榜");
      if (dBot) { const tf = await (await xAdvpost("/api/tier", { ...dBody, specs: [d0.spec], events: dBot, speed: replay({ texts: [dText], rule: "back", cat: d0.c, events: dBot }).sum.speed }, TC)).json(); ok(tf.flagged && tf.tier.after === tf.tier.before, "自動段位：可疑的成績不算 " + JSON.stringify(tf)); }
    }
    const ab = await (await get(`/api/board?c=en&l=sent&m=t180&p=day`)).json();
    eq(ab[0].tier, tierOf("en", t3.sum.speed), "排行榜名字旁邊的段位");
    const dal = await fetch(base + "/admin/login", { method: "POST", headers: O, body: "password=pw", redirect: "manual" });
    const st2 = await (await get("/admin", { Cookie: "mt_admin=" + /mt_admin=([^;]+)/.exec(dal.headers.get("set-cookie"))[1] })).text();
    ok(st2.includes("每日挑戰（最近 14 天）") && st2.includes(today) && st2.includes("3 分鐘") && st2.includes("5 分鐘"), "管理頁：每日挑戰參加人數、新模式");
    const home = await (await get("/")).text();
    ok(home.includes('data-v="t180"') && home.includes('data-v="t300"') && home.includes('id="daily"') && !/class="[^"]*\b(adv|ad-|banner|sponsor)/.test(home), "首頁：3、5 分鐘按鈕、今日挑戰卡片");
    ok((await get("/shared/rank.js")).status === 200 && (await get("/shared/daily.js")).status === 200 && (await get("/shared/modes.js")).status === 200, "前端讀得到段位、每日挑戰、模式設定");
    ok((await (await get("/privacy")).text()).includes("今日挑戰"), "隱私權政策寫了今日挑戰的紀錄");
  }
  /* ---------- 難度（v0.35）：成績、排行榜、分享、影片連結、今日挑戰 ---------- */
  {
    const hardSent = VOCAB_POOL_SIZE.sent.hard.map((x) => "vx:" + x).find((k) => itemOf("en", "sent", k).t.length >= 40);
    const hS = { c: "en", l: "sent", i: [hardSent] }, eS = { c: "en", l: "sent", i: [2] };
    const mixW = { c: "en", l: "word", i: [...BANK.en.word.keys()].slice(0, 7).concat(VOCAB_POOL_SIZE.word.hard.slice(0, 8).map((x) => "v:" + x)) };
    const mk = (specs, seed = 41) => { const texts = specs.map(textOfSrv), ev = human(texts, { seed }).evs, rr = replay({ texts, rule: "back", cat: specs[0].c, events: ev, limitMs: null });
      return { cid: "4".repeat(24), name: "進階喵", c: specs[0].c, l: specs[0].l, m: "full", rule: "back", specs, events: ev, ms: rr.sum.ms, speed: rr.sum.speed }; };
    const hb = mk([hS]);
    const hr = await (await postJ("/api/score", { ...hb, d: "hard" })).json();
    ok(hr.ok && !hr.flagged && hr.d === "hard" && hr.rank === 1, "進階的成績：上進階排行榜 " + JSON.stringify(hr));
    const bdD = async (d, m = "full") => (await (await get(`/api/board?c=en&l=sent&m=${m}&d=${d}&p=all`)).json()).map((r) => r.name);
    eq([(await bdD("hard")).includes("進階喵"), (await bdD("easy")).includes("進階喵")], [true, false], "排行榜依難度分開：進階的成績不在簡單排行榜");
    ok((await (await postJ("/api/score", { ...mk([eS]), cid: "6".repeat(24), name: "簡單喵" })).json()).ok && (await bdD("easy")).includes("簡單喵") && !(await bdD("hard")).includes("簡單喵"), "舊版前端沒送難度：用題目算（簡單）");
    const mixR = await postJ("/api/score", { ...mk([mixW]), name: "混合喵" });
    ok(mixR.status === 400 && /混了簡單和進階/.test((await mixR.json()).error), "一題裡混了簡單和進階：拒收");
    const mixT = await postJ("/api/score", { ...mk([eS, hS]), m: "t60", name: "混合喵" });
    ok(mixT.status === 400 && /混了簡單和進階/.test((await mixT.json()).error), "計時模式好幾段混了簡單和進階：拒收");
    eq((await (await postJ("/api/score", { ...hb, d: "easy" })).json()).error, "難度對不上", "送來的難度跟題目對不上：拒收");
    eq([(await get("/api/board?c=en&l=sent&m=full&d=xx&p=all")).status, (await get("/api/board?c=en&l=sent&m=full&p=all")).status], [400, 200], "排行榜：不認得的難度不收；沒帶難度當簡單（舊版前端）");
    const allD = await (await get("/api/boards?p=all")).json();
    ok(allD.every((g) => DIFFS.includes(g.d)) && allD.some((g) => g.c === "en" && g.l === "sent" && g.m === "full" && g.d === "hard" && g.rows.some((r) => r.name === "進階喵"))
      && allD.some((g) => g.c === "en" && g.l === "sent" && g.m === "full" && g.d === "easy"), "所有排行也分難度");
    // 分享、挑戰他、縮時影片帶難度
    const hsh = await (await postJ("/api/share", { ...hb, name: "進階分享" })).json(), hg = await (await get("/api/share/" + hsh.id)).json();
    ok(hsh.ok && hsh.d === "hard" && hg.d === "hard" && sameSpec(hg.specs[0], hS), "分享連結帶難度和題目（挑戰時打同一題同難度）");
    ok((await (await get("/c/" + hsh.id)).text()).includes("英文・句子・打完一題・進階"), "分享預覽文字寫難度");
    eq((await postJ("/api/share", { ...mk([mixW]), name: "混合分享" })).status, 400, "混合難度不能分享");
    const hbr = (await (await get("/api/board?c=en&l=sent&m=full&d=hard&p=all")).json()).find((r) => r.name === "進階喵");
    ok(hbr && sameSpec(hbr.specs[0], hS) && levelOfSpecs(hbr.specs) === "hard", "挑戰他：排行榜的題目就是那個難度的");
    const hv = await (await xAdvpost("/api/vlink", { kind: "practice", ...hb })).json(), hvd = await (await get("/api/vlink/" + hv.id)).json();
    ok(hv.ok && hvd.d === "hard" && hvd.sub === "英文・句子・打完一題・進階", "縮時影片連結帶難度 " + JSON.stringify(hvd.sub));
    eq((await xAdvpost("/api/vlink", { kind: "practice", ...mk([mixW]) })).status, 400, "混合難度不能做影片連結");
    eq((await postJ("/api/run", { cid: "4".repeat(24), sid: "4".repeat(24), device: "desktop", c: "en", l: "sent", m: "full", d: "hard", rule: "back", ms: 20000, correct: 50, keys: 52, errs: 2, acc: 0.96, speed: 30, finished: true })).status, 204, "練習紀錄帶難度");
    // 今日挑戰有難度
    const dd = await (await get("/api/daily")).json();
    ok(DIFFS.includes(dd.d) && dd.d === majorityLevel([dd.spec]), "今日挑戰回傳難度（跟題目一致） " + dd.d);
    // 首頁：難度按鈕（跟題庫、長度、模式一樣的 .seg），沒有範圍選單；啟動時遷移舊成績
    const hm = await (await get("/")).text();
    ok(/class="seg" data-k="diff"/.test(hm) && hm.includes('data-v="easy">簡單') && hm.includes('data-v="hard">進階') && !hm.includes('id="range"'), "首頁：難度按鈕、拿掉範圍選單");
    const idxSrc = readFileSync(path.join(ROOT, "server/index.js"), "utf8");
    ok(/setNewsSource\([^\n]+\n[^\n]*\nmigrateScoreDiffs\(\);/.test(idxSrc), "伺服器啟動時（來源登記好之後）遷移舊成績的難度");
  }
  // 指法入門頁（課程內容的測試在檔案尾端「指法入門」區塊）
  /* ---------- 輸入方式（v0.37）：實體鍵盤 kb／觸控 touch 分開排行 ---------- */
  {
    const sp0 = { c: "en", l: "sent", i: [5] }, tx0 = textOf(sp0);
    const mkI = (cidCh, name, gap, seed, extra = {}) => { const ev = human([tx0], { seed, gap }).evs, rr = replay({ texts: [tx0], rule: "back", cat: "en", events: ev });
      return { cid: cidCh.repeat(24), name, c: "en", l: "sent", m: "full", d: "easy", rule: "back", specs: [sp0], events: ev, ms: rr.sum.ms, speed: rr.sum.speed, ...extra }; };
    const bdI = async (i, p = "all") => (await (await get(`/api/board?c=en&l=sent&m=full&d=easy&p=${p}${i ? "&i=" + i : ""}`)).json()).map((r) => r.name);
    const tq = await (await postJ("/api/score", mkI("a1".slice(0, 1), "觸控喵", [150, 400], 61, { input: "touch" }))).json();
    ok(tq.ok && !tq.flagged && tq.i === "touch" && tq.rank === 1, "觸控成績：送出、名次算在觸控排行榜 " + JSON.stringify(tq));
    const kq = await (await postJ("/api/score", mkI("f", "鍵盤喵", [150, 400], 62))).json();
    ok(kq.ok && kq.i === "kb", "沒帶輸入方式（舊版前端）：當實體鍵盤");
    const [bT, bK, bK0] = [await bdI("touch"), await bdI("kb"), await bdI(null)];
    ok(bT.includes("觸控喵") && !bT.includes("鍵盤喵") && bK.includes("鍵盤喵") && !bK.includes("觸控喵") && JSON.stringify(bK0) === JSON.stringify(bK), "排行榜依輸入方式分開；沒帶 i 就是實體鍵盤榜");
    eq((await get("/api/board?c=en&l=sent&m=full&d=easy&p=all&i=xx")).status, 400, "排行榜：不認得的輸入方式不收");
    const gT = await (await get("/api/boards?p=all&i=touch")).json(), gK = await (await get("/api/boards?p=all")).json();
    ok(gT.length && gT.every((g) => g.i === "touch" && g.rows.every((r) => r.name !== "鍵盤喵")) && gT.some((g) => g.rows.some((r) => r.name === "觸控喵"))
      && gK.every((g) => g.i === "kb" && g.rows.every((r) => r.name !== "觸控喵")), "所有排行也依輸入方式分開");
    // 舊成績（加欄位以前存的，沒有 input）當實體鍵盤
    { const { DatabaseSync } = await import("node:sqlite"); const db = new DatabaseSync(path.join(dir, "t.db"));
      const cols = db.prepare("PRAGMA table_info(scores)").all().map((x) => x.name);
      db.prepare("INSERT INTO scores (ts,cid,name,cat,len,mode,rule,speed,acc,correct,ms,flag,diff) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)").run(Date.now(), "9".repeat(24), "舊成績喵", "en", "sent", "full", "back", 20, 1, 40, 60000, "", "easy");
      const row = db.prepare("SELECT input FROM scores WHERE name='舊成績喵'").get(); db.close();
      ok(cols.includes("input") && row.input === "kb", "舊成績的輸入方式是 kb"); }
    ok((await bdI("kb")).includes("舊成績喵") && !(await bdI("touch")).includes("舊成績喵"), "舊成績在實體鍵盤排行榜");
    // 觸控速度上限（中文不適用）
    const fast = mkI("e", "快手喵", [30, 130], 63);
    ok(fast.speed > TOUCH_MAX_WPM && fast.speed < 200, `測試用的快速成績 ${Math.round(fast.speed)} WPM 超過觸控上限`);
    const fT = await (await postJ("/api/score", { ...fast, input: "touch" })).json(), fK = await (await postJ("/api/score", { ...fast, cid: "d".repeat(23) + "e", name: "快手鍵盤" })).json();
    ok(fT.flagged && !fK.flagged, "觸控速度超過上限：標成可疑；同樣的速度用實體鍵盤不算可疑 " + JSON.stringify([fT.flagged, fK.flagged]));
    ok(!(await bdI("touch")).includes("快手喵") && (await bdI("kb")).includes("快手鍵盤"), "超過觸控上限的成績不上觸控榜");
    const rz = replay({ texts: ["一二三"], rule: "back", cat: "zh", events: [[0, "c"], [50, "i", "一二三", 1]], input: "touch" });
    ok(!rz.flags.includes("touch-too-fast") && replay({ texts: [tx0], rule: "back", cat: "en", events: fast.events, input: "touch" }).flags.includes("touch-too-fast"), "觸控上限：判定在 shared/judge.js，中文不適用");
    // 分享帶輸入方式
    const shT = await (await postJ("/api/share", { ...mkI("b", "觸控分享", [150, 400], 64), input: "touch" })).json();
    eq([shT.i, (await (await get("/api/share/" + shT.id)).json()).i], ["touch", "touch"], "分享挑戰帶輸入方式");
    // 今日挑戰排行也分開
    const today = twDate(), dd = await (await get("/api/daily")).json(), dTx = textOf(dd.spec);
    const dEv = dd.c === "zh" ? zhEvents(dTx) : human([dTx], { seed: 65, gap: [150, 400] }).evs, dS = replay({ texts: [dTx], rule: "back", cat: dd.c, events: dEv }).sum;
    const dB = { cid: "5".repeat(24), name: "觸控每日", c: dd.c, l: dd.l, m: "full", rule: "back", specs: [dd.spec], events: dEv, ms: dS.ms, speed: dS.speed, daily: today, input: "touch" };
    const dr = await (await postJ("/api/score", dB)).json();
    ok(dr.ok && !dr.flagged && dr.dailyRank === 1, "今日挑戰：觸控成績是觸控排行第 1 名 " + JSON.stringify(dr));
    const dT = await (await get("/api/daily?i=touch&me=" + "5".repeat(24))).json(), dK = await (await get("/api/daily?me=" + "5".repeat(24))).json();
    ok(dT.i === "touch" && dT.rows.some((r) => r.name === "觸控每日") && dT.me.rank === 1 && dK.i === "kb" && !dK.rows.some((r) => r.name === "觸控每日") && dK.me.rank === null, "今日挑戰排行依輸入方式分開");
    const pl = await (await postJ("/api/daily/play", { ...dB, day: today })).json();
    ok(pl.ok, "今日挑戰：觸控也記參加");
    // 段位：不分輸入方式、取最快的（我的紀錄註明是觸控）
    const UC = { Cookie: "mt_sess=" + /mt_sess=([^;]+)/.exec((await fetch(base + "/auth/fake?sub=input-tier-1", { redirect: "manual" })).headers.get("set-cookie"))[1] };
    const pj = (p, b) => fetch(base + p, { method: "POST", headers: { "Content-Type": "application/json", ...UC }, body: JSON.stringify(b) });
    const slow = mkI("1", "段位喵", [250, 500], 66), quick = mkI("1", "段位喵", [120, 260], 67, { input: "touch" });
    ok(quick.speed > slow.speed, "測試用：觸控那次比較快");
    await pj("/api/score", slow);
    const t1 = await (await get("/api/me/tiers", UC)).json();
    ok(Math.abs(t1.en.best - slow.speed) < 0.2 && !t1.en.touch, "段位：先用實體鍵盤的成績 " + JSON.stringify(t1.en));
    const tr = await (await pj("/api/tier", { ...quick, name: undefined })).json();
    const t2 = await (await get("/api/me/tiers", UC)).json();
    ok(tr.ok && !tr.flagged && Math.abs(t2.en.best - quick.speed) < 0.2 && t2.en.touch === true && t2.en.tier === tierOf("en", quick.speed), "段位：觸控比較快就取觸控的，並註明是觸控 " + JSON.stringify(t2.en));
    await pj("/api/score", mkI("1", "段位喵", [70, 160], 68));
    const t3b = await (await get("/api/me/tiers", UC)).json();
    ok(t3b.en.best > quick.speed && t3b.en.touch === false, "段位：之後鍵盤更快就取鍵盤的 " + JSON.stringify(t3b.en));
    // 前端：螢幕鍵盤的檔案、打字框有用、指法入門不用
    const vk = await get("/vkb.js"), tbJs = await (await get("/typebox.js")).text(), kJs = await (await get("/keys.js")).text();
    ok(vk.status === 200 && tbJs.includes('from "/vkb.js?v=abc1234"') && !/vkb:\s*true/.test(kJs) && /vkb:\s*true/.test(await (await get("/app.js")).text()) && /vkb:\s*true/.test(await (await get("/quest.js")).text()), "螢幕鍵盤：一般練習、冒險模式用，指法入門不用");
    const { VKB_LAYERS } = await import("../client/vkb.js");
    const keysOf = new Set(Object.values(VKB_LAYERS).flat(2).filter((x) => typeof x === "string").join("") + ",.'");
    const need = "abcdefghijklmnopqrstuvwxyz0123456789;(){}[]<>=+-*/%&|!?\"'_#:,.\\~^`@$";
    ok([...need].every((ch) => keysOf.has(ch)), "螢幕鍵盤：英文字母、數字和程式常用符號都打得出來（少了：" + [...need].filter((ch) => !keysOf.has(ch)).join(" ") + "）");
    ok(!/\b(adv|ad-|banner|sponsor)/.test(readFileSync(path.join(ROOT, "client/vkb.js"), "utf8").match(/class(Name)?\s*=\s*"[^"]*"/g).join(" ")), "螢幕鍵盤：class 名稱不會被廣告阻擋外掛擋掉");
  }
  { const kr = await get("/keys"), kh = await kr.text(); ok(kr.status === 200 && kh.includes("keys.js") && !kh.includes("__APP_VERSION") && /script-src 'self'/.test(kr.headers.get("content-security-policy") || ""), "/keys 指法入門頁（版本號、CSP）"); eq([(await get("/keys.js")).status, (await get("/keys.css")).status, (await get("/shared/keys.js")).status], [200, 200, 200], "指法入門的程式與樣式"); ok((await (await get("/")).text()).includes('href="/keys"'), "首頁有指法入門的入口"); }
} catch (e) { fail++; console.log("✗ 伺服器測試出錯：" + e.stack + "\n" + log.slice(-600)); }
finally { srv.kill(); rmSync(dir, { recursive: true, force: true }); }

/* ---------- 指法入門（/keys）：課程、手指對照表 ---------- */
{
  const K = await import("../shared/keys.js");
  const { finger: fingerName, baseKey } = await import("../shared/analyze.js");
  ok(K.LESSONS.length >= 12 && K.LESSONS.length <= 16, `指法入門 12～16 課（現在 ${K.LESSONS.length} 課）`);
  eq(new Set(K.LESSONS.map((l) => l.id)).size, K.LESSONS.length, "指法入門：課程 id 不重複（存在 localStorage）");
  // 每課的練習文字只用到這課（含之前）學過的鍵；多種亂數都試
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  K.LESSONS.forEach((l, n) => {
    const set = K.allowedChars(n);
    for (let k = 0; k < 40; k++) {
      const t = K.lessonText(n, rnd), bad = [...new Set([...t].filter((c) => !set.has(c)))];
      if (bad.length) { ok(false, `指法入門第 ${n + 1} 課（${l.id}）用到還沒學的字：${JSON.stringify(bad.join(""))}，文字：${t.slice(0, 60)}`); break; }
      const news = [...l.keys].filter((c) => c !== "\t" && c !== " "), miss = n === 8 ? [] : news.filter((c) => !t.includes(c));
      if (miss.length) { ok(false, `指法入門第 ${n + 1} 課要練到新學的鍵（沒出現：${miss.join(" ")}）`); break; }
      if (k === 0) {
        ok(t.length >= 60 && t.length <= 260, `指法入門第 ${n + 1} 課長度合理（${t.length} 字）`);
        ok(!/\t| +\n| +$|^ /.test(t) && !/  /.test(t.replace(/^ +/gm, "")), `指法入門第 ${n + 1} 課沒有 Tab、行尾空白、連續空白`);
        ok(t.split("\n").every((line) => line.match(/^ */)[0].length % 4 === 0), `指法入門第 ${n + 1} 課縮排是 4 的倍數`);
      }
    }
    // 字母課以真實單字為主：去掉暖身後，每個詞都在單字表或補充字裡
    if (n <= 7) {
      const words = new Set(K.wordsFor(n)), toks = K.lessonText(n, rnd).split(" ").map((w) => w.replace(/[;,.]$/, "")).flatMap((w) => w.split("/"));
      const real = toks.filter((w) => words.has(w)).length;
      ok(real / toks.length >= 0.6, `指法入門第 ${n + 1} 課大部分是真的英文單字（${real}/${toks.length}）`);
    }
  });
  // 手指對照表涵蓋所有用到的鍵，Shift 用另一隻手
  const used = new Set([" "]);
  K.LESSONS.forEach((l, n) => { for (const c of K.allowedChars(n)) used.add(c); for (let k = 0; k < 10; k++) for (const c of K.lessonText(n, rnd)) used.add(c); });
  for (const c of used) {
    const k = K.keyFor(c);
    ok(k && K.FINGERS[k.finger], `指法入門：${JSON.stringify(c)} 要有對應的手指`);
    if (k?.shift) ok(K.handOf(k.shiftFinger) !== K.handOf(k.finger), `指法入門：${c} 的 Shift 要用另一隻手`);
  }
  const onBoard = new Set(K.KEYBOARD.flat().map((k) => k.id));
  for (const c of used) { const k = K.keyFor(c); ok(k && onBoard.has(k.key) && (!k.shift || onBoard.has(k.shift)), `指法入門：鍵盤圖上有 ${JSON.stringify(c)} 的鍵`); }
  ok(K.KEYBOARD.flat().every((k) => K.FINGERS[k.f]), "指法入門：鍵盤圖每個鍵都有手指顏色");
  // 和結算分析（shared/analyze.js）用同一套指法
  for (const c of "`1234567890-=qwertyuiop[]\\asdfghjkl;'zxcvbnm,./") eq(K.FINGERS[K.fingerOf(c)], fingerName(baseKey(c)), `指法入門：${c} 的手指和分析頁一致`);
  eq([K.keyFor("A").shift, K.keyFor("P").shift, K.keyFor("(").finger, K.keyFor("(").shift, K.keyFor("{").finger], ["ShiftR", "ShiftL", "rr", "ShiftL", "rp"], "指法入門：大寫與符號的 Shift、手指");
  ok(K.howTo("A").includes("右手小指按住 Shift") && K.howTo("A").includes("左手小指"), "指法入門：念出怎麼打大寫");
  // 最常錯的鍵（用判定引擎實際打一次）
  const ty = new Typist("block"); ty.setText("Fa;");
  [["i", "f"], ["i", "F"], ["i", "s"], ["i", "a"], ["i", "l"], ["i", "l"], ["i", ";"]].forEach((e, i) => ty.apply([i * 100, ...e]));
  const mk = K.missedKeys(ty.keys);
  eq(mk.map((m) => [m.ch, m.n, m.finger]), [[";", 2, "rp"], ["F", 1, "li"], ["a", 1, "lp"]], "指法入門：最常錯的鍵與手指");
  ok(ty.chunkDone() && summarize(ty, "en", 700).acc < K.PASS_ACC, "指法入門：正確率不到 90% 不打勾");
  eq([K.nextLesson({}), K.nextLesson({ home: { pass: true } }), K.nextLesson(Object.fromEntries(K.LESSONS.map((l) => [l.id, { pass: true }])))], [0, 1, -1], "指法入門：建議的下一課");
  ok(!/\b(adv|ad-|banner|sponsor)/.test(readFileSync(path.join(ROOT, "client/keys.html"), "utf8") + readFileSync(path.join(ROOT, "client/keys.css"), "utf8")), "指法入門：class 名稱不會被廣告阻擋外掛擋掉");
  ok(!/[."'\s](adv|ad-|banner|sponsor)[\w-]*/.test(["client/online.js", "client/style.css"].map((f) => readFileSync(path.join(ROOT, f), "utf8")).join("").replace(/\/api\/quest/g, "")), "線上面板：class 名稱不會被廣告阻擋外掛擋掉");
}

console.log(`測試：${pass} 項通過，${fail} 項失敗`);
process.exit(fail ? 1 : 0);
