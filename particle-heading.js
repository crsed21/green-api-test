"use strict";

(() => {
  const header = document.querySelector(".topbar");
  const heading = header?.querySelector(".brand");
  if (!heading) return;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const canvas = document.createElement("canvas");
  canvas.className = "heading-particles";
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  let particles = [], dust = [], bounds, frame = 0, started = 0;
  let intro = true, visible = true, initialized = false, lastMove = -Infinity;
  const pointer = { x: -1000, y: -1000 };
  const clamp = value => Math.max(0, Math.min(1, value));

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    heading.classList.remove("is-forming");
  }

  function setup() {
    stop();
    if (reduced.matches) { canvas.remove(); return; }
    bounds = header.getBoundingClientRect();
    const rect = heading.getBoundingClientRect();
    const style = getComputedStyle(heading);
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(bounds.width * ratio);
    canvas.height = Math.round(bounds.height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const mask = document.createElement("canvas");
    mask.width = Math.ceil(rect.width + 12);
    mask.height = Math.ceil(rect.height + 12);
    const ink = mask.getContext("2d", { willReadFrequently: true });
    if (!ink) return;
    ink.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    ink.textBaseline = "middle";
    if ("letterSpacing" in ink) ink.letterSpacing = style.letterSpacing;
    ink.fillText("GREEN-API", 6, mask.height / 2);
    const pixels = ink.getImageData(0, 0, mask.width, mask.height).data;
    const split = heading.querySelector("span").getBoundingClientRect().left - bounds.left;
    const step = bounds.width < 500 ? 3 : 4;
    particles = [];
    for (let y = 0; y < mask.height; y += step) {
      for (let x = 0; x < mask.width; x += step) {
        if (pixels[(y * mask.width + x) * 4 + 3] < 120) continue;
        const tx = rect.left - bounds.left + x - 6;
        particles.push({ tx, ty: rect.top - bounds.top + y - 6,
          sx: Math.random() * bounds.width, sy: 24 + Math.random() * bounds.height * .55,
          delay: Math.random() * 350, phase: Math.random() * 6.28,
          color: tx < split ? "#202a32" : "#126a47" });
      }
    }
    dust = Array.from({ length: bounds.width < 500 ? 24 : 65 }, () => ({
      x: Math.random() * bounds.width, y: 40 + Math.random() * (bounds.height - 70),
      radius: .6 + Math.random() * 2.6, depth: .3 + Math.random() * .7,
    }));
    header.append(canvas);
    started = performance.now();
    if (intro) heading.classList.add("is-forming");
    wake();
  }

  function wake() {
    if (bounds && !frame && !reduced.matches && !document.hidden && visible) frame = requestAnimationFrame(draw);
  }

  function draw(now) {
    frame = 0;
    const elapsed = now - started;
    const reaction = 1 - clamp((now - lastMove - 150) / 900);
    ctx.clearRect(0, 0, bounds.width, bounds.height);
    for (const p of dust) {
      const dx = p.x - pointer.x, dy = p.y - pointer.y;
      const distance = Math.hypot(dx, dy) || 1;
      const push = Math.max(0, 1 - distance / 170) * 35 * reaction;
      ctx.globalAlpha = .12 + p.depth * .16;
      ctx.fillStyle = p.depth > .7 ? "#126a47" : "#65736d";
      ctx.beginPath();
      ctx.arc(p.x + dx / distance * push, p.y + dy / distance * push, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    if (intro || reaction > 0) {
      for (const p of particles) {
        const progress = intro ? clamp((elapsed - 250 - p.delay) / 2100) : 1;
        const ease = 1 - (1 - progress) ** 3;
        const dx = p.tx - pointer.x, dy = p.ty - pointer.y;
        const distance = Math.hypot(dx, dy) || 1;
        const influence = Math.max(0, 1 - distance / 100) * reaction;
        const push = influence * 28;
        const alpha = intro ? (1 - clamp((elapsed - 2600) / 600)) : influence * .65;
        if (alpha <= 0) continue;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.sx + (p.tx - p.sx) * ease + Math.sin(elapsed / 400 + p.phase) * 9 * (1 - ease) + dx / distance * push,
          p.sy + (p.ty - p.sy) * ease + dy / distance * push, 1.15, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (elapsed >= 2600) heading.classList.remove("is-forming");
    if (elapsed >= 3200) intro = false;
    if (intro || reaction > 0) wake();
  }

  header.addEventListener("pointermove", event => {
    if (event.pointerType === "touch" || reduced.matches) return;
    const rect = header.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
    lastMove = performance.now();
    wake();
  });
  header.addEventListener("pointerleave", () => { lastMove = performance.now() - 150; wake(); });
  new ResizeObserver(() => {
    if (!initialized) return;
    const rect = header.getBoundingClientRect();
    if (bounds && rect.width === bounds.width && rect.height === bounds.height) return;
    intro = false;
    setup();
  }).observe(header);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) wake(); else { intro = false; stop(); }
  }).observe(header);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { intro = false; stop(); } else wake();
  });
  reduced.addEventListener("change", () => { intro = false; setup(); });
  document.fonts.ready.then(() => { initialized = true; setup(); });
})();
