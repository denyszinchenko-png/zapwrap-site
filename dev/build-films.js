#!/usr/bin/env node
/* Build /films: the full film catalog the studio installs.
 *
 * Source of truth is the studio catalog in the Zap Wrap OS app. This script
 * copies a trimmed, public-safe subset into data/films.json (no prices, no
 * supplier links, no hotlinked photos) and renders the page from it, so the
 * site repo stays self-contained and nothing internal leaks.
 *
 * Swatches are flat hex colours sampled from the manufacturer photos: they are
 * ours to publish. Photos on third-party CDNs are deliberately not used.
 *
 * Run: node dev/build-films.js [--source <path to catalog-colors.json>]
 */
"use strict";

const fs = require("fs");
const path = require("path");

const { loadDict } = require("./lib/i18n-tools");
const { toSpanish, withHreflang } = require("./lib/es-shell");

const ROOT = path.resolve(__dirname, "..");
const ORIGIN = "https://zapwrapnaples.com";
const DEFAULT_SOURCE = path.resolve(ROOT, "..", "..", "zapwrap-app", "data", "catalog-colors.json");
const PUBLIC_DATA = path.join(ROOT, "data", "films.json");

const FINISHES = [
  ["all", "All finishes"],
  ["gloss", "Gloss"],
  ["satin", "Satin"],
  ["matte", "Matte"],
  ["metallic", "Metallic"],
  ["color-shift", "Color shift"],
  ["pearl", "Pearl"],
  ["chrome", "Chrome"],
  ["carbon", "Carbon"],
  ["texture", "Texture"],
];

const FINISHES_ES = {
  all: "Todos los acabados", gloss: "Brillante", satin: "Satinado", matte: "Mate", metallic: "Met&aacute;lico",
  "color-shift": "Color-shift", pearl: "Perla", chrome: "Cromo", carbon: "Carbono", texture: "Textura",
};

/* every word on the page lives here, so the Spanish twin is the same
   template with another table, never a second copy of the markup */
const EN = {
  lang: "en", url: `${ORIGIN}/films/`,
  title: "Wrap Color Catalog Naples FL | 3M, Avery, KPMF, TeckWrap",
  desc: (n, b) => `Search ${n} wrap colors by name, code or finish across ${b} brands we install in Naples, FL. Pick one and the request form opens with it filled in.`,
  crumb: "Film catalog",
  eyebrow: (n, b) => `Naples, FL &middot; ${n} colors &middot; ${b} brands`,
  h1: "Every color we can put on your car",
  lead: "Search by color name, by film code or by finish. Pick one and the request form opens with that exact film already filled in.",
  note: "Color-shift films are shown as a moving sweep between the hues they actually flip through, not as one flat square. This list is not everything we can order: a colour whose sample we cannot reproduce honestly on a screen is left out and shown as a real swatch at the studio instead. Ask for anything you do not see here. Screens lie about color, so shortlist here and confirm against your own paint before anything is ordered.",
  h2: "Film catalog", searchLabel: "Search by color or code", ph: "satin black, M261, chameleon...",
  count: (n) => `${n} colors`, ariaBrand: "Filter by brand", ariaFinish: "Filter by finish", allBrands: "All brands",
  finish: (k, label) => label,
  empty: "Nothing matches that. Try a shorter word, or the film code on its own.",
  note2: 'Want to see a color on your own body style instead of a flat swatch? The <a href="/visualizer/">visualizer</a> puts the popular finishes on the car. Availability changes: a color is confirmed when the roll is in hand, not when it is picked on a screen.',
  ctaH: "Found the one", ctaP: "Send the car and the color. We confirm availability, inspect the paint and put the scope in writing before any film is ordered.",
  btn1: "Request a vehicle review", btn2: "See finished builds",
  cardTitle: "Start a request with", ldName: "Vinyl wrap color catalog",
};
const ES = {
  lang: "es", url: `${ORIGIN}/es/films/`,
  title: "Cat&aacute;logo de colores para wrap | Zap Wrap Naples",
  desc: (n, b) => `Busca ${n} colores de vinilo por nombre, c&oacute;digo o acabado en ${b} marcas que instalamos en Naples, FL. Elige uno y el formulario se abre con esa pel&iacute;cula cargada.`,
  crumb: "Cat&aacute;logo de pel&iacute;culas",
  eyebrow: (n, b) => `Naples, FL &middot; ${n} colores &middot; ${b} marcas`,
  h1: "Todos los colores que podemos poner en tu auto",
  lead: "Busca por nombre de color, por c&oacute;digo de pel&iacute;cula o por acabado. Elige uno y el formulario de solicitud se abre con esa pel&iacute;cula ya cargada.",
  note: "Las pel&iacute;culas color-shift se muestran como un barrido en movimiento entre los tonos por los que realmente cambian, no como un cuadrado plano. Esta lista no es todo lo que podemos pedir: un color cuya muestra no podemos reproducir con honestidad en pantalla queda fuera y se ense&ntilde;a como muestra real en el estudio. Pregunta por cualquier color que no veas aqu&iacute;. Las pantallas mienten con el color: haz tu lista corta aqu&iacute; y conf&iacute;rmala sobre tu propia pintura antes de pedir nada.",
  h2: "Cat&aacute;logo de pel&iacute;culas", searchLabel: "Busca por color o c&oacute;digo", ph: "negro satinado, M261, camale&oacute;n...",
  count: (n) => `${n} colores`, ariaBrand: "Filtrar por marca", ariaFinish: "Filtrar por acabado", allBrands: "Todas las marcas",
  finish: (k, label) => FINISHES_ES[k] || label,
  empty: "Nada coincide con eso. Prueba una palabra m&aacute;s corta o solo el c&oacute;digo de la pel&iacute;cula.",
  note2: '&iquest;Quieres ver un color sobre tu propia carrocer&iacute;a en vez de una muestra plana? El <a href="/visualizer/">visualizador</a> pone los acabados populares sobre el auto. La disponibilidad cambia: un color se confirma cuando el rollo est&aacute; en mano, no cuando se elige en pantalla.',
  ctaH: "&iquest;Encontraste el tuyo", ctaP: "Env&iacute;anos el auto y el color. Confirmamos disponibilidad, inspeccionamos la pintura y dejamos el alcance por escrito antes de pedir pel&iacute;cula.",
  btn1: "Solicitar revisi&oacute;n del veh&iacute;culo", btn2: "Ver trabajos terminados",
  cardTitle: "Iniciar una solicitud con", ldName: "Cat&aacute;logo de colores de vinilo",
};
const plain = (s) => String(s).replace(/&aacute;/g, "á").replace(/&eacute;/g, "é").replace(/&iacute;/g, "í").replace(/&oacute;/g, "ó")
  .replace(/&uacute;/g, "ú").replace(/&ntilde;/g, "ñ").replace(/&iquest;/g, "¿").replace(/&middot;/g, "·").replace(/&amp;/g, "&");

const esc = (s) =>
  String(s == null ? "" : s)
    .replace(/&(?![a-z#0-9]+;)/gi, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function sync(sourcePath) {
  const raw = JSON.parse(fs.readFileSync(sourcePath, "utf8"));
  const items = Array.isArray(raw) ? raw : raw.colors || raw.items;
  const films = items
    /* Owner rule 2026-12-01: a film we cannot show truthfully is not published.
       No verified swatch means no card; those colours are shown as a physical
       sample at the studio instead of as a guess on a screen. */
    .filter((i) => i.brand && i.code && i.color && /^#[0-9a-f]{6}$/i.test(i.swatch || ""))
    .map((i) => ({
      brand: i.brand,
      code: i.code,
      name: i.color,
      finish: i.finish || "",
      /* an unverified sample is published as no swatch at all: a wrong colour
         on screen is worse than an honest blank */
      hex: /^#[0-9a-f]{6}$/i.test(i.swatch || "") ? i.swatch : "",
      /* a flip film is two or three hues: carry them so the chip can sweep */
      stops: Array.isArray(i.shiftStops) && i.shiftStops.length > 1 ? i.shiftStops.slice(0, 3) : null,
      series: i.series || "",
    }))
    .sort((a, b) => a.brand.localeCompare(b.brand) || a.code.localeCompare(b.code));
  fs.mkdirSync(path.dirname(PUBLIC_DATA), { recursive: true });
  fs.writeFileSync(PUBLIC_DATA, JSON.stringify({ updated: new Date().toISOString().slice(0, 10), films }, null, 1) + "\n");
  return films;
}

function card(f, L) {
  const label = `${f.brand} ${f.code} ${f.name}`;
  const query = encodeURIComponent(`${f.brand} ${f.name} (${f.code})`);
  return (
    `<li class="film" data-brand="${esc(f.brand.toLowerCase().split(" ")[0])}" data-finish="${esc(f.finish)}" data-find="${esc(label.toLowerCase())}">` +
    `<a class="film__link" href="/#book?service=full-color-change&amp;film=${query}" title="${L.cardTitle} ${esc(label)}">` +
    (f.stops
      ? `<span class="film__chip film__chip--shift" style="--sweep:linear-gradient(115deg, ${f.stops.map(esc).join(", ")})" aria-hidden="true"></span>`
      : f.hex
        ? `<span class="film__chip" style="--chip:${esc(f.hex)}" aria-hidden="true"></span>`
        : `<span class="film__chip film__chip--none" aria-hidden="true"></span>`) +
    `<span class="film__name">${esc(f.name)}</span>` +
    `<span class="film__code">${esc(f.brand)} ${esc(f.code)}</span>` +
    `</a></li>`
  );
}

function page(films, shell, L) {
  const HEAD = shell.slice(0, shell.indexOf('    <section class="sp-hero'));
  const FOOTER = shell.slice(
    shell.indexOf('  <footer class="footer">'),
    shell.indexOf('  <script type="application/ld+json">')
  );
  const url = L.url;
  const brands = [...new Set(films.map((f) => f.brand))].sort();
  const title = L.title;
  const desc = L.desc(films.length, brands.length);

  const head = HEAD.replace(/<title>.*?<\/title>/s, `<title>${title}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, `$1${desc}$2`)
    .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${url}$2`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${title}$2`)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${desc}$2`)
    .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${url}$2`)
    .replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${title}$2`)
    .replace(/(<meta name="twitter:description" content=")[^"]*(")/, `$1${desc}$2`);

  const brandTabs = ["all", ...brands]
    .map((b) => {
      const key = b === "all" ? "all" : b.toLowerCase().split(" ")[0];
      const label = b === "all" ? L.allBrands : b;
      const count = b === "all" ? films.length : films.filter((f) => f.brand === b).length;
      return `            <button class="work__tab${key === "all" ? " is-on" : ""}" type="button" data-brand-filter="${key}" aria-pressed="${key === "all"}">${label} <span class="film__count">${count}</span></button>`;
    })
    .join("\n");

  const finishTabs = FINISHES.filter(([k]) => k === "all" || films.some((f) => f.finish === k))
    .map(([k, label]) =>
      `            <button class="work__tab${k === "all" ? " is-on" : ""}" type="button" data-finish-filter="${k}" aria-pressed="${k === "all"}">${L.finish(k, label)}</button>`
    )
    .join("\n");

  const body =
`    <section class="sp-hero" aria-labelledby="sp-h">
      <div class="wrap">
        <nav class="sp-crumbs" aria-label="Breadcrumb">
          <a href="/">Zap Wrap Naples</a><span class="sp-crumbs__sep" aria-hidden="true">/</span><span>${L.crumb}</span>
        </nav>
        <p class="sp-hero__eyebrow">${L.eyebrow(films.length, brands.length)}</p>
        <h1 id="sp-h" class="sp-hero__h">${L.h1}<span class="dot">.</span></h1>
        <p class="sp-hero__lead">${L.lead} <strong class="sp-tag">No shortcuts.</strong></p>
        <p class="sp-hero__note">${L.note}</p>
      </div>
    </section>

    <section class="sp-section" aria-labelledby="films-h">
      <div class="wrap">
        <h2 id="films-h" class="section__h">${L.h2}<span class="dot">.</span></h2>

        <div class="films-find">
          <label class="films-find__label" for="film-search">${L.searchLabel}</label>
          <input class="films-find__input" id="film-search" type="search" inputmode="search" autocomplete="off" spellcheck="false" placeholder="${L.ph}" aria-describedby="film-count" />
          <p class="films-find__count" id="film-count" role="status" aria-live="polite">${L.count(films.length)}</p>
        </div>

        <div class="films-find__row">
          <div class="work__tabs" role="group" aria-label="${L.ariaBrand}">
${brandTabs}
          </div>
          <div class="work__tabs" role="group" aria-label="${L.ariaFinish}">
${finishTabs}
          </div>
        </div>

        <ul class="films-grid" id="films-grid" role="list">
${films.map((x) => card(x, L)).join("\n")}
        </ul>
        <p class="films-empty" id="films-empty" hidden>${L.empty}</p>

        <p class="sp-prose films-note">${L.note2}</p>
      </div>
    </section>

    <section class="sp-section sp-cta" aria-labelledby="cta-h">
      <div class="wrap">
        <h2 id="cta-h" class="section__h">${L.ctaH}<span class="dot">?</span></h2>
        <p class="sp-prose">${L.ctaP}</p>
        <div class="sp-hero__cta">
          <a class="btn btn--solid" href="/#book">${L.btn1} <span aria-hidden="true">&rarr;</span></a>
          <a class="btn btn--ghost" href="/work/">${L.btn2}</a>
        </div>
      </div>
    </section>
  </main>

`;

  const schema = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      "@id": url + "#catalog",
      name: plain(L.ldName),
      url,
      inLanguage: L.lang,
      description: plain(desc),
      about: { "@id": ORIGIN + "/#business" },
      numberOfItems: films.length,
      keywords: brands.join(", "),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Zap Wrap Naples", item: L.lang === "es" ? ORIGIN + "/es/" : ORIGIN + "/" },
        { "@type": "ListItem", position: 2, name: plain(L.crumb), item: url },
      ],
    },
  ];

  const ld = schema
    .map((o) => '  <script type="application/ld+json">\n  ' + JSON.stringify(o, null, 2).replace(/\n/g, "\n  ") + "\n  </script>\n")
    .join("");

  return head + body + FOOTER + ld + '  <script src="/app.js?v=81-inspection-cta" defer></script>\n</body>\n</html>\n';
}

const argv = process.argv.slice(2);
const sourceIdx = argv.indexOf("--source");
const source = sourceIdx > -1 ? argv[sourceIdx + 1] : DEFAULT_SOURCE;

let films;
if (fs.existsSync(source)) {
  films = sync(source);
  console.log(`data/films.json synced from the studio catalog (${films.length} colors)`);
} else {
  films = JSON.parse(fs.readFileSync(PUBLIC_DATA, "utf8")).films;
  console.log(`studio catalog not found, building from data/films.json (${films.length} colors)`);
}

const shell = fs.readFileSync(path.join(ROOT, "chrome-delete-naples", "index.html"), "utf8");
fs.mkdirSync(path.join(ROOT, "films"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "films", "index.html"), withHreflang(page(films, shell, EN), EN.url, ES.url));
const kb = (fs.statSync(path.join(ROOT, "films", "index.html")).size / 1024).toFixed(0);
console.log(`films/index.html written (${films.length} colors, ${kb} KB)`);

const esPage = toSpanish(page(films, shell, ES), loadDict().es, { enUrl: EN.url, esUrl: ES.url, title: ES.title, desc: ES.desc(films.length, [...new Set(films.map((x) => x.brand))].length) });
fs.mkdirSync(path.join(ROOT, "es", "films"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "es", "films", "index.html"), esPage);
console.log(`es/films/index.html written (${(esPage.length / 1024).toFixed(0)} KB)`);
