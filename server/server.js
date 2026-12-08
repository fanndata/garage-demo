const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = __dirname;
const DATA_FILE = path.join(ROOT, "data", "orders.json");
const PORT = Number(process.env.PORT) || 8765;
const HOST = process.env.HOST || (process.env.PORT ? "0.0.0.0" : "127.0.0.1");
const STATUSES = ["Новая", "Диагностика", "В работе", "Ожидание запчастей", "Готово", "Выдано"];
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

function readOrders() {
  try {
    const records = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    return Array.isArray(records) ? records : [];
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

function writeOrders(records) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  const tempFile = DATA_FILE + ".tmp";
  fs.writeFileSync(tempFile, JSON.stringify(records, null, 2) + "\n", "utf8");
  fs.renameSync(tempFile, DATA_FILE);
}

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", chunk => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(Object.assign(new Error("Тело запроса слишком большое."), { status: 413 }));
        req.destroy();
      }
    });
    req.on("end", () => {
      try { resolve(JSON.parse(raw || "{}")); }
      catch { reject(Object.assign(new Error("Некорректный JSON."), { status: 400 })); }
    });
    req.on("error", reject);
  });
}

function serveStatic(req, res, pathname) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); }
  catch { res.writeHead(400); res.end("Некорректный путь"); return; }
  const relative = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
  const file = path.resolve(ROOT, relative);
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); res.end("Запрещено"); return; }
  fs.readFile(file, (error, content) => {
    if (error) { res.writeHead(error.code === "ENOENT" ? 404 : 500); res.end("Файл не найден"); return; }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  const requestUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const pathname = requestUrl.pathname;
  try {
    if (pathname === "/api/health" && req.method === "GET") {
      return sendJson(res, 200, { status: "ok" });
    }
    if (pathname === "/api/orders" && req.method === "GET") {
      return sendJson(res, 200, { orders: readOrders() });
    }
    if (pathname === "/api/orders" && req.method === "POST") {
      const body = await readBody(req);
      const required = ["customer", "phone", "car", "complaint", "date"];
      const missing = required.filter(key => !String(body[key] || "").trim());
      if (missing.length) return sendJson(res, 400, { error: "Заполните обязательные поля.", fields: missing });
      const records = readOrders();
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
        status: STATUSES.includes(body.status) ? body.status : "Новая"
      };
      records.unshift(order);
      writeOrders(records);
      return sendJson(res, 201, { order });
    }
    const statusMatch = pathname.match(/^\/api\/orders\/([^/]+)$/);
    if (statusMatch && req.method === "PATCH") {
      const id = decodeURIComponent(statusMatch[1]);
      const body = await readBody(req);
      if (!STATUSES.includes(body.status)) return sendJson(res, 400, { error: "Неизвестный статус заказа." });
      const records = readOrders();
      const order = records.find(row => row.id === id);
      if (!order) return sendJson(res, 404, { error: "Заказ не найден." });
      order.status = body.status;
      writeOrders(records);
      return sendJson(res, 200, { order });
    }
    if (pathname === "/api/export" && req.method === "GET") {
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": "attachment; filename=garage-orders.json",
        "Cache-Control": "no-store"
      });
      return res.end(JSON.stringify({ exportedAt: new Date().toISOString(), orders: readOrders() }, null, 2));
    }
    if (pathname.startsWith("/api/")) return sendJson(res, 404, { error: "Маршрут API не найден." });
    if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405); return res.end("Метод не поддерживается"); }
    return serveStatic(req, res, pathname);
  } catch (error) {
    return sendJson(res, error.status || 500, { error: error.message || "Внутренняя ошибка сервера." });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Гараж запущен на ${HOST}:${PORT}`);
  console.log("Хранилище заказов: data/orders.json");
});
