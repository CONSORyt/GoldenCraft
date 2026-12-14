/* GoldenCraft — shared site behaviour (no dependencies) */
(function () {
  "use strict";

  var doc = document;
  var root = doc.documentElement;

  /* ---------- Year ---------- */
  doc.querySelectorAll("[data-year]").forEach(function (node) {
    node.textContent = String(new Date().getFullYear());
  });

  /* ---------- Header state ---------- */
  var header = doc.querySelector("[data-header]");
  function onScroll() {
    if (!header) return;
    header.classList.toggle("is-scrolled", window.scrollY > 8);
  }
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  /* ---------- Mobile navigation ---------- */
  var navToggle = doc.querySelector("[data-nav-toggle]");
  var nav = doc.querySelector("[data-nav]");

  function closeNav(returnFocus) {
    if (!nav || !navToggle) return;
    nav.classList.remove("is-open");
    navToggle.setAttribute("aria-expanded", "false");
    doc.body.classList.remove("is-locked");
    if (returnFocus) navToggle.focus();
  }

  function openNav() {
    if (!nav || !navToggle) return;
    nav.classList.add("is-open");
    navToggle.setAttribute("aria-expanded", "true");
    doc.body.classList.add("is-locked");
    var first = nav.querySelector("a");
    if (first) first.focus({ preventScroll: true });
  }

  if (navToggle && nav) {
    navToggle.addEventListener("click", function () {
      var isOpen = navToggle.getAttribute("aria-expanded") === "true";
      if (isOpen) closeNav(false);
      else openNav();
    });

    nav.addEventListener("click", function (event) {
      if (event.target.closest("a")) closeNav(false);
    });

    doc.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && nav.classList.contains("is-open")) {
        closeNav(true);
      }
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth > 980 && nav.classList.contains("is-open")) {
        closeNav(false);
      }
    });
  }

  /* ---------- Toast ---------- */
  var toast = doc.querySelector("[data-toast]");
  var toastTimer = 0;

  function showToast(message) {
    if (!toast) return;
    var text = toast.querySelector("[data-toast-text]");
    if (text) text.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toast.classList.remove("is-visible");
    }, 2600);
  }

  /* ---------- Clipboard ---------- */
  function fallbackCopy(text) {
    var area = doc.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-9999px";
    doc.body.appendChild(area);
    area.select();
    var ok = false;
    try {
      ok = doc.execCommand("copy");
    } catch (error) {
      ok = false;
    }
    doc.body.removeChild(area);
    return ok;
  }

  function copyText(text, label) {
    var done = function () {
      showToast(label || "Скопировано: " + text);
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done).catch(function () {
        if (fallbackCopy(text)) done();
        else showToast("Не удалось скопировать. Выделите текст вручную.");
      });
    } else if (fallbackCopy(text)) {
      done();
    } else {
      showToast("Не удалось скопировать. Выделите текст вручную.");
    }
  }

  doc.addEventListener("click", function (event) {
    var trigger = event.target.closest("[data-copy]");
    if (!trigger) return;
    event.preventDefault();
    var value = trigger.getAttribute("data-copy");
    if (!value) return;
    copyText(value, trigger.getAttribute("data-copy-label") || "Скопировано: " + value);
  });

  /* ---------- Reveal on scroll ---------- */
  var revealItems = Array.prototype.slice.call(doc.querySelectorAll("[data-reveal]"));
  if (revealItems.length) {
    if (!("IntersectionObserver" in window)) {
      revealItems.forEach(function (item) { item.classList.add("is-visible"); });
    } else {
      var revealObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          revealObserver.unobserve(entry.target);
        });
      }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });

      revealItems.forEach(function (item) {
        var delay = item.getAttribute("data-reveal-delay");
        if (delay) item.style.setProperty("--reveal-delay", delay + "ms");
        revealObserver.observe(item);
      });

      // Safety net: never leave content invisible if the observer does not fire.
      window.setTimeout(function () {
        revealItems.forEach(function (item) {
          if (!item.classList.contains("is-visible")) item.classList.add("is-visible");
        });
      }, 2800);
    }
  }

  /* ---------- Server status ---------- */
  var statusNodes = Array.prototype.slice.call(doc.querySelectorAll("[data-server-status]"));
  var statusButtons = Array.prototype.slice.call(doc.querySelectorAll("[data-status-refresh]"));
  var STATUS_KEY = "gc.server.status.v1";
  var STATUS_TTL = 45 * 1000;
  var statusRequest = null;

  function setStatus(state, label, note) {
    statusNodes.forEach(function (node) {
      node.setAttribute("data-state", state);
      var labelNode = node.querySelector("[data-status-label]");
      var noteNode = node.querySelector("[data-status-note]");
      if (labelNode) labelNode.textContent = label;
      if (noteNode) noteNode.textContent = note || "";
    });
  }

  function setPlayers(text) {
    doc.querySelectorAll("[data-status-players]").forEach(function (node) {
      node.textContent = text;
    });
  }

  function isOfflinePayload(data) {
    if (!data || data.online !== true) return true;
    var motd = "";
    if (data.motd && Array.isArray(data.motd.clean)) motd = data.motd.clean.join(" ");
    else if (data.motd && typeof data.motd.clean === "string") motd = data.motd.clean;
    var version = "";
    if (data.version && typeof data.version.name_clean === "string") version = data.version.name_clean;
    else if (typeof data.version === "string") version = data.version;
    return /offline|не\s*в\s*сети|server\s+is\s+offline/i.test(motd + " " + version);
  }

  function applyStatus(data) {
    if (isOfflinePayload(data)) {
      setStatus("offline", "Сервер офлайн", "Проверено " + new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }));
      setPlayers("офлайн");
      return;
    }
    var online = data.players && Number.isFinite(data.players.online) ? data.players.online : null;
    var max = data.players && Number.isFinite(data.players.max) ? data.players.max : null;
    var label = online !== null ? "Онлайн · " + online : "Онлайн";
    var note = max ? "из " + max : "по данным mcsrvstat.us";
    setStatus("online", label, note);
    setPlayers(online !== null ? (max ? online + " / " + max : String(online)) : "онлайн");
  }

  function readCache() {
    try {
      var raw = sessionStorage.getItem(STATUS_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.at !== "number") return null;
      if (Date.now() - parsed.at > STATUS_TTL) return null;
      return parsed;
    } catch (error) {
      return null;
    }
  }

  function writeCache(data) {
    try {
      sessionStorage.setItem(STATUS_KEY, JSON.stringify({ at: Date.now(), data: data }));
    } catch (error) {
      /* storage can be unavailable — ignore */
    }
  }

  function requestJson(url, signal) {
    return fetch(url, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: signal
    }).then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    });
  }

  function fetchStatus(force) {
    if (!statusNodes.length) return Promise.resolve();
    if (statusRequest) return statusRequest;

    if (!force) {
      var cached = readCache();
      if (cached) {
        applyStatus(cached.data);
        return Promise.resolve();
      }
    }

    setStatus("loading", "Проверяем статус…", "mcsrvstat.us");
    setPlayers("проверка");
    statusButtons.forEach(function (button) {
      button.disabled = true;
      button.setAttribute("aria-busy", "true");
    });

    var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = controller ? window.setTimeout(function () { controller.abort(); }, 9000) : 0;

    var signal = controller ? controller.signal : undefined;

    statusRequest = requestJson("https://api.mcsrvstat.us/3/mc.goldencraft.fun", signal)
      .catch(function () {
        return requestJson("https://api.mcstatus.io/v2/status/java/mc.goldencraft.fun", signal);
      })
      .then(function (data) {
        writeCache(data);
        applyStatus(data);
      })
      .catch(function () {
        setStatus("unknown", "Статус недоступен", "Проверьте позже");
        setPlayers("нет данных");
      })
      .then(function () {
        if (timer) window.clearTimeout(timer);
        statusRequest = null;
        statusButtons.forEach(function (button) {
          button.disabled = false;
          button.removeAttribute("aria-busy");
        });
      });

    return statusRequest;
  }

  statusButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      fetchStatus(true);
    });
  });

  if (statusNodes.length) {
    fetchStatus(false);
    window.setInterval(function () {
      if (!doc.hidden) fetchStatus(true);
    }, 60 * 1000);
  }

  /* ---------- Lightweight scroll spy for rules ---------- */
  var ruleLinks = Array.prototype.slice.call(doc.querySelectorAll("[data-rules-nav] a"));
  if (ruleLinks.length && "IntersectionObserver" in window) {
    var sections = ruleLinks
      .map(function (link) { return doc.querySelector(link.getAttribute("href")); })
      .filter(Boolean);

    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        ruleLinks.forEach(function (link) {
          link.classList.toggle("is-active", link.getAttribute("href") === "#" + entry.target.id);
        });
      });
    }, { rootMargin: "-20% 0px -70% 0px", threshold: 0 });

    sections.forEach(function (section) { spy.observe(section); });
  }
})();
