// 確保手機瀏覽器使用裝置實際寬度，避免整頁被縮放造成跑版。
let viewport = document.querySelector('meta[name="viewport"]');
if (!viewport) {
  viewport = document.createElement('meta');
  viewport.name = 'viewport';
  document.head.appendChild(viewport);
}
viewport.content = 'width=device-width, initial-scale=1, viewport-fit=cover';

// Keep iOS Safari's layout width in sync after resize/orientation changes.
const syncViewportWidth = () => {
  document.documentElement.style.setProperty('--app-width', `${document.documentElement.clientWidth}px`);
};
syncViewportWidth();
window.addEventListener('resize', syncViewportWidth, { passive: true });
window.addEventListener('orientationchange', () => setTimeout(syncViewportWidth, 250), { passive: true });

// 手機觸控按鈕：按下時模擬鍵盤，原本的遊戲操作不用改
// 只要裝置能觸控就顯示按鈕（含接了觸控板或鍵盤的平板）
const touch = navigator.maxTouchPoints > 0 || "ontouchstart" in window ||
  matchMedia("(any-pointer: coarse), (max-width: 900px)").matches ||
  location.search.includes("touch");

function send(type, key) {
  document.body.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true }));
}

function makeButton(label, key, parent, area) {
  const b = document.createElement("button");
  b.type = "button"; b.textContent = label; b.className = "pad-key";
  if (area) b.style.gridArea = area;
  const up = () => { b.classList.remove("down"); send("keyup", key); };
  b.addEventListener("pointerdown", e => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); b.classList.add("down"); send("keydown", key); });
  b.addEventListener("pointerup", up);
  b.addEventListener("pointercancel", up);
  b.addEventListener("contextmenu", e => e.preventDefault());
  parent.append(b);
}

if (touch) {
  document.body.classList.add("touch");
  const game = document.querySelector("#game-screen");
  const add = (cls) => { const d = document.createElement("div"); d.className = cls; game.append(d); return d; };

  const move = add("pad-move");
  makeButton("▲", "w", move, "u"); makeButton("◀", "a", move, "l");
  makeButton("▼", "s", move, "d"); makeButton("▶", "d", move, "r");

  const act = add("pad-act");
  [["上下車 G", "g"], ["停車 E", "e"], ["煞車", " "], ["加油 F", "f"], ["視角 C", "c"], ["後看 B", "b"]]
    .forEach(([label, key]) => makeButton(label, key, act));

  const floors = add("pad-floor");
  [1, 2, 3, 4].forEach(n => makeButton(`電梯${n}F`, String(n), floors));

  // 左右側面板預設收起，需要時再打開
  const toggles = add("pad-toggle");
  for (const [label, side] of [["監控", "left"], ["資訊", "right"]]) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label; b.className = "pad-key";
    b.onclick = () => {
      const other = side === "left" ? "right" : "left";
      game.querySelector(`.panel.${other}`).classList.remove("open");
      game.querySelector(`.panel.${side}`).classList.toggle("open");
    };
    toggles.append(b);
  }
}
