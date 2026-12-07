// 劍橋線上辭典（英漢繁體）的網址；片語的空白換成 -
export const dictUrl = (t) => `https://dictionary.cambridge.org/zht/%E8%A9%9E%E5%85%B8/%E8%8B%B1%E8%AA%9E-%E6%BC%A2%E8%AA%9E-%E7%B9%81%E9%AB%94/${encodeURIComponent(t.toLowerCase().trim().replace(/\s+/g, "-"))}`;
