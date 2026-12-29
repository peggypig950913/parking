const PAYMENT_METHODS = ["LINE Pay", "信用卡", "悠遊卡"];

export class KioskSystem {
  constructor(parkingManager) {
    this.parkingManager = parkingManager;
  }

  findVehicle(plate) {
    const normalizedPlate = plate.trim().toUpperCase();
    return this.parkingManager.vehicles.slice().reverse().find(vehicle => vehicle.plate === normalizedPlate) || null;
  }

  getBill(plate) {
    const vehicle = this.findVehicle(plate);
    if (!vehicle) return { error: "查無此車牌，請確認車牌號碼後重新查詢。" };
    if (vehicle.hasPaid || vehicle.status === "已離場") return { error: "此車輛已完成繳費或離場。" };
    if (vehicle.status !== "停車中" || !vehicle.slot || !vehicle.parkedAt) {
      return { error: "此車輛尚未停妥，請先將車輛停入車位後再繳費。" };
    }

    const durationMinutes = Math.max(1, Math.ceil((Date.now() - vehicle.parkedAt) / 60000));
    const chargingFee = this.parkingManager.chargeSessions.get(vehicle.plate)?.cost || 0;
    const parkingFee = this.parkingManager.calculateFee(vehicle);
    return {
      vehicle,
      durationMinutes,
      parkingFee,
      chargingFee,
      total: parkingFee + chargingFee
    };
  }

  pay(plate, method, expectedTotal) {
    if (!PAYMENT_METHODS.includes(method)) return { error: "請選擇有效的付款方式。" };
    const bill = this.getBill(plate);
    if (bill.error) return bill;
    if (bill.total !== expectedTotal) return { error: "帳單金額已更新，請重新查詢後確認付款。" };

    return this.parkingManager.pay(bill.vehicle.plate, method, bill);
  }
}
