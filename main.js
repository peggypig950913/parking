import { ParkingGame } from "./game/ParkingGame.js";
import { ParkingManager } from "./systems/ParkingManager.js";
import { KioskSystem } from "./systems/kioskSystem.js";
import { DataStructures } from "./dataStructures/DataStructures.js";
import { UI } from "./ui/UI.js";
import { installExtras } from "./systems/extras.js";
import { installPlayer } from "./game/players.js";
import { installWalker } from "./game/walker.js";

const manager = new ParkingManager();
const kioskSystem = new KioskSystem(manager);
const structures = new DataStructures();
const ui = new UI(manager, structures, kioskSystem);
const game = new ParkingGame(document.querySelector("#game-canvas"), manager, ui);
ui.onVehicleRegistered = result => game.addRegisteredVehicle(result);
ui.onVehicleColorChanged = (plate,color) => game.setVehicleColor(plate,color);
ui.onAutoParkVehicle = plate => game.startAutoPark(plate);
ui.onFloorSelected = level => game.setParkingFloor(level);
document.querySelector("#mechanical-lift").addEventListener("click",()=>game.toggleMechanicalLift());
ui.onVehiclePaid = plate => game.releaseVehicleForExit(plate);
ui.canRegisterVehicle = () => game.canRegisterVehicle();
ui.canPayVehicle = () => game.canPayVehicle();

document.querySelector("#start-button").addEventListener("click",()=>{
  document.querySelector("#home-screen").classList.add("hidden");
  document.querySelector("#game-screen").classList.remove("hidden");
  game.start(); ui.refresh();
});
document.querySelector("#home-button").addEventListener("click",()=>{
  game.stop();
  document.querySelector("#game-screen").classList.add("hidden");
  document.querySelector("#home-screen").classList.remove("hidden");
});
document.querySelector("#tutorial-button").addEventListener("click",()=>alert(
"先到車輛管理新增車輛，可在車輛清單按「自動停車」，或手動使用 W/↑ 前進、S/↓ 倒車、A/← 左轉、D/→ 右轉、Space 煞車。手動停車時，靠近符合車種的空車位並停穩後按 E。東側單向坡道可通往二樓；二樓設 12 格一般／充電位與 2 格機械位。車位綠燈代表空位，紅燈代表占用。電動車只能停充電位；勾選殘障標示的車輛只能停殘障位（每 30 分鐘 $20），同時符合兩種條件的車輛需停雙標示車位。機械車位上、下層各可停一台；上層停車後可用右側按鈕升降平台。停車後到自動繳費機輸入車牌並付款，再按 W/↑ 駛向出口離場。C 可切換視角。"
));
document.querySelector("#top-view").addEventListener("click",()=>game.setView("top"));
document.querySelector("#cockpit-view").addEventListener("click",()=>game.setView("cockpit"));
document.querySelectorAll(".tool").forEach(btn=>btn.addEventListener("click",()=>ui.openTab(btn.dataset.tab)));
document.querySelector("#close-panel").addEventListener("click",()=>ui.closePanel());
document.querySelector("#kiosk-backdrop").addEventListener("click",()=>ui.closePanel());
document.querySelector("#charge-open").addEventListener("click",()=>ui.openChargingWindow());
document.querySelector("#charge-start").addEventListener("click",()=>{if(ui.chargingPlate){const session=manager.resumeCharging(ui.chargingPlate);if(session){ui.updateChargingDisplay();ui.toast(session.percent>=(session.target??100)?"已達充電目標":"已恢復充電");}}});
document.querySelector("#charge-stop").addEventListener("click",()=>{if(ui.chargingPlate){manager.stopCharging(ui.chargingPlate);ui.updateChargingDisplay();ui.toast("已停止充電，可繼續停車或前往付款");}});
document.querySelector("#charge-target").addEventListener("input",e=>document.querySelector("#charge-target-value").textContent=e.target.value+"%");
document.querySelector("#charge-target").addEventListener("change",e=>{if(ui.chargingPlate){const result=manager.setChargeTarget(ui.chargingPlate,Number(e.target.value));if(result.error){ui.toast(result.error);ui.updateChargingDisplay();return;}ui.updateChargingDisplay();ui.toast(`已設定充電目標 ${e.target.value}%`);}});
document.querySelector("#charge-close").addEventListener("click",()=>ui.closeChargingWindow());
window.addEventListener("keydown",e=>{
  if(e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.matches("input,textarea,select"))) return;
  if(e.key==="Escape"&&!document.querySelector("#work-panel").classList.contains("hidden")){ui.closePanel();return;}
  if(e.key.toLowerCase()==="c" && !document.querySelector("#game-screen").classList.contains("hidden")) game.toggleView();
  if(e.key.toLowerCase()==="e" && !document.querySelector("#game-screen").classList.contains("hidden")) game.tryPark();
});
installExtras(manager, ui);
installPlayer(game, manager, ui);
game.updateWalker = installWalker(game, ui);
