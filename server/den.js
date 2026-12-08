// 貓窩（伺服器）：家具的擁有、跟學習連動的解鎖、房間擺設、擴建、牆紙與地板。只存登入的人。
// 買來的家具、擴建、牆紙地板都記在 items 表（id 以 "den-" 開頭、how＝"buy"）。
// users.den（JSON）：{ layout: [{ id, x, y }], wall: 牆紙 id, floor: 地板 id }；舊資料只有 layout 的陣列，讀的時候照樣認得。
// 貓：擁有的每一種毛色是一隻貓（cats），前端依房間大小最多畫 maxCats 隻；每隻貓的裝扮在 users.cat_outfits（server/quest.js 的衣櫃）。
import { dbh } from "./stats.js";
import { wardrobe } from "./quest.js";
import { ISLANDS } from "../shared/quest.js";
import { DEN_ITEM, unlockedOf, layoutError, cleanLayout, ROOMS, ROOM_ITEM, roomLevel, roomOf, maxPlacedOf, maxCatsOf, THEME, DEFAULT_WALL, DEFAULT_FLOOR } from "../shared/den.js";
import { ITEMS } from "../shared/items.js";

export function initDen() {
  const has = (c) => dbh().prepare("PRAGMA table_info(users)").all().some((x) => x.name === c);
  if (!has("den")) dbh().exec("ALTER TABLE users ADD COLUMN den TEXT");
}

/** 學習進度：打倒 Boss 的章（書）、Boss 關（獎盃）、完成幾篇每日新聞 */
function progress(uid) {
  const stars = Object.fromEntries(dbh().prepare("SELECT level, stars FROM adv WHERE user_id=? AND stars>0").all(uid).map((r) => [r.level, r.stars]));
  const books = [], trophies = [];
  for (const is of ISLANDS) for (const ch of is.chapters) {
    const boss = ch.levels.find((lv) => lv.big);
    if (boss && stars[boss.id] > 0) { books.push(ch.id); trophies.push(boss.id); }
  }
  const news = Object.keys(stars).filter((k) => k.startsWith("news-")).length;
  return { books, trophies, news };
}
/** 擁有的毛色（每一種毛色在貓窩裡是一隻貓）：免費的橘貓加上買到的，照 items.js 的順序 */
function ownedFurs(uid) {
  const own = new Set(dbh().prepare("SELECT item FROM items WHERE user_id=? AND item LIKE 'fur-%'").all(uid).map((r) => r.item));
  return ITEMS.filter((it) => it.slot === "fur" && it.fur && (it.price === 0 || own.has(it.id))).map((it) => it.id);
}
/** 擁有的貓窩東西：家具、擴建、牆紙地板 */
const ownedDen = (uid) => dbh().prepare("SELECT item FROM items WHERE user_id=? AND item LIKE 'den-%'").all(uid).map((r) => r.item).filter((id) => DEN_ITEM.has(id) || ROOM_ITEM.has(id) || THEME.has(id));
/** 讀 users.den：舊資料是擺設的陣列 */
function readDen(s) {
  let d = null; try { d = JSON.parse(s || "null"); } catch {}
  if (Array.isArray(d)) return { layout: d, wall: DEFAULT_WALL, floor: DEFAULT_FLOOR };
  return { layout: Array.isArray(d?.layout) ? d.layout : [], wall: typeof d?.wall === "string" ? d.wall : DEFAULT_WALL, floor: typeof d?.floor === "string" ? d.floor : DEFAULT_FLOOR };
}
/** 牆紙、地板：要擁有（或是一開始就有的）而且種類對 */
const themeOk = (id, kind, owned) => { const t = THEME.get(id); return !!t && t.kind === kind && (t.price === 0 || owned.includes(id)); };

/** 這個人的貓窩 */
export function denState(user) {
  if (!user) return { login: false };
  const u = dbh().prepare("SELECT fish, den FROM users WHERE id=?").get(user.id);
  const p = progress(user.id), owned = ownedDen(user.id), unlocked = unlockedOf(p);
  const level = roomLevel(owned), room = roomOf(level), d = readDen(u.den), w = wardrobe(user.id);
  return {
    login: true, fish: u.fish, owned, unlocked, cats: ownedFurs(user.id), main: w.main, catOutfits: w.cats,
    level, room, maxPlaced: maxPlacedOf(room), maxCats: maxCatsOf(room),
    wall: themeOk(d.wall, "wall", owned) ? d.wall : DEFAULT_WALL, floor: themeOk(d.floor, "floor", owned) ? d.floor : DEFAULT_FLOOR,
    layout: cleanLayout(d.layout, new Set([...owned, ...unlocked]), room), ...p,
  };
}

/** 用小魚乾買家具、擴建、牆紙地板（跟學習連動的、世界 Boss 限定的不能買；擴建要照順序） */
export function denBuy(user, b) {
  if (!user) return { status: 401, error: "要先登入" };
  const id = b.item, it = DEN_ITEM.get(id) || ROOM_ITEM.get(id) || THEME.get(id);
  if (!it || it.learn || !(it.price > 0)) return { status: 400, error: "這個不能買" };
  const owned = ownedDen(user.id);
  if (owned.includes(it.id)) return { status: 400, error: "已經有了" };
  if (ROOM_ITEM.has(id)) {
    const k = ROOMS.indexOf(it);
    if (roomLevel(owned) !== k - 1) return { status: 400, error: "要先完成前一次擴建" };
  }
  const db = dbh();
  const r = db.prepare("UPDATE users SET fish=fish-? WHERE id=? AND fish>=?").run(it.price, user.id, it.price);
  if (!r.changes) return { status: 400, error: "小魚乾不夠" };
  db.prepare("INSERT INTO items (user_id, item, ts, how) VALUES (?,?,?,?)").run(user.id, it.id, Date.now(), "buy");
  return { ok: true, ...denState(user) };
}

/** 存擺設（和牆紙、地板）：每件都要擁有或解鎖、在房間裡、牆上或地板對得上、不重疊；牆紙地板要擁有。沒給 wall／floor 就不改 */
export function denSave(user, b) {
  if (!user) return { status: 401, error: "要先登入" };
  const st = denState(user);
  const layout = Array.isArray(b.layout) ? b.layout.map((e) => ({ id: e?.id, x: e?.x, y: e?.y })) : null;
  const err = layoutError(layout, new Set([...st.owned, ...st.unlocked]), st.room);
  if (err) return { status: 400, error: err };
  const wall = b.wall ?? st.wall, floor = b.floor ?? st.floor;
  if (!themeOk(wall, "wall", st.owned)) return { status: 400, error: "還沒有這個壁紙" };
  if (!themeOk(floor, "floor", st.owned)) return { status: 400, error: "還沒有這個地板" };
  dbh().prepare("UPDATE users SET den=? WHERE id=?").run(JSON.stringify({ layout, wall, floor }), user.id);
  return { ok: true, ...denState(user) };
}
