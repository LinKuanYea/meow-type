// 像素貓的格子資料（前端畫跑道、分享圖片，伺服器畫連結預覽圖共用）
import { ITEM } from "./items.js";
export const BODY = ["..........k...k.", ".........kok.kok", ".........koooook", "k........kooeoek", "ko.......kooopok", ".ko.kkkkkkoooook", "..kkoooooooooook", "..kowwoooooowwk.", "..koooooooooook.", "...kkkkkkkkkkk.."];
export const LEGS = [["...ko.ko..ko.ko.", "...kk.kk..kk.kk."], ["....koko..koko..", "....kkkk..kkkk.."]];
export const PAL = {
  me: { k: "#3b2418", o: "#f2a03d", w: "#fff3e0", e: "#1a1a1a", p: "#f08da0" },
  ghost: { k: "#5b5b66", o: "#b9b9c6", w: "#e6e6ee", e: "#333", p: "#c9a0aa" },
};
/**
 * 毛色的顏色（含花紋）：ch＝格子的字母，(i, j)＝在 16 × 12 貓圖裡的位置（不含上面留給帽子的 2 列）。
 * 花紋只看位置，所以貓窩裡坐著、趴著的姿勢也套得上（shared/items.js 的 pat）。
 */
export function furColor(fur, ch, i, j) {
  const p = fur.pat;
  if (p === "tabby" && ch === "o" && (i + (j >> 1)) % 3 === 0) return fur.a; // 斜斜的條紋
  if (p === "calico" && ch === "o") { const b = (((i + 1) >> 2) * 5 + ((j + 1) >> 2) * 3 + 1) % 4; return b === 0 ? fur.a : b === 2 ? fur.b : fur.o; } // 橘、黑兩色的大塊斑
  if (p === "points" && (ch === "o" || ch === "w") && (j <= 1 || j >= 10 || i <= 2 || (i >= 12 && j >= 3 && j <= 5))) return fur.a; // 耳朵、臉、腳、尾巴顏色深
  if (p === "tux" && ch === "o" && (j >= 10 || (j >= 4 && j <= 6 && i >= 12 && i <= 14) || (j >= 7 && j <= 8 && i >= 11))) return fur.w; // 白襪子、白嘴邊、白胸口
  if (p === "tortie" && ch === "o") { const h = (i * 7 + j * 11) % 9; return h < 2 ? fur.a : h === 5 ? fur.b : fur.o; } // 深色底加橘色、咖啡色的碎斑
  return fur[ch];
}
/* ---------- 換裝後的貓（冒險模式、換裝頁）：16 × 14 格，最上面 2 列留給帽子 ---------- */
const LAYER_ORDER = ["back", "neck", "face", "hat"];
/** 穿好衣服的貓的每一格：[x, y, 顏色]（16 × 14） */
export function dressedPixels(f, outfit, tint) {
  const fur = (ITEM.get(outfit?.fur) || ITEM.get("fur-orange")).fur, out = [];
  BODY.concat(LEGS[f]).forEach((row, j) => [...row].forEach((c, i) => { if (c !== ".") out.push([i, j + 2, tint || furColor(fur, c, i, j)]); }));
  for (const slot of LAYER_ORDER) {
    const it = ITEM.get(outfit?.[slot]);
    if (!it?.art) continue;
    it.art.forEach((row, j) => [...row].forEach((c, i) => { if (c !== ".") out.push([i, it.y + j, tint || it.pal[c]]); }));
  }
  return out;
}
