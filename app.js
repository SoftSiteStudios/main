(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  $("#year").textContent = String(new Date().getFullYear());

  // Навигация: фикс для "Главная" + корректный aria-current
  const navLinks = $$("[data-nav]");
  const sections = ["home", "cases", "contacts"].map((id) => document.getElementById(id)).filter(Boolean);

  function setActiveNav(id) {
    navLinks.forEach((a) => {
      const is = a.getAttribute("data-nav") === id;
      if (is) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }

  function scrollToSection(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  navLinks.forEach((a) => {
    a.addEventListener("click", (e) => {
      const id = a.getAttribute("data-nav");
      if (!id) return;
      e.preventDefault();
      history.pushState(null, "", "#" + id);
      scrollToSection(id);
      setActiveNav(id);
    });
  });

  window.addEventListener(
    "popstate",
    () => {
      const id = (location.hash || "#home").slice(1);
      setActiveNav(id);
    },
    { passive: true }
  );

  // reveal on scroll
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) e.target.classList.add("is-in");
      }
    },
    { threshold: 0.15 }
  );
  $$(".reveal").forEach((el) => io.observe(el));

  // Подсветка активной секции (когда прокрутка вручную)
  const navObs = new IntersectionObserver(
    (entries) => {
      const top = entries
        .filter((e) => e.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (top?.target?.id) setActiveNav(top.target.id);
    },
    { threshold: [0.2, 0.35, 0.5, 0.65] }
  );
  sections.forEach((s) => navObs.observe(s));

  // “живой график” цен 2026: рынок 9–15k + сравнение с 5000
  const canvas = $("#spark");
  const ctx = canvas.getContext("2d");
  const DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));

  function resizeCanvas() {
    const cssW = canvas.clientWidth || 110;
    const cssH = canvas.clientHeight || 30;
    canvas.width = Math.round(cssW * DPR * 2);
    canvas.height = Math.round(cssH * DPR * 2);
  }

  const OUR_PRICE = 5000;
  const MARKET_MIN = 9000;
  const MARKET_MAX = 15000;

  function formatRub(n) {
    return Math.round(n).toLocaleString("ru-RU");
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function drawSpark(t) {
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // фон
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "rgba(124,92,255,0.14)");
    bg.addColorStop(0.55, "rgba(36,242,181,0.10)");
    bg.addColorStop(1, "rgba(255,79,216,0.08)");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const N = 46;
    const pad = 10 * DPR;
    const x0 = pad;
    const x1 = w - pad;
    const y0 = pad;
    const y1 = h - pad;

    const minYVal = OUR_PRICE; // чтобы линия 5000₽ всегда была видна ниже рынка
    const maxYVal = MARKET_MAX;

    function yFor(v) {
      const k = (v - minYVal) / Math.max(1, maxYVal - minYVal);
      return y1 - k * (y1 - y0);
    }

    // точки рынка в диапазоне 9k..15k
    const points = [];
    for (let i = 0; i < N; i++) {
      const p = i / (N - 1);
      const wiggle =
        Math.sin(p * 7.5 + t * 0.00125) * 0.6 +
        Math.sin(p * 15.5 + t * 0.00075) * 0.28 +
        Math.sin(t * 0.0019) * 0.18;
      const raw = 12000 + 3800 * wiggle + 520 * Math.sin(p * 3.3 + t * 0.00155);
      const v = clamp(raw, MARKET_MIN, MARKET_MAX);
      points.push({ p, v });
    }

    // линия рынка
    const grad = ctx.createLinearGradient(x0, 0, x1, 0);
    grad.addColorStop(0, "rgba(124,92,255,0.95)");
    grad.addColorStop(0.55, "rgba(36,242,181,0.9)");
    grad.addColorStop(1, "rgba(255,79,216,0.85)");
    ctx.strokeStyle = grad;
    ctx.lineWidth = 2.5 * DPR;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const x = x0 + points[i].p * (x1 - x0);
      const y = yFor(points[i].v);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // линия нашей цены
    const yOur = yFor(OUR_PRICE);
    ctx.setLineDash([6 * DPR, 6 * DPR]);
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = 1.6 * DPR;
    ctx.beginPath();
    ctx.moveTo(x0, yOur);
    ctx.lineTo(x1, yOur);
    ctx.stroke();
    ctx.setLineDash([]);

    // текущая цена рынка
    const current = points[points.length - 1].v;
    $("#marketPrice").textContent = formatRub(current);

    // точка на конце
    const xEnd = x1;
    const yEnd = yFor(current);
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.beginPath();
    ctx.arc(xEnd, yEnd, 3.4 * DPR, 0, Math.PI * 2);
    ctx.fill();
  }

  function loop(t) {
    drawSpark(t);
    requestAnimationFrame(loop);
  }

  const ro = new ResizeObserver(() => resizeCanvas());
  ro.observe(canvas);
  resizeCanvas();
  requestAnimationFrame(loop);

  // кнопки копирования + тост
  const toast = $("#toast");
  let toastTimer = 0;
  function showToast(text) {
    toast.textContent = text;
    toast.style.color = "rgba(36,242,181,0.9)";
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.textContent = "";
    }, 2200);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        return ok;
      } catch {
        return false;
      }
    }
  }

  $("#copyPrice").addEventListener("click", async () => {
    const ok = await copyText("5000₽");
    if (ok) showToast("Скопировано: 5000₽");
  });

  $("#copyBrief").addEventListener("click", async () => {
    const text =
      "Привет! Хочу сайт от SoftSite Studio.\n\n" +
      "Тип сайта: (портфолио / визитка / лендинг)\n" +
      "Цель: (что должен дать сайт)\n" +
      "Блоки: (оффер, преимущества, кейсы, контакты)\n" +
      "Тексты/фото: (есть / нет)\n" +
      "Срок: (когда нужно)\n";
    const ok = await copyText(text);
    if (ok) showToast("Бриф скопирован. Можно вставлять в Telegram.");
  });

  // init active
  setActiveNav((location.hash || "#home").slice(1));
})();
