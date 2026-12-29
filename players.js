import * as THREE from "three";
// 玩家「佩奇」：專屬車輛與頭頂名牌
const NAME = "佩奇", PLATE = "PEQ-0001", COLOR = "#8b6cff";

function nameTag(text) {
  const c = document.createElement("canvas"); c.width = 256; c.height = 80;
  const g = c.getContext("2d");
  g.fillStyle = "#061827"; g.fillRect(0, 0, 256, 80);
  g.fillStyle = "#fff"; g.font = "bold 46px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, 128, 42);
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c) }));
  tag.scale.set(2.4, .75, 1); tag.position.set(0, 2.8, 0);
  return tag;
}

export function installPlayer(game, manager, ui) {
  const title = document.querySelector(".panel.right .panel-title small");
  const button = document.createElement("button");
  button.className = "wide-btn"; button.type = "button"; button.textContent = `👤 ${NAME}上場`;
  title.closest(".panel-title").after(button);
  button.onclick = () => {
    button.blur(); // 避免按空白鍵煞車時又觸發按鈕
    if (manager.vehicles.some(v => v.plate === PLATE && v.status !== "已離場")) return ui.toast(`${NAME}的車已經在停車場了`);
    if (!game.canRegisterVehicle()) return ui.toast("請先把目前這台車停好");
    const result = manager.registerVehicle(PLATE, "一般", COLOR);
    if (result.waiting) ui.toast(`${NAME}正在候位`);
    else game.addRegisteredVehicle(result);
    ui.refresh();
  };
  setInterval(() => {
    const model = game.vehicleModels.get(PLATE);
    if (model && !model.tag) { model.tag = nameTag(NAME); model.group.add(model.tag); }
    if (model) model.tag.visible = !(game.view === "cockpit" && game.activePlate === PLATE && !model.parked);
    title.textContent = game.activePlate === PLATE ? NAME : "PLAYER 01";
  }, 200);
}
