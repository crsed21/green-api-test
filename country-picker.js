"use strict";

document.querySelectorAll("[data-country-for]").forEach((select) => {
  const wrapper = document.createElement("div");
  wrapper.className = "country-picker";
  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.id = `${select.id}-trigger`;
  trigger.className = "country-trigger";
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");
  const list = document.createElement("div");
  list.id = `${select.id}-list`;
  list.className = "country-list";
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", "Страна и телефонный код");
  list.tabIndex = -1;
  list.inert = true;
  trigger.setAttribute("aria-controls", list.id);
  let active = 0;
  let opened = false;
  let search = "";
  let searchedAt = 0;
  const items = Array.from(select.options, (option, index) => {
    const item = document.createElement("div");
    item.id = `${select.id}-option-${index}`;
    item.className = "country-option";
    item.setAttribute("role", "option");
    item.textContent = option.textContent;
    item.addEventListener("click", () => choose(index));
    list.append(item);
    return item;
  });

  function highlight(index, scroll = true) {
    active = index;
    items.forEach((item, i) => item.classList.toggle("is-active", i === active));
    list.setAttribute("aria-activedescendant", items[active].id);
    if (scroll) {
      const item = items[active];
      if (item.offsetTop < list.scrollTop) list.scrollTop = item.offsetTop;
      else if (item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight) {
        list.scrollTop = item.offsetTop + item.offsetHeight - list.clientHeight;
      }
    }
  }
  function sync() {
    trigger.textContent = select.selectedOptions[0].textContent;
    trigger.disabled = select.disabled;
    items.forEach((item, index) => item.setAttribute("aria-selected", String(index === select.selectedIndex)));
    if (opened) highlight(select.selectedIndex);
  }
  function close(restoreFocus = false) {
    opened = false;
    wrapper.classList.remove("is-open");
    trigger.setAttribute("aria-expanded", "false");
    list.inert = true;
    if (restoreFocus) trigger.focus();
  }
  function open() {
    if (trigger.disabled) return;
    opened = true;
    search = "";
    wrapper.classList.add("is-open");
    trigger.setAttribute("aria-expanded", "true");
    list.inert = false;
    // Flush the opening style before moving focus into a previously invisible list.
    void list.offsetHeight;
    highlight(select.selectedIndex);
    list.focus({ preventScroll: true });
  }
  function choose(index) {
    select.value = select.options[index].value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    sync();
    close(true);
  }
  trigger.addEventListener("click", () => opened ? close(true) : open());
  trigger.addEventListener("keydown", (event) => {
    if (["ArrowDown", "ArrowUp"].includes(event.key)) { event.preventDefault(); open(); }
  });
  list.addEventListener("keydown", (event) => {
    if (event.key === "Escape") { event.preventDefault(); close(true); return; }
    if (event.key === "Tab") { close(true); return; }
    if (["Enter", " "].includes(event.key)) { event.preventDefault(); choose(active); return; }
    const moves = { ArrowDown: Math.min(items.length - 1, active + 1), ArrowUp: Math.max(0, active - 1), Home: 0, End: items.length - 1 };
    if (event.key in moves) { event.preventDefault(); highlight(moves[event.key]); return; }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      search = Date.now() - searchedAt > 700 ? event.key : search + event.key;
      searchedAt = Date.now();
      const index = items.findIndex((item) => item.textContent.toLocaleLowerCase("ru").startsWith(search.toLocaleLowerCase("ru")));
      if (index !== -1) highlight(index);
    }
  });
  document.addEventListener("pointerdown", (event) => {
    if (opened && !wrapper.contains(event.target)) close();
  });
  wrapper.addEventListener("focusout", (event) => {
    if (opened && !wrapper.contains(event.relatedTarget)) close();
  });
  select.addEventListener("country-sync", sync);
  select.addEventListener("change", sync);
  document.getElementById("demo-mode").addEventListener("change", () => { close(); sync(); });
  select.before(wrapper);
  wrapper.append(trigger, list);
  const label = document.querySelector(`label[for="${select.id}"]`);
  if (label) label.htmlFor = trigger.id;
  select.hidden = true;
  sync();
});
