const services = [
  { name: "Диагностика ходовой части", group: "Диагностика", price: "от 1 500 ₽", time: "от 1 ч" },
  { name: "Компьютерная диагностика", group: "Диагностика", price: "от 2 000 ₽", time: "от 45 мин" },
  { name: "Техническое обслуживание", group: "ТО", price: "от 5 000 ₽", time: "от 2 ч" },
  { name: "Замена тормозных колодок", group: "Ремонт", price: "от 3 000 ₽", time: "от 1,5 ч" },
  { name: "Балансировка колес", group: "Шиномонтаж", price: "от 2 500 ₽", time: "от 1 ч" },
  { name: "Проверка аккумулятора и генератора", group: "Электрика", price: "от 1 200 ₽", time: "от 1 ч" }
];

const statusClass = {
  "Новая": "status-new",
  "Диагностика": "status-diagnosis",
  "В работе": "status-progress",
  "Ожидание запчастей": "status-wait",
  "Готово": "status-ready",
  "Выдано": "status-issued"
};
const statusOptions = Object.keys(statusClass);
const viewTitles = { dashboard: "Обзор", orders: "Заказ-наряды", customers: "Клиенты", vehicles: "Автомобили", services: "Работы и услуги" };
const content = document.getElementById("page-content");
let orders = [];
let activeView = "dashboard";
let searchTerm = "";
let statusFilter = "Все статусы";

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) }
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || `Ошибка сервера (${response.status})`);
  return payload;
}

async function loadOrders() {
  const payload = await api("/api/orders");
  orders = payload.orders;
}

function money(value) {
  return new Intl.NumberFormat("ru-RU").format(Number(value) || 0) + " ₽";
}

function dateLabel(date) {
  if (!date) return "—";
  return new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "short" }).format(new Date(date + "T12:00:00"));
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[char]));
}

function statusBadge(status) {
  return `<span class="status ${statusClass[status] || "status-new"}">${escapeHtml(status)}</span>`;
}

function ordersTable(items, editable = false) {
  if (!items.length) return `<div class="no-results">Заказы не найдены. Измените условия поиска или создайте новую запись.</div>`;
  const rows = items.map(order => `<tr>
    <td class="order-id">${escapeHtml(order.id)}</td>
    <td><div class="client-name">${escapeHtml(order.customer)}</div><div class="muted-line">${escapeHtml(order.phone || "Телефон не указан")}</div></td>
    <td class="vehicle-cell">${escapeHtml(order.car)}<div class="muted-line">${escapeHtml(order.plate || "Номер не указан")}</div></td>
    <td>${dateLabel(order.date)}</td>
    <td>${editable
      ? `<label class="table-status"><select aria-label="Статус ${escapeHtml(order.id)}" data-status-id="${escapeHtml(order.id)}">${statusOptions.map(status => `<option ${order.status === status ? "selected" : ""}>${status}</option>`).join("")}</select></label>`
      : statusBadge(order.status)}</td>
    <td class="price-cell">${money(order.price)}</td>
  </tr>`).join("");
  return `<div class="table-wrap"><table><thead><tr><th>НОМЕР</th><th>КЛИЕНТ</th><th>АВТОМОБИЛЬ</th><th>ДАТА</th><th>СТАТУС</th><th>СТОИМОСТЬ</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function filteredOrders() {
  return orders.filter(order => {
    const text = [order.id, order.customer, order.phone, order.car, order.plate, order.complaint, order.work, order.mechanic].join(" ").toLowerCase();
    return text.includes(searchTerm.toLowerCase()) && (statusFilter === "Все статусы" || order.status === statusFilter);
  });
}

function setHeader() {
  document.getElementById("crumb-title").textContent = viewTitles[activeView];
  document.getElementById("nav-count").textContent = orders.filter(order => order.status !== "Выдано").length;
}

function render() {
  setHeader();
  document.querySelectorAll(".nav-item").forEach(button => button.classList.toggle("active", button.dataset.view === activeView));
  if (activeView === "dashboard") renderDashboard();
  if (activeView === "orders") renderOrders();
  if (activeView === "customers") renderCustomers();
  if (activeView === "vehicles") renderVehicles();
  if (activeView === "services") renderServices();
  bindStatusSelects();
}

function renderDashboard() {
  const active = orders.filter(order => order.status !== "Выдано").length;
  const ready = orders.filter(order => order.status === "Готово").length;
  const revenue = orders.filter(order => order.status === "Выдано").reduce((sum, order) => sum + Number(order.price || 0), 0);
  const clients = new Set(orders.map(order => order.customer)).size;
  const recent = [...orders].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  const today = new Intl.DateTimeFormat("ru-RU", { weekday: "long", day: "numeric", month: "long" }).format(new Date()).toUpperCase();
  content.innerHTML = `<div class="page-heading"><div><div class="eyebrow">${today}</div><h1>Рабочий день в автосервисе</h1><p>Краткая сводка по заказам и текущей загрузке мастерской.</p></div><button class="button button-primary" id="export-data">⇩ Экспорт данных</button></div>
    <div class="kpi-grid">
      <div class="kpi"><div class="kpi-top">Активные заказы <span class="kpi-icon">▤</span></div><div class="kpi-number">${active}</div><div class="kpi-sub">в работе и ожидают выполнения</div></div>
      <div class="kpi"><div class="kpi-top">Готовы к выдаче <span class="kpi-icon">✓</span></div><div class="kpi-number">${ready}</div><div class="kpi-sub">нужен звонок клиенту</div></div>
      <div class="kpi"><div class="kpi-top">Клиенты в базе <span class="kpi-icon">♙</span></div><div class="kpi-number">${clients}</div><div class="kpi-sub">по учебным демонстрационным записям</div></div>
      <div class="kpi"><div class="kpi-top">Выручка по выданным заказам <span class="kpi-icon">₽</span></div><div class="kpi-number" style="font-size:23px">${money(revenue)}</div><div class="kpi-sub">сумма из демонстрационных данных</div></div>
    </div>
    <section class="content-card"><div class="card-header"><div><div class="card-title">Последние заказ-наряды</div><div class="card-caption">Данные примера для демонстрации интерфейса</div></div><a class="text-link" data-goto="orders">Все заказы →</a></div>${ordersTable(recent)}</section>
    <div class="lower-grid">
      <section class="content-card"><div class="card-header"><div><div class="card-title">Последние события</div><div class="card-caption">История по текущему учебному набору</div></div></div><div class="activity-list">${recent.slice(0, 3).map((order, index) => `<div class="activity-item"><span class="activity-dot"></span><div class="activity-text"><strong>${escapeHtml(order.id)}</strong> · ${index === 0 ? "запись обновлена" : index === 1 ? "создан заказ-наряд" : "назначен ответственный мастер"}<br><span class="muted-line">${escapeHtml(order.customer)} · ${escapeHtml(order.car)}</span></div><span class="activity-time">${dateLabel(order.date)}</span></div>`).join("")}</div></section>
      <section class="content-card"><div class="card-header"><div><div class="card-title">Распределение заказов</div><div class="card-caption">По текущему статусу</div></div></div><div class="quick-stats">${statusOptions.map(status => `<div class="quick-row"><span>${statusBadge(status)}</span><strong>${orders.filter(order => order.status === status).length}</strong></div>`).join("")}</div></section>
    </div>`;
  document.getElementById("export-data").addEventListener("click", exportData);
  content.querySelector('[data-goto="orders"]').addEventListener("click", () => navigate("orders"));
}

function renderOrders() {
  content.innerHTML = `<div class="page-heading"><div><div class="eyebrow">УЧЕТ РАБОТ</div><h1>Заказ-наряды</h1><p>Поиск по клиенту, автомобилю, номеру и содержанию заявки.</p></div>
    <div class="toolbar"><label class="search-box"><span>⌕</span><input id="order-search" value="${escapeHtml(searchTerm)}" placeholder="Поиск заказа..."></label><select class="filter-select" id="status-filter"><option>Все статусы</option>${statusOptions.map(status => `<option ${statusFilter === status ? "selected" : ""}>${status}</option>`).join("")}</select><button class="button button-primary" id="orders-create">＋ Новый заказ</button></div>
    </div><section class="content-card"><div class="card-header"><div><div class="card-title">Все заказ-наряды</div><div class="card-caption">Записей: ${filteredOrders().length} из ${orders.length}</div></div><span class="text-link" id="download-orders">Экспорт JSON ↓</span></div><div id="orders-table">${ordersTable(filteredOrders(), true)}</div><div class="table-footer">Данные примера хранятся только в локальном браузере.</div></section>`;
  document.getElementById("order-search").addEventListener("input", event => { searchTerm = event.target.value; refreshTable(); });
  document.getElementById("status-filter").addEventListener("change", event => { statusFilter = event.target.value; refreshTable(); });
  document.getElementById("orders-create").addEventListener("click", openModal);
  document.getElementById("download-orders").addEventListener("click", exportData);
}

function refreshTable() {
  const box = document.getElementById("orders-table");
  if (!box) return;
  box.innerHTML = ordersTable(filteredOrders(), true);
  const caption = document.querySelector(".card-caption");
  if (caption) caption.textContent = `Записей: ${filteredOrders().length} из ${orders.length}`;
  bindStatusSelects();
}

function bindStatusSelects() {
  document.querySelectorAll("[data-status-id]").forEach(select => select.addEventListener("change", async event => {
    try {
      await api(`/api/orders/${encodeURIComponent(event.target.dataset.statusId)}`, {
        method: "PATCH",
        body: JSON.stringify({ status: event.target.value })
      });
      await loadOrders();
      render();
    } catch (error) {
      window.alert(error.message);
      await loadOrders();
      render();
    }
  }));
}

function renderCustomers() {
  const map = new Map();
  orders.forEach(order => {
    if (!map.has(order.customer)) map.set(order.customer, { phone: order.phone, count: 0, cars: [] });
    const customer = map.get(order.customer);
    customer.count++;
    if (!customer.cars.includes(order.car)) customer.cars.push(order.car);
  });
  const rows = [...map.entries()];
  content.innerHTML = `<div class="page-heading"><div><div class="eyebrow">КАРТОТЕКА</div><h1>Клиенты</h1><p>Список клиентов формируется по заказ-нарядам.</p></div><div class="toolbar"><label class="search-box"><span>⌕</span><input id="directory-search" placeholder="Поиск клиента..."></label></div></div><div class="directory-grid" id="directory-grid">${rows.map(([name, customer]) => `<article class="directory-card" data-search="${escapeHtml((name + customer.phone + customer.cars.join(" ")).toLowerCase())}"><strong>${escapeHtml(name)}</strong><p>${escapeHtml(customer.phone || "Телефон не указан")}<br>${customer.cars.map(escapeHtml).join(" · ")}</p><div class="meta">Заказов: ${customer.count}</div></article>`).join("")}</div>`;
  bindDirectorySearch();
}

function renderVehicles() {
  const map = new Map();
  orders.forEach(order => {
    if (!map.has(order.car)) map.set(order.car, { plate: order.plate, owners: new Set(), count: 0 });
    const vehicle = map.get(order.car);
    vehicle.owners.add(order.customer);
    vehicle.count++;
  });
  content.innerHTML = `<div class="page-heading"><div><div class="eyebrow">КАРТОТЕКА</div><h1>Автомобили</h1><p>Автомобили и история обращений из демонстрационных заказов.</p></div><div class="toolbar"><label class="search-box"><span>⌕</span><input id="directory-search" placeholder="Марка, модель или номер..."></label></div></div><div class="directory-grid" id="directory-grid">${[...map.entries()].map(([car, vehicle]) => `<article class="directory-card" data-search="${escapeHtml((car + vehicle.plate).toLowerCase())}"><strong>${escapeHtml(car)}</strong><p>Госномер: ${escapeHtml(vehicle.plate || "не указан")}<br>Владелец: ${escapeHtml([...vehicle.owners].join(", "))}</p><div class="meta">Обращений: ${vehicle.count}</div></article>`).join("")}</div>`;
  bindDirectorySearch();
}

function bindDirectorySearch() {
  document.getElementById("directory-search")?.addEventListener("input", event => {
    const value = event.target.value.toLowerCase();
    document.querySelectorAll(".directory-card").forEach(card => { card.hidden = !card.dataset.search.includes(value); });
  });
}

function renderServices() {
  content.innerHTML = `<div class="page-heading"><div><div class="eyebrow">СПРАВОЧНИК</div><h1>Работы и услуги</h1><p>Пример каталога для предварительной оценки и планирования работ.</p></div></div><div class="directory-grid">${services.map(service => `<article class="directory-card"><strong>${escapeHtml(service.name)}</strong><p>Раздел: ${escapeHtml(service.group)}<br>Нормативное время: ${escapeHtml(service.time)}</p><div class="meta">${escapeHtml(service.price)}</div></article>`).join("")}</div><p class="muted-line" style="margin-top:18px">Цены в каталоге ориентировочные и не являются прайс-листом предприятия.</p>`;
}

function navigate(view) {
  activeView = view;
  searchTerm = "";
  statusFilter = "Все статусы";
  render();
  window.scrollTo(0, 0);
}

document.querySelectorAll(".nav-item").forEach(button => button.addEventListener("click", () => navigate(button.dataset.view)));
document.getElementById("create-order").addEventListener("click", openModal);
content.addEventListener("click", event => {
  const link = event.target.closest("[data-goto]");
  if (link) navigate(link.dataset.goto);
});

function openModal() {
  const modal = document.getElementById("modal-backdrop");
  modal.hidden = false;
  const form = document.getElementById("order-form");
  form.reset();
  form.elements.date.value = new Date().toISOString().slice(0, 10);
  form.elements.price.value = 0;
  form.elements.customer.focus();
}

function closeModal() { document.getElementById("modal-backdrop").hidden = true; }
async function exportData() {
  try {
    const payload = await api("/api/orders");
    const json = JSON.stringify({ exportedAt: new Date().toISOString(), orders: payload.orders }, null, 2);
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "garage-demo-orders.json";
    link.click();
    URL.revokeObjectURL(url);
  } catch (error) {
    window.alert(error.message);
  }
}

document.getElementById("close-modal").addEventListener("click", closeModal);
document.getElementById("modal-backdrop").addEventListener("click", event => { if (event.target.id === "modal-backdrop") closeModal(); });
document.addEventListener("keydown", event => { if (event.key === "Escape") closeModal(); });

document.getElementById("order-form").addEventListener("submit", async event => {
  event.preventDefault();
  const formData = new FormData(event.target);
  const order = Object.fromEntries(formData.entries());
  order.price = Number(order.price) || 0;
  try {
    await api("/api/orders", { method: "POST", body: JSON.stringify(order) });
    await loadOrders();
    closeModal();
    navigate("orders");
  } catch (error) {
    window.alert(error.message);
  }
});

document.getElementById("today-label").textContent = new Intl.DateTimeFormat("ru-RU", { weekday: "short", day: "numeric", month: "long", year: "numeric" }).format(new Date());
loadOrders().then(render).catch(error => {
  content.innerHTML = `<div class="content-card empty-state">Не удалось загрузить заказы. Запустите сервер: node server.js<br><small>${escapeHtml(error.message)}</small></div>`;
});
