/* Zap Wrap Naples - progressive enhancement only.
   Content is fully visible without JS; this layer adds the hero timeline,
   the film switcher, scroll reveals and nav state. */
(function () {
  "use strict";

  /* ---- Where a quote request came from.
     A visitor who lands from an ad on one page and writes from another would
     lose the click id, so the landing parameters are kept for this tab only
     (sessionStorage: no cookie, gone when the tab closes). Nothing is sent
     anywhere until the visitor submits a request or opens WhatsApp themselves.
     The block between the markers is pure and is run as-is by
     dev/tests/attribution.test.mjs. ---- */
  /* zw-attr:start */
  var ZW_ATTR_FIELDS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "gclid", "gbraid", "wbraid"];
  var ZW_ATTR_MAX = 200;
  var ZW_ADS_LABEL = "Google Ads";
  var ZW_WA_NOTE = "(found you on Google)";
  var ZW_WA_OPENER = "Hi! ";

  function zwPickAttribution(search) {
    var out = {};
    var params;
    try { params = new URLSearchParams(search || ""); } catch (err) { return out; }
    ZW_ATTR_FIELDS.forEach(function (key) {
      var val = (params.get(key) || "").trim();
      if (val) out[key] = val.slice(0, ZW_ATTR_MAX);
    });
    return out;
  }

  // A fresh campaign link on this URL wins; otherwise what the visitor landed with.
  function zwResolveAttribution(current, storedJson) {
    if (current && Object.keys(current).length) return current;
    var parsed;
    try { parsed = JSON.parse(storedJson || "null"); } catch (err) { return {}; }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    var out = {};
    ZW_ATTR_FIELDS.forEach(function (key) {
      if (typeof parsed[key] === "string" && parsed[key]) out[key] = parsed[key].slice(0, ZW_ATTR_MAX);
    });
    return out;
  }

  function zwSourceLabel(attr) {
    if (!attr) return "";
    if (attr.gclid || attr.gbraid || attr.wbraid) return ZW_ADS_LABEL;
    if (!attr.utm_source) return "";
    return attr.utm_medium ? attr.utm_source + " / " + attr.utm_medium : attr.utm_source;
  }

  // Only a paid Google click gets the note, so the studio can tell an ad lead
  // in WhatsApp. The visitor sees the text before sending and can delete it.
  function zwTagWhatsApp(href, label) {
    if (label !== ZW_ADS_LABEL) return href;
    if (!/^https?:\/\/(wa\.me|api\.whatsapp\.com)\//i.test(href || "")) return href;
    var parts = href.split("?");
    var params = new URLSearchParams(parts[1] || "");
    var text = params.get("text") || "";
    if (text.indexOf(ZW_WA_NOTE) !== -1) return href;
    var next = !text.trim() ? ZW_WA_OPENER + ZW_WA_NOTE
      : /:\s*$/.test(text) ? ZW_WA_NOTE + "\n" + text
      : text.replace(/\s+$/, "") + " " + ZW_WA_NOTE;
    params.set("text", next);
    return parts[0] + "?" + params.toString().replace(/\+/g, "%20");
  }
  /* zw-attr:end */

  var ATTR_KEY = "zw-attr";
  window.zwAttribution = function () {
    var current = zwPickAttribution(window.location.search);
    var stored = null;
    try { stored = window.sessionStorage.getItem(ATTR_KEY); } catch (err) {}
    if (Object.keys(current).length) {
      try { window.sessionStorage.setItem(ATTR_KEY, JSON.stringify(current)); } catch (err) {}
    }
    return zwResolveAttribution(current, stored);
  };
  window.zwAttribution();   // remember the landing click before any navigation

  /* "12 colors" on /films and in the catalog search follows the page language;
     the Spanish twins are baked with lang="es" */
  var COLOR_WORDS = (document.documentElement.lang || "en").slice(0, 2) === "es" ? ["color", "colores"] : ["color", "colors"];
  function colorWord(n) { return n === 1 ? COLOR_WORDS[0] : COLOR_WORDS[1]; }
  /* Search matches every word of the query, in any order, and understands the
     Spanish words a visitor on /es/ is likely to type for a colour or finish.
     Film names stay English (they are the manufacturers' names). */
  var ES_WORDS = {
    negro: "black", blanco: "white", rojo: "red", azul: "blue", verde: "green", gris: "gray", plata: "silver", plateado: "silver",
    dorado: "gold", oro: "gold", morado: "purple", purpura: "purple", violeta: "purple", rosa: "pink", rosado: "pink", naranja: "orange",
    amarillo: "yellow", marron: "brown", cafe: "brown", turquesa: "teal", bronce: "bronze", cobre: "copper", champan: "champagne",
    satinado: "satin", satinada: "satin", mate: "matte", brillante: "gloss", brillo: "gloss", metalico: "metallic", metalica: "metallic",
    perla: "pearl", perlado: "pearl", cromo: "chrome", cromado: "chrome", carbono: "carbon", camaleon: "shift", textura: "texture",
    cepillado: "brushed", oscuro: "dark", claro: "light", medianoche: "midnight"
  };
  function searchTerms(query) {
    var plain = String(query || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return plain.split(/[\s,]+/).filter(Boolean).map(function (w) { return ES_WORDS[w] || w; });
  }
  function matchesAll(haystack, terms) {
    var h = String(haystack || "").toLowerCase();
    for (var i = 0; i < terms.length; i++) { if (h.indexOf(terms[i]) === -1) return false; }
    return true;
  }

  /* ---- Consent-first analytics.
     Google Analytics, Meta and Plerdy are not requested until the visitor accepts.
     A local gtag queue is created so Consent Mode can default to denied, but
     contact events are never queued before the external tools are loaded. ---- */
  var CONSENT_KEY = "zw-consent-v2";
  var storedConsent = null;
  try {
    storedConsent = window.localStorage.getItem(CONSENT_KEY);
    if (!storedConsent && window.localStorage.getItem("zw-consent") === "deny") storedConsent = "deny";
  } catch (err) {}
  window.zwConsent = storedConsent;
  window.zwAnalyticsLoaded = false;
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  window.gtag("consent", "default", {
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    analytics_storage: "denied"
  });

  window.zwLoadAnalytics = function () {
    if (window.zwConsent !== "allow" || window.zwAnalyticsLoaded) return;
    window.zwAnalyticsLoaded = true;

    window.gtag("consent", "update", {
      ad_storage: "granted",
      ad_user_data: "granted",
      ad_personalization: "granted",
      analytics_storage: "granted"
    });
    var ga = document.createElement("script");
    ga.async = true;
    ga.src = "https://www.googletagmanager.com/gtag/js?id=G-RLQ14CC2C8";
    document.head.appendChild(ga);
    window.gtag("js", new Date());
    window.gtag("config", "G-RLQ14CC2C8");
    // The existing Ads account uses this destination. Load it only after
    // consent; contact conversions remain imported from GA4, not sent twice.
    window.gtag("config", "AW-18316809427");

    !function (f, b, e, v, n, t, s) {
      if (f.fbq) return;
      n = f.fbq = function () {
        n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
      };
      if (!f._fbq) f._fbq = n;
      n.push = n;
      n.loaded = true;
      n.version = "2.0";
      n.queue = [];
      t = b.createElement(e);
      t.async = true;
      t.src = v;
      s = b.getElementsByTagName(e)[0];
      s.parentNode.insertBefore(t, s);
    }(window, document, "script", "https://connect.facebook.net/en_US/fbevents.js");
    window.fbq("init", "1584101513429246");
    window.fbq("consent", "grant");
    window.fbq("track", "PageView");

    // Plerdy replays are opt-in. Exclude the entire enquiry form from replay
    // and additionally mark text-entry controls private before loading Plerdy.
    if (!window.__plerdyCode && document.getElementById("consent")) {
      document.querySelectorAll("#consult-form, input, textarea, [contenteditable]").forEach(function (el) {
        el.setAttribute("data-private", "true");
      });
      window.__plerdyCode = 1;
      window._protocol = window.location.protocol === "https:" ? "https://" : "http://";
      window._site_hash_code = "c1a4ac9dec85333426763c36978d6384";
      window._suid = 85262;
      var plerdy = document.createElement("script");
      plerdy.setAttribute("data-plerdy_code", "1");
      plerdy.async = true;
      plerdy.referrerPolicy = "strict-origin-when-cross-origin";
      plerdy.src = "https://a.plerdy.com/public/js/click/main.js?v=" + Math.floor(Date.now() / 300000);
      document.head.appendChild(plerdy);
    }
  };

  if (storedConsent === "allow") window.zwLoadAnalytics();

  // Mark JS available so the choreography CSS can take over.
  document.documentElement.classList.add("js");

  var prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---- Film switcher: squeegee wipe, the new film is laid on across the body ---- */
  var heroCar = document.querySelector(".hero__car .car");
  var chips = document.querySelectorAll("[data-set-film]");
  chips.forEach(function (chip) {
    chip.addEventListener("click", function () {
      if (!heroCar) return;
      var film = chip.getAttribute("data-set-film");
      var pending = heroCar.getAttribute("data-film-next");
      if ((pending || heroCar.getAttribute("data-film")) === film) return;

      chips.forEach(function (c) {
        var selected = c === chip;
        c.classList.toggle("is-active", selected);
        c.setAttribute("aria-pressed", selected ? "true" : "false");
      });
      var surfacePanel = chip.closest && chip.closest(".films__panel");
      if (surfacePanel && surfacePanel.getAttribute("data-surface")) {
        heroCar.setAttribute("data-surface", surfacePanel.getAttribute("data-surface"));
      }

      if (prefersReduced) {
        heroCar.setAttribute("data-film", film);
        return;
      }
      // a wipe is mid-flight: commit it instantly, then start the new one
      if (pending) {
        heroCar.setAttribute("data-film", pending);
        heroCar.removeAttribute("data-film-next");
        heroCar.classList.remove("is-wiping");
        void heroCar.offsetWidth;
      }
      heroCar.setAttribute("data-film-next", film);
      heroCar.classList.add("is-wiping");
    });
  });
  if (heroCar) {
    heroCar.addEventListener("animationend", function (e) {
      // Drop the will-change hint once the one-shot spring entrance has landed.
      if (e.animationName === "drive-in") heroCar.style.willChange = "auto";
      if (e.animationName === "filmwipe") {
        var next = heroCar.getAttribute("data-film-next");
        if (next) heroCar.setAttribute("data-film", next);
        // a catalog film carries its colour inline, so the incoming values
        // become the standing ones once the wipe has landed
        if (next === "custom") {
          heroCar.style.setProperty("--film", heroCar.style.getPropertyValue("--film-next"));
          heroCar.style.setProperty("--shade-amt", heroCar.style.getPropertyValue("--shade-amt-next") || "0");
        }
        heroCar.removeAttribute("data-film-next");
        heroCar.classList.remove("is-wiping");
      }
      if (e.animationName === "shine") heroCar.classList.remove("is-revealing");
    });
  }

  var filmsWrap = document.getElementById("films");
  var filmsMore = document.getElementById("films-more");

  /* ---- Compact five-finish catalog.
     The source markup remains a complete no-JS catalog. With JS, every verified
     film is regrouped under the five choices a customer actually understands.
     Material effects such as pearl, metallic, chrome and iridescent stay in the
     film name instead of competing with surface finish at the top level. ---- */
  if (filmsWrap) {
    var sourceTabs = Array.prototype.slice.call(filmsWrap.querySelectorAll("[data-film-tab]"));
    var sourcePanels = Array.prototype.slice.call(filmsWrap.querySelectorAll(".films__panel"));
    var sourceTabList = filmsWrap.querySelector(".films__tabs");
    var neonNote = filmsWrap.querySelector("#fp-neon .films__note");
    var filmByKey = {};
    Array.prototype.slice.call(filmsWrap.querySelectorAll("[data-set-film]")).forEach(function (chip) {
      filmByKey[chip.getAttribute("data-set-film")] = chip;
    });
    var labelFor = function (id) {
      var tab = filmsWrap.querySelector('[data-film-tab="' + id + '"]');
      return tab ? tab.textContent.trim() : id;
    };
    var compactGroups = [
      {
        id: "shift", surface: "shift", label: labelFor("shift"),
        films: ["shift", "coral", "deepspace", "aura", "twsunset", "sunset", "vortex", "ghost", "volcanic", "austral", "purpleblue", "morpheus", "boreal", "redblack", "blueblack"]
      },
      {
        id: "gloss", surface: "gloss", label: labelFor("gloss"),
        films: ["twcherry", "twnova", "chrpurple", "chrpink", "bluemet", "pdiamond", "twcandy", "pink", "rosso", "envy", "midnightp", "fuchsia", "glossblack", "glosswhite", "brightyellow", "intenseblue", "midnightblue", "brightorange", "nardo", "mantis", "pearl", "ppearl"]
      },
      {
        id: "satin", surface: "satin", label: labelFor("satin"),
        films: ["purple", "satin", "vampire", "velvetrose", "hotpink", "berry", "pearlsatin"]
      },
      {
        id: "matte", surface: "matte", label: labelFor("matte"),
        films: ["charcoal", "graphite", "matteblack", "matred", "icedpink", "icedtitan", "strawberry", "mattepurple"]
      },
      {
        id: "neon", surface: "neon", label: labelFor("neon"),
        films: ["neongreen", "neonyellow", "neonorange"]
      }
    ];
    var compactTabs = document.createElement("div");
    compactTabs.className = "films__tabs";
    compactTabs.setAttribute("role", "tablist");
    compactTabs.setAttribute("aria-label", "Finish");
    var compactPanels = document.createDocumentFragment();
    compactGroups.forEach(function (group, index) {
      var tab = document.createElement("button");
      tab.className = "films__tab films__tab--" + group.id;
      tab.type = "button";
      tab.id = "ft-" + group.id;
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-controls", "fp-" + group.id);
      tab.setAttribute("aria-selected", index === 0 ? "true" : "false");
      tab.setAttribute("data-film-tab", group.id);
      tab.setAttribute("data-i18n", "fc." + group.id);
      tab.textContent = group.label;
      compactTabs.appendChild(tab);

      var panel = document.createElement("div");
      panel.className = "films__panel" + (index === 0 ? " is-on" : "");
      panel.id = "fp-" + group.id;
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", tab.id);
      panel.setAttribute("data-surface", group.surface);
      panel.setAttribute("data-finish-label", group.label);
      var heading = document.createElement("span");
      heading.className = "films__ph";
      heading.setAttribute("data-i18n", "fc." + group.id);
      heading.textContent = group.label;
      panel.appendChild(heading);
      if (group.id === "neon" && neonNote) panel.appendChild(neonNote);
      var rail = document.createElement("div");
      rail.className = "films__rail";
      group.films.forEach(function (film) {
        if (filmByKey[film]) rail.appendChild(filmByKey[film]);
      });
      panel.appendChild(rail);
      compactPanels.appendChild(panel);
    });
    if (sourceTabList) sourceTabList.replaceWith(compactTabs);
    sourcePanels.forEach(function (panel) { panel.remove(); });
    filmsWrap.appendChild(compactPanels);
    sourceTabs = null;
  }

  /* ---- Finish tabs: one category is on screen at a time. ---- */
  var filmTabs = filmsWrap ? Array.prototype.slice.call(filmsWrap.querySelectorAll("[data-film-tab]")) : [];
  var filmPanels = filmsWrap ? Array.prototype.slice.call(filmsWrap.querySelectorAll(".films__panel")) : [];
  var syncFilmsMore = function (reset) {
    if (!filmsWrap || !filmsMore) return;
    if (reset) {
      filmsWrap.classList.remove("is-expanded");
      filmsMore.setAttribute("aria-expanded", "false");
    }
    var activeRail = filmsWrap.querySelector(".films__panel.is-on .films__rail");
    var hasMore = !!(activeRail && activeRail.querySelectorAll(".fsw").length > 12);
    filmsMore.hidden = !hasMore;
    if (!hasMore) {
      filmsWrap.classList.remove("is-expanded");
      filmsMore.setAttribute("aria-expanded", "false");
    }
  };
  var showFilmClass = function (id, moveFocus) {
    filmTabs.forEach(function (t) {
      var on = t.getAttribute("data-film-tab") === id;
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.tabIndex = on ? 0 : -1;
      if (on && moveFocus) t.focus();
    });
    filmPanels.forEach(function (p) { p.classList.toggle("is-on", p.id === "fp-" + id); });
    syncFilmsMore(true);
  };
  var pickFirstFilmInClass = function (id) {
    if (!filmsWrap) return;
    var panel = filmsWrap.querySelector("#fp-" + id);
    if (!panel || panel.querySelector(".fsw.is-active")) return;
    var first = panel.querySelector("[data-set-film]");
    if (first) first.click();
  };
  if (filmsWrap && filmTabs.length) {
    filmsWrap.classList.add("is-tabbed");
    filmTabs.forEach(function (tab, i) {
      tab.tabIndex = tab.getAttribute("aria-selected") === "true" ? 0 : -1;
      tab.addEventListener("click", function () {
        var id = tab.getAttribute("data-film-tab");
        showFilmClass(id);
        pickFirstFilmInClass(id);
      });
      tab.addEventListener("keydown", function (e) {
        var step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!step) return;
        if (document.documentElement.getAttribute("dir") === "rtl") step = -step;
        e.preventDefault();
        var next = filmTabs[(i + step + filmTabs.length) % filmTabs.length];
        var nextId = next.getAttribute("data-film-tab");
        showFilmClass(nextId, true);
        pickFirstFilmInClass(nextId);
        next.scrollIntoView({ block: "nearest", inline: "nearest" });
      });
    });
    syncFilmsMore(false);
  }

  /* A film picked from anywhere else - the finishes swatches, the build CTA, the
     opening demo - has to bring its class forward, or the pick lands off-screen. */
  var revealFilmChip = function (chip) {
    if (!filmsWrap || !filmsWrap.classList.contains("is-tabbed")) return;
    var panel = chip.closest && chip.closest(".films__panel");
    if (panel && panel.id.indexOf("fp-") === 0 && !panel.classList.contains("is-on")) {
      showFilmClass(panel.id.slice(3));
    }
  };

  /* ---- Car switcher: swap the template + body mask, keep the film ---- */
  var CARS = {
    "911": { src: "assets/cars/porsche-911.webp?v=6", mask: "assets/cars/porsche-911-mask8.webp", w: 1600, h: 800, name: "Porsche 911" },
    "audi-q5": { src: "assets/cars/audi-q5.webp", mask: "assets/cars/audi-q5-mask7.webp", w: 1600, h: 800, name: "Audi Q5" },
    "audi-q8": { src: "assets/cars/audi-q8.webp", mask: "assets/cars/audi-q8-mask8.webp", w: 1600, h: 800, name: "Audi Q8" },
    "audi-s5": { src: "assets/cars/audi-s5.webp", mask: "assets/cars/audi-s5-mask7.webp", w: 1600, h: 800, name: "Audi S5" },
    "bentley-continental-gt": { src: "assets/cars/bentley-continental-gt.webp", mask: "assets/cars/bentley-continental-gt-mask8.webp", w: 1600, h: 800, name: "Bentley Continental GT" },
    "bmw-330i": { src: "assets/cars/bmw-330i.webp", mask: "assets/cars/bmw-330i-mask7.webp", w: 1600, h: 800, name: "BMW 330i" },
    "bmw-430i-gran-coupe": { src: "assets/cars/bmw-430i-gran-coupe.webp", mask: "assets/cars/bmw-430i-gran-coupe-mask8.webp", w: 1600, h: 800, name: "BMW 430I Gran Coupe" },
    "bmw-840i": { src: "assets/cars/bmw-840i.webp", mask: "assets/cars/bmw-840i-mask8.webp", w: 1600, h: 800, name: "BMW 840I" },
    "bmw-m3-competition": { src: "assets/cars/bmw-m3-competition.webp", mask: "assets/cars/bmw-m3-competition-mask8.webp", w: 1600, h: 800, name: "BMW M3 Competition" },
    "bmw-m4": { src: "assets/cars/bmw-m4.webp", mask: "assets/cars/bmw-m4-mask8.webp", w: 1600, h: 800, name: "BMW M4" },
    "bmw-m5-competition": { src: "assets/cars/bmw-m5-competition.webp", mask: "assets/cars/bmw-m5-competition-mask8.webp", w: 1600, h: 800, name: "BMW M5 Competition" },
    "bmw-m8": { src: "assets/cars/bmw-m8.webp", mask: "assets/cars/bmw-m8-mask8.webp", w: 1600, h: 800, name: "BMW M8" },
    "bmw-x5": { src: "assets/cars/bmw-x5.webp?v=6", mask: "assets/cars/bmw-x5-mask8.webp", w: 1600, h: 800, name: "BMW X5" },
    "bmw-x6": { src: "assets/cars/bmw-x6.webp", mask: "assets/cars/bmw-x6-mask8.webp", w: 1600, h: 800, name: "BMW X6" },
    "cadillac-ct5-v-blackwing": { src: "assets/cars/cadillac-ct5-v-blackwing.webp", mask: "assets/cars/cadillac-ct5-v-blackwing-mask8.webp", w: 1600, h: 800, name: "Cadillac CT5 V Blackwing" },
    "cadillac-escalade": { src: "assets/cars/cadillac-escalade.webp", mask: "assets/cars/cadillac-escalade-mask8.webp", w: 1600, h: 800, name: "Cadillac Escalade" },
    "chevrolet-camaro": { src: "assets/cars/chevrolet-camaro.webp", mask: "assets/cars/chevrolet-camaro-mask8.webp", w: 1600, h: 800, name: "Chevrolet Camaro" },
    "chevrolet-equinox": { src: "assets/cars/chevrolet-equinox.webp", mask: "assets/cars/chevrolet-equinox-mask8.webp", w: 1600, h: 800, name: "Chevrolet Equinox" },
    "chevrolet-silverado": { src: "assets/cars/chevrolet-silverado.webp", mask: "assets/cars/chevrolet-silverado-mask8.webp", w: 1600, h: 800, name: "Chevrolet Silverado" },
    "chevrolet-tahoe": { src: "assets/cars/chevrolet-tahoe.webp", mask: "assets/cars/chevrolet-tahoe-mask8.webp", w: 1600, h: 800, name: "Chevrolet Tahoe" },
    "chevrolet-trax": { src: "assets/cars/chevrolet-trax.webp", mask: "assets/cars/chevrolet-trax-mask8.webp", w: 1600, h: 800, name: "Chevrolet Trax" },
    "dodge-challenger": { src: "assets/cars/dodge-challenger.webp", mask: "assets/cars/dodge-challenger-mask7.webp", w: 1600, h: 800, name: "Dodge Challenger" },
    "dodge-charger": { src: "assets/cars/dodge-charger.webp", mask: "assets/cars/dodge-charger-mask8.webp", w: 1600, h: 800, name: "Dodge Charger" },
    "dodge-charger-392": { src: "assets/cars/dodge-charger-392.webp", mask: "assets/cars/dodge-charger-392-mask8.webp", w: 1600, h: 800, name: "Dodge Charger 392" },
    "dodge-grand-caravan": { src: "assets/cars/dodge-grand-caravan.webp", mask: "assets/cars/dodge-grand-caravan-mask8.webp", w: 1600, h: 800, name: "Dodge Grand Caravan" },
    "dodge-viper": { src: "assets/cars/dodge-viper.webp", mask: "assets/cars/dodge-viper-mask8.webp", w: 1600, h: 800, name: "Dodge Viper" },
    "ferrari-488": { src: "assets/cars/ferrari-488.webp", mask: "assets/cars/ferrari-488-mask8.webp", w: 1600, h: 800, name: "Ferrari 488" },
    "ford-bronco": { src: "assets/cars/ford-bronco.webp", mask: "assets/cars/ford-bronco-mask8.webp", w: 1600, h: 800, name: "Ford Bronco" },
    "ford-explorer": { src: "assets/cars/ford-explorer.webp", mask: "assets/cars/ford-explorer-mask8.webp", w: 1600, h: 800, name: "Ford Explorer" },
    "ford-f-150": { src: "assets/cars/ford-f-150.webp", mask: "assets/cars/ford-f-150-mask8.webp", w: 1600, h: 800, name: "Ford F 150" },
    "ford-mustang": { src: "assets/cars/ford-mustang.webp", mask: "assets/cars/ford-mustang-mask8.webp", w: 1600, h: 800, name: "Ford Mustang" },
    "ford-transit-connect": { src: "assets/cars/ford-transit-connect.webp", mask: "assets/cars/ford-transit-connect-mask7.webp", w: 1600, h: 800, name: "Ford Transit Connect" },
    "gmc-hummer-ev": { src: "assets/cars/gmc-hummer-ev.webp", mask: "assets/cars/gmc-hummer-ev-mask8.webp", w: 1600, h: 800, name: "GMC Hummer EV" },
    "gmc-sierra": { src: "assets/cars/gmc-sierra.webp", mask: "assets/cars/gmc-sierra-mask8.webp", w: 1600, h: 800, name: "GMC Sierra" },
    "honda-accord": { src: "assets/cars/honda-accord.webp", mask: "assets/cars/honda-accord-mask7.webp", w: 1600, h: 800, name: "Honda Accord" },
    "honda-civic": { src: "assets/cars/honda-civic.webp", mask: "assets/cars/honda-civic-mask8.webp", w: 1600, h: 800, name: "Honda Civic" },
    "honda-cr-v": { src: "assets/cars/honda-cr-v.webp", mask: "assets/cars/honda-cr-v-mask8.webp", w: 1600, h: 800, name: "Honda CR V" },
    "hyundai-sonata": { src: "assets/cars/hyundai-sonata.webp", mask: "assets/cars/hyundai-sonata-mask7.webp", w: 1600, h: 800, name: "Hyundai Sonata" },
    "hyundai-tucson": { src: "assets/cars/hyundai-tucson.webp", mask: "assets/cars/hyundai-tucson-mask8.webp", w: 1600, h: 800, name: "Hyundai Tucson" },
    "jeep-grand-cherokee": { src: "assets/cars/jeep-grand-cherokee.webp", mask: "assets/cars/jeep-grand-cherokee-mask8.webp", w: 1600, h: 800, name: "Jeep Grand Cherokee" },
    "kia-k5": { src: "assets/cars/kia-k5.webp", mask: "assets/cars/kia-k5-mask7.webp", w: 1600, h: 800, name: "Kia K5" },
    "kia-sportage": { src: "assets/cars/kia-sportage.webp", mask: "assets/cars/kia-sportage-mask8.webp", w: 1600, h: 800, name: "Kia Sportage" },
    "lamborghini-huracan": { src: "assets/cars/lamborghini-huracan.webp", mask: "assets/cars/lamborghini-huracan-mask8.webp", w: 1600, h: 800, name: "Lamborghini Huracan" },
    "lamborghini-urus": { src: "assets/cars/lamborghini-urus.webp", mask: "assets/cars/lamborghini-urus-mask8.webp", w: 1600, h: 800, name: "Lamborghini Urus" },
    "land-rover-range-rover": { src: "assets/cars/land-rover-range-rover.webp", mask: "assets/cars/land-rover-range-rover-mask8.webp", w: 1600, h: 800, name: "Land Rover Range Rover" },
    "lexus-is250": { src: "assets/cars/lexus-is250.webp", mask: "assets/cars/lexus-is250-mask8.webp", w: 1600, h: 800, name: "Lexus IS250" },
    "lexus-is350": { src: "assets/cars/lexus-is350.webp?v=6", mask: "assets/cars/lexus-is350-mask8.webp", w: 1600, h: 800, name: "Lexus IS350" },
    "lexus-rx": { src: "assets/cars/lexus-rx.webp", mask: "assets/cars/lexus-rx-mask7.webp", w: 1600, h: 800, name: "Lexus RX" },
    "lincoln-navigator": { src: "assets/cars/lincoln-navigator.webp", mask: "assets/cars/lincoln-navigator-mask8.webp", w: 1600, h: 800, name: "Lincoln Navigator" },
    "maserati-levante": { src: "assets/cars/maserati-levante.webp", mask: "assets/cars/maserati-levante-mask8.webp", w: 1600, h: 800, name: "Maserati Levante" },
    "mazda-3": { src: "assets/cars/mazda-3.webp", mask: "assets/cars/mazda-3-mask8.webp", w: 1600, h: 800, name: "Mazda 3" },
    "mclaren-720s": { src: "assets/cars/mclaren-720s.webp", mask: "assets/cars/mclaren-720s-mask8.webp", w: 1600, h: 800, name: "McLaren 720S" },
    "mercedes-e-class": { src: "assets/cars/mercedes-e-class.webp", mask: "assets/cars/mercedes-e-class-mask7.webp", w: 1600, h: 800, name: "Mercedes E Class" },
    "mercedes-metris": { src: "assets/cars/mercedes-metris.webp", mask: "assets/cars/mercedes-metris-mask7.webp", w: 1600, h: 800, name: "Mercedes Metris" },
    "mercedes-c-class": { src: "assets/cars/mercedes-c-class.webp", mask: "assets/cars/mercedes-c-class-mask8.webp", w: 1600, h: 800, name: "Mercedes C Class" },
    "mercedes-g63": { src: "assets/cars/mercedes-g63.webp", mask: "assets/cars/mercedes-g63-mask8.webp", w: 1600, h: 800, name: "Mercedes G63" },
    "mercedes-gle": { src: "assets/cars/mercedes-gle.webp", mask: "assets/cars/mercedes-gle-mask8.webp", w: 1600, h: 800, name: "Mercedes GLE" },
    "mercedes-sprinter": { src: "assets/cars/mercedes-sprinter.webp", mask: "assets/cars/mercedes-sprinter-mask8.webp", w: 1600, h: 800, name: "Mercedes Sprinter" },
    "nissan-altima": { src: "assets/cars/nissan-altima.webp", mask: "assets/cars/nissan-altima-mask8.webp", w: 1600, h: 800, name: "Nissan Altima" },
    "nissan-rogue": { src: "assets/cars/nissan-rogue.webp", mask: "assets/cars/nissan-rogue-mask8.webp", w: 1600, h: 800, name: "Nissan Rogue" },
    "porsche-macan": { src: "assets/cars/porsche-macan.webp", mask: "assets/cars/porsche-macan-mask7.webp", w: 1600, h: 800, name: "Porsche Macan" },
    "porsche-cayenne": { src: "assets/cars/porsche-cayenne.webp", mask: "assets/cars/porsche-cayenne-mask8.webp", w: 1600, h: 800, name: "Porsche Cayenne" },
    "porsche-panamera": { src: "assets/cars/porsche-panamera.webp", mask: "assets/cars/porsche-panamera-mask8.webp", w: 1600, h: 800, name: "Porsche Panamera" },
    "porsche-taycan": { src: "assets/cars/porsche-taycan.webp", mask: "assets/cars/porsche-taycan-mask8.webp", w: 1600, h: 800, name: "Porsche Taycan" },
    "ram-1500": { src: "assets/cars/ram-1500.webp", mask: "assets/cars/ram-1500-mask8.webp", w: 1600, h: 800, name: "Ram 1500" },
    "ram-promaster": { src: "assets/cars/ram-promaster.webp", mask: "assets/cars/ram-promaster-mask7.webp", w: 1600, h: 800, name: "Ram ProMaster" },
    "subaru-forester": { src: "assets/cars/subaru-forester.webp", mask: "assets/cars/subaru-forester-mask8.webp", w: 1600, h: 800, name: "Subaru Forester" },
    "tesla-cybertruck": { src: "assets/cars/tesla-cybertruck.webp", mask: "assets/cars/tesla-cybertruck-mask8.webp", w: 1600, h: 800, name: "Tesla Cybertruck" },
    "tesla-model-3": { src: "assets/cars/tesla-model-3.webp?v=6", mask: "assets/cars/tesla-model-3-mask8.webp", w: 1600, h: 800, name: "Tesla Model 3" },
    "tesla-model-s": { src: "assets/cars/tesla-model-s.webp", mask: "assets/cars/tesla-model-s-mask8.webp", w: 1600, h: 800, name: "Tesla Model S" },
    "tesla-model-x": { src: "assets/cars/tesla-model-x.webp?v=6", mask: "assets/cars/tesla-model-x-mask8.webp", w: 1600, h: 800, name: "Tesla Model X" },
    "tesla-model-y": { src: "assets/cars/tesla-model-y.webp", mask: "assets/cars/tesla-model-y-mask8.webp", w: 1600, h: 800, name: "Tesla Model Y" },
    "toyota-4runner": { src: "assets/cars/toyota-4runner.webp", mask: "assets/cars/toyota-4runner-mask8.webp", w: 1600, h: 800, name: "Toyota 4RUNNER" },
    "toyota-camry": { src: "assets/cars/toyota-camry.webp", mask: "assets/cars/toyota-camry-mask8.webp", w: 1600, h: 800, name: "Toyota Camry" },
    "toyota-corolla": { src: "assets/cars/toyota-corolla.webp", mask: "assets/cars/toyota-corolla-mask8.webp", w: 1600, h: 800, name: "Toyota Corolla" },
    "toyota-rav4": { src: "assets/cars/toyota-rav4.webp", mask: "assets/cars/toyota-rav4-mask8.webp", w: 1600, h: 800, name: "Toyota RAV4" },
    "toyota-sienna": { src: "assets/cars/toyota-sienna.webp", mask: "assets/cars/toyota-sienna-mask8.webp", w: 1600, h: 800, name: "Toyota Sienna" },
    "toyota-tacoma": { src: "assets/cars/toyota-tacoma.webp?v=6", mask: "assets/cars/toyota-tacoma-mask8.webp", w: 1600, h: 800, name: "Toyota Tacoma" },
    "toyota-tundra": { src: "assets/cars/toyota-tundra.webp", mask: "assets/cars/toyota-tundra-mask7.webp", w: 1600, h: 800, name: "Toyota Tundra" },
  };
  var siteAsset = function (path) {
    if (!path || path.charAt(0) === "/" || /^(?:https?:|data:|blob:)/i.test(path)) return path;
    return "/" + path.replace(/^\.\//, "");
  };
  var carImg = document.querySelector(".car__img");
  var carSelect = document.getElementById("car-select");
  var currentCar = "lamborghini-huracan";
  var carRequest = 0;
  /* set by the make/model split below; picks a car by its key from code */
  var selectCar = function (key) {
    if (!carSelect) return;
    carSelect.value = key;
    carSelect.dispatchEvent(new Event("change"));
  };
  if (carSelect) {
    carSelect.addEventListener("change", function () {
      var key = carSelect.value;
      if (key === "__request") {
        window.open(
          "https://wa.me/12394065533?text=" + encodeURIComponent("Hi! Please add my car to the wrap configurator: "),
          "_blank",
          "noopener"
        );
        carSelect.value = currentCar;
        return;
      }
      var car = CARS[key];
      if (!heroCar || !carImg || !car) return;
      if (key === currentCar) { ++carRequest; updateCtaLink(); return; }
      var carSrc = siteAsset(car.src);
      var carMask = siteAsset(car.mask);
      var requestId = ++carRequest;
      // Do not let an inspection link send the previous model while the new template loads.
      updateCtaLink();
      var loader = new Image();
      var maskLoader = new Image();
      var loadedParts = 0;
      var commitCar = function () {
        loadedParts++;
        if (loadedParts < 2 || requestId !== carRequest) return;
        currentCar = key;
        carImg.src = carSrc;
        carImg.width = car.w;
        carImg.height = car.h;
        carImg.alt = car.name + " side profile on the studio wrap template";
        heroCar.style.setProperty("--mask", 'url("' + carMask + '")');
        /* the sculpt pass re-multiplies the template onto itself so light
           films read on a white body - it has to follow the template swap */
        heroCar.style.setProperty("--shade", 'url("' + carSrc + '")');
        updateCtaLink();
        syncCarToQuote();
        syncBuild();
        if (!buildRestoring) trackViz("viz_car", { car: key, car_name: car.name });
        if (!prefersReduced) {
          heroCar.classList.remove("is-revealing");
          void heroCar.offsetWidth;
          heroCar.classList.add("is-revealing");
        }
      };
      var restoreSelection = function () {
        if (requestId === carRequest) selectCar(currentCar);
      };
      loader.onload = commitCar;
      maskLoader.onload = commitCar;
      loader.onerror = restoreSelection;
      maskLoader.onerror = restoreSelection;
      loader.src = carSrc;
      maskLoader.src = carMask;
    });
  }

  /* ---- Make -> Model split. A single list of every supported vehicle is too
     long on a phone. The original grouped select remains the no-JS fallback;
     with JS, the first control chooses the make and the second shows its models. ---- */
  if (carSelect) {
    var carGroups = Array.prototype.slice.call(carSelect.querySelectorAll("optgroup"));
    var requestOpt = carSelect.querySelector('option[value="__request"]');
    if (carGroups.length > 1) {
      var modelsByMake = {};
      carGroups.forEach(function (g) {
        modelsByMake[g.label] = Array.prototype.slice.call(g.querySelectorAll("option"))
          .filter(function (o) { return o.value !== "__request"; });
      });
      var makeSelect = document.createElement("select");
      makeSelect.id = "car-make";
      makeSelect.className = "car-select car-select--make";
      makeSelect.setAttribute("aria-label", "Car make");
      Object.keys(modelsByMake).forEach(function (make) {
        var o = document.createElement("option");
        o.value = make;
        o.textContent = make;
        makeSelect.appendChild(o);
      });
      var fillModels = function (make, keep) {
        while (carSelect.firstChild) carSelect.removeChild(carSelect.firstChild);
        modelsByMake[make].forEach(function (o) { carSelect.appendChild(o); });
        if (requestOpt) carSelect.appendChild(requestOpt);
        carSelect.value = keep && carSelect.querySelector('option[value="' + keep + '"]')
          ? keep
          : modelsByMake[make][0].value;
      };
      var currentMake = null;
      carGroups.forEach(function (g) {
        if (g.querySelector('option[value="' + currentCar + '"]')) currentMake = g.label;
      });
      if (!currentMake) currentMake = Object.keys(modelsByMake)[0];
      carSelect.parentNode.insertBefore(makeSelect, carSelect);
      makeSelect.value = currentMake;
      fillModels(currentMake, currentCar);
      makeSelect.addEventListener("change", function () {
        fillModels(makeSelect.value, null);
        carSelect.dispatchEvent(new Event("change"));
      });
      selectCar = function (key) {
        var make = null;
        Object.keys(modelsByMake).forEach(function (m) {
          if (modelsByMake[m].some(function (o) { return o.value === key; })) make = m;
        });
        if (!make) return;
        makeSelect.value = make;
        fillModels(make, key);
        carSelect.dispatchEvent(new Event("change"));
      };
    }
  }

  /* ---- Discoverability choreography (staged like a timeline):
     0.0s picker enters (translate/scale/opacity, expo-out) -> 0.7s pulse
     2.2s demo wipe starts -> chips cascade left-to-right under it
     Labels get a one-shot yellow underline sweep as their control wakes up. ---- */
  var picker = document.getElementById("car-picker");
  var pickerLabel = document.querySelector(".car__picker-label");
  var filmLabel = document.querySelector(".filmbar__row .filmbar__label");
  if (picker && carSelect) {
    picker.classList.add(prefersReduced ? "is-idle" : "is-entering");
    if (pickerLabel && !prefersReduced) pickerLabel.classList.add("label-sweep");
    var stopIdle = function () { picker.classList.remove("is-idle", "is-entering"); };
    carSelect.addEventListener("focus", stopIdle);
    carSelect.addEventListener("change", stopIdle);
    picker.addEventListener("pointerdown", stopIdle);
  }
  var chipWave = function () {
    if (filmLabel) filmLabel.classList.add("label-sweep");
    // only the class panel that is actually on screen: a tile in a folded panel
    // never runs its animation, so animationend would never clear the class
    var list = Array.prototype.slice.call(chips).filter(function (c) { return c.offsetParent !== null; });
    list.forEach(function (chip, i) {
      setTimeout(function () {
        chip.classList.add("is-wave");
        chip.addEventListener("animationend", function () { chip.classList.remove("is-wave"); }, { once: true });
      }, i * 70);
    });
  };
  /* film-name toast + warm CTA after the 2nd flip the visitor makes */
  var toast = document.getElementById("car-toast");
  var toastTimer = null;
  var showToast = function (name) {
    if (!toast || !name) return;
    toast.textContent = name;
    toast.classList.add("is-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove("is-show"); }, 1800);
  };
  var filmCta = document.getElementById("film-cta");
  var filmCtaLink = document.getElementById("film-cta-link");
  var filmSelectionPaint = document.getElementById("film-selection-paint");
  var filmSelectionName = document.getElementById("film-selection-name");
  var filmSelectionCode = document.getElementById("film-selection-code");
  var filmSelectionEffect = document.getElementById("film-selection-effect");
  var quoteCar = document.getElementById("f-car");
  var quoteFinish = document.getElementById("f-finish");
  var currentFilmName = "";
  var currentFilmCode = "";
  var currentFilmTile = null;      // tile key when the film is one of the hand-tuned tiles
  var currentFilmCss = null;       // paint of a catalog film, for its pick swatch
  var currentCatalogFilm = null;
  if (quoteCar) quoteCar.addEventListener("input", function () {
    if (quoteCar.dataset.syncing !== "true") quoteCar.dataset.manual = "true";
  });
  if (quoteFinish) quoteFinish.addEventListener("input", function () {
    if (quoteFinish.dataset.syncing !== "true") quoteFinish.dataset.manual = "true";
  });
  var syncCarToQuote = function () {
    if (!quoteCar || quoteCar.dataset.manual === "true") return;
    quoteCar.dataset.syncing = "true";
    quoteCar.value = CARS[currentCar] ? CARS[currentCar].name : "";
    quoteCar.dispatchEvent(new Event("input", { bubbles: true }));
    delete quoteCar.dataset.syncing;
  };
  var syncFilmToQuote = function () {
    if (!quoteFinish || quoteFinish.dataset.manual === "true") return;
    quoteFinish.dataset.syncing = "true";
    quoteFinish.value = currentFilmName + (currentFilmCode ? " (" + currentFilmCode + ")" : "");
    quoteFinish.dispatchEvent(new Event("input", { bubbles: true }));
    delete quoteFinish.dataset.syncing;
  };
  var updateFilmSelection = function (chip) {
    if (!chip) return;
    var film = chip.getAttribute("data-set-film") || "shift";
    var panel = chip.closest && chip.closest(".films__panel");
    var nameNode = chip.querySelector(".fsw__name");
    var nameKey = nameNode && nameNode.getAttribute("data-i18n");
    if (filmSelectionPaint) filmSelectionPaint.className = "film-selection__paint fsw--" + film;
    if (filmSelectionName) {
      if (nameKey) filmSelectionName.setAttribute("data-i18n", nameKey);
      else filmSelectionName.removeAttribute("data-i18n");
      filmSelectionName.textContent = currentFilmName;
    }
    if (filmSelectionCode) filmSelectionCode.textContent = currentFilmCode;
    if (filmSelectionEffect) {
      var finishKey = panel && panel.id.indexOf("fp-") === 0 ? "fc." + panel.id.slice(3) : "fc.shift";
      var heading = panel && panel.querySelector(".films__ph");
      filmSelectionEffect.setAttribute("data-i18n", finishKey);
      filmSelectionEffect.textContent = heading ? heading.textContent.trim() : "Color shift";
    }
    // A flip film does not have one colour, it has a sweep. The paint layer is
    // already a gradient, so the car can show the shift by moving that gradient
    // instead of shipping a video per film. CSS honours prefers-reduced-motion.
    var carEl = document.querySelector(".car");
    if (carEl) {
      var effect = panel && panel.id.indexOf("fp-") === 0 ? panel.id.slice(3) : "shift";
      carEl.setAttribute("data-effect", effect);
    }
  };
  var updateCtaLink = function () {
    if (!filmCtaLink) return;
    var car = CARS[currentCar] ? CARS[currentCar].name : "";
    // the supplier code rides along: the studio gets a quotable lead, not "the purple one"
    var film = (currentFilmName || "color change") + (currentFilmCode ? " (" + currentFilmCode + ")" : "");
    var others = otherPicksText();
    var es = (document.documentElement.lang || "en").slice(0, 2) === "es";
    var msg = es
      ? "¡Hola! Quiero un wrap " + film + " para mi " + car + (others ? ". También me interesan: " + others : "") + ". Quisiera coordinar una inspección en persona."
      : "Hi! I want a " + film + " wrap on my " + car + (others ? ". Also considering: " + others : "") + ". I would like to arrange an in-person inspection.";
    filmCtaLink.href = "https://wa.me/12394065533?text=" + encodeURIComponent(msg);
    updateBuildLinks();
    var pending = (carSelect && carSelect.value !== currentCar) || !!pendingWrap;
    Array.prototype.forEach.call(document.querySelectorAll("[data-build-link], [data-visit-link], #film-cta-link"), function (a) {
      if (pending) a.setAttribute("aria-disabled", "true"); else a.removeAttribute("aria-disabled");
    });
    renderPicks();
  };

  /* ---- The build travels: in the address, in a share, into the quote form ----
     Only on /visualizer/. The address carries the car key and the film code, so
     a link opens on the same build. The links to the quote form carry the car
     and film as text, and the form on the home page picks them up. ---- */
  var vizPage = document.querySelector(".visualizer--page");
  // Both the full visualizer and home teaser keep the actual selected vehicle
  // and film intact. The home form is already in the document, so do not reload
  // it or discard visitor-entered fields.
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("[data-build-link], [data-visit-link], #film-cta-link") : null;
    if (!a) return;
    if (a.getAttribute("aria-disabled") === "true") { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (vizPage || !a.hasAttribute("data-build-link")) return;
    syncCarToQuote();
    syncFilmToQuote();
    var service = document.getElementById("f-service");
    if (service && !service.value) {
      service.value = "full-color-change";
      service.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }, true);

  var buildRestoring = false;
  var pendingWrap = null;
  var MAX_PARAM = 80;
  var MAX_PICKS = 3;
  var PICK_SEP = "~";
  var filmText = function () {
    return currentFilmName ? currentFilmName + (currentFilmCode ? " (" + currentFilmCode + ")" : "") : "";
  };

  /* What people try on is the studio's best market read. Sent only after the
     visitor accepted analytics: zwAnalyticsLoaded stays false otherwise. */
  var trackViz = function (name, params) {
    if (!window.zwAnalyticsLoaded || typeof window.gtag !== "function") return;
    params.surface = vizPage ? "page" : "teaser";
    params.send_to = "G-RLQ14CC2C8";
    window.gtag("event", name, params);
  };
  var trackFilm = function (source, finish) {
    if (buildRestoring) return;
    trackViz("viz_film", {
      film_code: currentFilmCode, film_name: currentFilmName, finish: finish || "",
      source: source, car: currentCar
    });
  };

  /* ---- My picks: keep up to three films and flip between them ----
     A pick remembers how to put itself back on the car: a tile key for the
     hand-tuned films, the catalog record for everything else. A pick that came
     from a link and still waits for the catalog is "pending" and not drawn. */
  var picks = [];
  var picksBox = document.getElementById("viz-picks");
  var picksList = document.getElementById("viz-picks-list");
  var pickAdd = document.getElementById("viz-pick-add");
  var catalogApi = null;   // set by the catalog block: { paint, css }
  var hiddenText = function (id, fallback) {
    var el = document.getElementById(id);
    return el && el.textContent ? el.textContent : fallback;
  };
  var readyPicks = function () { return picks.filter(function (p) { return !p.pending; }); };
  var otherPicksText = function () {
    return readyPicks()
      .filter(function (p) { return p.code !== currentFilmCode; })
      .map(function (p) { return p.name + " (" + p.code + ")"; })
      .join(", ");
  };
  var applyPick = function (pick) {
    if (pick.tile) {
      var tile = document.querySelector('[data-set-film="' + pick.tile + '"]');
      if (tile) tile.click();
    } else if (pick.film && catalogApi) {
      catalogApi.paint(pick.film);
    }
  };
  var renderPicks = function () {
    if (!picksBox || !picksList) return;
    while (picksList.firstChild) picksList.removeChild(picksList.firstChild);
    var ready = readyPicks();
    ready.forEach(function (pick) {
      var li = document.createElement("li");
      li.className = "viz-pick" + (pick.code === currentFilmCode ? " is-active" : "");
      var use = document.createElement("button");
      use.type = "button";
      use.className = "viz-pick__use";
      use.setAttribute("aria-pressed", pick.code === currentFilmCode ? "true" : "false");
      var sw = document.createElement("span");
      sw.setAttribute("aria-hidden", "true");
      sw.className = "viz-pick__paint" + (pick.tile ? " fsw--" + pick.tile : "");
      if (!pick.tile && pick.css) sw.style.background = pick.css;
      var label = document.createElement("span");
      label.className = "viz-pick__name";
      label.textContent = pick.name;
      use.appendChild(sw);
      use.appendChild(label);
      use.addEventListener("click", function () { applyPick(pick); });
      var x = document.createElement("button");
      x.type = "button";
      x.className = "viz-pick__x";
      x.textContent = "\u00d7";
      x.setAttribute("aria-label", hiddenText("viz-remove-label", "Remove") + " " + pick.name);
      x.addEventListener("click", function () {
        picks = picks.filter(function (p) { return p !== pick; });
        updateCtaLink();
        syncBuild();
      });
      li.appendChild(use);
      li.appendChild(x);
      picksList.appendChild(li);
    });
    picksList.hidden = !ready.length;
    if (pickAdd) {
      var kept = ready.some(function (p) { return p.code === currentFilmCode; });
      pickAdd.hidden = kept || !currentFilmCode;
      pickAdd.setAttribute("aria-disabled", ready.length >= MAX_PICKS ? "true" : "false");
    }
  };
  if (pickAdd) {
    pickAdd.addEventListener("click", function () {
      if (!currentFilmCode) return;
      if (readyPicks().length >= MAX_PICKS) {
        showToast(hiddenText("viz-picks-full", "Three picks is the limit. Remove one first."));
        return;
      }
      picks = picks.concat([{
        code: currentFilmCode, name: currentFilmName,
        tile: currentFilmTile, css: currentFilmCss, film: currentCatalogFilm
      }]);
      demoTouched = true;
      trackViz("viz_pick_add", { film_code: currentFilmCode, picks: readyPicks().length });
      updateCtaLink();
      syncBuild();
    });
  }
  var updateBuildLinks = function () {
    if (!vizPage) return;
    var home = document.documentElement.lang === "es" ? "/es/" : "/";
    var qs = ["service=full-color-change"];
    if (CARS[currentCar]) qs.push("vehicle=" + encodeURIComponent(CARS[currentCar].name));
    var others = otherPicksText();
    if (filmText()) qs.push("film=" + encodeURIComponent(filmText() + (others ? "; also considering " + others : "")));
    var href = home + (qs.length ? "?" + qs.join("&") : "") + "#consult-form";
    Array.prototype.forEach.call(document.querySelectorAll("[data-build-link]"), function (a) { a.href = href; });
    // the lighter ask: come and look at the samples, no quote yet
    qs[0] = "service=advise-me";
    qs.push("visit=1");
    var visitHref = home + "?" + qs.join("&") + "#book";
    Array.prototype.forEach.call(document.querySelectorAll("[data-visit-link]"), function (a) { a.href = visitHref; });
    updateRealBuild();
  };

  /* ---- A real car in the film on screen ----
     The list is written into the page by dev/build-visualizer.js from the
     published builds. An exact film match wins; otherwise a build in the same
     finish is shown and labelled as a different colour. No match, no card. ---- */
  var realBuilds = [];
  var realBox = document.getElementById("viz-real");
  try {
    var realData = document.getElementById("viz-builds");
    if (realData) realBuilds = JSON.parse(realData.textContent) || [];
  } catch (e) { realBuilds = []; }
  var currentFinish = function () {
    if (currentCatalogFilm) return currentCatalogFilm.finish || "";
    var tile = currentFilmTile && document.querySelector('[data-set-film="' + currentFilmTile + '"]');
    var panel = tile && tile.closest && tile.closest(".films__panel");
    return panel && panel.id.indexOf("fp-") === 0 ? panel.id.slice(3) : "";
  };
  var shownBuild = null;
  var updateRealBuild = function () {
    if (!realBox || !realBuilds.length) return;
    var code = (currentFilmCode || "").toUpperCase();
    var finish = currentFinish();
    var exact = realBuilds.filter(function (b) { return b.code === code; })[0];
    var build = exact || (finish ? realBuilds.filter(function (b) { return b.finish === finish; })[0] : null);
    if (!build) { realBox.hidden = true; shownBuild = null; return; }
    var kicker = document.getElementById("viz-real-k");
    if (kicker) kicker.textContent = kicker.getAttribute(exact ? "data-exact" : "data-finish");
    if (build === shownBuild) { realBox.hidden = false; return; }
    shownBuild = build;
    var link = document.getElementById("viz-real-link");
    var img = document.getElementById("viz-real-img");
    var title = document.getElementById("viz-real-title");
    if (link) link.href = build.url;
    if (img) { img.src = build.img; img.alt = build.alt; }
    if (title) title.textContent = build.car + (build.city ? ", " + build.city : "") + " \u00b7 " + build.film;
    realBox.hidden = false;
  };
  var syncBuild = function () {
    if (!vizPage || demoActive || buildRestoring || !history.replaceState || (carSelect && carSelect.value !== currentCar)) return;
    try {
      var sp = new URLSearchParams(location.search);
      sp.set("car", currentCar);
      if (currentFilmCode) sp.set("wrap", currentFilmCode); else sp.delete("wrap");
      var kept = readyPicks().map(function (p) { return p.code; });
      if (kept.length) sp.set("picks", kept.join(PICK_SEP)); else sp.delete("picks");
      history.replaceState(null, "", location.pathname + "?" + sp.toString() + location.hash);
    } catch (e) { /* sandboxed frame: the build still works, it just is not in the address */ }
  };
  var finishRestore = function () {
    pendingWrap = null;
    updateCtaLink();
    if (!buildRestoring) return;
    buildRestoring = false;
    syncBuild();
  };
  var userFlips = 0;
  var demoTouched = false;
  var demoActive = false;
  chips.forEach(function (chip) {
    chip.addEventListener("click", function () {
      // read the name node, not the whole button: the tile also carries the
      // supplier code, and only the name is translated by i18n
      var nameEl = chip.querySelector(".fsw__name");
      currentFilmName = (nameEl ? nameEl.textContent : chip.textContent).trim();
      currentFilmCode = chip.getAttribute("data-film-code") || "";
      currentFilmTile = chip.getAttribute("data-set-film");
      currentFilmCss = null;
      currentCatalogFilm = null;
      revealFilmChip(chip);
      showToast(currentFilmName);
      updateFilmSelection(chip);
      updateCtaLink();
      if (demoActive) return;
      syncFilmToQuote();
      syncBuild();
      var tilePanel = chip.closest && chip.closest(".films__panel");
      trackFilm("tile", tilePanel && tilePanel.id.indexOf("fp-") === 0 ? tilePanel.id.slice(3) : "");
      demoTouched = true;
      userFlips++;
      if (userFlips >= 2 && filmCta && filmCta.hidden) {
        filmCta.hidden = false;
        /* commit the hidden->shown style before the class flips, or the
           420ms entrance collapses into a snap (rAF alone races the recalc) */
        void filmCta.offsetWidth;
        filmCta.classList.add("is-in");
      }
    }, { capture: true });
  });
  if (filmsMore && filmsWrap) {
    filmsMore.addEventListener("click", function () {
      var expanded = filmsMore.getAttribute("aria-expanded") !== "true";
      filmsMore.setAttribute("aria-expanded", expanded ? "true" : "false");
      filmsWrap.classList.toggle("is-expanded", expanded);
    });
  }
  var initialFilmChip = document.querySelector(".fsw.is-active");
  if (initialFilmChip) {
    chips.forEach(function (chip) {
      chip.setAttribute("aria-pressed", chip === initialFilmChip ? "true" : "false");
    });
    var initialName = initialFilmChip.querySelector(".fsw__name");
    currentFilmName = (initialName ? initialName.textContent : initialFilmChip.textContent).trim();
    currentFilmCode = initialFilmChip.getAttribute("data-film-code") || "";
    currentFilmTile = initialFilmChip.getAttribute("data-set-film");
    updateFilmSelection(initialFilmChip);
    updateCtaLink();
  }
  /* a shared link opens on its build: film first (a tile is instant, a catalog
     film waits for the catalog to load), then the car */
  if (vizPage) {
    var wantCar = null, wantWrap = null;
    try {
      var buildParams = new URLSearchParams(location.search);
      wantCar = buildParams.get("car");
      wantWrap = (buildParams.get("wrap") || "").slice(0, MAX_PARAM).toUpperCase().replace(/\s+/g, " ").trim();
    } catch (e) { /* no URL API: start from the default build */ }
    var carKnown = wantCar && Object.prototype.hasOwnProperty.call(CARS, wantCar);
    var wantPicks = [];
    try {
      wantPicks = (new URLSearchParams(location.search).get("picks") || "").split(PICK_SEP)
        .map(function (c) { return c.slice(0, MAX_PARAM).toUpperCase().replace(/\s+/g, " ").trim(); })
        .filter(function (c, i, all) { return c && all.indexOf(c) === i; })
        .slice(0, MAX_PICKS);
    } catch (e) { wantPicks = []; }
    picks = wantPicks.map(function (code) {
      var tile = null;
      Array.prototype.forEach.call(chips, function (c) {
        if (!tile && (c.getAttribute("data-film-code") || "").toUpperCase() === code) tile = c;
      });
      if (!tile) return { code: code, pending: true };
      var tileName = tile.querySelector(".fsw__name");
      return {
        code: tile.getAttribute("data-film-code"), name: (tileName ? tileName.textContent : code).trim(),
        tile: tile.getAttribute("data-set-film"), css: null, film: null
      };
    });
    if (picksBox) picksBox.hidden = false;
    renderPicks();
    if (carKnown || wantWrap) {
      demoTouched = true;   // the visitor came for a build, not for the demo
      buildRestoring = true;
      var wantChip = null;
      if (wantWrap) {
        Array.prototype.forEach.call(chips, function (c) {
          if (!wantChip && (c.getAttribute("data-film-code") || "").toUpperCase() === wantWrap) wantChip = c;
        });
      }
      if (wantChip) wantChip.click();
      else if (wantWrap) { pendingWrap = wantWrap; updateCtaLink(); }   // catalog restores asynchronously
      if (carKnown && wantCar !== currentCar) selectCar(wantCar);
      if (!pendingWrap) finishRestore();
    }

    document.addEventListener("click", function (e) {
      var a = e.target && e.target.closest ? e.target.closest("[data-visit-link], [data-build-link], #viz-real-link") : null;
      if (!a) return;
      trackViz("viz_cta", {
        type: a.id === "viz-real-link" ? "real_build" : a.hasAttribute("data-visit-link") ? "visit" : "form",
        film_code: currentFilmCode, car: currentCar
      });
    });
    var vizActions = document.getElementById("viz-actions");
    var shareBtn = document.getElementById("viz-share");
    var copiedMsg = document.getElementById("viz-copied");
    if (vizActions) vizActions.hidden = false;
    if (shareBtn) {
      var shareDone = function () { showToast(copiedMsg ? copiedMsg.textContent : "Link copied"); };
      var copyFallback = function (url) {
        var field = document.createElement("input");
        field.value = url;
        field.setAttribute("readonly", "");
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.appendChild(field);
        field.select();
        var ok = false;
        try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
        document.body.removeChild(field);
        if (ok) shareDone(); else window.prompt(shareBtn.textContent.trim(), url);   // last resort: the visitor copies it by hand
      };
      shareBtn.addEventListener("click", function () {
        demoTouched = true;
        syncBuild();   // a build nobody touched yet still gets its address
        trackViz("viz_share", { film_code: currentFilmCode, car: currentCar, method: navigator.share ? "sheet" : "copy" });
        var url = location.href;
        var car = CARS[currentCar] ? CARS[currentCar].name : "";
        if (navigator.share) {
          navigator.share({ title: document.title, text: filmText() + (car ? " on a " + car : ""), url: url })
            .catch(function () { /* the visitor closed the sheet */ });
          return;
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(shareDone, function () { copyFallback(url); });
          return;
        }
        copyFallback(url);
      });
    }
  }

  var demoStore;
  try { demoStore = window.sessionStorage; } catch (err) { demoStore = null; }
  if (heroCar && !prefersReduced && (!demoStore || !demoStore.getItem("zw-demo"))) {
    var clickChip = function (film) {
      var chip = document.querySelector('[data-set-film="' + film + '"]');
      if (!chip) return;
      demoActive = true;
      chip.click();
      demoActive = false;
    };
    var runFilmDemo = function () {
      if (demoTouched || document.hidden) return;
      if (demoStore) demoStore.setItem("zw-demo", "1");
      // Electric Coral, not the old light blue: the biggest before/after delta
      // off the iridescent default, and it sits in the class tab that is already
      // open - the demo shows the car changing, not the tab strip jumping.
      clickChip("coral");
      chipWave();
      setTimeout(function () { if (!demoTouched) clickChip("shift"); }, 3000);
    };
    var visualizerSection = heroCar.closest && heroCar.closest(".visualizer");
    if (visualizerSection && "IntersectionObserver" in window) {
      var demoIO = new IntersectionObserver(function (entries) {
        if (!entries[0].isIntersecting) return;
        demoIO.disconnect();
        setTimeout(runFilmDemo, 450);
      }, { threshold: 0.35 });
      demoIO.observe(visualizerSection);
    } else {
      setTimeout(runFilmDemo, 900);
    }
  }

  /* ---- Scroll reveals: hide only below-fold elements, un-hide as they arrive ---- */
  if (!prefersReduced && "IntersectionObserver" in window) {
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.remove("will-reveal");
          io.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.05 }
    );
    document.querySelectorAll(".reveal").forEach(function (el) {
      if (el.getBoundingClientRect().top > window.innerHeight) {
        el.classList.add("will-reveal");
        io.observe(el);
      }
    });
  }

  /* ---- Consult form: build a prefilled WhatsApp message from the fields.
     Without JS the form's GET action still lands the visitor on the studio's WhatsApp chat. ---- */
  var form = document.getElementById("consult-form");
  if (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      // With an upload endpoint configured quote-form.js owns the primary
      // button and posts the request directly; this handler then serves only
      // the explicit "send it in WhatsApp instead" button.
      var submitter = e.submitter || document.activeElement;
      if (form.classList.contains("form--direct") && !(submitter && submitter.id === "form-wa")) return;
      var v = function (id) {
        var el = document.getElementById(id);
        return el && el.value ? el.value.trim() : "";
      };
      // Service goes out as "visible label (stable-key)": the label reads in
      // whatever language the visitor used, the key stays the same across all
      // five, so requests can still be counted and sorted by service.
      var service = function () {
        var el = document.getElementById("f-service");
        var opt = el && el.selectedOptions ? el.selectedOptions[0] : null;
        if (!opt) return v("f-service");
        var text = opt.textContent.trim();
        return opt.value ? text + " (" + opt.value + ")" : text;
      };
      var paintLabel = function () {
        var el = document.getElementById("f-paint");
        var opt = el && el.selectedOptions ? el.selectedOptions[0] : null;
        return opt && opt.value ? opt.textContent.trim() : "";
      };
      var prefLabel = function () {
        var picked = form.querySelector('input[name="contact-pref"]:checked');
        if (!picked) return "";
        var label = picked.closest("label");
        return label ? label.textContent.trim() : picked.value;
      };
      var esForm = (document.documentElement.lang || "en").slice(0, 2) === "es";
      var lines = [
        esForm ? "Solicitud de inspección en persona de Zap Wrap Naples" : "In-person inspection request from Zap Wrap Naples",
        (esForm ? "Auto: " : "Car: ") + v("f-car"),
        (esForm ? "Servicio: " : "Service: ") + service(),
        v("f-finish") ? (esForm ? "Acabado: " : "Preferred finish: ") + v("f-finish") : "",
        paintLabel() ? (esForm ? "Estado de la pintura: " : "Paint condition: ") + paintLabel() : "",
        prefLabel() ? (esForm ? "Prefiero respuesta por: " : "Reply preference: ") + prefLabel() : "",
        v("f-notes") ? (esForm ? "Notas: " : "Notes: ") + v("f-notes") : ""
      ].filter(Boolean);
      var source = zwSourceLabel(window.zwAttribution());
      lines.push("Page: " + window.location.pathname);
      if (source) lines.push("Source: " + source);
      // Same tab, not window.open: the in-app browsers of Instagram and TikTok
      // block popups, and a blocked popup drops the lead with nothing shown to
      // the visitor, who walks away sure the request was sent.
      window.location.href =
        "https://wa.me/12394065533?text=" + encodeURIComponent(lines.join("\n"));
    });
  }

  /* ---- Compact menu on every screen. The panel is display:none when closed
     so its links stay out of the tab order instead of remaining invisibly
     focusable. ---- */
  var burger = document.getElementById("nav-burger");
  var navLinks = document.getElementById("nav-links");
  if (burger && navLinks) {
    var setMenu = function (open) {
      burger.setAttribute("aria-expanded", open ? "true" : "false");
      navLinks.classList.toggle("is-open", open);
    };
    var closeMenu = function (refocus) {
      if (burger.getAttribute("aria-expanded") !== "true") return;
      setMenu(false);
      if (refocus) burger.focus();
    };

    burger.addEventListener("click", function () {
      setMenu(burger.getAttribute("aria-expanded") !== "true");
    });
    // Tapping a link navigates to the anchor: leaving the panel open would
    // cover the section the visitor just asked for.
    navLinks.addEventListener("click", function (e) {
      if (e.target.closest("a")) closeMenu(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeMenu(true);
    });
    document.addEventListener("click", function (e) {
      if (!navLinks.contains(e.target) && !burger.contains(e.target)) closeMenu(false);
    });
  }

  /* ---- Nav border once the hero is scrolled past a touch ---- */
  var nav = document.getElementById("nav");
  if (nav) {
    var onScroll = function () {
      nav.setAttribute("data-scrolled", window.scrollY > 24 ? "true" : "false");
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  /* ---- v28: shine sweep over the WRAP word, once ---- */
  var heroEm = document.querySelector(".hero__h em");
  if (heroEm && !prefersReduced) {
    setTimeout(function () {
      heroEm.classList.add("is-shine");
      heroEm.addEventListener("animationend", function () { heroEm.classList.remove("is-shine"); }, { once: true });
    }, 1400);
  }

  /* ---- v28: reviews wake up - score rolls, stars light one by one ---- */
  var revScore = document.getElementById("rev-score");
  var revStars = document.getElementById("rev-stars");
  if (revScore && revStars && "IntersectionObserver" in window) {
    var revDone = false;
    var revIO = new IntersectionObserver(function (entries) {
      if (revDone || !entries[0].isIntersecting) return;
      revDone = true;
      revIO.disconnect();
      var stars = revStars.querySelectorAll("span");
      if (prefersReduced) {
        stars.forEach(function (s) { s.classList.add("is-lit"); });
        return;
      }
      var t0 = null;
      var roll = function (ts) {
        if (!t0) t0 = ts;
        var p = Math.min((ts - t0) / 900, 1);
        revScore.textContent = (5 * (1 - Math.pow(1 - p, 3))).toFixed(1);
        if (p < 1) requestAnimationFrame(roll);
      };
      requestAnimationFrame(roll);
      stars.forEach(function (s, i) {
        setTimeout(function () { s.classList.add("is-lit"); }, 300 + i * 120);
      });
    }, { threshold: 0.4 });
    revIO.observe(revStars);
  }

  /* ---- The build button jumps into the visualizer. ---- */
  var applyFilm = function (film) {
    var target = document.querySelector("#visualizer .hero__car");
    if (!target) return;
    target.scrollIntoView({ behavior: prefersReduced ? "auto" : "smooth", block: "center" });
    setTimeout(function () {
      var chip = document.querySelector('[data-set-film="' + film + '"]');
      if (chip) chip.click();
    }, prefersReduced ? 100 : 650);
  };
  var tryBuild = document.getElementById("try-build-film");
  if (tryBuild) tryBuild.addEventListener("click", function () { applyFilm("graphite"); });

  /* ---- v28: before/after shutter ---- */
  var baStage = document.getElementById("ba-stage");
  var baRange = document.getElementById("ba-range");
  if (baStage && baRange) {
    baRange.addEventListener("input", function () {
      baStage.style.setProperty("--cut", baRange.value + "%");
    });
  }

  /* ---- v44: one-shot intro on the shutter - the film wipes ON as the block
     arrives on screen, so it reads as a live control, not a static photo.
     The user's hand always wins: any input cancels the flight. ---- */
  if (baStage && baRange && !prefersReduced && "IntersectionObserver" in window) {
    var baTouched = false;
    baRange.addEventListener("input", function () { baTouched = true; }, { once: true });
    /* park the shutter almost-closed until the intro runs; if it never runs
       (no scroll that far), the almost-closed frame still reads correctly */
    baStage.style.setProperty("--cut", "96%");
    baRange.value = 96;
    var baIO = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      baIO.disconnect();
      if (baTouched) return;
      var t0 = null;
      var wipe = function (ts) {
        if (baTouched) return;
        if (!t0) t0 = ts;
        var p = Math.min((ts - t0) / 1100, 1);
        var eased = 1 - Math.pow(1 - p, 4);
        var cut = 96 + (50 - 96) * eased;
        baStage.style.setProperty("--cut", cut + "%");
        baRange.value = cut;
        if (p < 1) requestAnimationFrame(wipe);
      };
      requestAnimationFrame(wipe);
    }, { threshold: 0.45 });
    baIO.observe(baStage);
  }

  /* ---- v44: phones fold the FAQ to the first five; one tap un-folds.
     The fold styles live behind a max-width media query, so the class is
     inert on desktop even if a rotation carries it across the breakpoint. ---- */
  var faqSection = document.querySelector(".faq");
  var faqMore = document.getElementById("faq-more");
  if (faqSection && faqMore) {
    if (window.matchMedia("(max-width: 720px)").matches) faqSection.classList.add("is-folded");
    faqMore.addEventListener("click", function () { faqSection.classList.remove("is-folded"); });
  }

  /* ---- v44: quick-contact bar - on once the hero scrolls away, off while
     the booking or service contact section is on screen. Those sections have
     the same channels; the bar would cover them. Desktop never shows it. ---- */
  var mbar = document.getElementById("mbar");
  var heroSection = document.querySelector(".hero, .sp-hero");
  var visualizerForBar = document.getElementById("visualizer");
  var bookSection = document.getElementById("book") || document.querySelector(".sp-cta");
  if (mbar && heroSection && "IntersectionObserver" in window) {
    var mbarHeroGone = false;
    var mbarVisualizerHere = false;
    var mbarBookHere = false;
    /* v45: the consent card and this bar share the bottom edge, and consent
       sits higher (z-index 120 vs 60) - the bar would light up unclickable
       underneath it. Consent wins; the bar joins after Accept/Decline. */
    var mbarConsent = document.getElementById("consent");
    var mbarSync = function () {
      var consentOpen = !!(mbarConsent && !mbarConsent.hidden);
      mbar.classList.toggle("is-on", mbarHeroGone && !mbarVisualizerHere && !mbarBookHere && !consentOpen);
    };
    document.addEventListener("zw:consent", mbarSync);
    var mbarHeroIO = new IntersectionObserver(function (entries) {
      mbarHeroGone = !entries[0].isIntersecting;
      mbarSync();
    }, { rootMargin: "80px 0px 0px" });
    mbarHeroIO.observe(heroSection);
    if (visualizerForBar) {
      var mbarVisualizerIO = new IntersectionObserver(function (entries) {
        mbarVisualizerHere = entries[0].isIntersecting;
        mbarSync();
      }, { threshold: 0.08 });
      mbarVisualizerIO.observe(visualizerForBar);
    }
    if (bookSection) {
      var mbarBookIO = new IntersectionObserver(function (entries) {
        mbarBookHere = entries[0].isIntersecting;
        mbarSync();
      }, { threshold: 0.12 });
      mbarBookIO.observe(bookSection);
    }
  }

  /* Catalog picks are form state, not separate indexable pages. A fragment
     carries the selected film without producing thousands of crawl URLs.
     Published query links still work, and ad attribution stays in search. */
  /* zw-book-prefill:start */
  function zwBookPrefill(search, hash, key) {
    var fragment = /^#book\?/.test(hash || "") ? new URLSearchParams(hash.slice(6)) : null;
    return (fragment && fragment.get(key)) || new URLSearchParams(search || "").get(key);
  }
  /* zw-book-prefill:end */
  if (/^#book\?/.test(location.hash)) {
    var bookTarget = document.getElementById("book");
    if (bookTarget) requestAnimationFrame(function () {
      bookTarget.scrollIntoView({ block: "start", behavior: "auto" });
    });
  }

  /* ---- Service pages link in with ?service=..., so the form opens on the
     right option instead of making the visitor pick it twice ---- */
  (function () {
    var sel = document.getElementById("f-service");
    if (!sel) return;
    var wanted = null;
    try { wanted = zwBookPrefill(location.search, location.hash, "service"); } catch (e) { return; }
    if (!wanted) return;
    var match = Array.prototype.filter.call(sel.options, function (o) { return o.value === wanted; })[0];
    if (!match) return;
    sel.value = wanted;
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  })();

  /* ---- A build card links in with the film it used, so the finish field
     arrives filled in. The visitor can still overwrite it. ---- */
  (function () {
    var finish = document.getElementById("f-finish");
    if (!finish || finish.value) return;
    var film = null;
    try { film = zwBookPrefill(location.search, location.hash, "film"); } catch (e) { return; }
    if (!film) return;
    finish.value = film.slice(0, 240);   // room for the film plus two kept picks
    finish.dataset.manual = "true";
  })();
  (function () {
    var carField = document.getElementById("f-car");
    if (!carField || carField.value) return;
    var vehicle = null;
    try { vehicle = zwBookPrefill(location.search, location.hash, "vehicle"); } catch (e) { return; }
    if (!vehicle) return;
    carField.value = vehicle.slice(0, 120);
    carField.dataset.manual = "true";
  })();
  /* "See these films in person" arrives with visit=1: say so in the notes, in
     the page language, so the studio reads it as a sample visit and not a quote */
  (function () {
    var notes = document.getElementById("f-notes");
    var text = document.getElementById("visit-note");
    if (!notes || !text || notes.value) return;
    var visit = null;
    try { visit = zwBookPrefill(location.search, location.hash, "visit"); } catch (e) { return; }
    if (visit !== "1") return;
    notes.value = text.textContent.trim();
    notes.dispatchEvent(new Event("input", { bubbles: true }));
  })();

  /* ---- Visualizer: paint the car with any film in the catalog ----
     The picker keeps the popular films as one-tap buttons. Everything else
     lives behind a search that loads data/films.json on first use, so the
     page does not carry 160 KB of colours nobody opened. ---- */
  (function () {
    var box = document.getElementById("allfilms");
    var car = document.querySelector(".car");
    if (!box || !car) return;
    var q = document.getElementById("allfilms-q");
    var brandSel = document.getElementById("allfilms-brand");
    var finishSel = document.getElementById("allfilms-finish");
    var out = document.getElementById("allfilms-results");
    var status = document.getElementById("allfilms-status");
    var nameOut = document.getElementById("film-selection-name");
    var codeOut = document.getElementById("film-selection-code");
    var effectOut = document.getElementById("film-selection-effect");
    var paintOut = document.getElementById("film-selection-paint");
    var LIMIT = 24;
    var films = null, loading = false;

    var luminance = function (hex) {
      var h = (hex || "").replace("#", "");
      if (h.length !== 6) return 0.5;
      var c = [0, 2, 4].map(function (i) { return parseInt(h.slice(i, i + 2), 16) / 255; });
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    /* A light film multiplied over a white template loses the factory shading,
       so bright colours bring the car photo back as a shading pass. Same
       mechanism the hand-tuned films use, just computed. */
    var shadeFor = function (hex) {
      var L = luminance(hex);
      if (L < 0.45) return 0;
      return Math.min(0.66, (L - 0.45) / 0.55 * 0.66).toFixed(2);
    };

    /* 56 films are hand tuned in CSS, gradients and shading included. If the
       catalog pick is one of them, hand it to its own button: a measured
       gradient beats a sampled hex every time. */
    var curated = {};
    Array.prototype.forEach.call(document.querySelectorAll("[data-film-code]"), function (btn) {
      curated[(btn.getAttribute("data-film-code") || "").toUpperCase().replace(/\s+/g, " ").trim()] = btn;
    });
    var curatedFor = function (film) {
      var keys = [
        (film.brand + " " + film.code).toUpperCase(),
        (film.brand.split(" ")[0] + " " + film.code).toUpperCase(),
      ];
      for (var i = 0; i < keys.length; i++) if (curated[keys[i]]) return curated[keys[i]];
      return null;
    };

    /* A flip film with no measured sweep still must not read as flat paint.
       We rotate the sampled hue both ways to suggest the movement, and the
       caveat under the car says plainly that the real thing is confirmed on a
       physical sample. An honest approximation beats a lie in either direction. */
    var hexToHsl = function (hex) {
      var h = (hex || "").replace("#", "");
      if (h.length !== 6) return null;
      var r = parseInt(h.slice(0, 2), 16) / 255, g = parseInt(h.slice(2, 4), 16) / 255, b = parseInt(h.slice(4, 6), 16) / 255;
      var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, s = 0, hu = 0;
      if (mx !== mn) {
        var d = mx - mn;
        s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
        hu = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
        hu *= 60;
      }
      return [hu, s, l];
    };
    var sweepFrom = function (hex) {
      var hsl = hexToHsl(hex);
      if (!hsl) return null;
      var hu = hsl[0], s = Math.max(0.35, hsl[1]), l = Math.min(0.62, Math.max(0.22, hsl[2]));
      var at = function (dh, dl) {
        return "hsl(" + ((hu + dh + 360) % 360).toFixed(0) + " " + (s * 100).toFixed(0) + "% " + ((l + dl) * 100).toFixed(0) + "%)";
      };
      return "linear-gradient(115deg, " + at(-38, -0.06) + " 6%, " + at(0, 0.04) + " 48%, " + at(46, -0.02) + " 92%)";
    };

    var filmCss = function (film) {
      return film.stops && film.stops.length > 1
        ? "linear-gradient(115deg, " + film.stops.join(", ") + ")"
        : (film.finish === "color-shift" && sweepFrom(film.hex)) || film.hex || "#6c6f75";
    };
    var paint = function (film) {
      var hand = curatedFor(film);
      if (hand) {
        var handNote = document.getElementById("film-shift-note");
        if (handNote) handNote.hidden = true;   // a hand-tuned film needs no caveat
        hand.click();
        return;
      }
      var value = filmCss(film);
      var light = film.stops && film.stops.length ? film.stops[0] : film.hex;
      car.style.setProperty("--film-next", value);
      car.style.setProperty("--shade-amt-next", shadeFor(light));
      // the car's animation hooks speak "shift", the catalog says "color-shift"
      var effect = film.finish === "color-shift" ? "shift" : (film.finish || "");
      car.setAttribute("data-effect", film.stops ? "shift" : effect);
      if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        car.style.setProperty("--film", value);
        car.style.setProperty("--shade-amt", shadeFor(light));
        car.setAttribute("data-film", "custom");
      } else {
        car.setAttribute("data-film-next", "custom");
        car.classList.add("is-wiping");
      }
      if (nameOut) { nameOut.removeAttribute("data-i18n"); nameOut.textContent = film.name; }
      if (codeOut) codeOut.textContent = film.brand + " " + film.code;
      if (effectOut) {
        effectOut.removeAttribute("data-i18n");
        effectOut.textContent = film.finish ? film.finish.replace("-", " ") : "color";
      }
      if (paintOut) {
        paintOut.className = "film-selection__paint";
        paintOut.style.background = value;
      }
      // the tile handlers and this one share the same name/code, so the WhatsApp
      // text, the form links and the address all follow a catalog film too
      currentFilmName = film.name;
      currentFilmCode = film.brand + " " + film.code;
      currentFilmTile = null;
      currentFilmCss = value;
      currentCatalogFilm = film;
      demoTouched = true;
      updateCtaLink();
      syncBuild();
      trackFilm("catalog", film.finish);
      var finish = document.getElementById("f-finish");
      if (finish) { finish.value = film.brand + " " + film.name + " (" + film.code + ")"; finish.dataset.manual = "true"; }
      // a flip film we have no measured sweep for gets an honest caveat
      var shiftNote = document.getElementById("film-shift-note");
      if (shiftNote) shiftNote.hidden = !(film.finish === "color-shift" && !film.stops);
    };

    var render = function () {
      if (!films) return;
      var term = (q.value || "").trim().toLowerCase();
      var brand = brandSel.value, finish = finishSel.value;
      if (!term && !brand && !finish) {
        out.textContent = "";
        status.textContent = status.getAttribute("data-empty") || "Start typing, or pick a brand, to see colors here.";
        return;
      }
      var hits = films.filter(function (f) {
        return (!brand || f.brand === brand) &&
               (!finish || f.finish === finish) &&
               (!term || matchesAll(f.name + " " + f.code + " " + f.brand + " " + (f.finish || ""), searchTerms(term)));
      });
      out.textContent = "";
      hits.slice(0, LIMIT).forEach(function (f) {
        var li = document.createElement("li");
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "allfilms__pick";
        var chip = document.createElement("span");
        chip.className = "allfilms__chip" + (f.stops ? " allfilms__chip--shift" : "");
        if (f.stops) chip.style.setProperty("--sweep", "linear-gradient(115deg, " + f.stops.join(", ") + ")");
        else chip.style.setProperty("--chip", f.hex || "#4a4d52");
        var label = document.createElement("span");
        label.className = "allfilms__label";
        label.textContent = f.name;
        var code = document.createElement("span");
        code.className = "allfilms__code";
        code.textContent = f.brand + " " + f.code;
        btn.appendChild(chip); btn.appendChild(label); btn.appendChild(code);
        btn.addEventListener("click", function () { paint(f); });
        li.appendChild(btn);
        out.appendChild(li);
      });
      status.textContent = hits.length > LIMIT
        ? "Showing " + LIMIT + " of " + hits.length + " colors. Keep typing to narrow it down."
        : hits.length + " " + colorWord(hits.length);
    };

    var load = function () {
      if (films || loading) return;
      loading = true;
      status.textContent = "Loading the catalog\u2026";
      fetch("/data/films.json").then(function (r) { return r.json(); }).then(function (data) {
        films = data.films || [];
        [["brand", brandSel], ["finish", finishSel]].forEach(function (pair) {
          var values = [];
          films.forEach(function (f) { if (f[pair[0]] && values.indexOf(f[pair[0]]) === -1) values.push(f[pair[0]]); });
          values.sort().forEach(function (v) {
            var o = document.createElement("option");
            o.value = v;
            o.textContent = v.replace("-", " ");
            pair[1].appendChild(o);
          });
        });
        status.setAttribute("data-empty", status.textContent = "Start typing, or pick a brand, to see colors here.");
        render();
        // picks that arrived in a link by code get their catalog record now;
        // a code the catalog does not know is dropped
        picks = picks.map(function (p) {
          if (!p.pending) return p;
          var hit = null;
          films.forEach(function (f) { if (!hit && (f.brand + " " + f.code).toUpperCase() === p.code) hit = f; });
          return hit ? { code: hit.brand + " " + hit.code, name: hit.name, tile: null, css: filmCss(hit), film: hit } : null;
        }).filter(Boolean);
        updateCtaLink();   // redraws the picks and puts them into the links
        if (!pendingWrap) syncBuild();   // with a pending film, finishRestore below does it
        if (pendingWrap) {
          var wanted = pendingWrap, found = null;
          films.forEach(function (f) {
            if (!found && (f.brand + " " + f.code).toUpperCase() === wanted) found = f;
          });
          if (found) paint(found);
          finishRestore();
        }
      }).catch(function () {
        finishRestore();
        status.textContent = "The catalog did not load. Call the studio and we will go through colors together.";
      });
    };

    box.classList.add("is-headerdriven");
    box.addEventListener("toggle", function () { if (box.open) load(); });
    // the catalog is opened from the picker header, so the panel itself needs
    // no second heading of its own
    var toggle = document.getElementById("allfilms-toggle");
    if (toggle) {
      toggle.addEventListener("click", function () {
        box.classList.add("is-headerdriven");   // its own summary is redundant now
        box.open = !box.open;
        toggle.setAttribute("aria-expanded", box.open ? "true" : "false");
        if (box.open && q) q.focus();
      });
    }
    var timer = null;
    q.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(render, 120); });
    brandSel.addEventListener("change", render);
    finishSel.addEventListener("change", render);
    catalogApi = { paint: paint, css: filmCss };
    // a shared link named a catalog film, or kept one as a pick
    if (pendingWrap || picks.some(function (p) { return p.pending; })) load();
  })();

  /* ---- Tilt: the viewing angle drives the flip ----
     A colour-shift film changes with the angle you look from. On a phone the
     device orientation sensor stands in for walking around the car: tilt left
     and right and the sweep follows. On desktop the mouse over the car does the
     same job. iPhone only hands the sensor over after a tap, hence the button.
     While no reading arrives for a few seconds the timer sweep takes over again. */
  (function () {
    var car = document.querySelector(".car");
    var btn = document.getElementById("tilt-btn");
    if (!car) return;
    var coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    var target = 50, shown = 50, raf = null, idleTimer = null, active = false;
    var RANGE = 28;   // degrees of tilt that cover the whole sweep

    var paint = function () {
      raf = null;
      shown += (target - shown) * 0.18;
      car.style.setProperty("--tilt-pos", shown.toFixed(1) + "%");
      if (Math.abs(target - shown) > 0.2) raf = requestAnimationFrame(paint);
    };
    var setPos = function (pct) {
      target = Math.max(8, Math.min(92, pct));
      if (!active) { active = true; car.setAttribute("data-tilt", "on"); }
      if (!raf) raf = requestAnimationFrame(paint);
      clearTimeout(idleTimer);
      idleTimer = setTimeout(function () {
        active = false;
        car.removeAttribute("data-tilt");   // hands the sweep back to the timer
      }, 4000);
    };

    var onOrientation = function (e) {
      // portrait: gamma is left/right roll; landscape: beta plays that role
      var landscape = Math.abs(window.orientation || 0) === 90 ||
        (screen.orientation && /landscape/.test(screen.orientation.type));
      var angle = landscape ? e.beta : e.gamma;
      if (angle == null) return;
      var clamped = Math.max(-RANGE, Math.min(RANGE, angle));
      setPos(50 + (clamped / RANGE) * 42);
    };

    var startSensor = function () {
      window.addEventListener("deviceorientation", onOrientation, { passive: true });
      if (btn) btn.hidden = true;
    };

    if (coarse && window.DeviceOrientationEvent) {
      if (typeof DeviceOrientationEvent.requestPermission === "function") {
        // iOS: the sensor is gated behind a user gesture
        if (btn) {
          btn.hidden = false;
          btn.classList.add("is-offered");
          btn.addEventListener("click", function () {
            DeviceOrientationEvent.requestPermission().then(function (state) {
              if (state === "granted") startSensor();
              else btn.hidden = true;
            }).catch(function () { btn.hidden = true; });
          });
        }
      } else {
        startSensor();
      }
    } else if (!coarse) {
      // desktop: the pointer over the car is the viewing angle
      car.addEventListener("pointermove", function (e) {
        var r = car.getBoundingClientRect();
        if (!r.width) return;
        setPos(8 + ((e.clientX - r.left) / r.width) * 84);
      }, { passive: true });
    }
  })();

  /* ---- /films: search and filter 1000+ colours entirely client-side.
     Cards are already in the DOM, so this only toggles [hidden]: no fetch,
     no re-render, and the page works for a crawler with JS switched off. ---- */
  (function () {
    var grid = document.getElementById("films-grid");
    if (!grid) return;
    var cards = Array.prototype.slice.call(grid.children);
    var search = document.getElementById("film-search");
    var count = document.getElementById("film-count");
    var empty = document.getElementById("films-empty");
    var brandTabs = Array.prototype.slice.call(document.querySelectorAll("[data-brand-filter]"));
    var finishTabs = Array.prototype.slice.call(document.querySelectorAll("[data-finish-filter]"));
    var state = { brand: "all", finish: "all", q: "" };

    var sync = function () {
      if (!history.replaceState) return;
      try {
        var sp = new URLSearchParams(location.search);
        ["brand", "finish", "q"].forEach(function (k) {
          if (state[k] && state[k] !== "all") sp.set(k, state[k]); else sp.delete(k);
        });
        var qs = sp.toString();
        history.replaceState(null, "", location.pathname + (qs ? "?" + qs : ""));
      } catch (e) { /* sandboxed */ }
    };

    var apply = function (push) {
      var shown = 0;
      var terms = searchTerms(state.q);
      for (var i = 0; i < cards.length; i++) {
        var card = cards[i];
        var ok = (state.brand === "all" || card.getAttribute("data-brand") === state.brand) &&
                 (state.finish === "all" || card.getAttribute("data-finish") === state.finish) &&
                 (!terms.length || matchesAll(card.getAttribute("data-find") + " " + card.getAttribute("data-finish"), terms));
        card.hidden = !ok;
        if (ok) shown++;
      }
      if (count) count.textContent = shown + " " + colorWord(shown);
      if (empty) empty.hidden = shown !== 0;
      if (push) sync();
    };

    var bind = function (tabs, key) {
      tabs.forEach(function (tab) {
        tab.addEventListener("click", function () {
          state[key] = tab.getAttribute("data-" + key + "-filter");
          tabs.forEach(function (t) {
            var on = t === tab;
            t.classList.toggle("is-on", on);
            t.setAttribute("aria-pressed", on ? "true" : "false");
          });
          apply(true);
        });
      });
    };
    bind(brandTabs, "brand");
    bind(finishTabs, "finish");

    if (search) {
      var timer = null;
      search.addEventListener("input", function () {
        state.q = search.value;
        clearTimeout(timer);
        timer = setTimeout(function () { apply(true); }, 120);
      });
    }

    try {
      var sp = new URLSearchParams(location.search);
      ["brand", "finish", "q"].forEach(function (k) { if (sp.get(k)) state[k] = sp.get(k); });
    } catch (e) { /* ignore */ }
    if (state.q && search) search.value = state.q;
    [[brandTabs, "brand"], [finishTabs, "finish"]].forEach(function (pair) {
      pair[0].forEach(function (t) {
        var on = t.getAttribute("data-" + pair[1] + "-filter") === state[pair[1]];
        t.classList.toggle("is-on", on);
        t.setAttribute("aria-pressed", on ? "true" : "false");
      });
    });
    if (state.brand !== "all" || state.finish !== "all" || state.q) apply(false);
  })();

  /* ---- /work: filter the grid and mirror the choice in ?type= ---- */
  (function () {
    var grid = document.getElementById("work-grid");
    if (!grid) return;
    var tabs = Array.prototype.slice.call(document.querySelectorAll(".work__tab"));
    var cards = Array.prototype.slice.call(grid.querySelectorAll(".work__card"));
    var show = function (key, push) {
      cards.forEach(function (card) {
        var cats = (card.getAttribute("data-cats") || "").split(" ");
        card.hidden = key !== "all" && cats.indexOf(key) === -1;
      });
      tabs.forEach(function (tab) {
        var on = tab.getAttribute("data-filter") === key;
        tab.classList.toggle("is-on", on);
        tab.setAttribute("aria-pressed", on ? "true" : "false");
      });
      if (!push || !history.replaceState) return;
      try {
        var sp = new URLSearchParams(location.search);
        if (key === "all") sp.delete("type"); else sp.set("type", key);
        var qs = sp.toString();
        history.replaceState(null, "", location.pathname + (qs ? "?" + qs : ""));
      } catch (e) { /* sandboxed */ }
    };
    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () { show(tab.getAttribute("data-filter"), true); });
    });
    var initial = null;
    try { initial = new URLSearchParams(location.search).get("type"); } catch (e) { /* ignore */ }
    if (initial && tabs.some(function (t) { return t.getAttribute("data-filter") === initial; })) show(initial, false);
  })();

  /* ---- v28: the submit button charges as required fields fill ---- */
  var form = document.getElementById("consult-form");
  var submitBtn = form && form.querySelector(".form__submit");
  if (form && submitBtn) {
    var reqFields = Array.prototype.slice.call(form.querySelectorAll("[required]"));
    var wasReady = false;
    var charge = function () {
      var ok = reqFields.filter(function (f) { return f.value && f.checkValidity(); }).length;
      var ready = ok === reqFields.length;
      submitBtn.classList.toggle("is-charging", !ready);
      // 0-1 scale for the bar's scaleX transform (CSS animates transform, not width)
      submitBtn.style.setProperty("--fill", (ok / reqFields.length).toFixed(3));
      if (ready && !wasReady) {
        submitBtn.classList.add("is-ready");
        submitBtn.addEventListener("animationend", function () { submitBtn.classList.remove("is-ready"); }, { once: true });
      }
      wasReady = ready;
    };
    reqFields.forEach(function (f) {
      f.addEventListener("input", charge);
      f.addEventListener("change", charge);
    });
    charge();
  }

  /* ---- v28: headline variants, preview via ?hl=b|c (EN only; A stays default
     until analytics can judge a real split) ---- */
  var HEADLINES = {
    b: ["A new color.", "Without a full", "<em>repaint.</em>"],
    c: ["Owner quoted.", "<em>Owner</em> prepped.", "Owner installed."]
  };
  var hlKey = (location.search.match(/[?&]hl=([bc])/) || [])[1];
  var langNow = null;
  try { langNow = window.localStorage.getItem("zw-lang"); } catch (err) { langNow = null; }
  if (hlKey && HEADLINES[hlKey] && (!langNow || langNow === "en")) {
    document.querySelectorAll(".hero__line").forEach(function (line, i) {
      if (HEADLINES[hlKey][i]) line.innerHTML = HEADLINES[hlKey][i];
    });
  }

  /* ---- v28: stamp the tagline as it passes center ---- */
  var hotSpans = document.querySelectorAll(".ticker__hot");
  if (hotSpans.length && !prefersReduced) {
    var hotState = [];
    hotSpans.forEach(function () { hotState.push(false); });
    setInterval(function () {
      if (document.hidden) return;
      var mid = window.innerWidth / 2;
      hotSpans.forEach(function (s, i) {
        var r = s.getBoundingClientRect();
        if (r.bottom < 0 || r.top > window.innerHeight) return;
        var inZone = Math.abs((r.left + r.right) / 2 - mid) < 90;
        if (inZone && !hotState[i]) {
          s.classList.add("is-stamp");
          s.addEventListener("animationend", function () { s.classList.remove("is-stamp"); }, { once: true });
        }
        hotState[i] = inZone;
      });
    }, 250);
  }

  /* ---- v28: exit-intent bar, desktop, once per session ---- */
  var exitbar = document.getElementById("exitbar");
  if (exitbar && window.matchMedia("(min-width: 721px) and (pointer: fine)").matches) {
    var exitStore;
    try { exitStore = window.sessionStorage; } catch (err) { exitStore = null; }
    if (!exitStore || !exitStore.getItem("zw-exit")) {
      var onExit = function (e) {
        if (e.clientY > 8 || e.relatedTarget) return;
        document.removeEventListener("mouseout", onExit);
        if (exitStore) exitStore.setItem("zw-exit", "1");
        exitbar.hidden = false;
        void exitbar.offsetWidth;
        exitbar.classList.add("is-in");
      };
      document.addEventListener("mouseout", onExit);
      exitbar.querySelector(".exitbar__close").addEventListener("click", function () {
        exitbar.classList.remove("is-in");
        setTimeout(function () { exitbar.hidden = true; }, 500);
      });
    }
  }

  /* v44: the floating FAB stack is retired - the .mbar quick-contact bar
     (wired above) carries the same three channels with labels. */

  /* ---- Gallery lightbox: an accessible modal dialog ----
     Keyboard: Enter/Space opens a photo, Esc closes, arrows page through, Tab is
     trapped inside the dialog. The rest of the page is made inert while it is up,
     and focus returns to the photo that opened it. Progressive enhancement: with
     no JS the photos stay plain images, so the buttons never exist without a
     working handler behind them. */
  var shots = Array.prototype.slice.call(document.querySelectorAll(".build__shot img"));
  if (shots.length) {
    var lb = document.createElement("div");
    lb.className = "lightbox";
    lb.setAttribute("role", "dialog");
    lb.setAttribute("aria-modal", "true");
    lb.setAttribute("aria-label", "Latest build photo viewer");
    lb.innerHTML =
      '<img alt="" decoding="async" />' +
      '<button class="lightbox__btn lightbox__close" type="button" aria-label="Close photo viewer">&#10005;</button>' +
      '<button class="lightbox__btn lightbox__prev" type="button" aria-label="Previous photo">&#8249;</button>' +
      '<button class="lightbox__btn lightbox__next" type="button" aria-label="Next photo">&#8250;</button>' +
      /* v45: frame counter + caption; aria-hidden because the img alt already
         carries the same words for screen readers */
      '<p class="lightbox__meta" aria-hidden="true"><span class="lightbox__count"></span><span class="lightbox__cap"></span></p>';
    document.body.appendChild(lb);
    var lbImg = lb.querySelector("img");
    var lbCount = lb.querySelector(".lightbox__count");
    var lbCap = lb.querySelector(".lightbox__cap");
    var lbIdx = 0;
    var lbOpener = null;   // the photo to hand focus back to on close
    var lbInerted = [];    // background elements we froze while the dialog is open
    var lbShow = function (i) {
      lbIdx = (i + shots.length) % shots.length;
      // data-full, а не currentSrc: с srcset браузер выбирает для сетки
      // уменьшенный вариант, и лайтбокс открывал бы мелкую картинку.
      var shot = shots[lbIdx];
      lbImg.src = siteAsset(shot.getAttribute("data-full") || shot.currentSrc || shot.src);
      lbImg.alt = shots[lbIdx].alt || "";
      if (lbCount) lbCount.textContent = (lbIdx + 1) + " / " + shots.length;
      if (lbCap) lbCap.textContent = shots[lbIdx].alt || "";
    };
    // Hide the rest of the page from the tab order and screen readers while the
    // dialog is up. inert also implies aria-hidden; the Tab trap below is the
    // fallback for browsers where inert is not yet supported.
    var setBackgroundInert = function (on) {
      if (on) {
        lbInerted = [];
        Array.prototype.forEach.call(document.body.children, function (el) {
          if (el === lb || el.hasAttribute("inert")) return;
          el.setAttribute("inert", "");
          lbInerted.push(el);
        });
      } else {
        lbInerted.forEach(function (el) { el.removeAttribute("inert"); });
        lbInerted = [];
      }
    };
    var lbOpen = function (i, opener) {
      lbOpener = opener || null;
      lbShow(i);
      lb.classList.add("is-open");
      document.body.style.overflow = "hidden";
      setBackgroundInert(true);
      lb.querySelector(".lightbox__close").focus();
    };
    var lbClose = function () {
      if (!lb.classList.contains("is-open")) return;
      lb.classList.remove("is-open");
      document.body.style.overflow = "";
      setBackgroundInert(false);
      if (lbOpener && typeof lbOpener.focus === "function") lbOpener.focus();
      lbOpener = null;
    };
    shots.forEach(function (img, i) {
      img.setAttribute("role", "button");
      img.setAttribute("tabindex", "0");
      if (!img.getAttribute("aria-label")) {
        img.setAttribute("aria-label", "Open photo" + (img.alt ? ": " + img.alt : ""));
      }
      img.addEventListener("click", function () { lbOpen(i, img); });
      img.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
          e.preventDefault();
          lbOpen(i, img);
        }
      });
    });
    lb.addEventListener("click", function (e) { if (e.target === lb) lbClose(); });
    lb.querySelector(".lightbox__close").addEventListener("click", lbClose);
    lb.querySelector(".lightbox__prev").addEventListener("click", function () { lbShow(lbIdx - 1); });
    lb.querySelector(".lightbox__next").addEventListener("click", function () { lbShow(lbIdx + 1); });
    document.addEventListener("keydown", function (e) {
      if (!lb.classList.contains("is-open")) return;
      if (e.key === "Escape") { lbClose(); return; }
      if (e.key === "ArrowLeft") { lbShow(lbIdx - 1); return; }
      if (e.key === "ArrowRight") { lbShow(lbIdx + 1); return; }
      if (e.key === "Tab") {
        var f = lb.querySelectorAll("button");
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        else if (!lb.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      }
    });
  }

  /* ---- Contact-intent signals go to Meta and GA4, and the same
     intents go to GA4 as one contact_intent event with a method param
     (phone / sms / whatsapp / messenger / whatsapp_form). GA4 creates its
     contact_click key event from contact_intent and copies the parameters.
     Keep that mapping stable and import only one of these events into Ads.
     These signals mean intent, not a received message or a booked job.
     Both are delegated on document, so links added later are covered
     and the same block works on any page that loads this file. Silent when a
     tracker is missing or blocked. ---- */
  var contactSent = {};
  // One intent per link: a double tap is not two events.
  var contactOnce = function (id) {
    var now = Date.now();
    if (now - (contactSent[id] || 0) < 1500) return false;
    contactSent[id] = now;
    return true;
  };
  var trackContact = function (pixelEvent, method, key) {
    if (!window.zwAnalyticsLoaded) return;
    if (!contactOnce(pixelEvent + "|" + key)) return;
    // Both trackers put the hit on the wire without touching the click:
    // no preventDefault, no delay. fbq is synchronous; gtag rides a beacon
    // so the hit survives the navigation to wa.me / m.me.
    if (typeof window.fbq === "function") window.fbq("track", pixelEvent);
    if (typeof window.gtag === "function") {
      window.gtag("event", "contact_intent", {
        method: method, link_url: key, transport_type: "beacon", send_to: "G-RLQ14CC2C8"
      });
    }
  };

  document.addEventListener("submit", function (e) {
    if (!e.target || e.target.id !== "consult-form") return;
    // the same form has two exits now: the studio inbox and WhatsApp
    var submitter = e.submitter || document.activeElement;
    var direct = e.target.classList.contains("form--direct") && !(submitter && submitter.id === "form-wa");
    trackContact("Contact", direct ? "site_form" : "whatsapp_form", "consult-form");
  }, true);

  document.addEventListener("click", function (e) {
    var link = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!link) return;
    var href = link.getAttribute("href") || "";
    var method = /^tel:/i.test(href) ? "phone"
      : /^sms:/i.test(href) ? "sms"
      : /^https?:\/\/(wa\.me|api\.whatsapp\.com)\//i.test(href) ? "whatsapp"
      : /^https?:\/\/m\.me\//i.test(href) ? "messenger"
      : null;
    if (!method) return;
    // Links inside the form (such as phone and SMS alternatives) are separate
    // intents. Its submit button is not a link and is tracked only on submit.
    trackContact("Contact", method, href);
    // After tracking, so link_url in analytics stays the plain link.
    if (method === "whatsapp") {
      var tagged = zwTagWhatsApp(href, zwSourceLabel(window.zwAttribution()));
      if (tagged !== href) link.setAttribute("href", tagged);
    }
  }, true);
})();

/* ---- Cookie notice. Analytics stays unloaded until Accept. ---- */
(function () {
  "use strict";
  var KEY = "zw-consent-v2";
  var bar = document.getElementById("consent");
  if (!bar) return;

  var stored = null;
  try {
    stored = window.localStorage.getItem(KEY);
    if (!stored && window.localStorage.getItem("zw-consent") === "deny") stored = "deny";
  } catch (e) {}
  if (stored === "allow" || stored === "deny") return;
  bar.hidden = false;

  function apply(choice) {
    try {
      window.localStorage.setItem(KEY, choice);
      window.localStorage.setItem("zw-consent", choice);
    } catch (e) {}
    window.zwConsent = choice;
    if (choice === "allow") {
      if (typeof window.zwLoadAnalytics === "function") window.zwLoadAnalytics();
    } else if (window.zwAnalyticsLoaded) {
      window.gtag("consent", "update", {
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
        analytics_storage: "denied"
      });
      if (typeof window.fbq === "function") window.fbq("consent", "revoke");
    }
    bar.hidden = true;
    /* v45: the quick-contact bar holds back while consent is open - tell it
       the way is clear now (listener lives in the mbar block above) */
    document.dispatchEvent(new CustomEvent("zw:consent"));
  }

  var ok = document.getElementById("consent-ok");
  var no = document.getElementById("consent-no");
  if (ok) ok.addEventListener("click", function () { apply("allow"); });
  if (no) no.addEventListener("click", function () { apply("deny"); });
})();

/* Live chat: the launcher is local; the external service starts on request. */
(function () {
  if (window.zwLiveChatInstalled || document.querySelector('script[data-zw-chat]')) return;
  var loader=document.createElement("script");
  loader.src="/live-chat.js?v=2";loader.defer=true;
  loader.setAttribute("data-zw-chat","");
  document.head.appendChild(loader);
})();
