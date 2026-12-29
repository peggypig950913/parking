import { DataStructures } from "../dataStructures/DataStructures.js";

export class ParkingManager {
  constructor() {
    this.slots = Array.from({ length: 12 }, (_, i) => ({
      id: i + 1, x: i < 6 ? -9.2 : 9.2, z: -14 + (i % 6) * 5.3,
      level: 1, floorY: 0, occupied: false, player: false, charger: [3, 6, 9, 12].includes(i + 1), accessible: false, mechanical: false, vehicle: null
    }));
    this.slots.push(
      { id: 13, x: -18.2, z: -14, level: 1, floorY: 0, occupied: false, player: false, charger: false, accessible: false, mechanical: true, mechanicalLevel: "upper", mechanicalGroup: "ground-lift", vehicle: null },
      { id: 14, x: 18.2, z: -14, level: 1, floorY: 0, occupied: false, player: false, charger: false, accessible: true, mechanical: false, vehicle: null },
      { id: 15, x: 18.2, z: -8.7, level: 1, floorY: 0, occupied: false, player: false, charger: false, accessible: true, mechanical: false, vehicle: null },
      { id: 16, x: 18.2, z: -3.4, level: 1, floorY: 0, occupied: false, player: false, charger: true, accessible: true, mechanical: false, vehicle: null },
      { id: 17, x: -18.2, z: -14, level: 1, floorY: 0, occupied: false, player: false, charger: false, accessible: false, mechanical: true, mechanicalLevel: "lower", mechanicalGroup: "ground-lift", vehicle: null },
      ...Array.from({ length: 12 }, (_, i) => ({
        id: 18 + i, x: i < 6 ? -9.2 : 9.2, z: -14 + (i % 6) * 5.3,
        level: 2, floorY: 4.7, occupied: false, player: false, charger: [20, 23, 26, 29].includes(18 + i),
        accessible: false, mechanical: false, vehicle: null
      })),
      { id: 30, x: -18.2, z: -2, level: 2, floorY: 4.7, occupied: false, player: false, charger: false, accessible: false, mechanical: true, mechanicalLevel: "upper", mechanicalGroup: "level-two-lift", vehicle: null },
      { id: 31, x: -18.2, z: -2, level: 2, floorY: 4.7, occupied: false, player: false, charger: false, accessible: false, mechanical: true, mechanicalLevel: "lower", mechanicalGroup: "level-two-lift", vehicle: null }
    );
    for (const [level, first] of [[3, 32], [4, 46]]) {
      const base = { level, floorY: 4.7 * (level - 1), occupied: false, player: false, accessible: false, vehicle: null };
      for (let n = 0; n < 12; n++) this.slots.push({ ...base, id: first + n, x: n < 6 ? -9.2 : 9.2, z: -14 + (n % 6) * 5.3, charger: n % 3 === 2, mechanical: false });
      ["upper", "lower"].forEach((mechanicalLevel, n) => this.slots.push({ ...base, id: first + 12 + n, x: -18.2, z: -2, charger: false, mechanical: true, mechanicalLevel, mechanicalGroup: `level-${level}-lift` }));
    }
    this.cash = 5000; this.vehicles = []; this.waiting = []; this.history = [];
    this.data = new DataStructures(); this.totalRevenue = 0; this.totalParked = 0;
    this.level = 1; this.cameraLevel = 1; this.gateLevel = 1; this.chargerLevel = 0;
    this.missions = { park: 0, paid: 0 }; this.startedAt = Date.now(); this.playerSlot = null;
    this.chargeSessions = new Map();
    this.paymentHistory = []; this.reservations = []; this.incident = null; this.specialMission = null;
    this.slotUsage = new Map(); this.metrics = { parked: 0, paid: 0, charged: 0 };
  }
  get available() { return this.slots.filter(s => !s.occupied && !s.reservedFor && !s.outOfService); }
  get occupied() { return this.slots.filter(s => s.occupied); }
  compatibleSlots(type, plate = null, accessible = false) {
    return this.slots.filter(s => !s.occupied && !s.outOfService && (!s.reservedFor || s.reservedFor === plate) && (type === "電動車" ? s.charger : !s.charger) && s.accessible === accessible);
  }
  record(text) {
    this.history.unshift({ text, timestamp: Date.now(), time: new Date().toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit" }) });
    this.data.push(text); this.data.push(text);
  }
  recommend(type = "一般", accessible = false) {
    const available = this.compatibleSlots(type, null, accessible);
    if (!available.length) return null;
    if (type === "VIP") return available.find(s => s.id <= 3) || available[0];
    return available.sort((a, b) => a.level - b.level || Math.abs(a.x) + Math.abs(a.z) * .1 - (Math.abs(b.x) + Math.abs(b.z) * .1))[0];
  }
  // Registration creates a vehicle at the entrance; it never assigns a parking space automatically.
  registerVehicle(plate, type = "一般", color = null, accessible = false) {
    const car = { plate, type, color, accessible, entry: Date.now(), parkedAt: null, slot: null, paid: false, hasPaid: false, exitPermission: false, battery: 25, status: "待駕駛" };
    this.vehicles.push(car);
    if (!this.compatibleSlots(type, null, accessible).length) {
      car.status = "候位中"; this.waiting.push(car); this.data.enqueue(car);
      this.record(`${plate} 登記入場，沒有符合車種的空位，加入候位`);
      return { car, slot: null, waiting: true };
    }
    this.record(`${plate} 已完成入場登記，等待駕駛人自行停車`);
    return { car, slot: null, pending: true };
  }
  parkVehicle(plate, slotId) {
    const car = this.vehicles.find(v => v.plate === plate && !v.hasPaid);
    const slot = this.slots.find(s => s.id === slotId);
    if (!car || !slot || slot.occupied || slot.outOfService || (slot.reservedFor && slot.reservedFor !== plate)) return { error: "車位已被使用、預約或暫停服務，請重新選擇" };
    if (car.type === "電動車" && !slot.charger) return { error: "電動車只能停入充電專用車位" };
    if (car.type !== "電動車" && slot.charger) return { error: "此車位為電動車專用，請選擇一般車位" };
    if (slot.accessible !== car.accessible) return { error: car.accessible ? "此車有殘障標示，只能停入殘障專用車位" : "此為殘障專用車位，僅限有殘障標示的車輛停放" };
    slot.occupied = true; slot.vehicle = car; slot.player = true;
    car.slot = slot.id; car.status = "停車中"; car.parkedAt = Date.now();
    this.totalParked++; this.missions.park++; this.metrics.parked++; this.slotUsage.set(slot.id, (this.slotUsage.get(slot.id) || 0) + 1);
    this.reservations = this.reservations.filter(reservation => {
      if (reservation.plate !== plate) return true;
      slot.reservedFor = null;
      return false;
    });
    this.trackSpecialMission("park");
    this.trackIncident("park");
    this.record(`${plate} 親自駕駛停入 ${slot.id} 號車位`);
    if (car.type === "電動車") this.startCharging(car);
    return { car, slot };
  }
  calculateFee(car) {
    const start = car.parkedAt || car.entry;
    const minutes = Math.max(1, Math.ceil((Date.now() - start) / 60000));
    const slot = this.slots.find(item => item.id === car.slot);
    if (slot?.accessible) return Math.max(20, Math.ceil(minutes / 30) * 20);
    return Math.max(50, Math.ceil(minutes / 30) * 50);
  }
  parkingDurationMinutes(car, now = Date.now()) {
    return Math.max(1, Math.ceil((now - (car.parkedAt || car.entry)) / 60000));
  }
  reserveSlot(plate, durationMs = 120000) {
    this.expireReservations();
    const car = this.vehicles.find(vehicle => vehicle.plate === plate && !vehicle.hasPaid);
    if (!car || car.status !== "待駕駛") return { error: "請先登記一輛尚未進場的車輛，再預約車位。" };
    if (this.reservations.some(reservation => reservation.plate === plate)) return { error: "此車已有有效預約。" };
    const slot = this.recommend(car.type, car.accessible);
    if (!slot) return { error: "目前沒有可預約的相容車位。" };
    const reservation = { plate, slotId: slot.id, type: car.type, expiresAt: Date.now() + durationMs };
    slot.reservedFor = plate;
    this.reservations.push(reservation);
    this.record(`${plate} 預約 ${slot.id} 號車位`);
    return { reservation, slot };
  }
  cancelReservation(plate) {
    const reservation = this.reservations.find(item => item.plate === plate);
    if (!reservation) return false;
    const slot = this.slots.find(item => item.id === reservation.slotId);
    if (slot?.reservedFor === plate) slot.reservedFor = null;
    this.reservations = this.reservations.filter(item => item !== reservation);
    this.record(`${plate} 取消 ${reservation.slotId} 號車位預約`);
    return true;
  }
  expireReservations(now = Date.now()) {
    const expired = this.reservations.filter(reservation => reservation.expiresAt <= now);
    for (const reservation of expired) {
      const slot = this.slots.find(item => item.id === reservation.slotId);
      if (slot?.reservedFor === reservation.plate) slot.reservedFor = null;
      this.record(`${reservation.plate} 的 ${reservation.slotId} 號車位預約已逾期`);
    }
    this.reservations = this.reservations.filter(reservation => reservation.expiresAt > now);
    return expired;
  }
  startCharging(car) {
    if (!car || car.type !== "電動車" || car.status !== "停車中" || !car.slot) return null;
    let session = this.chargeSessions.get(car.plate);
    if (!session) {
      session = { percent: Math.max(10, car.battery ?? 25), kwh: 0, cost: 0, active: true, target: 100 };
      this.chargeSessions.set(car.plate, session);
    } else {
      if (session.percent >= 100) return session;
      session.active = true;
      session.stopped = false;
    }
    return session;
  }
  resumeCharging(plate) {
    const car = this.vehicles.find(v => v.plate === plate);
    if (!car || car.type !== "電動車" || car.status !== "停車中" || !car.slot) return null;
    const session = this.startCharging(car);
    if (session) this.record(`${plate} 已恢復充電`);
    return session;
  }
  updateCharging(dt) {
    for (const [plate, session] of this.chargeSessions) {
      const car = this.vehicles.find(v => v.plate === plate);
      if (!session.active || !car || car.status !== "停車中" || !car.slot) continue;
      const target = session.target ?? 100;
      const rate = 2.2 + this.chargerLevel * .55;
      const added = Math.min(target - session.percent, dt * rate);
      if (added <= 0) { session.active = false; continue; }
      session.percent += added; session.kwh += added * .6; session.cost = Math.round(session.kwh * 5);
      this.metrics.charged = this.paymentHistory.reduce((total, receipt) => total + receipt.chargingFee, 0) + [...this.chargeSessions.values()].reduce((total, chargingSession) => total + chargingSession.cost, 0);
      this.trackSpecialMission("charge", session.percent);
      car.battery = session.percent;
      if (session.percent >= target) {
        session.active = false;
        session.notificationPending = true;
        if (target < 100) session.stoppedAtTarget = true;
        else this.record(`${plate} 電量已充滿`);
      }
    }
  }
  setChargeTarget(plate, target) {
    const session = this.chargeSessions.get(plate);
    const car = this.vehicles.find(vehicle => vehicle.plate === plate);
    if (!session || !car || car.status !== "停車中" || !Number.isFinite(target) || target < Math.ceil(session.percent) || target > 100) {
      return { error: "充電目標需介於目前電量與 100% 之間。" };
    }
    session.target = target;
    session.stoppedAtTarget = false;
    session.notificationPending = false;
    if (session.percent < target) {
      session.active = true;
      session.stopped = false;
    } else session.active = false;
    this.record(`${plate} 設定充電目標 ${target}%`);
    return { session };
  }
  stopCharging(plate) { const session = this.chargeSessions.get(plate); if (session) { session.active = false; session.stopped = true; } return session; }
  startSpecialMission() {
    if (this.specialMission?.status === "active") return { error: "目前已有進行中的特殊任務。" };
    const choices = [
      { type: "park", label: "在時限內完成 2 次停車", required: 2 },
      { type: "paid", label: "在時限內完成 2 次繳費", required: 2 },
      { type: "charge", label: "將一輛電動車充到 80%", required: 80 }
    ];
    const task = choices[Math.floor(Math.random() * choices.length)];
    this.specialMission = { ...task, progress: 0, reward: 200, deadline: Date.now() + 120000, status: "active" };
    this.record(`特殊任務開始：${task.label}`);
    return { mission: this.specialMission };
  }
  trackSpecialMission(type, value = 1) {
    const mission = this.specialMission;
    if (!mission || mission.status !== "active" || mission.type !== type) return;
    mission.progress = type === "charge" ? Math.max(mission.progress, Math.floor(value)) : mission.progress + value;
    if (mission.progress < mission.required) return;
    mission.status = "completed";
    this.cash += mission.reward;
    this.record(`特殊任務完成，獲得獎勵 $${mission.reward}`);
  }
  triggerIncident() {
    if (this.incident?.status === "active") return { error: "請先處理目前的營運事件。" };
    const failedCharger = this.available.find(slot => slot.charger);
    if (failedCharger && Math.random() < .5) {
      failedCharger.outOfService = true;
      this.incident = { type: "chargerFault", slotId: failedCharger.id, message: `${failedCharger.id} 號充電樁故障，需付費派員維修。`, repairCost: 150, deadline: Date.now() + 120000, status: "active" };
    } else {
      this.incident = { type: "paymentRush", metric: "paid", message: "尖峰繳費潮：兩分鐘內完成 2 次付款可獲得 $250 營運獎勵。", progress: 0, required: 2, reward: 250, deadline: Date.now() + 120000, status: "active" };
    }
    this.record(`營運事件：${this.incident.message}`);
    return { incident: this.incident };
  }
  trackIncident(type) {
    const incident = this.incident;
    if (!incident || incident.status !== "active" || incident.type !== "paymentRush" || incident.metric !== type) return;
    incident.progress++;
    if (incident.progress < incident.required) return;
    incident.status = "completed";
    this.cash += incident.reward;
    this.record(`尖峰繳費潮處理完成，獲得 $${incident.reward} 獎勵`);
  }
  resolveIncident() {
    const incident = this.incident;
    if (!incident || incident.type !== "chargerFault" || incident.status !== "active") return { error: "目前沒有待維修的充電樁事件。" };
    if (this.cash < incident.repairCost) return { error: `維修需要 $${incident.repairCost}，目前資金不足。` };
    const slot = this.slots.find(item => item.id === incident.slotId);
    this.cash -= incident.repairCost;
    if (slot) slot.outOfService = false;
    incident.status = "resolved";
    this.record(`${incident.slotId} 號充電樁維修完成`);
    return { incident };
  }
  updateOperations(now = Date.now()) {
    this.expireReservations(now);
    if (this.specialMission?.status === "active" && this.specialMission.deadline <= now) {
      this.specialMission.status = "expired";
      this.record("特殊任務逾時，任務失敗");
    }
    if (this.incident?.status === "active" && this.incident.deadline <= now) {
      if (this.incident.type === "chargerFault") {
        const slot = this.slots.find(item => item.id === this.incident.slotId);
        if (slot) slot.outOfService = false;
      }
      this.incident.status = "expired";
      this.record("營運事件逾時，系統已解除臨時影響");
    }
  }
  getAnalytics(now = Date.now()) {
    const today = new Date(now);
    const todayReceipts = this.paymentHistory.filter(receipt => new Date(receipt.paidAt).toDateString() === today.toDateString());
    const revenueByDay = new Map();
    const hourlyActivity = new Array(24).fill(0);
    for (const receipt of this.paymentHistory) {
      const date = new Date(receipt.paidAt).toLocaleDateString("zh-TW");
      revenueByDay.set(date, (revenueByDay.get(date) || 0) + receipt.total);
      hourlyActivity[new Date(receipt.paidAt).getHours()]++;
    }
    const peakHour = hourlyActivity.indexOf(Math.max(...hourlyActivity));
    const popularSlot = [...this.slotUsage.entries()].sort((a, b) => b[1] - a[1])[0] || null;
    return {
      todayRevenue: todayReceipts.reduce((total, receipt) => total + receipt.total, 0),
      dailyRevenue: [...revenueByDay.entries()].slice(0, 7).reverse(),
      peakHour: this.paymentHistory.length ? peakHour : null,
      popularSlot,
      chargingRevenue: this.paymentHistory.reduce((total, receipt) => total + receipt.chargingFee, 0),
      receiptsToday: todayReceipts.length
    };
  }
  pay(plate, method = "現金", billSnapshot = null) {
    const car = this.vehicles.find(v => v.plate === plate && !v.hasPaid);
    if (!car) return { error: "找不到車輛" };
    if (car.status !== "停車中" || !car.slot) return { error: "請先親自將車輛停入車格，才能付款離場" };
    const charging = this.stopCharging(plate);
    const durationMinutes = billSnapshot?.durationMinutes ?? this.parkingDurationMinutes(car);
    const parkingFee = billSnapshot?.parkingFee ?? this.calculateFee(car);
    const chargingFee = billSnapshot?.chargingFee ?? charging?.cost ?? 0;
    const fee = parkingFee + chargingFee;
    this.cash += fee; this.totalRevenue += fee; car.paid = true; car.hasPaid = true; car.exitPermission = true; car.paymentMethod = method; car.status = "待離場"; car.exitPaidAt = Date.now();
    this.missions.paid++; this.metrics.paid++; this.trackSpecialMission("paid"); this.trackIncident("paid");
    const receipt = { id: `R-${Date.now()}-${this.paymentHistory.length + 1}`, plate, durationMinutes, parkingFee, chargingFee, total: fee, method, paidAt: Date.now(), slot: car.slot };
    car.receiptId = receipt.id; this.paymentHistory.unshift(receipt);
    const slot = this.slots.find(s => s.id === car.slot);
    if (slot) { slot.occupied = false; slot.vehicle = null; slot.player = false; }
    this.record(`${plate} 使用${method}完成付款 $${fee}，已取得離場通行權`);
    return { car, fee, slot, method, receipt };
  }
  finishExit(plate) {
    const car = this.vehicles.find(v => v.plate === plate);
    if (!car || !car.exitPermission) return;
    car.status = "已離場"; car.slot = null; car.exitPermission = false; this.chargeSessions.delete(plate);
    this.record(`${plate} 已駛出停車場`);
    const next = this.waiting.shift();
    if (next) {
      next.status = "待駕駛";
      this.record(`${next.plate} 已有合適車位，現在可以駕駛進場`);
    }
    return next || null;
  }
  buyUpgrade(kind) {
    const prices = { camera: 1200, gate: 1000, charger: 1500, capacity: 2500 };
    const price = prices[kind]; if (this.cash < price) return false;
    this.cash -= price;
    if (kind === "camera") this.cameraLevel++;
    if (kind === "gate") this.gateLevel++;
    if (kind === "charger") this.chargerLevel++;
    if (kind === "capacity") this.slots.push({ id: this.slots.length + 1, x: 9.2, z: 18, level: 1, floorY: 0, occupied: false, player: false, charger: false, accessible: false, mechanical: false, vehicle: null });
    this.record(`設備升級：${kind}`); return true;
  }
}
