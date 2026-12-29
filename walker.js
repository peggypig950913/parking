import * as THREE from "three";
// 可走動的駕駛（原創人形）：WASD 走路、G 上下車
const clamp = THREE.MathUtils.clamp;

function person() {
  const g = new THREE.Group();
  const add = (geo, color, x, y, z) => {
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: .7 }));
    m.position.set(x, y, z); m.castShadow = true; g.add(m); return m;
  };
  const box = (c, x, y, z, a, b, d) => add(new THREE.BoxGeometry(a, b, d), c, x, y, z);
  g.legs = [-.17, .17].map(x => box(0x26384a, x, .4, 0, .24, .8, .26));
  box(0x8b6cff, 0, 1.15, 0, .7, .72, .4);
  for (const x of [-.46, .46]) box(0xf1c7a3, x, 1.15, 0, .18, .65, .2);
  add(new THREE.SphereGeometry(.32, 16, 12), 0xf1c7a3, 0, 1.82, 0);
  add(new THREE.SphereGeometry(.34, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0x3b2618, 0, 1.87, -.02);
  for (const x of [-.11, .11]) box(0x1b1b1b, x, 1.84, .3, .06, .07, .03);
  return g;
}

// 電梯位置（西側），H 為樓層高度
const EX = -21, EZ = 10, H = 4.7, R = .35;

function elevator(scene) {
  const add = (parent, x, y, z, a, b, d, color, opacity = 1) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(a, b, d), new THREE.MeshStandardMaterial({ color, transparent: opacity < 1, opacity }));
    m.position.set(x, y, z); parent.add(m); return m;
  };
  const top = H * 3 + 3.4;
  for (const x of [-1.6, 1.6]) for (const z of [-1.6, 1.6]) add(scene, EX + x, top / 2, EZ + z, .2, top, .2, 0x35dfff);
  add(scene, EX - 1.6, top / 2, EZ, .1, top, 3, 0x6cb6cc, .3);
  for (const z of [-1.6, 1.6]) add(scene, EX, top / 2, EZ + z, 3, top, .1, 0x6cb6cc, .3);
  add(scene, EX, top, EZ, 3.4, .2, 3.4, 0x173e53);
  const cabin = new THREE.Group(); cabin.position.set(EX, 0, EZ); scene.add(cabin);
  add(cabin, 0, .08, 0, 2.9, .1, 2.9, 0xffbd55);
  return cabin;
}

// 找出擋在人物身體高度的實體
function hits(scene, self, x, y, z) {
  const found = new Set(), box = new THREE.Box3();
  scene.updateMatrixWorld();
  const visit = o => {
    if (o === self || !o.visible) return;
    if (o.isMesh) {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      const beam = box.max.y - box.min.y < .05 && box.max.z - box.min.z < .05;
      if (!beam && box.max.y > y + .3 && box.min.y < y + 2 && x + R > box.min.x && x - R < box.max.x && z + R > box.min.z && z - R < box.max.z) found.add(o);
    }
    o.children.forEach(visit);
  };
  visit(scene);
  return found;
}

export function installWalker(game, ui) {
  const body = person(); body.visible = false; game.scene.add(body);
  const tip = document.createElement("div");
  tip.style.cssText = "position:absolute;left:50%;bottom:140px;transform:translateX(-50%);z-index:4;padding:6px 12px;border-radius:8px;background:#061827dd;color:#e8faff;font-size:13px;white-space:nowrap;pointer-events:none";
  document.querySelector("#game-screen").append(tip);
  let car = null, wasParked = false, step = 0;
  game.onFoot = false;
  const cabin = elevator(game.scene);
  let level = 1, target = null, riding = false;
  const inCabin = (x, z) => Math.abs(x - EX) < 1.4 && Math.abs(z - EZ) < 1.4;
  const cabinHere = () => Math.abs(cabin.position.y - H * (level - 1)) < .05;
  const limit = game.constrainVehicleMovement?.bind(game);
  game.constrainVehicleMovement = (model, px, pz) => {
    limit?.(model, px, pz);
    const p = model.group.position;
    if (Math.abs(p.x - EX) < 2.8 && Math.abs(p.z - EZ) < 3.2) { p.x = px; p.z = pz; model.speed = 0; }
  };

  const distance = () => Math.hypot(body.position.x - car.group.position.x, body.position.z - car.group.position.z);
  const getOut = () => {
    const p = car.group.position, a = car.group.rotation.y;
    level = car.parkingLevel; riding = false;
    const y = H * (level - 1);
    // 依序嘗試左、右、後、前，挑沒有障礙物的位置下車
    const spots = [[Math.cos(a) * 2, -Math.sin(a) * 2], [-Math.cos(a) * 2, Math.sin(a) * 2], [-Math.sin(a) * 3, -Math.cos(a) * 3], [Math.sin(a) * 3, Math.cos(a) * 3]]
      .map(([x, z]) => [clamp(p.x + x, -24, 24), p.z + z]);
    const [x, z] = spots.find(([x, z]) => !hits(game.scene, body, x, y, z).size) || spots[0];
    body.position.set(x, y, z);
    game.onFoot = true; car.speed = 0;
  };

  window.addEventListener("keydown", e => {
    if (e.key.toLowerCase() !== "g" || e.repeat || e.target.matches?.("input,textarea,select") || !game.running || !car || game.autoParking) return;
    if (game.onFoot) {
      if (level !== car.parkingLevel || distance() > 3.5) return ui.toast("請回到車子那一層，走到車旁再按 G");
      game.onFoot = false;
      ui.toast(car.parked ? "已上車。車子停在車位中，繳費後才能開走" : "已上車，可以開車了");
    } else if (!car.parked && Math.abs(car.speed) > .3) ui.toast("請先停車再下車");
    else getOut();
  });

  window.addEventListener("keydown", e => {
    const n = Number(e.key);
    if (![1, 2, 3, 4].includes(n) || e.target.matches?.("input,textarea,select") || !game.running || !game.onFoot || riding) return;
    if (!inCabin(body.position.x, body.position.z) || !cabinHere()) return ui.toast("請先走進電梯");
    if (n !== level) { target = n; riding = true; }
  });

  const tryPark = game.tryPark.bind(game);
  game.tryPark = () => game.onFoot ? ui.toast("請先按 G 上車") : tryPark();

  return dt => {
    if (game.player !== car) { car = game.player; wasParked = car?.parked; if (car) getOut(); }
    body.visible = !!car && game.onFoot;
    tip.hidden = !car;
    if (!car) { game.onFoot = false; return; }
    if (game.autoParking) { game.onFoot = false; body.visible = false; }
    if (car.parked !== wasParked) { wasParked = car.parked; getOut(); }
    if (!game.onFoot) { tip.textContent = car.parked ? "按 G 下車" : "停住後按 G 下車"; return; }

    // 電梯：靠近時自動叫到目前樓層，搭乘時帶著人物移動
    const nearLift = Math.hypot(body.position.x - EX, body.position.z - EZ) < 5;
    const goal = H * ((riding ? target : level) - 1);
    if (riding || nearLift) cabin.position.y += clamp(goal - cabin.position.y, -4 * dt, 4 * dt);
    if (riding) {
      body.position.y = cabin.position.y;
      if (cabin.position.y === goal) { riding = false; level = target; game.setParkingFloor?.(level, true); ui.toast(`${level} 樓到了`); }
    }
    const k = riding ? {} : game.keys;
    const dx = (k.d || k.arrowright ? 1 : 0) - (k.a || k.arrowleft ? 1 : 0);
    const dz = (k.s || k.arrowdown ? 1 : 0) - (k.w || k.arrowup ? 1 : 0);
    if (dx || dz) {
      const v = 5 * Math.min(dt, .05) / Math.hypot(dx, dz), y = body.position.y;
      const now = hits(game.scene, body, body.position.x, y, body.position.z);
      // 兩個方向分開檢查，撞到牆時可以沿著牆滑行
      for (const [mx, mz] of [[dx * v, 0], [0, dz * v]]) {
        const x = clamp(body.position.x + mx, -24, 24), z = clamp(body.position.z + mz, -23, level > 1 ? 24 : 61);
        if (inCabin(x, z) && !cabinHere()) continue;
        if ([...hits(game.scene, body, x, y, z)].every(o => now.has(o))) body.position.set(x, y, z);
      }
      body.rotation.y = Math.atan2(dx, dz); step += dt * 10;
    } else step = 0;
    body.legs.forEach((leg, i) => leg.rotation.x = Math.sin(step + i * Math.PI) * .5);
    tip.textContent = riding ? "電梯移動中…" : inCabin(body.position.x, body.position.z) ? `${level} 樓 · 按 1～4 選擇樓層` : level === car.parkingLevel && distance() <= 3.5 ? "按 G 上車" : `${level} 樓 · 車在 ${car.parkingLevel} 樓 · 電梯在西側`;

    const at = body.position;
    game.camera.position.lerp(new THREE.Vector3(at.x + 5, at.y + 11, at.z + 12), .12);
    game.camera.lookAt(at.x, at.y + 1, at.z);
    game.camera.fov = 55; game.camera.updateProjectionMatrix();
    if (game.hud) game.hud.hidden = true;
  };
}
