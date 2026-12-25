// 限時活動的基本資料（名字、時間、全站目標）。單獨一個檔，首頁只要這些，不用為了一條入口把整個冒險模式的題庫下載下來。
// 關卡在 shared/event.js；下次辦活動要改的地方也寫在那裡。
export const EVENT = {
  id: "xmas26", name: "🎄 聖誕活動", title: "一起點亮聖誕樹",
  start: Date.parse("2026-12-25T00:00:00+08:00"), show: Date.parse("2026-12-25T12:00:00+08:00"), end: Date.parse("2027-01-01T00:00:00+08:00"),
};
const GRACE = 30 * 60000; // 活動結束前開始打的，結束後 30 分鐘內送出還算
const CLAIM_DAYS = 14; // 活動結束後幾天內打開網頁，還會補發已經達成的禮物
/** 看得到活動（分頁、首頁的入口） */
export const eventOpen = (now = Date.now()) => now >= EVENT.show && now < EVENT.end;
/** 伺服器收不收活動關卡的成績 */
export const eventPlayable = (now = Date.now()) => now >= EVENT.start && now < EVENT.end + GRACE;
/** 還能不能補發禮物 */
export const eventClaimable = (now = Date.now()) => now >= EVENT.start && now < EVENT.end + CLAIM_DAYS * 86400000;
export const EVENT_WINDOW = [EVENT.start, EVENT.end + GRACE];

/** 全站點亮幾盞燈，有點過燈的人就拿到什麼（item：shared/items.js 的裝扮或 shared/den.js 的家具，from ＝ "event:xmas26"） */
export const GOALS = [
  { n: 20, fish: 20, name: "小魚乾 20 條" },
  { n: 50, item: "den-xmastree", name: "貓窩家具「迷你聖誕樹」" },
  { n: 100, item: "hat-antler", name: "裝扮「麋鹿角」" },
];
export const TREE_LIGHTS = GOALS[GOALS.length - 1].n;
