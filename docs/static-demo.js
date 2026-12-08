(() => {
  const storageKey = "garage-demo-orders-v1";
  const allowedStatuses = ["Новая", "Диагностика", "В работе", "Ожидание запчастей", "Готово", "Выдано"];
  const nativeFetch = window.fetch.bind(window);

  function jsonResponse(payload, status = 200) {
    return new Response(JSON.stringify(payload), {
      status,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
    });
  }

  async function readOrders() {
    const saved = localStorage.getItem(storageKey);
    if (saved !== null) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch {
        localStorage.removeItem(storageKey);
      }
    }
    const seedUrl = new URL("data/orders.json", document.baseURI);
    const response = await nativeFetch(seedUrl);
    if (!response.ok) throw new Error("Не удалось загрузить демонстрационный набор данных.");
    const records = await response.json();
    localStorage.setItem(storageKey, JSON.stringify(records));
    return records;
  }

  function saveOrders(records) {
    localStorage.setItem(storageKey, JSON.stringify(records));
  }

  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url, location.href);
    if (!url.pathname.includes("/api/")) return nativeFetch(input, init);
    const method = String(init.method || "GET").toUpperCase();

    if (url.pathname.endsWith("/api/orders") && method === "GET") {
      try { return jsonResponse({ orders: await readOrders() }); }
      catch (error) { return jsonResponse({ error: error.message }, 500); }
    }

    if (url.pathname.endsWith("/api/orders") && method === "POST") {
      let body;
      try { body = JSON.parse(init.body || "{}"); }
      catch { return jsonResponse({ error: "Некорректный JSON." }, 400); }
      const required = ["customer", "phone", "car", "complaint", "date"];
      const missing = required.filter(key => !String(body[key] || "").trim());
      if (missing.length) return jsonResponse({ error: "Заполните обязательные поля.", fields: missing }, 400);
      const records = await readOrders();
      const lastNumber = records.reduce((max, row) => Math.max(max, Number(String(row.id).replace(/\D/g, "")) || 0), 0);
      const order = {
        id: `ЗН-${String(lastNumber + 1).padStart(3, "0")}`,
        customer: String(body.customer).trim(),
        phone: String(body.phone).trim(),
        car: String(body.car).trim(),
        plate: String(body.plate || "").trim(),
        complaint: String(body.complaint).trim(),
        work: String(body.work || "").trim(),
        date: String(body.date),
        mechanic: String(body.mechanic || "").trim(),
        price: Math.max(0, Number(body.price) || 0),
        status: allowedStatuses.includes(body.status) ? body.status : "Новая"
      };
      records.unshift(order);
      saveOrders(records);
      return jsonResponse({ order }, 201);
    }

    const statusMatch = url.pathname.match(/\/api\/orders\/([^/]+)$/);
    if (statusMatch && method === "PATCH") {
      let body;
      try { body = JSON.parse(init.body || "{}"); }
      catch { return jsonResponse({ error: "Некорректный JSON." }, 400); }
      if (!allowedStatuses.includes(body.status)) return jsonResponse({ error: "Неизвестный статус заказа." }, 400);
      const id = decodeURIComponent(statusMatch[1]);
      const records = await readOrders();
      const order = records.find(row => row.id === id);
      if (!order) return jsonResponse({ error: "Заказ не найден." }, 404);
      order.status = body.status;
      saveOrders(records);
      return jsonResponse({ order });
    }

    return jsonResponse({ error: "Маршрут API не найден." }, 404);
  };

  window.garageResetDemo = () => {
    localStorage.removeItem(storageKey);
    location.reload();
  };

  document.getElementById("reset-demo")?.addEventListener("click", window.garageResetDemo);
})();
