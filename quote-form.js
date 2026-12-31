/* Zap Wrap Naples - quote form: direct send with photos.

   The site is static, so the request goes straight from the browser to a
   Supabase project: photos into a storage bucket, the request itself into an
   insert-only table. The key below is the public anon key, which is what that
   key is for; the table and bucket allow INSERT only, never SELECT, so nothing
   a visitor sends can be read back by another visitor.

   Clearing url or key drops the form back to its old behaviour: one button
   that opens WhatsApp with the request prefilled, no upload fields shown.
   Setup SQL: dev/supabase-quote-form.sql and dev/supabase-telegram-notify.sql */
(function () {
  "use strict";

  var CONFIG = {
    url: "https://tejxiacogeirwbdldcbp.supabase.co",
    key: "sb_publishable_aTEU4Gaf8O_wCkgt5mFiag_O0z-4yXB",   // publishable key: public by design, insert-only
    bucket: "quote-photos",
    table: "quote_requests"
  };

  var MAX_PHOTOS = 5;
  var MAX_SOURCE_BYTES = 25 * 1024 * 1024;  // refuse a 40 MP original outright
  var MAX_EDGE = 1600;                      // downscale: plenty for paint inspection
  var JPEG_QUALITY = 0.82;

  var form = document.getElementById("consult-form");
  if (!form) return;

  var strings = document.getElementById("form-strings");
  var t = function (key, fallback) {
    var el = strings ? strings.querySelector('[data-i18n="' + key + '"]') : null;
    return el ? el.textContent.trim() : (fallback || "");
  };

  var state = document.getElementById("form-state");
  var say = function (message, kind) {
    if (!state) return;
    state.textContent = message;
    state.classList.toggle("is-ok", kind === "ok");
    state.classList.toggle("is-err", kind === "err");
  };

  /* ---- WhatsApp-only mode: nothing to wire up, app.js already owns it ---- */
  if (!CONFIG.url || !CONFIG.key) return;
  form.classList.add("form--direct");
  // page-level flag: copy outside the form (cookie bar) can switch on it too
  document.documentElement.classList.add("zw-direct");

  var input = document.getElementById("f-photos");
  var list = document.getElementById("photos-list");
  var field = input ? input.closest(".field--photos") : null;
  var sendBtn = document.getElementById("form-send");
  var photos = [];   // { file, url } - url is an object URL for the preview

  // Appointment request pages intentionally do not reserve a calendar slot.
  // Put the visitor's preferred Naples-local date and time in the existing
  // notes field, which the studio already receives in its Telegram alert.
  var appointment = form.hasAttribute("data-appointment-request");
  var appointmentDate = document.getElementById("f-appointment-date");
  var appointmentTime = document.getElementById("f-appointment-time");
  function naplesNow() {
    try {
      var parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York", year: "numeric", month: "2-digit",
        day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
      }).formatToParts(new Date());
      var values = {};
      parts.forEach(function (part) { values[part.type] = part.value; });
      return values.year + "-" + values.month + "-" + values.day + "T" + values.hour + ":" + values.minute;
    } catch (err) { return ""; }
  }
  if (appointment) {
    if (appointmentDate && naplesNow()) appointmentDate.min = naplesNow().slice(0, 10);
    if (sendBtn) sendBtn.disabled = false; // no-JS visitor gets the phone alternative instead
  }
  function appointmentNotes() {
    var notes = value("f-notes");
    if (!appointment) return notes;
    var preferred = "Inspection requested for " + value("f-appointment-date") +
      " at " + value("f-appointment-time") + " (Naples / Eastern time; not confirmed).";
    return Array.from(preferred + (notes ? "\n" + notes : "")).slice(0, 2000).join("");
  }

  /* ---- Photos: downscale in the browser, so a phone on cell data sends
     400 KB instead of 6 MB and the studio still sees the panel clearly ---- */
  function shrink(file) {
    return new Promise(function (resolve) {
      if (!window.createImageBitmap || !window.HTMLCanvasElement) return resolve(file);
      createImageBitmap(file).then(function (bitmap) {
        var scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
        if (scale === 1 && file.size < 900 * 1024) { bitmap.close(); return resolve(file); }
        var canvas = document.createElement("canvas");
        canvas.width = Math.round(bitmap.width * scale);
        canvas.height = Math.round(bitmap.height * scale);
        canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        canvas.toBlob(function (blob) {
          resolve(blob && blob.size < file.size ? blob : file);
        }, "image/jpeg", JPEG_QUALITY);
      }).catch(function () {
        resolve(file);   // HEIC outside Safari, or a codec the browser will not decode
      });
    });
  }

  function countLabel() {
    if (!photos.length) return "";
    if (photos.length === 1) return t("f.msg.photos.one", "1 photo ready");
    return t("f.msg.photos.many", "{n} photos ready").replace("{n}", String(photos.length));
  }

  function draw() {
    if (!list) return;
    list.textContent = "";
    photos.forEach(function (photo, index) {
      var item = document.createElement("li");
      item.className = "photos__item";
      var img = document.createElement("img");
      img.className = "photos__thumb";
      img.src = photo.url;
      img.alt = "";
      img.width = 84;
      img.height = 84;
      var drop = document.createElement("button");
      drop.type = "button";
      drop.className = "photos__drop";
      drop.setAttribute("aria-label", t("f.msg.remove", "Remove photo"));
      drop.textContent = "×";
      drop.addEventListener("click", function () {
        URL.revokeObjectURL(photo.url);
        photos.splice(index, 1);
        draw();
        say(countLabel());
      });
      item.appendChild(img);
      item.appendChild(drop);
      list.appendChild(item);
    });
    if (field) field.classList.toggle("is-full", photos.length >= MAX_PHOTOS);
  }

  if (input) {
    input.addEventListener("change", function () {
      var picked = Array.prototype.slice.call(input.files || []);
      input.value = "";   // so the same file can be picked again after a remove
      var queue = picked.filter(function (file) {
        if (!/^image\//.test(file.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) {
          say(t("f.msg.err.type", "That file is not a photo."), "err");
          return false;
        }
        if (file.size > MAX_SOURCE_BYTES) {
          say(t("f.msg.err.big", "That photo is too heavy to send."), "err");
          return false;
        }
        return true;
      });
      if (photos.length + queue.length > MAX_PHOTOS) {
        queue = queue.slice(0, Math.max(0, MAX_PHOTOS - photos.length));
        say(t("f.msg.err.max", "Five photos is the limit."), "err");
      }
      Promise.all(queue.map(shrink)).then(function (blobs) {
        blobs.forEach(function (blob) {
          photos.push({ file: blob, url: URL.createObjectURL(blob) });
        });
        draw();
        if (!state || !state.classList.contains("is-err")) say(countLabel());
      });
    });
  }

  /* ---- Validation: inline, first offender gets the focus ---- */
  function firstProblem() {
    var car = document.getElementById("f-car");
    var service = document.getElementById("f-service");
    var contact = document.getElementById("f-contact");
    if (!car || !car.value.trim()) return { el: car, msg: t("f.msg.err.car", "Add the car.") };
    if (!service || !service.value) return { el: service, msg: t("f.msg.err.service", "Pick a service.") };

    if (appointment) {
      var name = document.getElementById("f-name");
      if (!name || !name.value.trim()) return { el: name, msg: t("f.msg.err.name", "Add your name.") };
      var date = value("f-appointment-date");
      var time = value("f-appointment-time");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || (appointmentDate && !appointmentDate.validity.valid)) {
        return { el: appointmentDate, msg: t("f.msg.err.date", "Choose a preferred inspection date.") };
      }
      if (!/^\d{2}:\d{2}$/.test(time) || (appointmentTime && !appointmentTime.validity.valid)) {
        return { el: appointmentTime, msg: t("f.msg.err.time", "Choose a preferred inspection time.") };
      }
      var now = naplesNow();
      if (now && date + "T" + time <= now) {
        return { el: appointmentDate, msg: t("f.msg.err.past", "Choose a future date and time in Naples.") };
      }
    }
    if (!contact || !contact.value.trim()) return { el: contact, msg: t("f.msg.err.contact", "Add a phone or email.") };
    var pref = preferredContact();
    var contactText = contact.value.trim();
    if (pref === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactText)) {
      return { el: contact, msg: t("f.msg.err.email", "Enter your email address.") };
    }
    if (["sms", "whatsapp", "call"].indexOf(pref) !== -1 &&
        (contactText.indexOf("@") !== -1 || contactText.replace(/\D/g, "").length < 7)) {
      return { el: contact, msg: t("f.msg.err.phone", "Enter a phone number or choose Email.") };
    }
    return null;
  }

  function preferredContact() {
    var picked = form.querySelector('input[name="contact-pref"]:checked');
    return picked ? picked.value : "";
  }

  function value(id) {
    var el = document.getElementById(id);
    return el && el.value ? el.value.trim() : "";
  }

  /* the paint select must travel as the words the visitor saw, not as the
     machine value: "factory-good" means nothing in a Telegram message */
  function paintLabel() {
    var el = document.getElementById("f-paint");
    var opt = el && el.selectedOptions ? el.selectedOptions[0] : null;
    return opt && opt.value ? opt.textContent.trim().slice(0, 60) : "";
  }

  function serviceParts() {
    var el = document.getElementById("f-service");
    var opt = el && el.selectedOptions ? el.selectedOptions[0] : null;
    return { key: opt ? opt.value : "", label: opt ? opt.textContent.trim() : "" };
  }

  function campaign() {
    // app.js remembers the landing click for this tab, so a visitor who came
    // from an ad on a service page and sends the form from the home page keeps
    // the click id. The URL-only fallback covers a page without app.js.
    if (typeof window.zwAttribution === "function") return window.zwAttribution();
    var out = {};
    try {
      var params = new URLSearchParams(window.location.search);
      ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "gclid", "gbraid", "wbraid"].forEach(function (k) {
        if (params.get(k)) out[k] = params.get(k);
      });
    } catch (e) { /* no URLSearchParams */ }
    return out;
  }

  function upload(photo, index, stamp) {
    var ext = /png$/i.test(photo.file.type) ? "png" : /webp$/i.test(photo.file.type) ? "webp" : "jpg";
    var path = stamp + "/" + index + "." + ext;
    return fetch(CONFIG.url + "/storage/v1/object/" + CONFIG.bucket + "/" + path, {
      method: "POST",
      headers: {
        apikey: CONFIG.key,
        Authorization: "Bearer " + CONFIG.key,
        "Content-Type": photo.file.type || "image/jpeg",
        "x-upsert": "false"
      },
      body: photo.file
    }).then(function (res) {
      if (!res.ok) throw new Error("upload " + res.status);
      return path;
    });
  }

  function insert(payload) {
    return fetch(CONFIG.url + "/rest/v1/" + CONFIG.table, {
      method: "POST",
      headers: {
        apikey: CONFIG.key,
        Authorization: "Bearer " + CONFIG.key,
        "Content-Type": "application/json",
        Prefer: "return=minimal"
      },
      body: JSON.stringify(payload)
    }).then(function (res) {
      if (!res.ok) throw new Error("insert " + res.status);
    });
  }

  function stampFor() {
    var now = new Date();
    var day = now.toISOString().slice(0, 10);
    var rand = Math.random().toString(36).slice(2, 10);
    return day + "/" + rand;
  }

  form.addEventListener("submit", function (e) {
    var submitter = e.submitter || document.activeElement;
    if (submitter && submitter.id === "form-wa") return;   // app.js builds the WhatsApp message
    e.preventDefault();

    // honeypot: a bot fills every field it finds, a person never sees this one.
    // Answer exactly like a success so the bot has nothing to tune against.
    if (value("f-website")) { say(t("f.msg.sent", "Got it."), "ok"); form.reset(); return; }

    var problem = firstProblem();
    if (problem) {
      say(problem.msg, "err");
      if (problem.el && problem.el.focus) problem.el.focus();
      return;
    }

    if (sendBtn) { sendBtn.setAttribute("aria-busy", "true"); sendBtn.disabled = true; }
    say(t("f.msg.sending", "Sending…"));

    var stamp = stampFor();
    var service = serviceParts();

    Promise.all(photos.map(function (photo, i) { return upload(photo, i + 1, stamp); }))
      .then(function (paths) {
        return insert({
          car: value("f-car"),
          service: service.label,
          service_key: service.key,
          finish: value("f-finish"),
          paint: paintLabel(),
          notes: appointmentNotes(),
          name: value("f-name"),
          contact: value("f-contact"),
          preferred_contact: preferredContact(),
          photos: paths,
          photo_prefix: stamp,
          page: window.location.pathname,
          lang: document.documentElement.getAttribute("lang") || "en",
          campaign: campaign()
        });
      })
      .then(function () {
        say(t("f.msg.sent", "Got it."), "ok");
        photos.forEach(function (photo) { URL.revokeObjectURL(photo.url); });
        photos = [];
        draw();
        form.reset();
        if (typeof window.gtag === "function" && window.zwAnalyticsLoaded) {
          window.gtag("event", "generate_lead", { method: "site_form", send_to: "G-RLQ14CC2C8" });
        }
      })
      .catch(function () {
        say(t("f.msg.fail", "That did not go through."), "err");
      })
      .then(function () {
        if (sendBtn) { sendBtn.removeAttribute("aria-busy"); sendBtn.disabled = false; }
      });
  });
})();
