/* Shared localization helpers: used by build-i18n.js for the home page and by
   build-visualizer.js / build-films.js for the Spanish tool pages. */
"use strict";
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..", "..");

function loadDict() {
  const src = fs.readFileSync(path.join(ROOT, "i18n.js"), "utf8");
  const start = src.indexOf("var DICT = {");
  const end = src.indexOf("\n  };", start);
  if (start === -1 || end === -1) throw new Error("DICT literal not found in i18n.js");
  const literal = src.slice(start + "var DICT = ".length, end + "\n  }".length);
  return new Function("return " + literal + ";")();
}

/* ---- entity decode for JSON-LD text (schema wants plain text, not markup) ---- */
function plainText(html) {
  return html
    .replace(/<[^>]+>/g, "")
    .replace(/&middot;/g, "·").replace(/&rarr;/g, "→")
    .replace(/&ntilde;/g, "ñ").replace(/&Ntilde;/g, "Ñ")
    .replace(/&aacute;/g, "á").replace(/&eacute;/g, "é")
    .replace(/&iacute;/g, "í").replace(/&oacute;/g, "ó")
    .replace(/&uacute;/g, "ú").replace(/&Uacute;/g, "Ú")
    .replace(/&iquest;/g, "¿").replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'").replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ").trim();
}

/* ---- swap the innerHTML of every [data-i18n] element ---- */
/* depth-counting close finder: same-tag children (span-in-span arrows) are real */
function findClose(html, tag, from) {
  const closeStr = "</" + tag + ">";
  const openRe = new RegExp("<" + tag + "[\\s>/]", "gi");
  let depth = 1;
  let i = from;
  for (;;) {
    const nextClose = html.indexOf(closeStr, i);
    if (nextClose === -1) return -1;
    openRe.lastIndex = i;
    const m = openRe.exec(html);
    if (m && m.index < nextClose) {
      depth++;
      i = m.index + 1;
    } else {
      depth--;
      if (depth === 0) return nextClose;
      i = nextClose + closeStr.length;
    }
  }
}

function swapContent(html, dict, lang) {
  let misses = 0;
  const re = /<([a-z0-9]+)((?:[^>"']|"[^"]*"|'[^']*')*?\sdata-i18n="([^"]+)"(?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  let out = "";
  let last = 0;
  let m;
  while ((m = re.exec(html)) !== null) {
    const [open, tag, , key] = m;
    const openEnd = m.index + open.length;
    const closeAt = findClose(html, tag, openEnd);
    if (closeAt === -1) throw new Error(`${lang}: no closing </${tag}> for data-i18n="${key}"`);
    const inner = html.slice(openEnd, closeAt);
    const v = dict[key];
    if (v == null) misses++;
    out += html.slice(last, openEnd) + (v != null ? v : inner);
    last = closeAt;
    re.lastIndex = closeAt;
  }
  out += html.slice(last);
  return { html: out, misses };
}

/* ---- swap placeholder/label attributes for [data-i18n-ph] / [data-i18n-label] ---- */
function swapAttrs(html, dict) {
  html = html.replace(/(<[^>]*data-i18n-ph="([^"]+)"[^>]*>)/g, (tagStr, _all, key) => {
    const v = dict[key];
    if (v == null) return tagStr;
    if (v.includes('"')) throw new Error(`placeholder value for ${key} contains a double quote`);
    return tagStr.replace(/placeholder="[^"]*"/, 'placeholder="' + v + '"');
  });
  html = html.replace(/(<[^>]*data-i18n-label="([^"]+)"[^>]*>)/g, (tagStr, _all, key) => {
    const v = dict[key];
    if (v == null) return tagStr;
    if (v.includes('"')) throw new Error(`label value for ${key} contains a double quote`);
    return tagStr.replace(/\slabel="[^"]*"/, ' label="' + v + '"');
  });
  return html;
}

module.exports = { loadDict, plainText, findClose, swapContent, swapAttrs };
