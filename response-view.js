"use strict";

(() => {
  const source = document.getElementById("response");
  const view = document.getElementById("response-view");
  const copy = document.getElementById("copy-response");
  const feedback = document.getElementById("copy-status");
  const method = document.getElementById("response-method");
  const http = document.getElementById("response-http");
  let revision = 0;

  function render(status, state) {
    revision++;
    feedback.textContent = "";
    copy.disabled = !source.value;
    http.textContent = status.match(/HTTP \d{3}/)?.[0] ||
      (status.includes("Деморежим") ? "Демо, без HTTP-запроса" : state === "loading" ? "Ожидание" : state === "error" ? "Нет HTTP-ответа" : "Без запроса");
    if (state === "idle") method.textContent = "Метод не выбран";
    view.setAttribute("aria-busy", String(state === "loading"));
    view.dataset.empty = String(!source.value);
    view.replaceChildren();
    if (!source.value) {
      const title = document.createElement("span");
      title.className = "empty-title";
      title.textContent = state === "loading" ? "Ожидаем ответ…" : state === "error" ? "Ответ не получен" : "Ответ появится здесь";
      view.append(title);
      return;
    }
    try { JSON.parse(source.value); } catch { view.textContent = source.value; return; }
    // Token contents are always text nodes, including any HTML returned by the server.
    const pattern = /"(?:\\.|[^"\\])*"\s*:|"(?:\\.|[^"\\])*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|\b(?:true|false|null)\b/g;
    let offset = 0;
    for (const match of source.value.matchAll(pattern)) {
      view.append(document.createTextNode(source.value.slice(offset, match.index)));
      const span = document.createElement("span");
      const token = match[0];
      span.className = token.endsWith(":") ? "json-key" : token.startsWith('"') ? "json-string" : "json-value";
      span.textContent = token;
      view.append(span);
      offset = match.index + token.length;
    }
    view.append(document.createTextNode(source.value.slice(offset)));
  }
  copy.addEventListener("click", async () => {
    const current = revision;
    const text = source.value;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      if (revision === current) feedback.textContent = "Ответ скопирован.";
    } catch {
      if (revision === current) feedback.textContent = "Не удалось скопировать. Выделите ответ и скопируйте вручную.";
    }
  });
  window.responseView = { render, start(name) { method.textContent = name; } };
})();
