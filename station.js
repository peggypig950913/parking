import * as THREE from "three";
// 加油站與原創角色「阿富豬」加油員
const AT = { x: -11.2, z: 38 }, REACH = 6.5, TANK = 50, PRICE = 30;

function part(parent, geo, color, x, y, z) {
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: .7 }));
  m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
}
const box = (p, c, x, y, z, a, b, d) => part(p, new THREE.BoxGeometry(a, b, d), c, x, y, z);
const ball = (p, c, x, y, z, r) => part(p, new THREE.SphereGeometry(r, 16, 12), c, x, y, z);

function attendant() {
  const pig = new THREE.Group(), skin = 0xe0a878, dark = 0x2b1d16;
  for (const x of [-.22, .22]) box(pig, 0x26384a, x, .3, 0, .28, .6, .3);
  box(pig, 0xff8a1f, 0, 1, 0, .85, .85, .55); box(pig, 0xfff3a0, 0, .9, .29, .87, .12, .02);
  for (const x of [-.55, .55]) box(pig, skin, x, 1.05, 0, .2, .65, .22);
  ball(pig, skin, 0, 1.85, 0, .5);
  part(pig, new THREE.CylinderGeometry(.2, .2, .16, 16), 0xc98a62, 0, 1.76, .5).rotation.x = Math.PI / 2;
  for (const x of [-.07, .07]) ball(pig, dark, x, 1.76, .59, .035);
  for (const x of [-.18, .18]) ball(pig, dark, x, 2, .45, .055);
  for (const x of [-.34, .34]) part(pig, new THREE.ConeGeometry(.16, .34, 4), skin, x, 2.3, 0).rotation.z = -x;
  part(pig, new THREE.CylinderGeometry(.3, .34, .2, 20), 0xffd23f, 0, 2.34, 0);
  box(pig, 0xffd23f, 0, 2.27, .34, .4, .05, .3);
  return pig;
}

export function createStation(game) {
  const s = game.scene;
  box(s, 0xd8404a, AT.x - .4, 1, AT.z, .8, 2, 1); box(s, 0x9ff3ff, AT.x + .02, 1.4, AT.z, .05, .5, .7);
  for (const z of [-3, 3]) box(s, 0xdfe8ee, AT.x - 1.2, 2.2, AT.z + z, .25, 4.4, .25);
  box(s, 0xd8404a, AT.x, 4.5, AT.z, 4, .3, 7.5);
  const pig = attendant(); pig.position.set(AT.x, 0, AT.z + 2.2); pig.rotation.y = Math.PI / 2; s.add(pig);

  const hud = document.createElement("div");
  hud.style.cssText = "position:absolute;left:50%;bottom:105px;transform:translateX(-50%);z-index:4;padding:6px 12px;border-radius:8px;background:#061827dd;color:#e8faff;font-size:13px;white-space:nowrap;pointer-events:none";
  document.querySelector("#game-screen").append(hud);
  const state = { filling: null, hud };
  window.addEventListener("keydown", e => {
    if (e.key.toLowerCase() !== "f" || e.repeat || e.target.matches?.("input,textarea,select") || !game.running) return;
    const { player } = game;
    const car = game.manager.vehicles.find(v => v.plate === game.activePlate);
    if (!player || player.parked || !car || !near(player)) return game.toast("阿富豬：請把車開到加油站旁");
    if (car.type === "電動車") return game.toast("阿富豬：電動車不用加油，停車後可以充電喔");
    if (Math.abs(player.speed) > .3) return game.toast("阿富豬：請先停車");
    if (car.fuel >= 99.5) return game.toast("阿富豬：油箱已經滿了");
    state.filling = { car, added: 0 };
    game.toast("阿富豬：開始加油！");
  });
  return state;
}

const near = p => p.parkingLevel === 1 && Math.hypot(p.group.position.x - AT.x, p.group.position.z - AT.z) <= REACH;

export function updateStation(game, state, dt) {
  const { player, manager } = game;
  const car = manager.vehicles.find(v => v.plate === game.activePlate);
  const gas = player && car && car.type !== "電動車";
  if (gas) {
    car.fuel ??= 30;
    if (!player.parked) car.fuel = Math.max(0, car.fuel - Math.abs(player.speed) * dt * .2);
    if (car.fuel === 0) player.speed = THREE.MathUtils.clamp(player.speed, -2, 2);
  }
  const f = state.filling;
  if (f) {
    const stay = gas && car === f.car && !player.parked && Math.abs(player.speed) <= .3 && near(player);
    if (stay) { const add = Math.min(100 - car.fuel, 20 * dt); car.fuel += add; f.added += add; }
    if (!stay || car.fuel >= 99.99) {
      const liters = f.added / 100 * TANK, cost = Math.round(liters * PRICE);
      state.filling = null;
      manager.cash += cost; manager.totalRevenue += cost;
      manager.record(`${f.car.plate} 加油 ${liters.toFixed(1)} 公升，$${cost}`);
      game.ui.refresh();
      game.toast(`加油完成：${liters.toFixed(1)} 公升，$${cost}`);
    }
  }
  state.hud.hidden = !gas || player.parked;
  if (gas) state.hud.textContent = `⛽ 油量 ${Math.round(car.fuel)}%` + (state.filling ? "（加油中）" : near(player) ? "　停車後按 F 加油" : car.fuel < 15 ? "　油量不足，請到入口外左側加油" : "");
}
