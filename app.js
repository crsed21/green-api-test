"use strict";

// 1. Находим поля и кнопки, созданные в index.html.
const field = (id) => document.getElementById(id);
const buttons = document.querySelectorAll("[data-method]");
let busy = false;

function required(id, title) {
  const value = field(id).value.trim();
  if (!value) throw new Error(`Заполните поле «${title}».`);
  return value;
}

// API ожидает идентификатор личного чата вида 77001234567@c.us.
function chatId(id) {
  const phone = required(id, "Номер получателя").replace(/[\s()+-]/g, "");
  if (!/^[1-9]\d{6,14}$/.test(phone)) {
    throw new Error("Введите номер с кодом страны: от 7 до 15 цифр.");
  }
  return `${phone}@c.us`;
}

function parseUrl(value, title) {
  try {
    const url = new URL(value);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) throw new Error();
    return url;
  } catch {
    throw new Error(`Проверьте поле «${title}»: требуется ссылка http:// или https://.`);
  }
}

// 2. Проверяем ввод и собираем адрес и тело запроса.
function buildRequest(method) {
  const instance = required("instance", "idInstance");
  const token = required("token", "ApiTokenInstance");
  if (!/^\d+$/.test(instance)) throw new Error("idInstance должен содержать только цифры.");
  const api = parseUrl(required("api-url", "apiUrl"), "apiUrl");
  if (api.protocol !== "https:" || !/(^|\.)green-api\.com$/.test(api.hostname) ||
      api.port || api.pathname !== "/" || api.search || api.hash) {
    throw new Error("Укажите HTTPS-адрес сервера green-api.com из личного кабинета, без пути и параметров.");
  }

  let body;
  if (method === "sendMessage") {
    const message = required("message", "Сообщение");
    if (message.length > 20000) throw new Error("Сообщение не должно превышать 20000 символов.");
    body = { chatId: chatId("message-phone"), message };
  } else if (method === "sendFileByUrl") {
    const urlFile = required("file-url", "Прямая ссылка на файл");
    const url = parseUrl(urlFile, "Прямая ссылка на файл");
    let inferredName = url.pathname.split("/").pop();
    try { inferredName = decodeURIComponent(inferredName); } catch { inferredName = ""; }
    const fileName = field("file-name").value.trim() || inferredName;
    if (!fileName || !/\.[a-z\d]{1,10}$/i.test(fileName) || /[\\/\x00-\x1f]/.test(fileName)) {
      throw new Error("Укажите имя файла с расширением в разделе «Указать имя файла вручную».");
    }
    body = { chatId: chatId("file-phone"), urlFile, fileName };
  } else if (!["getSettings", "getStateInstance"].includes(method)) {
    throw new Error("Неизвестный метод.");
  }

  return {
    url: `${api.origin}/waInstance${instance}/${method}/${encodeURIComponent(token)}`,
    options: body
      ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
      : { method: "GET" },
  };
}

function setStatus(text, state) {
  field("status").textContent = text;
  field("status").dataset.state = state;
}

// 3. Выполняем запрос. На время ожидания блокируем повторные нажатия.
async function runMethod(method) {
  if (busy) return;
  // Демонстрация не вызывает fetch и не использует реквизиты пользователя.
  if (field("demo-mode").checked) {
    const examples = {
      getSettings: { wid: "77000000000@c.us", countryInstance: "kz", typeInstance: "whatsapp" },
      getStateInstance: { stateInstance: "authorized" },
      sendMessage: { idMessage: "DEMO-TEXT-MESSAGE" },
      sendFileByUrl: { idMessage: "DEMO-FILE-MESSAGE" },
    };
    field("response").value = JSON.stringify(examples[method], null, 2);
    setStatus(`${method} · ДЕМО: пример ответа. Запрос не отправлялся.`, "success");
    return;
  }
  let request;
  try {
    request = buildRequest(method);
  } catch (error) {
    setStatus(error.message, "error");
    field("response").value = "";
    return;
  }

  busy = true;
  field("demo-mode").disabled = true;
  buttons.forEach((button) => { button.disabled = true; });
  field("response").value = "";
  setStatus(`${method} · Ожидаем ответ…`, "loading");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(request.url, {
      ...request.options, signal: controller.signal, credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer",
    });
    // 4. Показываем и JSON, и текстовые ответы об ошибках без вставки HTML.
    const text = await response.text();
    try {
      field("response").value = JSON.stringify(JSON.parse(text), null, 2);
    } catch {
      field("response").value = text || "Пустой ответ сервера";
    }
    setStatus(`${method} · HTTP ${response.status} · ${response.ok ? "Ответ получен" : "Ошибка API"}`, response.ok ? "success" : "error");
  } catch (error) {
    const reason = error.name === "AbortError"
      ? "Время ожидания истекло (30 секунд)."
      : "Ответ недоступен. Проверьте интернет, apiUrl и доступ браузера к API (CORS).";
    const hint = method.startsWith("send") ? " Перед повтором проверьте чат: запрос мог быть принят сервером." : "";
    setStatus(`${reason}${hint}`, "error");
  } finally {
    clearTimeout(timeout);
    busy = false;
    field("demo-mode").disabled = false;
    buttons.forEach((button) => { button.disabled = false; });
  }
}

buttons.forEach((button) => {
  button.addEventListener("click", () => runMethod(button.dataset.method));
});

field("demo-mode").addEventListener("change", () => {
  const demo = field("demo-mode").checked;
  for (const id of ["instance", "token", "api-url", "message-phone", "message", "file-phone", "file-url", "file-name"]) {
    field(id).disabled = demo;
  }
  field("response").value = "";
  field("mode-description").textContent = demo
    ? "Примеры ответов: данные вымышлены, сообщения и файлы не отправляются. Нажмите любую кнопку метода."
    : "Реальные запросы к GREEN-API. Введите параметры вашего инстанса.";
  setStatus(demo ? "Деморежим включён" : "Режим GREEN-API. Запросы ещё не выполнялись", "idle");
});
