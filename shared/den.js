// 貓窩：房間大小、家具目錄、擺設檢查。前端畫圖與伺服器（價格、取得方式、擺設驗證）共用。全部原創像素圖。
// 房間是 ROOM.w × ROOM.h 格；最上面 ROOM.wall 列是牆，下面是地板。
// 家具的圖：每格 8 × 8 個像素（PX），所以每一列的字元數是 w × 8；"." 是透明，其他字母查 pal 的顏色。
// 地板家具的圖可以比佔的格子高（例如貓跳台佔 2 × 1 格、圖有 2 × 4 格高）：圖的下緣對齊佔的格子，多出來的往上畫（像站在牆前面）。
// walk ＝ 貓可以從上面走過去（地毯、坐墊）；其他地板家具會擋路，貓要繞過去。
// 取得方式：from ＝ 世界 Boss 限定（打倒才拿得到、不能買）；learn ＝ 跟學習進度連動（免費、不能買，由伺服器依進度解鎖）；price ＝ 用小魚乾買（和裝扮同一份小魚乾）。

export const ROOM = { w: 12, h: 8, wall: 3 }; // 沒擴建的房間
export const PX = 8;
export const MAX_PLACED = 30;

/* ---------- 擴建：用小魚乾把房間加寬（要照順序買）。最多擺幾件家具、最多幾隻貓跟著房間變大 ---------- */
// 擴建記在 items 表（id 以 "den-room-" 開頭、how＝"buy"）；擁有幾個（從第一個連續算）＝擴建到第幾級
export const ROOMS = [
  { w: 12, max: MAX_PLACED, cats: 5 },
  { id: "den-room-16", name: "擴建：加寬到 16 格", w: 16, max: 40, cats: 7, price: 200, how: "房間往右加寬 4 格，最多擺 40 件家具、出來玩的貓最多 7 隻" },
  { id: "den-room-20", name: "擴建：加寬到 20 格", w: 20, max: 50, cats: 9, price: 400, how: "房間再往右加寬 4 格，最多擺 50 件家具、出來玩的貓最多 9 隻" },
];
export const ROOM_ITEM = new Map(ROOMS.filter((r) => r.id).map((r) => [r.id, r]));
/** 擴建到第幾級（0＝沒擴建）；have ＝ 擁有的 id（Set 或陣列） */
export function roomLevel(have) {
  const h = have instanceof Set ? have : new Set(have || []);
  let n = 0; while (ROOMS[n + 1] && h.has(ROOMS[n + 1].id)) n++;
  return n;
}
/** 第幾級的房間大小 */
export const roomOf = (level = 0) => ({ ...ROOM, w: (ROOMS[level] || ROOMS[0]).w });
/** 這個大小的房間最多擺幾件、最多幾隻貓 */
export const maxPlacedOf = (room = ROOM) => (ROOMS.find((r) => r.w === room.w) || ROOMS[0]).max;
export const maxCatsOf = (room = ROOM) => (ROOMS.find((r) => r.w === room.w) || ROOMS[0]).cats;

/* ---------- 牆紙與地板：price 0 是一開始就有的；其他用小魚乾買（記在 items 表）。選了哪一個存在 users.den ---------- */
// 圖案由 wallColor／floorColor 依像素位置算顏色（前端畫背景、商店的小圖都用這兩個）
export const THEMES = [
  { id: "den-wall-cream", kind: "wall", name: "奶油點點壁紙", price: 0, how: "一開始的壁紙：奶油色直條加小點點" },
  { id: "den-wall-mint", kind: "wall", name: "薄荷條紋壁紙", price: 60, how: "清爽的薄荷綠寬條紋" },
  { id: "den-wall-night", kind: "wall", name: "星空壁紙", price: 150, how: "深藍色的夜空，滿滿的小星星" },
  { id: "den-wall-code", kind: "wall", name: "程式碼壁紙", price: 220, how: "深色底上一行行彩色的程式碼（不是真的程式）" },
  { id: "den-floor-wood", kind: "floor", name: "木地板", price: 0, how: "一開始的地板：暖色木頭地板" },
  { id: "den-floor-tile", kind: "floor", name: "藍白磁磚", price: 60, how: "藍白相間的方格磁磚" },
  { id: "den-floor-carpet", kind: "floor", name: "粉紅毛毯", price: 100, how: "整片軟軟的粉紅色長毛地毯" },
  { id: "den-floor-tatami", kind: "floor", name: "榻榻米", price: 140, how: "草蓆編織的榻榻米，有深色的包邊" },
];
export const THEME = new Map(THEMES.map((t) => [t.id, t]));
export const DEFAULT_WALL = "den-wall-cream", DEFAULT_FLOOR = "den-floor-wood";
/** 一個小小的固定雜訊（同一個位置每次都一樣） */
const noise = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** 牆上 (x, y) 這個像素的顏色；H ＝ 牆的高度（像素） */
export function wallColor(id, x, y, H) {
  if (y < 2) return y === 0 ? "#8a5428" : "#b77940"; // 上面的木條
  if (y >= H - 3) return y === H - 3 ? "#8a5428" : "#b77940"; // 踢腳板
  switch (id) {
    case "den-wall-mint": return x % 12 < 6 ? "#cdeedd" : "#e6f7ee";
    case "den-wall-night": { const n = noise(x, y); return n < 0.025 ? "#fff3b0" : n < 0.04 ? "#9fb4ff" : y < 8 ? "#1d2a4f" : "#24345e"; }
    case "den-wall-code": {
      const line = Math.floor((y - 2) / 3), r = (y - 2) % 3;
      if (r !== 1) return "#232733";
      const indent = (line % 4) * 3 + 2, len = 6 + Math.floor(noise(line, 7) * 14), col = ["#7fd36a", "#6fb0f0", "#f5c542", "#f08da0"][line % 4];
      const xx = x % 40;
      return xx >= indent && xx < indent + len && (xx - indent) % 5 !== 4 ? col : "#232733";
    }
    default: return x % 8 === 5 && y % 8 === 4 ? "#ebc995" : x % 8 < 2 ? "#f1d9b2" : "#f8e8cc"; // 奶油點點
  }
}
/** 地板 (x, y) 這個像素的顏色；y 從地板最上面算 0 */
export function floorColor(id, x, y) {
  switch (id) {
    case "den-floor-tile": { const a = Math.floor(x / 8) + Math.floor(y / 8); return x % 8 === 7 || y % 8 === 7 ? "#c9d6e6" : a % 2 ? "#5a8fd0" : "#f3f7fb"; }
    case "den-floor-carpet": { const n = noise(x, y); return y === 0 ? "#c05a7a" : n < 0.12 ? "#f6b5c8" : n > 0.9 ? "#d97894" : "#eb9ab2"; }
    case "den-floor-tatami": {
      const bx = Math.floor(x / 16), by = Math.floor(y / 8), vert = (bx + by) % 2 === 0;
      if (y % 8 === 7 || x % 16 === 15) return "#9a9a62"; // 包邊
      return (vert ? x % 2 : y % 2) ? "#c9c48a" : "#d8d49c";
    }
    default: { // 木地板
      if (y === 0) return "#9a6638";
      const r = Math.floor(y / 4), off = (r * 7) % 16, plank = Math.floor((x + off) / 16), wood = ["#c8915a", "#c08850", "#cf9a62", "#bb8249"];
      if (y % 4 === 3 || (x + off) % 16 === 0) return "#9a6638";
      return noise(x, y) < 0.05 ? "#d6a46c" : wood[(plank * 3 + r * 5) % wood.length];
    }
  }
}

/** 書櫃一格放一本書：每層的左上角（圖裡的像素座標），一本書 2 × 5 */
const bookSlots = () => { const s = []; for (const y of [3, 10, 17]) for (let i = 0; i < 6; i++) s.push([3 + i * 3, y]); return s; };
/** 獎盃架：每層 3 個，一個 5 × 5 */
const trophySlots = () => { const s = []; for (const y of [2, 9, 16]) for (let i = 0; i < 3; i++) s.push([3 + i * 7, y]); return s; };

export const DEN = [
  /* ---------- 跟學習連動的家具 ---------- */
  {
    id: "den-books", name: "書櫃", w: 3, h: 1, zone: "floor", learn: "books", how: "打倒任何一章的 Boss，就會出現第一本書；每打倒一章多一本",
    // k 外框、w 木頭、d 深色木頭、b 櫃子裡面
    pal: { k: "#4a2c17", w: "#b77940", d: "#8a5428", b: "#5c3a20" }, slots: bookSlots(), slotSize: [2, 5],
    art: [
      ".kkkkkkkkkkkkkkkkkkkkkk.",
      "kwwwwwwwwwwwwwwwwwwwwwwk",
      "kwkkkkkkkkkkkkkkkkkkkkwk",
      "kwkbbbbbbbbbbbbbbbbbbkwk",
      "kwkbbbbbbbbbbbbbbbbbbkwk",
      "kwkbbbbbbbbbbbbbbbbbbkwk",
      "kwkbbbbbbbbbbbbbbbbbbkwk",
      "kwkbbbbbbbbbbbbbbbbbbkwk",
      "kwkddddddddddddddddddkwk",
      "kwkkkkkkkkkkkkkkkkkkkkwk",
      "kwkbbbbbbbbbbbbbbbbbbkwk",
      "kwkbbbbbbbbbbbbbbbbbbkwk",
      "kwkbbbbbbbbbbbbbbbbbbkwk",
      "kwkbbbbbbbbbbbbbbbbbbkwk",
      "kwkbbbbbbbbbbbbbbbbbbkwk",
      "kwkddddddddddddddddddkwk",
      "kwkkkkkkkkkkkkkkkkkkkkwk",
      "kwkbbbbbbbbbbbbbbbbbbkwk",
      "kwkbbbbbbbbbbbbbbbbbbkwk",
      "kwkbbbbbbbbbbbbbbbbbbkwk",
      "kwkbbbbbbbbbbbbbbbbbbkwk",
      "kwkbbbbbbbbbbbbbbbbbbkwk",
      "kwwwwwwwwwwwwwwwwwwwwwwk",
      "kddkkkkkkkkkkkkkkkkkkddk",
    ],
  },
  {
    id: "den-trophy", name: "獎盃架", w: 3, h: 1, zone: "floor", learn: "trophies", how: "打倒大 Boss（每章最後一關），就會多一座迷你 Boss 獎盃",
    pal: { k: "#3e2a1c", w: "#e9d3a8", d: "#c4a574", b: "#7b5a3c", g: "#d9b44a" }, slots: trophySlots(), slotSize: [5, 5],
    art: [
      "kkkkkkkkkkkkkkkkkkkkkkkk",
      "kwwwwwwwwwwwwwwwwwwwwwwk",
      "kwbbbbbbbbbbbbbbbbbbbbwk",
      "kwbbbbbbbbbbbbbbbbbbbbwk",
      "kwbbbbbbbbbbbbbbbbbbbbwk",
      "kwbbbbbbbbbbbbbbbbbbbbwk",
      "kwbbbbbbbbbbbbbbbbbbbbwk",
      "kwddddddddddddddddddddwk",
      "kwwwwwwwwwwwwwwwwwwwwwwk",
      "kwbbbbbbbbbbbbbbbbbbbbwk",
      "kwbbbbbbbbbbbbbbbbbbbbwk",
      "kwbbbbbbbbbbbbbbbbbbbbwk",
      "kwbbbbbbbbbbbbbbbbbbbbwk",
      "kwbbbbbbbbbbbbbbbbbbbbwk",
      "kwddddddddddddddddddddwk",
      "kwwwwwwwwwwwwwwwwwwwwwwk",
      "kwbbbbbbbbbbbbbbbbbbbbwk",
      "kwbbbbbbbbbbbbbbbbbbbbwk",
      "kwbbbbbbbbbbbbbbbbbbbbwk",
      "kwbbbbbbbbbbbbbbbbbbbbwk",
      "kwbbbbbbbbbbbbbbbbbbbbwk",
      "kwddddddddddddddddddddwk",
      "kwwwwwwwwggggggggwwwwwwk",
      "kkkkkkkkkkkkkkkkkkkkkkkk",
    ],
  },
  {
    id: "den-news", name: "新聞剪報牆", w: 3, h: 2, zone: "wall", learn: "news", need: 3, how: "完成 3 篇每日新聞（拿到 1 顆星以上）",
    // 軟木板：k 框、c 軟木、s 軟木斑點；剪報（最多 5 張）和篇數的小牌子由前端依篇數畫上去
    pal: { k: "#6b4524", c: "#d4a86a", s: "#bf8f52", l: "#8a5a30" },
    slots: [[2, 2], [8, 3], [15, 2], [3, 9], [9, 8]], slotSize: [6, 5], countAt: [14, 7],
    art: [
      "kkkkkkkkkkkkkkkkkkkkkkkk",
      "kllllllllllllllllllllllk",
      "klccccccccccsccccccccclk",
      "klccccsccccccccccccccclk",
      "klccccccccccccsccccccclk",
      "klcscccccccccccccccccclk",
      "klccsccccccccccccccccclk",
      "klcccccccccccccccccscclk",
      "klcccscccccccccccccccclk",
      "klcccccccccccscccccccclk",
      "klccccccccccccccccccsclk",
      "klcscccccccccccccccccclk",
      "klccccccccccccccccsccclk",
      "klccccccsccccccccccccclk",
      "kllllllllllllllllllllllk",
      "kkkkkkkkkkkkkkkkkkkkkkkk",
    ],
  },

  /* ---------- 用小魚乾買的家具 ---------- */
  {
    id: "den-box", name: "紙箱", w: 2, h: 1, zone: "floor", price: 20, sit: [8, 12], front: 7, how: "貓咪最愛的紙箱，會跳進去窩著",
    pal: { k: "#6e4a26", c: "#d9a866", f: "#c8924f", d: "#7a5230", t: "#efd9a6", s: "#a8743f" },
    art: [
      "................",
      "................",
      "................",
      "ff............ff",
      ".fff........fff.",
      "..kkkkkkkkkkkk..",
      "..kddddddddddk..",
      "..kcccccccccck..",
      "..kttttttttttk..",
      "..kcccccccccck..",
      "..kcccssscscck..",
      "..kccsssssscck..",
      "..kcccssscscck..",
      "..kcccccccccck..",
      "..kcccccccccck..",
      "..kkkkkkkkkkkk..",
    ],
  },
  {
    id: "den-cushion", name: "坐墊", w: 2, h: 1, zone: "floor", price: 25, sit: [8, 4], walk: true, how: "軟軟的圓坐墊",
    pal: { k: "#9c3f55", p: "#f08da0", l: "#f9c0cb", y: "#f5c542" },
    art: [
      "................",
      "................",
      "...kkkkkkkkkk...",
      ".kkllllllllllkk.",
      ".kpppppyypppppk.",
      ".kppppyyyyppppk.",
      ".kkppppppppppkk.",
      "...kkkkkkkkkk...",
    ],
  },
  {
    id: "den-scratch", name: "貓抓板", w: 1, h: 1, zone: "floor", price: 30, use: { act: "scratch", at: "sides" }, how: "麻繩柱子，磨爪專用",
    pal: { k: "#5a3a20", r: "#d8b77a", s: "#b8955a", b: "#8a5a30", y: "#e05a5a" },
    art: [
      "...yy...",
      "...yy...",
      "..kkkk..",
      "..krrk..",
      "..kssk..",
      "..krrk..",
      "..kssk..",
      "..krrk..",
      "..kssk..",
      "..krrk..",
      "..kssk..",
      "..krrk..",
      "..kssk..",
      ".kkkkkk.",
      "kbbbbbbk",
      "kkkkkkkk",
    ],
  },
  {
    id: "den-plant", name: "貓草盆栽", w: 1, h: 1, zone: "floor", price: 35, use: { act: "plant", at: "sides" }, how: "一盆綠油油的貓草",
    pal: { g: "#5fae4c", d: "#3f7f35", k: "#7a3e22", p: "#c9693a", l: "#e08a55" },
    art: [
      "...g....",
      ".g.g.g..",
      ".g.gdg.g",
      "..dgdgg.",
      "g.dggdg.",
      ".ggdgdg.",
      "..gdgd..",
      "...dd...",
      "kkkkkkkk",
      "kllllllk",
      ".kppppk.",
      ".kppppk.",
      ".kppppk.",
      "..kppk..",
      "..kkkk..",
      "........",
    ],
  },
  {
    id: "den-rug", name: "地毯", w: 4, h: 2, zone: "floor", price: 40, flat: true, walk: true, use: { act: "rug", at: "on" }, how: "暖暖的條紋地毯，中間有腳印",
    pal: { k: "#8a3b2a", r: "#d9634a", o: "#f2a03d", c: "#fbe3b8", p: "#8a3b2a" },
    art: [
      "................................",
      "................................",
      "..kkkkkkkkkkkkkkkkkkkkkkkkkkkk..",
      ".krrrrrrrrrrrrrrrrrrrrrrrrrrrrk.",
      ".kroooooooooooooooooooooooooork.",
      ".krocccccccccpcccpccccccccccork.",
      ".kroccccccccpppcpppcccccccccork.",
      ".krocccccccccpcccpccccccccccork.",
      ".kroccccccccccpppcccccccccccork.",
      ".krocccccccccpppppccccccccccork.",
      ".krocccccccccpppppccccccccccork.",
      ".kroccccccccccccccccccccccccork.",
      ".kroooooooooooooooooooooooooork.",
      ".krrrrrrrrrrrrrrrrrrrrrrrrrrrrk.",
      "..kkkkkkkkkkkkkkkkkkkkkkkkkkkk..",
      "................................",
    ],
  },
  {
    id: "den-clock", name: "掛鐘", w: 1, h: 1, zone: "wall", price: 45, how: "圓圓的貓耳朵掛鐘",
    pal: { k: "#3b2418", o: "#f2a03d", w: "#fff8ec", h: "#3b2418" },
    art: [
      ".k....k.",
      "kok..kok",
      "kookkook",
      "kowwhwok",
      "kowwhwok",
      "kowwwhok",
      ".kowwok.",
      "..kkkk..",
    ],
  },
  {
    id: "den-window", name: "窗戶", w: 2, h: 2, zone: "wall", price: 50, use: { act: "window", at: "below" }, how: "看得到外面的天空（晚上會變成星空）",
    // s 天空、u 雲（晚上前端把 s 換成夜空、u 換成星星）
    pal: { k: "#5a3a20", w: "#f3e2c0", s: "#9fd3f5", u: "#ffffff", c: "#d9634a", d: "#b04a36" },
    art: [
      "cccccccccccccccc",
      "dkkkkkkkkkkkkkkd",
      ".kwwwwwwwwwwwwk.",
      ".kwssssswsssswk.",
      ".kwsuusswsssswk.",
      ".kwuuuuswssuswk.",
      ".kwssssswsuuuwk.",
      ".kwwwwwwwwwwwwk.",
      ".kwssssswsssswk.",
      ".kwssusswsssswk.",
      ".kwssssswsssuwk.",
      ".kwssssswsssswk.",
      ".kwwwwwwwwwwwwk.",
      "kkkkkkkkkkkkkkkk",
      "kwwwwwwwwwwwwwwk",
      ".kkkkkkkkkkkkkk.",
    ],
  },
  {
    id: "den-tower", name: "貓跳台", w: 2, h: 1, zone: "floor", price: 80, sit: [8, 14], how: "兩層的貓跳台，貓咪會跳到最上面",
    pal: { k: "#5a3a20", b: "#c8915a", d: "#9a6638", r: "#d8b77a", s: "#b8955a", p: "#8f7cd6" },
    art: [
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      ".kkkkkkkkkkkkkk.",
      "kbbbbbbbbbbbbbbk",
      ".kddddddddddddk.",
      "....krk.........",
      "....ksk.........",
      "....krk.........",
      "...kkkkkkkkkkk..",
      "..kbbbbbbbbbbbk.",
      "...kdddddddddk..",
      "....ksk...ksk...",
      "....krk...krk.p.",
      "....ksk...ksk.p.",
      "....krk...krk.p.",
      "....ksk...ksk.pp",
      "....krk...krk...",
      "....ksk...ksk...",
      ".kkkkkkkkkkkkkk.",
      "kbbbbbbbbbbbbbbk",
      "kkkkkkkkkkkkkkkk",
    ],
  },

  /* ---------- 用小魚乾買的家具（12-08 新增）：use ＝ 貓會怎麼用（act 動作、at 站在哪：sides 左右、front 前面、on 上面、below 牆上家具的正下方） ---------- */
  {
    id: "den-photo", name: "貓咪相框", w: 1, h: 1, zone: "wall", price: 30, how: "掛在牆上的全家福，照片裡是一隻橘貓",
    pal: {"k": "#8a5428", "w": "#fff8ec", "o": "#f2a03d", "p": "#f08da0"},
    art: [
      "kkkkkkkk",
      "kwwwwwwk",
      "kwowwowk",
      "kwoooowk",
      "kwkokowk",
      "kwoopowk",
      "kwwwwwwk",
      "kkkkkkkk",
    ],
  },
  {
    id: "den-yarnbasket", name: "毛線球籃", w: 1, h: 1, zone: "floor", price: 35, use: {"act": "play", "at": "sides"}, how: "一籃五顏六色的毛線球，貓咪會過去撥來撥去",
    pal: {"u": "#4a8bd6", "r": "#e05a5a", "y": "#f5c542", "k": "#6b4524", "b": "#c8915a", "d": "#9a6638"},
    art: [
      "..u.....",
      ".uuu.rr.",
      ".uyurrrr",
      "..uyyrrr",
      "kkkkkkkk",
      "kbdbdbdk",
      ".kdbdbk.",
      "..kkkk..",
    ],
  },
  {
    id: "den-bowl", name: "食盆和水碗", w: 2, h: 1, zone: "floor", price: 40, use: {"act": "eat", "at": "front"}, how: "放在小餐墊上的飯碗和水碗，貓咪會過來吃飯",
    pal: {"k": "#5a5a66", "d": "#c9c9d6", "n": "#a0643a", "u": "#5aa9e6", "w": "#bfe3f5", "s": "#e05a5a", "m": "#f9c0cb"},
    art: [
      "................",
      "................",
      "..nnnn....uuuu..",
      ".kdnndk..kwuuwk.",
      ".kssssk..kssssk.",
      "mmkkkkmmmmkkkkmm",
      "mmmmmmmmmmmmmmmm",
      "................",
    ],
  },
  {
    id: "den-walllamp", name: "壁燈", w: 1, h: 1, zone: "wall", price: 45, glow: [4, 3], how: "暖黃色的小壁燈，晚上會亮",
    pal: {"k": "#5a3a20", "y": "#ffe08a", "d": "#b8955a"},
    art: [
      "........",
      "..kkkk..",
      ".kyyyyk.",
      "kyyyyyyk",
      "kkkkkkkk",
      "...dd...",
      "..dddd..",
      "...kk...",
    ],
  },
  {
    id: "den-poster", name: "</> 喵程式海報", w: 2, h: 2, zone: "wall", price: 50, how: "黑底海報上有一隻橘貓和程式的角括號",
    pal: {"k": "#5a3a20", "p": "#2b2f3a", "o": "#f2a03d", "w": "#fff3e0", "r": "#f08da0", "g": "#7fd36a", "b": "#6fb0f0"},
    art: [
      ".kkkkkkkkkkkkkk.",
      ".kppppppppppppk.",
      ".kppopppppopppk.",
      ".kppoopppoopppk.",
      ".kppooooooopppk.",
      ".kppowoooowpppk.",
      ".kppooooooopppk.",
      ".kppooorooopppk.",
      ".kpppoooooppppk.",
      ".kppppppppppppk.",
      ".kpgggppppppppk.",
      ".kpgppbppbppgpk.",
      ".kpgpbppppbpgpk.",
      ".kpgppbppbppgpk.",
      ".kppppppppppppk.",
      ".kkkkkkkkkkkkkk.",
    ],
  },
  {
    id: "den-lamp", name: "落地燈", w: 1, h: 1, zone: "floor", price: 60, glow: [4, 4], how: "高高的落地燈，晚上會亮",
    pal: {"k": "#5a3a20", "y": "#ffe08a", "d": "#6b4524"},
    art: [
      "........",
      "..kkkk..",
      ".kyyyyk.",
      ".kyyyyk.",
      "kyyyyyyk",
      "kkkkkkkk",
      "...kk...",
      "...dd...",
      "...dd...",
      "...dd...",
      "...dd...",
      "...dd...",
      "...dd...",
      "...dd...",
      "...dd...",
      "...dd...",
      "...dd...",
      "...dd...",
      "...dd...",
      "...dd...",
      "...dd...",
      "..dddd..",
      ".kkkkkk.",
      "........",
    ],
  },
  {
    id: "den-tunnel", name: "貓隧道", w: 3, h: 1, zone: "floor", price: 70, use: {"act": "tunnel", "at": "sides"}, how: "綠色的布隧道，貓咪會在洞口探頭探腦",
    pal: {"k": "#24502f", "g": "#4caf50", "l": "#86d97a", "r": "#2e7d32", "d": "#163020"},
    art: [
      "........................",
      "..kkkkkkkkkkkkkkkkkkkkk.",
      ".kdddkllllllllllllllllk.",
      "kkdddkggrggrggrggrggrgk.",
      "kkdddkggrggrggrggrggrgk.",
      "kkdddkggrggrggrggrggrgk.",
      "..kkkrggrggrggrggrggrgk.",
      "...kkkkkkkkkkkkkkkkkkkk.",
    ],
  },
  {
    id: "den-bigplant", name: "大盆栽", w: 1, h: 1, zone: "floor", price: 75, use: {"act": "plant", "at": "sides"}, how: "比貓還高的龜背芋，貓咪會過去聞一聞",
    pal: {"g": "#4f9e3f", "l": "#7fd36a", "d": "#2f6b2a", "k": "#7a3e22", "p": "#c9693a", "q": "#e08a55"},
    art: [
      "..g.....",
      ".ggg..g.",
      "gglgg.gg",
      ".gggggg.",
      "..ggdgl.",
      "g..ggggg",
      "gg.gdgg.",
      "glggdg..",
      ".gggdg.g",
      "..gddggg",
      "g.gdgglg",
      "ggggdgg.",
      ".lggdg..",
      "..gddg..",
      "...dd...",
      "...dd...",
      "kkkkkkkk",
      "kppppppk",
      "kpqqpppk",
      ".kppppk.",
      ".kppppk.",
      ".kppppk.",
      "..kkkk..",
      "........",
    ],
  },
  {
    id: "den-lights", name: "彩色串燈", w: 3, h: 1, zone: "wall", price: 80, twinkle: [[2, 3], [6, 4], [10, 3], [14, 3], [18, 4], [22, 3]], how: "一串會一閃一閃的小燈泡",
    pal: {"k": "#5a5a66", "r": "#ff6b6b", "y": "#ffd84a", "g": "#6fe06f", "b": "#6fb0f0", "p": "#f08de0"},
    art: [
      "........................",
      "k...........k...........",
      ".kk.......kk.kk.......kk",
      "..rkkkkkkkg...bkkkkkkkr.",
      "..r...y...g...b...p...r.",
      "......y...........p.....",
      "........................",
      "........................",
    ],
  },
  {
    id: "den-bed", name: "圓圓貓床", w: 2, h: 1, zone: "floor", price: 90, sit: [8, 5], front: 5, walk: true, sleep: true, how: "軟綿綿的圓形貓床，貓咪會窩進去睡得很熟",
    pal: {"k": "#33416b", "r": "#6f86c9", "i": "#f6ead0", "d": "#d9c59e"},
    art: [
      "................",
      "...kkkkkkkkkk...",
      ".kkrrrrrrrrrrkk.",
      "krrriiiiiiiirrrk",
      "krriiiiiiiiiirrk",
      "krrrrddddddrrrrk",
      ".kkrrrrrrrrrrkk.",
      "...kkkkkkkkkk...",
    ],
  },
  {
    id: "den-catshelf", name: "貓咪跳板", w: 2, h: 1, zone: "wall", price: 100, sit: [8, 3], minY: 2, how: "釘在牆上低處的木板，貓咪會從地板跳上去（只能掛在最下面一列牆）",
    pal: {"k": "#5a3a20", "b": "#c8915a", "d": "#9a6638"},
    art: [
      "................",
      "................",
      "................",
      "kkkkkkkkkkkkkkkk",
      "bbbbbbbbbbbbbbbb",
      "kddddddddddddddd",
      ".kk..........kk.",
      "..k..........k..",
    ],
  },
  {
    id: "den-fountain", name: "貓咪飲水機", w: 1, h: 1, zone: "floor", price: 120, use: {"act": "drink", "at": "sides"}, how: "會一直冒泡泡的飲水機，貓咪會過去喝水",
    pal: {"u": "#5aa9e6", "k": "#5a5a66", "w": "#f3f3f7", "b": "#3a7cc0"},
    art: [
      "........",
      "...u....",
      "..u.u...",
      "..u..u..",
      "........",
      ".kkkkkk.",
      "kuuuuuuk",
      "kwuwuuwk",
      ".kwwwwk.",
      ".kwwwwk.",
      ".kwbbwk.",
      ".kwbbwk.",
      ".kwwwwk.",
      ".kwwwwk.",
      ".kkkkkk.",
      "........",
    ],
  },
  {
    id: "den-bigwindow", name: "窗簾大窗", w: 3, h: 2, zone: "wall", price: 150, use: {"act": "window", "at": "below"}, how: "有紫色窗簾的大窗戶（晚上會變成星空），貓咪會在下面看窗外",
    pal: {"k": "#5a3a20", "w": "#f3e2c0", "s": "#9fd3f5", "u": "#ffffff", "c": "#8f7cd6", "d": "#6f5cb6", "r": "#5a3a20"},
    art: [
      "rrrrrrrrrrrrrrrrrrrrrrrr",
      "dcdcdkkkkkkkkkkkkkkdcdcd",
      "dcdcdsssssswwssssssdcdcd",
      "dcdcduusssswwssssssdcdcd",
      "dcdcduuuusswwssssusdcdcd",
      "dcdcdsssssswwssssssdcdcd",
      "dcdcdsssssswwssssssdcdcd",
      "dcdcdwwwwwwwwwwwwwwdcdcd",
      "dcdcdsssssswwssssssdcdcd",
      "dcdcdsssssswwsssussdcdcd",
      "dcdcdsssusswwssuuusdcdcd",
      "dcdcdsssssswwssssssdcdcd",
      "dcdcdsssssswwssssssdcdcd",
      "dcdcdkkkkkkkkkkkkkkdcdcd",
      "dwwwwwwwwwwwwwwwwwwwwwwd",
      ".kkkkkkkkkkkkkkkkkkkkkk.",
    ],
  },
  {
    id: "den-hammock", name: "吊床", w: 2, h: 1, zone: "floor", price: 160, sit: [8, 10], front: 10, how: "兩根柱子中間掛著藍色吊床，貓咪會躺上去晃啊晃",
    pal: {"p": "#b77940", "k": "#5a3a20", "c": "#5aa9e6", "d": "#3a7cc0", "r": "#e8d8b0"},
    art: [
      "................",
      "................",
      ".kk..........kk.",
      ".pk..........kp.",
      ".pkr........rkp.",
      ".pkr........rkp.",
      ".pk..........kp.",
      ".pkc........ckp.",
      ".pkccc....ccckp.",
      ".pkdccccccccdkp.",
      ".pk.ddccccdd.kp.",
      ".pk...dddd...kp.",
      ".pk..........kp.",
      ".pk..........kp.",
      "kppk........kppk",
      "kkkk........kkkk",
    ],
  },
  {
    id: "den-sofa", name: "沙發", w: 3, h: 1, zone: "floor", price: 200, sit: [12, 10], front: 11, how: "粉紅色的三人沙發，貓咪會跳上去睡午覺",
    pal: {"k": "#5a2a3a", "b": "#c0566e", "c": "#d9728a", "l": "#eea2b2", "s": "#a0405a", "w": "#6b4524"},
    art: [
      "........................",
      "..kkkkkkkkkkkkkkkkkkkk..",
      "..kllllllllllllllllllk..",
      "..kbbbbbsbbbbbbsbbbbbk..",
      "..kbbbbbsbbbbbbsbbbbbk..",
      "kkkkbbbbsbbbbbbsbbbbkkkk",
      "kllkbbbbsbbbbbbsbbbbkllk",
      "kbbkbbbbsbbbbbbsbbbbkbbk",
      "kbbkkkkkkkkkkkkkkkkkkbbk",
      "kbbklllllllsslllllllkbbk",
      "kbbkcccccccssccccccckbbk",
      "kkkkkkkkkkkkkkkkkkkkkkkk",
      "kkbbssssssssssssssssbbkk",
      "kkkkkkkkkkkkkkkkkkkkkkkk",
      "..ww................ww..",
      "..ww................ww..",
    ],
  },
  {
    id: "den-tank", name: "魚缸", w: 2, h: 1, zone: "floor", price: 300, use: {"act": "fish", "at": "front"}, fish: [[2, 6, 13, 11]], how: "放在木櫃上的魚缸，兩條小魚游來游去，貓咪會盯著看",
    pal: {"k": "#3b3b48", "u": "#8fd0f0", "l": "#c8ecfa", "s": "#e8d29a", "g": "#4caf50", "r": "#e8892f", "w": "#b77940", "d": "#8a5428", "y": "#f5c542"},
    art: [
      "................",
      "................",
      "kkkkkkkkkkkkkkkk",
      "kkkkkkkkkkkkkkkk",
      "kllllllllllllllk",
      "kuuuuuuuuuuuuuuk",
      "kuuuuuuuuuuuuuuk",
      "kuuuuuuuuuuuuuuk",
      "kuuguuuuuuuuuuuk",
      "kuugguuuuuuuguuk",
      "kuuuguuuuuugguuk",
      "kuugguuuuuuguuuk",
      "kuugurruuuugguuk",
      "kssssssssssssssk",
      "kssssssssssssssk",
      "kkkkkkkkkkkkkkkk",
      ".kkkkkkkkkkkkkk.",
      ".kwwwwwwwwwwwwk.",
      ".kwwwwwywwwwwwk.",
      ".kddddddddddddk.",
      ".kwwwwwwwwwwwwk.",
      ".kwwwwwywwwwwwk.",
      ".kwwwwwwwwwwwwk.",
      ".kkkkkkkkkkkkkk.",
    ],
  },
  {
    id: "den-desk", name: "程式書桌", w: 3, h: 1, zone: "floor", price: 400, sit: [18, 13], use: {"act": "code", "at": "front"}, how: "有電腦的書桌，螢幕上是程式碼。貓咪會坐在前面看你寫程式，也會跳上桌子",
    pal: {"s": "#2b2f3a", "g": "#7fd36a", "b": "#6fb0f0", "y": "#f5c542", "r": "#f08da0", "w": "#ffffff", "k": "#3b3b48", "e": "#9a9aa8", "m": "#d9634a", "d": "#6b4524", "t": "#b77940"},
    art: [
      "........................",
      ".kkkkkkkkkkk............",
      ".ksssssssssk............",
      ".ksgggwssssk............",
      ".kssbbbbbssk............",
      ".kssyyyssssk............",
      ".kssbbbbsssk............",
      ".ksggssssssk............",
      ".ksrrrrrrssk............",
      ".ksssssssssk............",
      ".kkkkkkkkkkk.kkk........",
      ".....kkk.....kmk........",
      "...eeeeeee...kmk........",
      "dddddddddddddddddddddddd",
      "dddddddddddddddddddddddd",
      "dddddddddddddddddddddddd",
      ".dd............dddddddd.",
      ".dd............dttttttd.",
      ".dd............dttkkttd.",
      ".dd............dttttttd.",
      ".dd............dddddddd.",
      ".dd..................dd.",
      ".dd..................dd.",
      ".dd..................dd.",
    ],
  },

  /* ---------- 世界 Boss 限定（打倒那一週的世界 Boss 才拿得到，不能買；from ＝ "boss:" + Boss 的 id，見 shared/boss.js） ---------- */
  {
    id: "den-yarn", name: "無限毛線球", w: 1, h: 1, zone: "floor", from: "boss:loop-cat", how: "世界 Boss「無限迴圈胖橘」的限定家具：怎麼滾都滾不完的毛線球",
    pal: { k: "#a0461e", o: "#f08a24", y: "#ffd08a", t: "#f08a24" },
    art: [
      "........",
      "..kkkk..",
      ".kooyok.",
      "kooyoook",
      "koyooyok",
      "kyooyook",
      ".kooook.",
      "..kkkk.t",
    ],
  },
  {
    id: "den-blocks", name: "字母積木", w: 1, h: 1, zone: "floor", from: "boss:grammeow", how: "世界 Boss「文法魔喵」的限定家具：疊起來的英文字母積木",
    pal: { k: "#3b2418", r: "#e05a5a", b: "#4a8bd6", g: "#5fae4c", w: "#fff8ec" },
    art: [
      "........",
      "........",
      "..kkkk..",
      "..krwk..",
      "..kkkk..",
      "kkkkkkkk",
      "kbwkkgwk",
      "kkkkkkkk",
    ],
  },

  /* ---------- 限時活動的禮物（shared/event.js；活動結束後拿不到，已經拿到的照樣能擺） ---------- */
  {
    id: "den-xmastree", name: "迷你聖誕樹", w: 1, h: 1, zone: "floor", from: "event:xmas26", how: "2026 聖誕活動：全站一起點亮 50 盞燈的禮物",
    pal: { g: "#3f8f4c", d: "#2c6b38", y: "#ffd84a", r: "#e0503c", b: "#5aa9e6", t: "#7a4a26", p: "#b5452f" },
    art: [
      "...yy...",
      "...yy...",
      "...gg...",
      "..gggg..",
      "..grgd..",
      ".ggggyd.",
      "..gggd..",
      ".gbgggd.",
      ".ggggrd.",
      "gggyggdd",
      "..gggd..",
      ".grggbd.",
      "ggggyggd",
      "...tt...",
      "..pppp..",
      "..pppp..",
    ],
  },
];
export const DEN_ITEM = new Map(DEN.map((x) => [x.id, x]));
/** 圖有幾格高（地板家具可以比佔的格子高） */
export const artH = (it) => Math.ceil(it.art.length / PX);

/** 依學習進度解鎖的家具：p ＝ { books: [章], trophies: [關], news: 篇數 } */
export function unlockedOf(p) {
  return DEN.filter((it) => it.learn && (it.learn === "news" ? p.news >= it.need : (p[it.learn] || []).length > 0)).map((it) => it.id);
}

/** 檢查擺設；have ＝ 擁有或解鎖的家具 id（Set）；room ＝ 房間大小（擴建後比較寬）。沒問題回傳空字串，不然回傳原因 */
export function layoutError(layout, have, room = ROOM) {
  const max = maxPlacedOf(room);
  if (!Array.isArray(layout)) return "格式不對";
  if (layout.length > max) return `最多擺 ${max} 件家具`;
  const used = new Set(), cells = new Set();
  for (const e of layout) {
    const it = e && typeof e === "object" && DEN_ITEM.get(e.id);
    if (!it) return "沒有這個家具";
    if (!have.has(it.id)) return `還沒有「${it.name}」`;
    if (used.has(it.id)) return `「${it.name}」只有一個`;
    used.add(it.id);
    const { x, y } = e;
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x + it.w > room.w || y + it.h > room.h) return `「${it.name}」超出房間了`;
    if (it.zone === "wall" ? y + it.h > room.wall : y < room.wall) return it.zone === "wall" ? `「${it.name}」要掛在牆上` : `「${it.name}」要放在地板上`;
    if (it.minY && y < it.minY) return `「${it.name}」要掛在最下面一列，貓才跳得上去`;
    if (y + it.h - artH(it) < 0) return `「${it.name}」太高了`;
    for (let i = 0; i < it.w; i++) for (let j = 0; j < it.h; j++) {
      const k = (x + i) + "," + (y + j);
      if (cells.has(k)) return "家具重疊了";
      cells.add(k);
    }
  }
  return "";
}
/** 整理擺設：只留下格式對、擁有、不重疊的（舊資料或家具被拿掉時用） */
export function cleanLayout(layout, have, room = ROOM) {
  const out = [];
  for (const e of Array.isArray(layout) ? layout : []) {
    const one = { id: e?.id, x: e?.x, y: e?.y };
    if (!layoutError([...out, one], have, room)) out.push(one);
  }
  return out;
}

/* ---------- 貓走路：地板格子上找路 ---------- */
/** 被地板家具擋住的格子（"x,y"）；地毯、坐墊這種 walk 的家具不擋 */
export function floorBlocked(layout) {
  const out = new Set();
  for (const e of Array.isArray(layout) ? layout : []) {
    const it = DEN_ITEM.get(e?.id);
    if (!it || it.zone !== "floor" || it.walk) continue;
    for (let i = 0; i < it.w; i++) for (let j = 0; j < it.h; j++) out.add((e.x + i) + "," + (e.y + j));
  }
  return out;
}
/**
 * 在地板上找最短路（上下左右走，BFS）。from、to ＝ { tx, ty }；blocked(tx, ty) 回傳 true 的格子不能走（家具、別隻貓佔著或預定的格子）；room ＝ 房間大小。
 * 回傳經過的格子（不含起點、含終點），起點就是終點回傳 []；走不到（或終點被擋）回傳 null。
 */
export function findPath(from, to, blocked, room = ROOM) {
  const inFloor = (x, y) => x >= 0 && x < room.w && y >= room.wall && y < room.h;
  if (!from || !to || !inFloor(to.tx, to.ty)) return null;
  if (from.tx === to.tx && from.ty === to.ty) return [];
  if (blocked(to.tx, to.ty)) return null;
  const prev = new Map([[from.tx + "," + from.ty, null]]), q = [[from.tx, from.ty]];
  for (let k = 0; k < q.length; k++) {
    const [x, y] = q[k];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, id = nx + "," + ny;
      if (!inFloor(nx, ny) || prev.has(id) || blocked(nx, ny)) continue;
      prev.set(id, x + "," + y);
      if (nx === to.tx && ny === to.ty) {
        const path = [];
        for (let c = id; c !== from.tx + "," + from.ty; c = prev.get(c)) { const [a, b] = c.split(",").map(Number); path.unshift({ tx: a, ty: b }); }
        return path;
      }
      q.push([nx, ny]);
    }
  }
  return null;
}
