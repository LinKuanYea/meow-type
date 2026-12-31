// 裝扮：前端畫圖與伺服器（價格、取得方式）共用。全部原創像素圖。
// 貓的格子是 16 × 14（cat.js）：最上面 2 列留給帽子，貓身體從第 2 列開始。
// from：取得方式（關卡 id＝打倒那一關的 Boss 掉落；"boss:" + id＝世界 Boss 限定，shared/boss.js；"event:" + id＝限時活動，shared/event.js）
// 圖：每一列 16 個字元，"." 是透明，其他字母查 pal 的顏色。
export const SLOTS = [["fur", "毛色"], ["hat", "帽子"], ["face", "臉"], ["neck", "脖子"], ["back", "背後"]];

export const ITEMS = [
  // 毛色：k 外框、o 毛、w 肚子、e 眼睛、p 鼻子
  { id: "fur-orange", slot: "fur", name: "橘貓", price: 0, fur: { k: "#3b2418", o: "#f2a03d", w: "#fff3e0", e: "#1a1a1a", p: "#f08da0" } },
  { id: "fur-gray", slot: "fur", name: "灰貓", price: 30, fur: { k: "#3e3e48", o: "#9a9aa8", w: "#e8e8ee", e: "#1a1a1a", p: "#e89aa8" } },
  { id: "fur-cream", slot: "fur", name: "奶油貓", price: 30, fur: { k: "#6b4a2e", o: "#f3d7a6", w: "#fff8ec", e: "#2a2a2a", p: "#f08da0" } },
  { id: "fur-black", slot: "fur", name: "黑貓", price: 50, fur: { k: "#0d0d10", o: "#34343c", w: "#d9d9e0", e: "#f5d142", p: "#f08da0" } },
  { id: "fur-white", slot: "fur", name: "白貓", price: 50, fur: { k: "#7a6a60", o: "#fbf7f0", w: "#ffffff", e: "#4a8bd6", p: "#f4a0b0" } },
  // 有花紋的毛色：pat＝花紋（shared/catpix.js 的 furColor），a、b＝花紋的顏色
  { id: "fur-tabby", slot: "fur", name: "虎斑貓", price: 80, fur: { k: "#4a3220", o: "#c99a5b", w: "#f6e7cc", e: "#2a6b2a", p: "#e48a8a", a: "#8a5a2e", pat: "tabby" } },
  { id: "fur-calico", slot: "fur", name: "三花貓", price: 120, fur: { k: "#4a3a30", o: "#fbf5ea", w: "#ffffff", e: "#c98a1a", p: "#f08da0", a: "#e8892f", b: "#2e2a2a", pat: "calico" } },
  { id: "fur-tuxedo", slot: "fur", name: "賓士貓", price: 150, fur: { k: "#0d0d10", o: "#2b2b33", w: "#ffffff", e: "#7fd36a", p: "#f4a0b0", pat: "tux" } },
  { id: "fur-siamese", slot: "fur", name: "暹羅貓", price: 220, fur: { k: "#4a3428", o: "#f3e6cf", w: "#fff9ef", e: "#3f8ee0", p: "#6b4a3a", a: "#5c4033", pat: "points" } },
  { id: "fur-tortie", slot: "fur", name: "玳瑁貓", price: 350, fur: { k: "#1c1410", o: "#3a2a22", w: "#5a3e2e", e: "#e8b23a", p: "#c98a7a", a: "#d9772e", b: "#8a5a2e", pat: "tortie" } },
  // 帽子
  { id: "hat-cap", slot: "hat", name: "棒球帽", price: 40, y: 1, pal: { c: "#3f6fd1", b: "#2a4e9a" },
    art: ["..........cccc..", "..........bbbbbb"] },
  { id: "hat-fisher", slot: "hat", name: "漁夫帽", price: 40, y: 0, pal: { h: "#c9b37e", b: "#8a6d3b" },
    art: ["..........hhhh..", "..........bbbb..", "........hhhhhhhh"] },
  { id: "hat-beanie", slot: "hat", name: "Python 毛帽", from: "py-1-3", y: 0, pal: { b: "#3b6fb5", y: "#f5c542" },
    art: ["............y...", "..........bbbbb.", "..........yyyyy."] },
  { id: "hat-headband", slot: "hat", name: "for 頭帶", from: "py-4-6", y: 3, pal: { r: "#d64545", w: "#ffffff" },
    art: ["..........rrwrrr", "........rr......"] },
  { id: "hat-chef", slot: "hat", name: "陣列廚師帽", from: "cpp-6-7", y: 0, pal: { w: "#ffffff", g: "#d9d9e0" },
    art: ["..........wwwww.", ".........wwwwwww", "..........ggggg."] },
  { id: "hat-crown", slot: "hat", name: "if 皇冠", from: "cpp-3-4", y: 0, pal: { y: "#f5c542", r: "#d64545", d: "#b8860b" },
    art: ["..........y.y.y.", "..........yyyyy.", "..........dyryd."] },
  { id: "hat-scholar", slot: "hat", name: "夫子頭巾", from: "zh-1-5", y: 0, pal: { k: "#2b2b33", r: "#8a2e2e" },
    art: ["...........kkk..", "..........kkkkk.", "..........rrrrr."] },
  // 中文島人物誌（第 4～6 章的 Boss）
  { id: "hat-dongpo", slot: "hat", name: "東坡帽", from: "zh-4-3", y: 0, pal: { k: "#26262e", g: "#5a5a6a" },
    art: ["..........kkkkk.", "..........kgkgk.", ".........kkkkkkk"] },
  { id: "hat-fox", slot: "hat", name: "聊齋狐耳", from: "zh-5-4", y: 0, pal: { w: "#ffffff", r: "#d64545", k: "#8e2a20" },
    art: ["..........k...k.", ".........www.www", ".........wrw.wrw"] },
  { id: "hat-bamboo", slot: "hat", name: "竹編斗笠", from: "zh-6-4", y: 0, pal: { y: "#f0dc9a", d: "#7a5a26" },
    art: ["............d...", "..........yyyyy.", "........yydyydyy"] },
  { id: "hat-antenna", slot: "hat", name: "指標天線", from: "boss:segfault", y: 0, pal: { r: "#e05a5a", k: "#3b3b48" },
    art: ["..........r...r.", "..........k...k."] },
  // 限時活動（shared/event.js）："xmas26-5"＝打倒活動 Boss 掉落、"event:xmas26"＝全站目標達成的禮物
  { id: "hat-santa", slot: "hat", name: "聖誕帽", from: "xmas26-5", y: 0, pal: { r: "#d63a3a", w: "#ffffff" },
    art: ["...........rrrw.", "..........rrrrr.", "..........wwwww."] },
  { id: "hat-antler", slot: "hat", name: "麋鹿角", from: "event:xmas26", y: 0, pal: { a: "#8a5a2e" },
    art: ["........a.a..a.a", ".........aa..aa.", "..........a..a.."] },
  { id: "hat-sprout", slot: "hat", name: "發芽小豆苗", price: 40, y: 0, pal: { g: "#5fae4c", d: "#3f7f35" },
    art: ["...........gg.gg", "............gdg.", ".............d.."] },
  { id: "hat-party", slot: "hat", name: "生日派對帽", price: 60, y: 0, pal: { w: "#ffffff", p: "#e05a9a", y: "#f5c542" },
    art: ["............w...", "...........pyp..", "..........ppypp."] },
  { id: "hat-bow", slot: "hat", name: "大蝴蝶結", price: 80, y: 1, pal: { r: "#e8506a", d: "#a8324a" },
    art: ["........rr.rr...", "........rrdrr...", ".........r.r...."] },
  { id: "hat-headphones", slot: "hat", name: "Lo-fi 讀書耳機", price: 160, y: 1, pal: { k: "#2f2f3a", r: "#e05a5a", g: "#9a9aa8" },
    art: ["..........kkkkk.", ".........k.....k", "........rr.....r", "........rr.....r"] },
  { id: "hat-wizard", slot: "hat", name: "Debug 巫師帽", price: 380, y: 0, pal: { p: "#5a3fa0", y: "#f5c542", b: "#3b2a70" },
    art: ["............pp..", "...........pypp.", ".........bbbbbbb"] },
  // 臉
  { id: "face-shades", slot: "face", name: "墨鏡", price: 50, y: 4, pal: { d: "#151515", s: "#5a5a66" },
    art: ["...........sssss", "...........ddddd"] },
  { id: "face-calc", slot: "face", name: "計算機眼鏡", from: "cpp-2-5", y: 4, pal: { g: "#2d2d2d" },
    art: ["...........ggggg", "...........g.g.g"] },
  { id: "face-monocle", slot: "face", name: "while 單眼鏡", from: "py-3-6", y: 4, pal: { g: "#c9a227" },
    art: ["..............g.", ".............g.g", "..............g.", "...............g"] },
  { id: "face-patch", slot: "face", name: "排序眼罩", from: "cpp-7-5", y: 4, pal: { d: "#151515" },
    art: ["..........dddddd", ".............ddd"] },
  { id: "face-magnifier", slot: "face", name: "拼字放大鏡", from: "boss:typo-cat", y: 4, pal: { g: "#c9a227", l: "#bfe3f5" },
    art: ["...........ggg..", "...........glg..", "...........ggg..", "..........g....."] },
  { id: "face-blush", slot: "face", name: "害羞腮紅", price: 40, y: 6, pal: { s: "#f47a9a" },
    art: ["..........ss..s."] },
  { id: "face-round", slot: "face", name: "圓框書呆眼鏡", price: 70, y: 4, pal: { k: "#3b3b48" },
    art: ["............k.k.", "...........k.k.k", "............k.k."] },
  { id: "face-mustache", slot: "face", name: "紳士八字鬍", price: 110, y: 6, pal: { m: "#141010" },
    art: ["...........mm.mm", "..........m.....", "...............m"] },
  { id: "face-brace", slot: "face", name: "{ } 大括號耳環", price: 130, y: 4, pal: { y: "#f5c542", d: "#b8860b" },
    art: ["........yy......", ".......y........", "......y.........", ".......y........", "........yd......"] },
  { id: "face-vr", slot: "face", name: "VR 虛擬實境眼鏡", price: 260, y: 4, pal: { k: "#2d2d2d", b: "#4a8bd6", c: "#9fd3f5" },
    art: ["..........kkkkkk", "..........kbcbck", "..........kkkkkk"] },
  // 脖子
  { id: "neck-red", slot: "neck", name: "紅圍巾", price: 30, y: 7, pal: { s: "#d64545", t: "#a32f2f" },
    art: ["..........ssssss", ".........tt....."] },
  { id: "neck-blue", slot: "neck", name: "藍圍巾", price: 30, y: 7, pal: { s: "#4a8bd6", t: "#2f5fa3" },
    art: ["..........ssssss", ".........tt....."] },
  { id: "neck-snake", slot: "neck", name: "小蛇圍巾", from: "py-2-6", y: 7, pal: { g: "#4caf50", d: "#2e7d32", e: "#111111" },
    art: ["..........gdgdge", ".........gg....."] },
  { id: "neck-bell", slot: "neck", name: "while 鈴鐺項圈", from: "cpp-4-7", y: 7, pal: { r: "#d64545", y: "#f5c542", d: "#b8860b" },
    art: ["..........rrrrrr", "............yd.."] },
  { id: "neck-pyscarf", slot: "neck", name: "蟒紋領巾", from: "boss:py-snake", y: 7, pal: { g: "#3b8f5a", y: "#f5c542" },
    art: ["..........gygygy", ".........gg....."] },
  { id: "neck-stamp", slot: "neck", name: "鄉愁郵票項鍊", from: "zh-7-3", y: 7, pal: { b: "#4a8bd6", w: "#ffffff", r: "#d64545" },
    art: ["..........b...b.", "...........www..", "...........wrw..", "...........www.."] },
  { id: "neck-bowtie", slot: "neck", name: "紅色小領結", price: 50, y: 7, pal: { r: "#d64545", d: "#8e2a20" },
    art: ["...........r.r..", "...........rdr..", "...........r.r.."] },
  { id: "neck-keyboard", slot: "neck", name: "鍵盤圍巾", price: 150, y: 7, pal: { d: "#3b3b48", w: "#f3f3f7", y: "#f5c542" },
    art: ["..........dwdwdy", ".........dw....."] },
  { id: "neck-pearl", slot: "neck", name: "珍珠項鍊", price: 280, y: 7, pal: { w: "#fffaf0", s: "#d9d3c7", p: "#f08da0" },
    art: ["..........w.w.w.", "...........wsw..", "............p..."] },
  { id: "neck-medal", slot: "neck", name: "AC 金牌", price: 480, y: 7, pal: { b: "#3f6fd1", y: "#f5c542", d: "#b8860b", g: "#3fae4c" },
    art: ["..........b...b.", "...........b.b..", "............y...", "...........yyy..", "...........ygy..", "............d..."] },
  // 背後
  { id: "back-cout", slot: "back", name: "cout 斗篷", from: "cpp-1-5", y: 6, pal: { c: "#c0392b", d: "#8e2a20", y: "#f5c542" },
    art: ["....ccccc.......", "...cccccccc.....", "..ccycyccd......", ".cccdccd........", "ccd............."] },
  { id: "back-bag", slot: "back", name: "list 背包", from: "py-5-5", y: 6, pal: { b: "#3b6fb5", d: "#2a4e9a", y: "#f5c542" },
    art: ["....bbbb........", "...bdyydb.......", "...bbbbbb.......", "...bdbbdb......."] },
  { id: "back-wings", slot: "back", name: "for 迴圈翅膀", from: "cpp-5-5", y: 4, pal: { w: "#ffffff", g: "#c9c9d6" },
    art: [".....ww.........", "....wwgw........", "...wwwgww.......", "....wwww........"] },
  { id: "back-scroll", slot: "back", name: "太史公竹簡", from: "zh-2-3", y: 6, pal: { y: "#d9b36a", d: "#9a7436", r: "#b33a2e" },
    art: ["...ydydyd.......", "...ydydyd.......", "...rrrrrr.......", "...ydydyd.......", "...ydydyd......."] },
  { id: "back-moon", slot: "back", name: "謫仙明月", from: "zh-3-4", y: 0, pal: { y: "#fbe58a", d: "#e0bf4a" },
    art: ["..yyy...........", ".yydyy..........", ".yyyyy..........", ".ydyyy..........", "..yyy..........."] },
  { id: "back-except", slot: "back", name: "except 披風", from: "boss:except-king", y: 6, pal: { c: "#7b3fb5", d: "#5a2a8a", y: "#f5c542" },
    art: ["....ccccc.......", "...cccccccc.....", "..ccyccycd......", ".cccdccd........", "ccd............."] },
  { id: "back-balloon", slot: "back", name: "Hello 氣球", price: 50, y: 0, pal: { r: "#e05a5a", w: "#ffd0d0", k: "#5a5a66" },
    art: ["...rrr..........", "..rrwrr.........", "..rrrrr.........", "...rrr..........", "....k...........", ".....k..........", "......k........."] },
  { id: "back-guitar", slot: "back", name: "木吉他", price: 180, y: 5, pal: { k: "#3b2418", b: "#c0392b", d: "#8e2a20", w: "#f3e2c0" },
    art: [".k..............", "..k.............", "...k............", "...bbb..........", "..bbwbb.........", "..bdbdb.........", "...bbb.........."] },
  { id: "back-bat", slot: "back", name: "蝙蝠翅膀", price: 220, y: 3, pal: { k: "#2b1d3a", d: "#5a3f7a", l: "#7b5aa0" },
    art: ["..k.....k.......", "..kk...kk.......", "..kdk.kdk.......", "...kdldk........", "....kddk........"] },
  { id: "back-jetpack", slot: "back", name: "火箭背包", price: 450, y: 5, pal: { g: "#9aa3b5", d: "#5f6878", w: "#4a8bd6", y: "#f5c542", r: "#e05a5a" },
    art: ["...dggd.........", "...gwwg.........", "...gggg.........", "...gwwg.........", "...dggd.........", "....yy..........", "....ry..........", ".....r.........."] },
];
export const ITEM = new Map(ITEMS.map((x) => [x.id, x]));
export const DEFAULT_OUTFIT = { fur: "fur-orange" };
export const FREE_ITEMS = ITEMS.filter((x) => x.price === 0).map((x) => x.id);

/* ---------- 每隻貓各自的裝扮（衣櫃） ----------
 * 擁有的每一種毛色是一隻貓。資料庫裡：
 *   users.outfit 的 fur ＝ 哪一隻是「主貓」（一般練習跑道、分享圖片、縮時影片、排行榜用的那隻）
 *   users.cat_outfits ＝ { 毛色: { hat, face, neck, back } }：每隻貓的配件（唯一的真實來源）
 * users.outfit 裡的配件只是主貓裝扮的副本（每次存檔一起寫），給舊程式和退版用；讀的時候以 cat_outfits 為準。
 * 一件配件同時只能穿在一隻貓身上（像真的衣服）。 */
export const ACC_SLOTS = ["hat", "face", "neck", "back"];
const isFree = (id) => FREE_ITEMS.includes(id);
/** 整理衣櫃：只留下擁有的貓、擁有而且部位對得上的配件；同一件配件只留給一隻貓（主貓優先，再照毛色順序） */
export function cleanWardrobe(main, cats, owned) {
  const has = (id) => owned.has(id) || isFree(id);
  const furs = ITEMS.filter((it) => it.slot === "fur" && has(it.id)).map((it) => it.id);
  if (!furs.includes(main)) main = DEFAULT_OUTFIT.fur;
  const used = new Set(), out = {};
  for (const f of [main, ...furs.filter((x) => x !== main)]) {
    const o = {};
    for (const s of ACC_SLOTS) {
      const id = cats?.[f]?.[s];
      if (typeof id === "string" && ITEM.get(id)?.slot === s && has(id) && !used.has(id)) { o[s] = id; used.add(id); }
    }
    if (Object.keys(o).length) out[f] = o;
  }
  return { main, cats: out };
}
/** 某一隻貓的整套裝扮（預設是主貓） */
export const outfitOf = (w, fur = w.main) => ({ fur, ...(w.cats[fur] || {}) });
/** 舊資料（還沒有 cat_outfits）：users.outfit 的配件變成那隻主貓的裝扮 */
export function migrateOutfit(o) {
  const main = typeof o?.fur === "string" ? o.fur : DEFAULT_OUTFIT.fur, acc = {};
  for (const s of ACC_SLOTS) if (typeof o?.[s] === "string") acc[s] = o[s];
  return { main, cats: Object.keys(acc).length ? { [main]: acc } : {} };
}
/** 從資料庫的兩個欄位（JSON 字串）讀衣櫃 */
export function readWardrobe(outfitJson, catsJson, owned) {
  let o = {}, c = null;
  try { o = JSON.parse(outfitJson || "{}") || {}; } catch {}
  try { c = catsJson ? JSON.parse(catsJson) : null; } catch {}
  const w = c && typeof c === "object" && !Array.isArray(c) ? { main: typeof o.fur === "string" ? o.fur : DEFAULT_OUTFIT.fur, cats: c } : migrateOutfit(o);
  return cleanWardrobe(w.main, w.cats, owned);
}

/** 整理裝扮：只留下有擁有、而且部位對得上的 */
export function cleanOutfit(o, owned) {
  const r = { ...DEFAULT_OUTFIT };
  for (const [slot] of SLOTS) {
    const id = o?.[slot];
    if (id && ITEM.get(id)?.slot === slot && (owned.has(id) || FREE_ITEMS.includes(id))) r[slot] = id;
  }
  return r;
}
