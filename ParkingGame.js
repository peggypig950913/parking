import * as THREE from "three";
import { buildParkingWorld } from "./World.js";
import { createStation, updateStation } from "./station.js";
import { PlayerCar } from "./PlayerCar.js";

export class ParkingGame {
  constructor(container, manager, ui) {
    this.container = container; this.manager = manager; this.ui = ui;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x071421);
    this.scene.fog = new THREE.Fog(0x071421, 55, 150);
    this.camera = new THREE.PerspectiveCamera(55, 1, .1, 240);
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap; this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement); this.clock = new THREE.Clock(); this.keys = {};
    this.running = false; this.view = "top"; this.elapsed = 0; this.player = null;
    this.activePlate = null; this.vehicleModels = new Map(); this.operationsElapsed = 0; this.autoParking = null;
    buildParkingWorld(this.scene);
    this.station = createStation(this);
    for (const slot of this.manager.slots) {
      slot.signalLight = this.scene.userData.parkingSlots.find(item => item.id === slot.id)?.signalLight;
    }
    this.gate = this.scene.userData.autoGate; this.gateAngle = 0; this.gateState = "closed";
    this.levelTwoRamp = this.scene.userData.levelTwoRamp;
    this.firstLevelGroup = this.scene.userData.firstLevelGroup;
    this.upperGroups = this.scene.userData.upperGroups;
    this.selectedFloor = 1;
    this.firstLevelGroup.visible = true;
    this.upperOpacity = {};
    this.updateFloorVisibility(1 / 60);
    this.mechanicalLifts = new Map(this.scene.userData.mechanicalLifts.map(lift => [lift.id, { ...lift, raised: false, moving: false, elapsed: 0, from: lift.baseY, to: lift.baseY, plate: null }]));
    this.resize(); window.addEventListener("resize", () => this.resize());
    window.addEventListener("keydown", e => {
      if (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.matches("input,textarea,select"))) return;
      this.keys[e.key.toLowerCase()] = true;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) e.preventDefault();
    });
    window.addEventListener("keyup", e => {
      if (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.matches("input,textarea,select"))) return;
      this.keys[e.key.toLowerCase()] = false;
    });
    this.camera.position.set(18, 28, 54); this.camera.lookAt(0, 0, 20);
  }
  resize() {
    const w = this.container.clientWidth || innerWidth, h = this.container.clientHeight || innerHeight;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.renderer.setSize(w, h);
  }
  start() { if (this.running) return; this.running = true; this.clock.start(); this.animate(); }
  stop() { this.running = false; }
  animate() {
    if (!this.running) return;
    requestAnimationFrame(() => this.animate());
    const dt = Math.min(this.clock.getDelta(), .04); this.elapsed += dt;
    if (this.autoParking) {
      this.updateAutoParking(dt);
    } else if (this.player && !this.player.parked) {
      const previousZ = this.player.group.position.z;
      const previousX = this.player.group.position.x;
      this.player.update(dt, this.onFoot ? {} : this.keys);
      this.updateDriveElevation(this.player);
      this.constrainVehicleMovement(this.player, previousX, previousZ);
      this.enforceGatePermission(previousZ);
    }
    this.operationsElapsed += dt;
    if (this.operationsElapsed >= 1) {
      this.operationsElapsed %= 1;
      this.manager.updateOperations();
      this.ui.refreshOperationalTabs();
    }
    this.manager.updateCharging(dt); this.ui.updateChargingDisplay(); this.updateMechanicalLift(dt);
    this.updateSlotSignals(); this.updateFloorVisibility(dt); this.updateGate(dt); this.updateCamera(); this.updateCockpitHud(); updateStation(this, this.station, dt); this.updateWalker?.(dt); this.renderer.render(this.scene, this.camera);
    const speed = document.querySelector("#speed"); if (speed) speed.textContent = this.player ? Math.round(Math.abs(this.player.speed) * 8) : "0";
    const timer = document.querySelector("#timer"); if (timer) timer.textContent = `${String(Math.floor(this.elapsed / 60)).padStart(2, "0")}:${String(Math.floor(this.elapsed % 60)).padStart(2, "0")}`;
    if (this.player && this.activePlate) {
      const car = this.manager.vehicles.find(v => v.plate === this.activePlate);
      if (car?.exitPermission && this.player.parkingLevel === 1 && this.player.group.position.z > 29) this.finishDrivingOut(this.activePlate);
    }
  }
  updateSlotSignals() {
    for (const slot of this.manager.slots) {
      if (!slot.signalLight) continue;
      const color = slot.occupied ? 0xff526d : 0x48f1be;
      slot.signalLight.material.color.set(color);
      slot.signalLight.material.emissive.set(slot.occupied ? 0x6b1025 : 0x176b4d);
    }
  }
  setParkingFloor(level, fromGame = false) {
    if (![1, 2, 3, 4].includes(level)) return false;
    this.selectedFloor = level;
    this.firstLevelGroup.visible = true;
    this.updateFloorVisibility(1);
    if (fromGame) this.ui.setFloorFromGame(level);
    return true;
  }
  storeFadeMaterials(object) {
    if (!object.isMesh || object.userData.fadeMaterials) return;
    object.userData.fadeMaterials = (Array.isArray(object.material) ? object.material : [object.material]).map(material => ({
      material,
      opacity: material.opacity,
      transparent: material.transparent,
      depthWrite: material.depthWrite
    }));
    object.userData.fadeCastShadow = object.castShadow;
  }
  applyFloorFade(root, opacity) {
    root.traverse(object => {
      if (!object.isMesh) return;
      this.storeFadeMaterials(object);
      object.castShadow = opacity < .999 ? false : object.userData.fadeCastShadow;
      for (const state of object.userData.fadeMaterials) {
        state.material.opacity = state.opacity * opacity;
        const transparent = opacity < .999 || state.transparent;
        if (state.material.transparent !== transparent) {
          state.material.transparent = transparent;
          state.material.needsUpdate = true;
        }
        state.material.depthWrite = opacity < .999 ? false : state.depthWrite;
      }
    });
  }
  updateFloorVisibility(dt) {
    for (const [key, group] of Object.entries(this.upperGroups)) {
      const target = Number(key) > this.selectedFloor ? .12 : 1;
      const now = this.upperOpacity[key] ?? target;
      this.upperOpacity[key] = dt ? THREE.MathUtils.damp(now, target, 4, dt) : target;
      this.applyFloorFade(group, this.upperOpacity[key]);
    }
    for (const [plate, model] of this.vehicleModels) {
      const car = this.manager.vehicles.find(vehicle => vehicle.plate === plate);
      const slot = car?.slot && this.manager.slots.find(item => item.id === car.slot);
      const opacity = model.parked && slot?.level > this.selectedFloor ? .18 : 1;
      this.applyFloorFade(model.group, opacity);
    }
  }
  canRegisterVehicle() { return !this.player || this.player.parked; }
  canPayVehicle() { return !this.player || this.player.parked; }
  addRegisteredVehicle(result) {
    if (!result?.car || !result.pending) return false;
    if (!this.canRegisterVehicle()) { this.toast("請先把目前這台車停好，再新增下一台車"); return false; }
    const colors = { 一般: 0x39c8e8, VIP: 0xf2c14e, 電動車: 0x67e59b };
    const model = new PlayerCar(this.scene, new THREE.Vector3(0, 0, 49), result.car.color || colors[result.car.type] || 0x39c8e8);
    model.group.rotation.y = Math.PI; // Face the entrance; player drives toward the parking building.
    model.parked = false; model.plate = result.car.plate; model.vehicleType = result.car.type;
    this.vehicleModels.set(result.car.plate, model); this.player = model; this.activePlate = result.car.plate;
    this.setView("top"); this.ui.closePanel();
    this.toast(`${result.car.plate} 已在停車場外等候，請親自駕駛進場並停車`);
    return true;
  }
  setVehicleColor(plate, color) {
    const model = this.vehicleModels.get(plate);
    const car = this.manager.vehicles.find(vehicle => vehicle.plate === plate);
    if (!car || !/^#[0-9a-f]{6}$/i.test(color)) return false;
    car.color = color;
    if (model) {
      const body = model.group.children.find(child => child.isMesh && child.geometry.type === "BoxGeometry" && child.geometry.parameters.depth === 4);
      if (body) body.material.color.set(color);
    }
    return true;
  }
  prepareMechanicalParking(slot) {
    if (!slot?.mechanical) return;
    const lift = this.mechanicalLifts.get(slot.mechanicalGroup);
    if (!lift) return;
    const upperSlot = this.manager.slots.find(item => item.mechanicalGroup === slot.mechanicalGroup && item.mechanicalLevel === "upper");
    const lowerSlot = this.manager.slots.find(item => item.mechanicalGroup === slot.mechanicalGroup && item.mechanicalLevel === "lower");
    if (slot.mechanicalLevel === "lower" && upperSlot?.occupied) {
      const upperModel = this.vehicleModels.get(upperSlot.vehicle?.plate);
      lift.plate = upperSlot.vehicle?.plate ?? null;
      if (upperModel) upperModel.group.position.y = lift.baseY + 3.56;
      lift.group.position.y = lift.baseY + 3.4;
      lift.raised = true;
    } else if (slot.mechanicalLevel === "upper" && lowerSlot?.occupied) {
      lift.plate = null;
      lift.group.position.y = lift.baseY + 3.4;
      lift.raised = true;
    }
    if (lift.raised) {
      lift.indicator.material.color.set(0x48f1be);
      lift.indicator.material.emissive.set(0x176b4d);
    }
  }
  routeTo(slot, model) {
    const p = (x, z, y = 0) => new THREE.Vector3(x, y, z);
    const route = [p(0, Math.min(model.group.position.z, 22))];
    if (slot.level === 1) return [...route, p(0, slot.z), p(slot.x, slot.z)];
    for (let floor = 1; floor < slot.level; floor++) {
      route.push(p(28.8, 14), p(28.8, -20));
      if (floor < slot.level - 1) route.push(p(24, -20), p(24, 14));
    }
    return [...route, p(25.5, -20), p(slot.x, slot.z, slot.floorY)];
  }
  startAutoPark(plate) {
    if (this.autoParking) { this.toast("目前已有車輛正在自動停車"); return false; }
    const car = this.manager.vehicles.find(vehicle => vehicle.plate === plate);
    const model = this.vehicleModels.get(plate);
    if (!car || car.status !== "待駕駛" || !model) { this.toast("找不到可自動停車的待駕駛車輛"); return false; }
    if (this.player && !this.player.parked && this.activePlate !== plate) {
      this.toast("請先停妥目前正在駕駛的車輛");
      return false;
    }

    const reservation = this.manager.reservations.find(item => item.plate === plate);
    const reservedSlot = reservation && this.manager.slots.find(slot => slot.id === reservation.slotId);
    const compatibleSlots = this.manager.compatibleSlots(car.type, plate, car.accessible)
      .filter(candidate => candidate.level === this.selectedFloor);
    const slot = reservedSlot && reservedSlot.level === this.selectedFloor && compatibleSlots.includes(reservedSlot)
      ? reservedSlot
      : compatibleSlots.sort((a, b) => {
        if (car.type === "VIP") return (a.id <= 3 ? 0 : 1) - (b.id <= 3 ? 0 : 1);
        return a.level - b.level || Math.abs(a.x) + Math.abs(a.z) * .1 - (Math.abs(b.x) + Math.abs(b.z) * .1);
      })[0];
    if (!slot) { this.toast(`目前 ${this.selectedFloor} 樓沒有符合車種的空車位，請切換樓層`); return false; }

    this.prepareMechanicalParking(slot);
    this.player = model;
    this.activePlate = plate;
    model.parked = false;
    model.speed = 0;
    this.keys = {};
    this.autoParking = {
      plate,
      slotId: slot.id,
      waypointIndex: 0,
      waypoints: this.routeTo(slot, model)
    };
    this.ui.hideCharging();
    this.ui.closePanel();
    this.toast(`${plate} 開始自動駛往 ${slot.id} 號車位`);
    return true;
  }
  updateAutoParking(dt) {
    const route = this.autoParking;
    if (!route) return;
    const car = this.manager.vehicles.find(vehicle => vehicle.plate === route.plate);
    const model = this.vehicleModels.get(route.plate);
    const slot = this.manager.slots.find(item => item.id === route.slotId);
    if (!car || !model || !slot || slot.occupied || slot.outOfService || (slot.reservedFor && slot.reservedFor !== route.plate)) {
      this.autoParking = null;
      if (model) model.speed = 0;
      this.toast("預定車位已無法使用，請重新選擇車位");
      this.ui.refresh();
      return;
    }

    const target = route.waypoints[route.waypointIndex];
    const dx = target.x - model.group.position.x;
    const dz = target.z - model.group.position.z;
    const distance = Math.hypot(dx, dz);
    if (distance <= .12) {
      model.group.position.copy(target);
      this.updateDriveElevation(model);
      route.waypointIndex++;
      if (route.waypointIndex >= route.waypoints.length) {
        const result = this.manager.parkVehicle(car.plate, slot.id);
        this.autoParking = null;
        if (result.error) {
          model.speed = 0;
          this.toast(result.error);
          this.ui.refresh();
          return;
        }
        model.parked = true;
        model.speed = 0;
        this.prepareMechanicalParking(slot);
        const lift = this.mechanicalLifts.get(slot.mechanicalGroup);
        model.parkingLevel = slot.level;
        model.group.position.y = slot.mechanicalLevel === "upper" ? (lift?.group.position.y ?? slot.floorY) + .16 : slot.floorY;
        if (slot.mechanicalLevel === "upper" && lift) lift.plate = car.plate;
        model.group.rotation.y = 0;
        document.querySelector("#parking-score").textContent = "A";
        if (car.type === "電動車") this.ui.showCharging(car);
        this.ui.refresh();
        this.toast(car.type === "電動車" ? `自動停車完成！${slot.id} 號充電車位開始充電` : `自動停車完成！已停入 ${slot.id} 號車位`);
      }
      return;
    }

    const previousX = model.group.position.x;
    const previousZ = model.group.position.z;
    const step = Math.min(distance, 6 * dt);
    model.group.rotation.y = Math.atan2(dx, dz);
    model.group.position.x += dx / distance * step;
    model.group.position.z += dz / distance * step;
    this.updateDriveElevation(model);
    this.constrainVehicleMovement(model, previousX, previousZ);
    model.speed = 6;
    this.enforceGatePermission(previousZ);
  }
  updateDriveElevation(model) {
    const { x, z } = model.group.position;
    const ramp = this.levelTwoRamp;
    let onRamp = x >= 26.2 && x <= 31.4 && z >= ramp.endZ && z <= ramp.startZ;
    const progress = (ramp.startZ - z) / (ramp.startZ - ramp.endZ);
    if (onRamp && model.rampBase == null) {
      const base = progress < .5 ? model.parkingLevel : model.parkingLevel - 1;
      if (base >= 1 && base < ramp.floors) model.rampBase = base;
    }
    if (!onRamp) model.rampBase = null;
    onRamp = model.rampBase != null;
    if (onRamp) {
      const level = progress > .5 ? model.rampBase + 1 : model.rampBase;
      if (level !== model.parkingLevel) {
        model.parkingLevel = level;
        if (model === this.player) this.setParkingFloor(level, true);
      }
      model.group.position.y = ramp.height * (model.rampBase - 1 + progress * progress * (3 - 2 * progress));
      const slope = -ramp.height * 6 * progress * (1 - progress) / (ramp.startZ - ramp.endZ);
      model.group.rotation.x = -Math.atan(slope * Math.cos(model.group.rotation.y));
    } else {
      model.group.position.y = ramp.height * (model.parkingLevel - 1);
      model.group.rotation.x = 0;
    }
  }
  constrainVehicleMovement(model, previousX, previousZ) {
    const { x, z } = model.group.position;
    const halfLength = 2;
    const halfWidth = 1.025;
    const wallClearance = Math.abs(Math.sin(model.group.rotation.y)) * halfLength + Math.abs(Math.cos(model.group.rotation.y)) * halfWidth + .35;
    const innerWallLimit = 26 - wallClearance;
    const outerWallLimit = 26 + wallClearance;
    const crossedEastWall = (previousX < innerWallLimit && x >= innerWallLimit) || (previousX > outerWallLimit && x <= outerWallLimit);
    const entranceOpening = previousZ >= 10 && previousZ <= 17 && z >= 10 && z <= 17;
    const upperOpening = previousZ >= -21 && previousZ <= -14 && z >= -21 && z <= -14;
    const noRamp = x > innerWallLimit && x > previousX && model.rampBase == null &&
      ((model.parkingLevel === this.levelTwoRamp.floors && z > -5) || (model.parkingLevel === 1 && z < -5));
    if (noRamp || (crossedEastWall && !entranceOpening && !upperOpening)) {
      model.group.position.x = previousX;
      model.group.position.z = previousZ;
      model.speed = 0;
      this.updateDriveElevation(model);
      return;
    }

    const ramp = this.levelTwoRamp;
    const onRamp = z >= ramp.endZ + 2 && z <= ramp.startZ - 2 && x >= 26.2 && x <= 31.4;
    const vehicleHalfWidth = Math.abs(Math.sin(model.group.rotation.y)) * halfLength + Math.abs(Math.cos(model.group.rotation.y)) * halfWidth;
    const rampClearance = ramp.railOffset - ramp.railThickness / 2 - vehicleHalfWidth;
    const rampMinX = ramp.x - rampClearance;
    const rampMaxX = ramp.x + rampClearance;
    if (onRamp && (x < rampMinX || x > rampMaxX)) {
      model.group.position.x = previousX >= rampMinX && previousX <= rampMaxX
        ? previousX
        : THREE.MathUtils.clamp(x, rampMinX, rampMaxX);
      model.speed = 0;
      this.updateDriveElevation(model);
    }
  }
  tryPark() {
    if (!this.player || !this.activePlate) { this.toast("請先到車輛管理新增一台車，再親自駕駛"); return; }
    const car = this.manager.vehicles.find(v => v.plate === this.activePlate);
    if (!car) return;
    if (this.player.parked) { this.toast("這台車已停妥，請到自動繳費機付款後再自行駕駛離場"); return; }
    const compatible = this.manager.compatibleSlots(car.type, car.plate, car.accessible).filter(slot => slot.level === this.player.parkingLevel);
    const nearestCompatible = compatible.slice().sort((a, b) => Math.hypot(this.player.group.position.x-a.x, this.player.group.position.z-a.z) - Math.hypot(this.player.group.position.x-b.x, this.player.group.position.z-b.z))[0];
    const nearestAny = this.manager.available.filter(slot => slot.level === this.player.parkingLevel).sort((a, b) => Math.hypot(this.player.group.position.x-a.x, this.player.group.position.z-a.z) - Math.hypot(this.player.group.position.x-b.x, this.player.group.position.z-b.z))[0];
    if (Math.abs(this.player.speed) > 1.1) { this.toast("請先減速並停穩，再按 E 停車"); return; }
    if (!nearestCompatible || Math.hypot(this.player.group.position.x-nearestCompatible.x, this.player.group.position.z-nearestCompatible.z) > 3.7) {
      if (nearestAny && Math.hypot(this.player.group.position.x-nearestAny.x, this.player.group.position.z-nearestAny.z) < 3.9) {
        this.toast(nearestAny.accessible !== car.accessible ? car.accessible ? "有殘障標示的車輛只能停入殘障專用車位 ♿" : "此為殘障專用車位，僅限有殘障標示的車輛停放" : car.type === "電動車" ? "電動車只能停入綠色充電專用車位 ⚡" : "這是電動車專用車位，請選擇一般車位");
      } else this.toast(car.type === "電動車" ? "請開到綠色充電車格並停穩" : "請開到一般車格並停穩");
      return;
    }
    const result = this.manager.parkVehicle(car.plate, nearestCompatible.id);
    if (result.error) { this.toast(result.error); return; }
    this.prepareMechanicalParking(result.slot);
    this.player.parked = true; this.player.speed = 0;
    const lift = this.mechanicalLifts.get(result.slot.mechanicalGroup);
    this.player.parkingLevel = result.slot.level;
    this.player.group.position.set(result.slot.x, result.slot.mechanicalLevel === "upper" ? (lift?.group.position.y ?? result.slot.floorY) + .16 : result.slot.floorY, result.slot.z); this.player.group.rotation.y = 0;
    if (result.slot.mechanicalLevel === "upper" && lift) lift.plate = car.plate;
    document.querySelector("#parking-score").textContent = "A";
    if (car.type === "電動車") this.ui.showCharging(car);
    this.ui.refresh();
    this.toast(car.type === "電動車" ? `停車完成！${result.slot.id} 號充電車位開始充電 ⚡` : `停車完成！${result.slot.id} 號車位已保留`);
  }
  releaseVehicleForExit(plate) {
    const model = this.vehicleModels.get(plate), car = this.manager.vehicles.find(v => v.plate === plate);
    if (!car) { this.toast("找不到已付款車輛，請重新整理後再試"); return; }
    if (!model) { this.toast("找不到車輛模型，無法開始離場；請重新整理遊戲再試"); return; }
    if (!car.exitPermission) { this.toast("請先完成繳費，才能取得離場通行權"); return; }
    if (this.player && !this.player.parked) { this.toast("請先將目前駕駛的車輛停好，再安排其他車輛離場"); return; }
    const parkedSlot = this.manager.slots.find(slot => slot.id === car.slot);
    if (parkedSlot?.mechanical) {
      const lift = this.mechanicalLifts.get(parkedSlot.mechanicalGroup);
      const otherOccupied = this.manager.slots.some(item => item.mechanicalGroup === parkedSlot.mechanicalGroup && item.id !== parkedSlot.id && item.occupied);
      if (lift && !otherOccupied) {
        lift.group.position.y = lift.baseY;
        lift.indicator.material.color.set(0xffbd55);
        lift.indicator.material.emissive.set(0x754000);
        lift.raised = false; lift.moving = false; lift.elapsed = 0; lift.plate = null;
      } else if (lift) {
        lift.plate = null;
      }
    }
    this.player = model; this.activePlate = plate; model.parked = false; model.speed = 0;
    model.parkingLevel = parkedSlot?.level ?? 1; model.rampBase = null; model.group.position.y = this.levelTwoRamp.height * (model.parkingLevel - 1); this.setParkingFloor(model.parkingLevel, true); model.group.rotation.y = 0;
    this.ui.hideCharging(); this.ui.closePanel();
    this.toast(`${plate} 已完成付款，請親自駕駛通過柵欄離場`);
  }
  finishDrivingOut(plate) {
    const car = this.manager.vehicles.find(vehicle => vehicle.plate === plate);
    if (!car?.exitPermission) { this.toast("尚未取得離場通行權"); return; }
    const model = this.vehicleModels.get(plate); if (model) this.scene.remove(model.group);
    this.vehicleModels.delete(plate); const nextWaiting = this.manager.finishExit(plate);
    this.player = null; this.activePlate = null; this.keys = {};
    this.ui.refresh(); this.toast(`${plate} 已成功駛出停車場！`);
    if (nextWaiting) this.addRegisteredVehicle({ car: nextWaiting, pending: true });
  }
  enforceGatePermission(previousZ) {
    if (!this.player || !this.activePlate || this.player.parkingLevel !== 1) return;
    const currentZ = this.player.group.position.z;
    if ((previousZ - 15.2) * (currentZ - 15.2) > 0) return;
    const car = this.manager.vehicles.find(vehicle => vehicle.plate === this.activePlate);
    const entering = previousZ > currentZ;
    const canEnter = entering && car?.status === "待駕駛" && !car.hasPaid;
    const canExit = !entering && car?.exitPermission === true;
    if (canEnter || canExit) return;
    this.player.group.position.z = previousZ;
    this.player.speed = 0;
    if (!this.gateBlockedToastAt || Date.now() - this.gateBlockedToastAt > 1800) {
      this.toast(car?.exitPermission ? "請朝出口方向（W／↑，+Z）前進，倒車無法離場" : "尚未完成繳費，離場柵欄不會放行");
      this.gateBlockedToastAt = Date.now();
    }
  }
  updateGate(dt) {
    const z = this.player?.group.position.z ?? -100;
    const near = this.player?.parkingLevel === 1 && Math.abs(z - 15.2) < 6.2;
    const car = this.manager.vehicles.find(vehicle => vehicle.plate === this.activePlate);
    const gateAllowed = car?.exitPermission || (car?.status === "待駕駛" && !car.hasPaid);
    const guidance = document.querySelector("#exit-guidance");
    const isExiting = Boolean(car?.exitPermission && this.player && !this.player.parked);
    if (guidance) {
      guidance.classList.toggle("hidden", !isExiting);
      if (isExiting) {
        const steer = this.player.group.position.x > 3 ? "D" : this.player.group.position.x < -3 ? "A" : "";
        guidance.textContent = this.player.parkingLevel > 1 ? "請沿東側坡道往下開到一樓（北端下坡，下一層後從靠牆車道繞回北端）。" : `已開通離場：按 W／↑ 朝 +Z 出口前進${steer ? `，並按 ${steer} 轉向中央車道` : ""}；靠近柵欄會自動升起。`;
      }
    }
    const target = near && gateAllowed ? -Math.PI / 2 : 0;
    this.gateAngle = THREE.MathUtils.damp(this.gateAngle, target, 5.5 + this.manager.gateLevel * 1.2, dt);
    this.gate.pivot.rotation.z = this.gateAngle;
    let state = target === 0 ? "closed" : (Math.abs(this.gateAngle - target) > .035 ? "opening" : "open");
    if (state !== this.gateState) {
      this.gateState = state;
      const labels = { opening: "柵欄升起中", open: "柵欄已開啟", closed: "柵欄已關閉" };
      const el = document.querySelector("#gate-state"); if (el) el.textContent = labels[state];
      const dot = document.querySelector("#gate-indicator"); if (dot) dot.className = "gate-dot " + (state !== "closed" ? "gate-open" : "");
      if (state === "opening") this.toast("感應到車輛，自動柵欄正在升起");
    }
  }
  updateCamera() {
    if (!this.player || this.player.parked || this.player.parkingLevel !== this.selectedFloor) {
      const floorY = 4.7 * (this.selectedFloor - 1);
      this.camera.fov = 55; this.camera.updateProjectionMatrix();
      this.camera.position.lerp(new THREE.Vector3(18, 36 + floorY, 42), .035);
      this.camera.lookAt(0, floorY, 0);
      return;
    }
    const p = this.player.group.position;
    if (this.view === "top") {
      const dest = new THREE.Vector3(p.x + 18, p.y + 25, p.z + 22);       this.camera.fov = 55; this.camera.updateProjectionMatrix(); this.camera.position.lerp(dest, .075); this.camera.lookAt(p.x, p.y, p.z);
    } else {
      // 鏡頭固定在駕駛座，跟著車身轉向與爬坡；按住 Q／R 左右看、B 看後方
      const k = this.keys;
      const goal = k.b ? Math.PI : k.q ? 1.35 : k.r ? -1.35 : 0;
      this.lookYaw = THREE.MathUtils.lerp(this.lookYaw || 0, goal, .2);
      const car = this.player.group;
      car.updateMatrixWorld();
      this.camera.position.copy(car.localToWorld(new THREE.Vector3(0, 1.36, -.35)));
      this.camera.quaternion.copy(car.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.13, Math.PI + this.lookYaw, 0, "YXZ")));
      this.camera.fov = 75; this.camera.updateProjectionMatrix();
    }
  }
  updateCockpitHud() {
    if (!this.hud) {
      this.hud = document.createElement("div");
      this.hud.style.cssText = "position:absolute;left:50%;top:70px;transform:translateX(-50%);z-index:4;padding:8px 14px;border-radius:8px;background:#061827dd;color:#e8faff;font-size:14px;text-align:center;pointer-events:none;white-space:pre-line";
      document.querySelector("#game-screen").append(this.hud);
    }
    const p = this.player;
    const show = this.view === "cockpit" && p && !p.parked && p.parkingLevel === this.selectedFloor;
    this.hud.hidden = !show;
    if (!show) return;
    const car = this.manager.vehicles.find(v => v.plate === this.activePlate);
    const gear = p.speed > .12 ? "前進" : p.speed < -.12 ? "倒車" : "靜止";
    let tip = "請沿出口方向駛離";
    if (car && !car.exitPermission) {
      const at = p.group.position;
      const near = this.manager.compatibleSlots(car.type, car.plate, car.accessible)
        .filter(s => s.level === p.parkingLevel)
        .map(s => ({ id: s.id, d: Math.hypot(at.x - s.x, at.z - s.z) }))
        .sort((a, b) => a.d - b.d)[0];
      tip = !near ? "本層沒有適合的空位" : near.d <= 3.7 ? (Math.abs(p.speed) <= 1.1 ? `按 E 停入 ${near.id} 號車位` : `已到 ${near.id} 號車位，請煞車`) : `最近空位 ${near.id} 號，距離 ${Math.round(near.d)} 公尺`;
    }
    this.hud.textContent = `${p.parkingLevel} 樓 · ${gear} ${Math.round(Math.abs(p.speed) * 8)} km/h\n${tip}\nQ 左看　R 右看　B 後方`;
  }
  toggleMechanicalLift() {
    const car = this.manager.vehicles.find(vehicle => vehicle.plate === this.activePlate);
    const slot = car && this.manager.slots.find(item => item.id === car.slot);
    if (!car || car.status !== "停車中" || slot?.mechanicalLevel !== "upper" || !this.player?.parked) { this.toast("請先將車輛停妥在機械車位上層，才能操作升降"); return false; }
    const lift = this.mechanicalLifts.get(slot.mechanicalGroup);
    if (!lift) { this.toast("找不到此機械車位的升降設備"); return false; }
    const lowerSlot = this.manager.slots.find(item => item.mechanicalGroup === slot.mechanicalGroup && item.mechanicalLevel === "lower");
    if (lift.raised && lowerSlot?.occupied) {
      this.toast("下層已有車輛，請先讓下層車輛離場再降下平台");
      return false;
    }
    if (lift.moving) return false;
    lift.plate = car.plate;
    lift.from = lift.group.position.y;
    lift.to = lift.raised ? lift.baseY : lift.baseY + 3.4;
    lift.elapsed = 0; lift.moving = true;
    this.toast(lift.raised ? "機械平台正在下降" : "機械平台正在升起");
    return true;
  }
  updateMechanicalLift(dt) {
    const control = document.querySelector("#mechanical-lift");
    const car = this.manager.vehicles.find(vehicle => vehicle.plate === this.activePlate);
    const slot = car && this.manager.slots.find(item => item.id === car.slot);
    const activeLift = slot?.mechanicalGroup ? this.mechanicalLifts.get(slot.mechanicalGroup) : null;
    if (control) {
      const available = Boolean(car?.status === "停車中" && slot?.mechanicalLevel === "upper" && this.player?.parked);
      control.classList.toggle("hidden", !available);
      control.disabled = Boolean(activeLift?.moving);
      control.textContent = activeLift?.moving ? "機械平台移動中…" : activeLift?.raised && activeLift.plate === car?.plate ? "⬇ 降下機械平台" : "⬆ 升起機械平台";
    }
    for (const lift of this.mechanicalLifts.values()) {
      if (!lift.moving) continue;
      lift.elapsed = Math.min(1.6, lift.elapsed + dt);
      const progress = lift.elapsed / 1.6;
      const eased = progress * progress * (3 - 2 * progress);
      const y = THREE.MathUtils.lerp(lift.from, lift.to, eased);
      lift.group.position.y = y;
      const model = this.vehicleModels.get(lift.plate);
      if (model) model.group.position.y = y + .16;
      if (progress === 1) {
        lift.raised = lift.to > lift.baseY;
        lift.moving = false;
        lift.indicator.material.color.set(lift.raised ? 0x48f1be : 0xffbd55);
        lift.indicator.material.emissive.set(lift.raised ? 0x176b4d : 0x754000);
        if (!lift.raised) lift.plate = null;
        this.toast(lift.raised ? "車輛已升至機械平台上層" : "機械平台已降至地面");
      }
    }
  }
  setView(v) {
    this.view = v; document.querySelector("#top-view").classList.toggle("active", v === "top");
    document.querySelector("#cockpit-view").classList.toggle("active", v === "cockpit");
    this.toast(v === "top" ? "已切換上帝視角" : "已切換車內視角");
  }
  toggleView() { this.setView(this.view === "top" ? "cockpit" : "top"); }
  toast(msg) {
    const el = document.querySelector("#toast"); if (!el) return;
    el.textContent = msg; el.classList.remove("hidden"); clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.add("hidden"), 2200);
  }
}
