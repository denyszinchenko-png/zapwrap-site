#!/usr/bin/env node
/* Build /visualizer from the block that lives on the home page.
 *
 * The home page keeps a teaser: the car, a short swatch row and a link. The
 * full tool, with every finish tab and the catalog search, gets its own page.
 * Both are generated from the SAME markup in index.html, so a change to the
 * picker cannot leave one of them behind. The teaser-only bits are stripped
 * here by class name.
 *
 * Run: node dev/build-visualizer.js   (from the repository root)
 */
"use strict";

const fs = require("fs");
const path = require("path");

const { loadDict } = require("./lib/i18n-tools");
const { toSpanish, withHreflang } = require("./lib/es-shell");

const ROOT = path.resolve(__dirname, "..");
const ORIGIN = "https://zapwrapnaples.com";
const URL = ORIGIN + "/visualizer/";
const URL_ES = ORIGIN + "/es/visualizer/";

const home = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
/* the catalog changes, so the number must come from the data, never from prose */
const filmCount = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "films.json"), "utf8")).films.length;
/* Real builds the visualizer can show next to a film. Only published colour
   work with a film code that exists in the catalog: the finish comes from the
   catalog record, never from a guess. */
const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "films.json"), "utf8")).films;
const realBuilds = JSON.parse(fs.readFileSync(path.join(ROOT, "work", "projects.json"), "utf8")).projects
  .filter((p) => p.published && p.filmCode && p.filmBrand && (p.photos || []).length)
  .map((p) => {
    const brand = p.filmBrand.split(" ")[0];
    const film = catalog.find((f) => f.brand.split(" ")[0].toUpperCase() === brand.toUpperCase() && f.code.toUpperCase() === p.filmCode.toUpperCase());
    if (!film) return null;
    return {
      code: (film.brand + " " + film.code).toUpperCase(),
      finish: film.finish || "",
      film: film.name,
      car: [p.year, p.make, p.model].filter(Boolean).join(" "),
      city: p.clientCity || "",
      url: "/work/" + p.slug + "/",
      img: "/assets/" + (p.photoDir || "x6") + "/" + p.photos[0].file + "-w900.webp",
      alt: p.photos[0].alt || "",
    };
  })
  .filter(Boolean);
for (const b of realBuilds) {
  if (!fs.existsSync(path.join(ROOT, b.img))) throw new Error("real build photo missing: " + b.img);
}

const shell = fs.readFileSync(path.join(ROOT, "chrome-delete-naples", "index.html"), "utf8");

/* ---- lift the section out of the home page ---- */
const start = home.indexOf('    <section class="visualizer');
if (start === -1) throw new Error("visualizer section not found in index.html");
const end = home.indexOf("<!-- TICKER -->", start);
if (end === -1) throw new Error("end marker not found after the visualizer section");
let block = home.slice(start, end).trimEnd();

/* teaser-only markup never reaches the full page */
block = block
  /* the block is lifted to a subdirectory, so relative asset paths break */
  .replace(/(src|srcset)="assets\//g, '$1="/assets/')
  .replace(/href="#consult-form" data-build-link/g, 'href="/?service=full-color-change#consult-form" data-build-link')
  .replace(/href="#book" data-visit-link/g, 'href="/?visit=1#book" data-visit-link')
  .replace(/ visualizer--teaser/g, " visualizer--page")
  .replace(/\n\s*<p class="viz-more">[\s\S]*?<\/p>/g, "")
  /* the page has its own h1 and lead, so the section header would say it twice */
  .replace(/\n\s*<header class="visualizer__head">[\s\S]*?<\/header>/, "")
  .replace(/aria-labelledby="visualizer-h"/, 'aria-label="Wrap visualizer"');

const EN = {
  title: "Car Wrap Color Visualizer | Zap Wrap Naples",
  desc: `Put any of ${filmCount} wrap colors on your car before booking. Pick the body, search films by name or code, tilt your phone to see color-shift films flip. Naples, FL.`,
  crumb: "Visualizer",
  h1: "Wrap color visualizer",
  lead: "Pick the body closest to your car and try films on it. Every swatch carries the real film code.",
  note: "A screen is a preview, not a match. The color is confirmed against your own paint with a physical sample before anything is ordered.",
  ctaH: "Found a color worth seeing in person", ctaMark: "?",
  ctaP: "Send your car and selected film to arrange a visit. Denys inspects your car in person and confirms the scope and quote before any material is ordered.",
  btn1: "Request an in-person inspection", btn2: "Browse the full color catalog",
  realExact: "This exact film on a real car", realFinish: "Same finish on a real car, different color", realMore: "See the build",
  ariaTool: "Wrap visualizer",
  ldName: "Zap Wrap Naples car wrap color visualizer", lang: "en",
  features: ["Preview wrap colors on a car body", `Search ${filmCount} films by colour name or film code`, "Filter by brand and finish", "Animated preview of colour-shift films"],
};
const ES = {
  title: "Visualizador de colores para wrap | Zap Wrap Naples",
  desc: `Prueba cualquiera de los ${filmCount} colores de vinilo en tu auto antes de reservar. Elige la carrocer&iacute;a, busca por nombre o c&oacute;digo e inclina el tel&eacute;fono para ver los color-shift. Naples, FL.`,
  crumb: "Visualizador",
  h1: "Visualizador de colores para tu wrap",
  lead: "Elige la carrocer&iacute;a m&aacute;s parecida a tu auto y prueba pel&iacute;culas encima. Cada muestra lleva el c&oacute;digo real de la pel&iacute;cula.",
  note: "Una pantalla es una vista previa, no una coincidencia exacta. El color se confirma sobre tu propia pintura con una muestra f&iacute;sica antes de pedir nada.",
  ctaH: "&iquest;Encontraste un color que vale la pena ver en persona", ctaMark: "?",
  ctaP: "Envíanos los datos de tu auto y el vinilo elegido para coordinar una cita. Denys inspeccionará tu auto en persona y confirmará el alcance y la cotización antes de pedir material.",
  btn1: "Solicitar una inspección en persona", btn2: "Ver el cat&aacute;logo completo de colores",
  realExact: "Esta misma pel&iacute;cula en un auto real", realFinish: "El mismo acabado en un auto real, otro color", realMore: "Ver el trabajo",
  ariaTool: "Visualizador de wrap",
  ldName: "Visualizador de colores para wrap de Zap Wrap Naples", lang: "es",
  features: ["Vista previa de colores de vinilo sobre una carrocer&iacute;a", `B&uacute;squeda de ${filmCount} pel&iacute;culas por nombre de color o c&oacute;digo`, "Filtro por marca y acabado", "Vista animada de las pel&iacute;culas color-shift"],
};
const title = EN.title;
const desc = EN.desc;

const head = shell
  .slice(0, shell.indexOf('    <section class="sp-hero'))
  .replace('class="btn btn--solid nav__cta" href="/#consult-form"', 'class="btn btn--solid nav__cta" href="/?service=full-color-change#consult-form" data-build-link')
  .replace(/<title>.*?<\/title>/s, `<title>${title}</title>`)
  .replace(/(<meta name="description" content=")[^"]*(")/, `$1${desc}$2`)
  .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${URL}$2`)
  .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${title}$2`)
  .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${desc}$2`)
  .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${URL}$2`)
  .replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${title}$2`)
  .replace(/(<meta name="twitter:description" content=")[^"]*(")/, `$1${desc}$2`);

function render(L) {

const footer = shell.slice(
  shell.indexOf('  <footer class="footer">'),
  shell.indexOf('  <script type="application/ld+json">')
);

const pageUrl = L.lang === "es" ? URL_ES : URL;
const homeUrl = L.lang === "es" ? ORIGIN + "/es/" : ORIGIN + "/";
const intro =
`    <section class="sp-hero sp-hero--tight" aria-labelledby="sp-h">
      <div class="wrap">
        <nav class="sp-crumbs" aria-label="Breadcrumb">
          <a href="/">Zap Wrap Naples</a><span class="sp-crumbs__sep" aria-hidden="true">/</span><span>${L.crumb}</span>
        </nav>
        <h1 id="sp-h" class="sp-hero__h">${L.h1}<span class="dot">.</span></h1>
        <p class="sp-hero__lead">${L.lead} <strong class="sp-tag">No shortcuts.</strong></p>
      </div>
    </section>

`;

const outro =
`    <section class="sp-section sp-cta" aria-labelledby="cta-h">
      <div class="wrap">
        <h2 id="cta-h" class="section__h">${L.ctaH}<span class="dot">${L.ctaMark}</span></h2>
        <p class="sp-prose">${L.ctaP}</p>
        <div class="sp-hero__cta">
          <a class="btn btn--solid" href="/?service=full-color-change#consult-form" data-build-link>${L.btn1} <span aria-hidden="true">&rarr;</span></a>
          <a class="btn btn--ghost" href="/films/">${L.btn2}</a>
        </div>
      </div>
    </section>
  </main>

`;

const ld = [
  {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    "@id": pageUrl + "#tool",
    name: L.ldName,
    url: pageUrl,
    inLanguage: L.lang,
    description: plain(L.desc),
    applicationCategory: "DesignApplication",
    operatingSystem: "Any browser",
    browserRequirements: "Requires JavaScript",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    provider: { "@id": ORIGIN + "/#business" },
    featureList: L.features.map(plain),
  },
  {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Zap Wrap Naples", item: homeUrl },
      { "@type": "ListItem", position: 2, name: L.crumb, item: pageUrl },
    ],
  },
].map((o) => '  <script type="application/ld+json">\n  ' + JSON.stringify(o, null, 2).replace(/\n/g, "\n  ") + "\n  </script>\n").join("");

/* the preview disclaimer sits right under the tool: the car owns the first screen */
const tail = "      </div>\n    </section>";
if (!block.endsWith(tail)) throw new Error("visualizer block no longer ends with the expected closing tags");
/* a real car in the film on screen: filled by app.js from the list below */
const real = realBuilds.length ? `        <aside class="viz-real" id="viz-real" hidden>
          <a class="viz-real__link" id="viz-real-link" href="/work/">
            <img class="viz-real__img" id="viz-real-img" alt="" width="900" height="675" decoding="async" />
            <span class="viz-real__copy">
              <span class="viz-real__k" id="viz-real-k" data-exact="${L.realExact}" data-finish="${L.realFinish}"></span>
              <strong class="viz-real__title" id="viz-real-title"></strong>
              <span class="viz-real__more">${L.realMore} <span aria-hidden="true">&rarr;</span></span>
            </span>
          </a>
        </aside>
        <script type="application/json" id="viz-builds">${JSON.stringify(realBuilds).replace(/</g, "\\u003c")}</script>
` : "";
const noted = block.slice(0, -tail.length) + real + `        <p class="viz-note">${L.note}</p>\n` + tail;
const blockFor = L.lang === "es" ? noted.replace(/aria-label="Wrap visualizer"/, `aria-label="${L.ariaTool}"`) : noted;
return head + intro + blockFor + "\n\n" + outro + footer + ld +
  '  <script src="/app.js?v=81-inspection-cta" defer></script>\n</body>\n</html>\n';
}

/* schema wants plain text, the page wants entities */
function plain(s) {
  return String(s).replace(/&aacute;/g, "á").replace(/&eacute;/g, "é").replace(/&iacute;/g, "í").replace(/&oacute;/g, "ó")
    .replace(/&uacute;/g, "ú").replace(/&ntilde;/g, "ñ").replace(/&iquest;/g, "¿").replace(/&amp;/g, "&");
}

const page = withHreflang(render(EN), URL, URL_ES);
fs.mkdirSync(path.join(ROOT, "visualizer"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "visualizer", "index.html"), page);
console.log(`visualizer/index.html written (${(page.length / 1024).toFixed(0)} KB, block ${(block.length / 1024).toFixed(0)} KB)`);

const es = toSpanish(render(ES), loadDict().es, { enUrl: URL, esUrl: URL_ES, title: ES.title, desc: ES.desc });
fs.mkdirSync(path.join(ROOT, "es", "visualizer"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "es", "visualizer", "index.html"), es);
console.log(`es/visualizer/index.html written (${(es.length / 1024).toFixed(0)} KB)`);
