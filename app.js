"use strict";

const field = (id) => document.getElementById(id);
const buttons = document.querySelectorAll("[data-method]");
let busy = false;
let invalidField = null;
const activeMotion = new Map();
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// Короткие переходы по мотивам transitions.dev; повторный запрос отменяет предыдущий эффект.
function animateFeedback(element, kind = "reveal") {
  activeMotion.get(element)?.cancel();
  activeMotion.delete(element);
  if (reducedMotion.matches || typeof element.animate !== "function") return;
  const tokens = getComputedStyle(document.documentElement);
  const duration = parseFloat(tokens.getPropertyValue(kind === "error" ? "--motion-error" : "--motion-reveal"));
  const frames = kind === "error"
    ? [{ transform: "translateX(0)" }, { transform: "translateX(-4px)" }, { transform: "translateX(4px)" }, { transform: "translateX(-2px)" }, { transform: "translateX(0)" }]
    : [{ opacity: .35, transform: "translateY(6px)", filter: "blur(2px)" }, { opacity: 1, transform: "translateY(0)", filter: "blur(0)" }];
  const animation = element.animate(frames, {
    duration: Number.isFinite(duration) ? duration : 250,
    easing: kind === "error" ? "ease-in-out" : "cubic-bezier(0.22, 1, 0.36, 1)",
  });
  activeMotion.set(element, animation);
  const cleanup = () => { if (activeMotion.get(element) === animation) activeMotion.delete(element); };
  animation.onfinish = cleanup;
  animation.oncancel = cleanup;
}

reducedMotion.addEventListener?.("change", () => {
  if (!reducedMotion.matches) return;
  activeMotion.forEach((animation) => animation.cancel());
  activeMotion.clear();
});

function invalid(id, message) {
  const error = new Error(message);
  error.fieldId = id;
  throw error;
}

function clearFieldError() {
  if (!invalidField) return;
  const input = field(invalidField);
  input.removeAttribute("aria-invalid");
  const descriptions = (input.getAttribute("aria-describedby") || "").split(" ").filter((id) => id && id !== "field-error");
  if (descriptions.length) input.setAttribute("aria-describedby", descriptions.join(" "));
  else input.removeAttribute("aria-describedby");
  field("field-error").remove();
  invalidField = null;
}

function showFieldError(error) {
  if (!error.fieldId) return;
  const input = field(error.fieldId);
  const details = input.closest("details");
  if (details) details.open = true;
  const note = document.createElement("p");
  note.id = "field-error";
  note.className = "field-error";
  note.textContent = error.message;
  input.after(note);
  input.setAttribute("aria-invalid", "true");
  input.setAttribute("aria-describedby", `${input.getAttribute("aria-describedby") || ""} field-error`.trim());
  invalidField = error.fieldId;
  input.focus();
  animateFeedback(input, "error");
}

function revealResponse() {
  if (window.matchMedia("(max-width: 800px)").matches) {
    field("response").closest("section").scrollIntoView({ block: "start" });
  }
}

function required(id, title) {
  const value = field(id).value.trim();
  if (!value) invalid(id, `Заполните поле «${title}».`);
  return value;
}

// API ожидает идентификатор личного чата вида 77001234567@c.us.
function chatId(id) {
  const raw = required(id, "Номер получателя");
  const country = field(id.replace("-phone", "-country")).value;
  const error = window.phoneFields.lengthError(raw, country);
  if (error || field(id).validationMessage) invalid(id, error || field(id).validationMessage);
  const phone = required(id, "Номер получателя").replace(/[\s()+-]/g, "");
  if (!/^[1-9]\d{6,14}$/.test(phone)) {
    invalid(id, "Введите номер с кодом страны: от 7 до 15 цифр.");
  }
  return `${phone}@c.us`;
}

function parseUrl(value, title, id) {
  try {
    const url = new URL(value);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) throw new Error();
    return url;
  } catch {
    invalid(id, `Проверьте поле «${title}»: требуется ссылка http:// или https://.`);
  }
}

function buildRequest(method) {
  const instance = required("instance", "idInstance");
  const token = required("token", "ApiTokenInstance");
  if (!/^\d+$/.test(instance)) invalid("instance", "idInstance должен содержать только цифры.");
  const api = parseUrl(required("api-url", "apiUrl"), "apiUrl", "api-url");
  if (api.protocol !== "https:" || !/(^|\.)green-api\.com$/.test(api.hostname) ||
      api.port || api.pathname !== "/" || api.search || api.hash) {
    invalid("api-url", "Укажите HTTPS-адрес сервера green-api.com из личного кабинета, без пути и параметров.");
  }

  let body;
  if (method === "sendMessage") {
    const message = required("message", "Сообщение");
    if (message.length > 20000) invalid("message", "Сообщение не должно превышать 20000 символов.");
    body = { chatId: chatId("message-phone"), message };
  } else if (method === "sendFileByUrl") {
    const urlFile = required("file-url", "Прямая ссылка на файл");
    const url = parseUrl(urlFile, "Прямая ссылка на файл", "file-url");
    let inferredName = url.pathname.split("/").pop();
    try { inferredName = decodeURIComponent(inferredName); } catch { inferredName = ""; }
    const fileName = field("file-name").value.trim() || inferredName;
    if (!fileName || !/\.[a-z\d]{1,10}$/i.test(fileName) || /[\\/\x00-\x1f]/.test(fileName)) {
      invalid("file-name", "Укажите имя файла с расширением, например photo.jpg.");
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
  field("response").setAttribute("aria-busy", String(state === "loading"));
  window.responseView?.render(text, state);
  animateFeedback(field("status"));
  if (state === "success" || (state === "error" && field("response").value)) {
    animateFeedback(field("response-view") || field("response"));
  }
}

async function runMethod(method) {
  if (busy) return;
  window.responseView?.start(method);
  clearFieldError();
  // Демонстрация не вызывает fetch и не использует реквизиты пользователя.
  if (field("demo-mode").checked) {
    const examples = {
      getSettings: { wid: "77000000000@c.us", countryInstance: "kz", typeInstance: "whatsapp" },
      getStateInstance: { stateInstance: "authorized" },
      sendMessage: { idMessage: "DEMO-TEXT-MESSAGE" },
      sendFileByUrl: { idMessage: "DEMO-FILE-MESSAGE" },
    };
    field("response").value = JSON.stringify(examples[method], null, 2);
    setStatus(`${method} · Деморежим: пример ответа. Запрос не отправлялся.`, "success");
    revealResponse();
    return;
  }
  let request;
  try {
    request = buildRequest(method);
  } catch (error) {
    field("response").value = "";
    setStatus(error.message, "error");
    showFieldError(error);
    return;
  }

  busy = true;
  field("demo-mode").disabled = true;
  buttons.forEach((button) => { button.disabled = true; });
  field("response").value = "";
  setStatus(`${method} · Ожидаем ответ…`, "loading");
  revealResponse();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(request.url, {
      ...request.options, signal: controller.signal, credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer",
    });
    // Выводим ответ как текст: HTML из ответа сервера не выполняется.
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
  clearFieldError();
  const demo = field("demo-mode").checked;
  for (const id of ["instance", "token", "api-url", "message-phone", "message", "file-phone", "file-url", "file-name"]) {
    field(id).disabled = demo;
  }
  field("response").value = "";
  field("mode-description").textContent = demo
    ? "Тестовые ответы, без отправки"
    : "Реальные запросы";
  setStatus("", "idle");
});

document.addEventListener("input", (event) => {
  if (event.target.id === invalidField) clearFieldError();
});
