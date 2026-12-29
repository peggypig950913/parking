// 加值服務：尋車、月票、麥當勞消費折抵
const PASS_PRICE = 1500, MEAL_DISCOUNT = 30;

export function installExtras(manager, ui) {
  const passes = new Set();
  const baseFee = manager.calculateFee.bind(manager);
  manager.calculateFee = car =>
    passes.has(car.plate) ? 0 : Math.max(0, baseFee(car) - (car.mealDiscount || 0));

  const button = document.createElement("button");
  button.className = "tool";
  button.textContent = "⭐ 加值服務";
  document.querySelector(".toolbar").append(button);

  const box = document.createElement("dialog");
  box.style.cssText = "width:min(360px,90vw);padding:18px;border:1px solid #d33ea6;border-radius:8px;background:#061827;color:#e8faff";
  box.innerHTML = `<h3 style="margin-top:0">加值服務</h3>
    <label>車牌 <select id="x-plate"></select></label>
    <p>
      <button class="action" data-do="find">尋找愛車</button>
      <button class="action" data-do="pass">購買月票 $${PASS_PRICE}</button>
      <button class="action" data-do="meal">麥當勞消費折 $${MEAL_DISCOUNT}</button>
    </p>
    <p id="x-result" role="status"></p>
    <button class="action" data-do="close">關閉</button>`;
  document.querySelector("#game-screen").append(box);
  const select = box.querySelector("#x-plate");
  const result = box.querySelector("#x-result");

  button.onclick = () => {
    const plates = new Set(manager.vehicles.filter(v => v.status !== "已離場").map(v => v.plate));
    select.replaceChildren(...[...plates].map(p => new Option(p, p)));
    result.textContent = plates.size ? "請選擇車牌與服務。" : "請先到「車輛管理」新增車輛。";
    box.showModal();
  };
  // 在視窗內打字或按鍵時，不要讓車子跟著動
  box.addEventListener("keydown", e => e.stopPropagation());

  const actions = {
    find(car) {
      if (car.status !== "停車中") return `${car.plate} 目前狀態：${car.status}，尚未停在車位中。`;
      const slot = manager.slots.find(s => s.id === car.slot);
      ui.setFloor(slot.level);
      return `您的車在 ${slot.level} 樓 ${slot.id} 號車位，已停 ${manager.parkingDurationMinutes(car)} 分鐘，目前停車費 $${manager.calculateFee(car)}。畫面已切到該樓層。`;
    },
    pass(car) {
      if (passes.has(car.plate)) return "此車牌已有月票。";
      passes.add(car.plate);
      manager.cash += PASS_PRICE;
      manager.totalRevenue += PASS_PRICE;
      manager.record(`${car.plate} 購買月票 $${PASS_PRICE}`);
      return "月票已啟用：停車費 $0，充電費另計。";
    },
    meal(car) {
      if (car.hasPaid) return "此車已繳費，無法再折抵。";
      if (passes.has(car.plate)) return "月票車輛停車費已是 $0。";
      if (car.mealDiscount) return "本次停車已折抵過。";
      car.mealDiscount = MEAL_DISCOUNT;
      return `已登記折抵，繳費時停車費減 $${MEAL_DISCOUNT}。`;
    }
  };
  box.addEventListener("click", e => {
    const name = e.target.dataset.do;
    if (!name) return;
    if (name === "close") return box.close();
    const car = manager.vehicles.findLast(v => v.plate === select.value);
    if (!car) return;
    result.textContent = actions[name](car);
    ui.refresh();
  });
}
