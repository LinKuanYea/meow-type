// 結算畫面上方的快捷按鈕：把最下面那排按鈕複製一份放到成績數字下面，按 Enter 等於按主要的那一顆。
// 打完字手還在鍵盤上，不用捲到最下面找「下一關」。
let off = null;
/** root：結算畫面（要有 .big 和 .btns） */
export function quickRow(root) {
  off?.();
  const big = root.querySelector(".big"), row = root.querySelector(":scope .btns:last-of-type");
  if (!big || !row) return;
  const src = [...row.querySelectorAll("button")], main = src.find((b) => b.classList.contains("main")) || src[0];
  const q = document.createElement("div");
  q.className = "btns quick";
  for (const b of src) {
    const c = document.createElement("button");
    c.type = "button"; c.textContent = b.textContent; if (b === main) { c.className = "main"; c.insertAdjacentHTML("beforeend", ' <kbd aria-hidden="true">Enter ↵</kbd>'); }
    c.addEventListener("click", () => b.click());
    q.append(c);
  }
  big.after(q);
  const t0 = performance.now();
  const onKey = (e) => {
    if (!main.isConnected || root.hidden) return off?.(); // 這個結算畫面已經換掉了
    if (e.key !== "Enter" || e.repeat || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
    if (performance.now() - t0 < 700) return; // 剛打完，手還在敲：先不要當成「下一題」
    if (e.target !== document.body && e.target !== document.documentElement) return; // 在填暱稱、或焦點在別的按鈕上
    if (document.querySelector(".ov:not([hidden])")) return; // 有對話框開著
    e.preventDefault(); off?.(); main.click();
  };
  document.addEventListener("keydown", onKey);
  off = () => { document.removeEventListener("keydown", onKey); off = null; };
}
