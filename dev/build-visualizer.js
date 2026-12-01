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

const ROOT = path.resolve(__dirname, "..");
const ORIGIN = "https://zapwrapnaples.com";
const URL = ORIGIN + "/visualizer/";

const home = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
/* the catalog changes, so the number must come from the data, never from prose */
const filmCount = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "films.json"), "utf8")).films.length;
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
  .replace(/ visualizer--teaser/g, "")
  .replace(/\n\s*<p class="viz-more">[\s\S]*?<\/p>/g, "")
  /* the page has its own h1 and lead, so the section header would say it twice */
  .replace(/\n\s*<header class="visualizer__head">[\s\S]*?<\/header>/, "")
  .replace(/aria-labelledby="visualizer-h"/, 'aria-label="Wrap visualizer"');

const title = "Car Wrap Color Visualizer | See Any Film on Your Car | Zap Wrap Naples";
const desc =
  `Put any of ${filmCount} wrap colors on your car before booking. Pick the body, search films by name or code, watch color-shift films sweep. Naples, FL vinyl studio.`;

const head = shell
  .slice(0, shell.indexOf('    <section class="sp-hero"'))
  .replace(/<title>.*?<\/title>/s, `<title>${title}</title>`)
  .replace(/(<meta name="description" content=")[^"]*(")/, `$1${desc}$2`)
  .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${URL}$2`)
  .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${title}$2`)
  .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${desc}$2`)
  .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${URL}$2`)
  .replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${title}$2`)
  .replace(/(<meta name="twitter:description" content=")[^"]*(")/, `$1${desc}$2`);

const footer = shell.slice(
  shell.indexOf('  <footer class="footer">'),
  shell.indexOf('  <script type="application/ld+json">')
);

const intro =
`    <section class="sp-hero sp-hero--tight" aria-labelledby="sp-h">
      <div class="wrap">
        <nav class="sp-crumbs" aria-label="Breadcrumb">
          <a href="/">Zap Wrap Naples</a><span class="sp-crumbs__sep" aria-hidden="true">/</span><span>Visualizer</span>
        </nav>
        <h1 id="sp-h" class="sp-hero__h">Wrap color visualizer<span class="dot">.</span></h1>
        <p class="sp-hero__lead">Pick the body closest to your car, then try finishes on it. Every swatch carries the real film code, and the whole catalog is one search away. <strong class="sp-tag">No shortcuts.</strong></p>
        <p class="sp-hero__note">A screen is a preview, not a match. The color is confirmed against your own paint with a physical sample before anything is ordered.</p>
      </div>
    </section>

`;

const outro =
`    <section class="sp-section sp-cta" aria-labelledby="cta-h">
      <div class="wrap">
        <h2 id="cta-h" class="section__h">Found a color worth seeing in person<span class="dot">?</span></h2>
        <p class="sp-prose">Send the car and the film you landed on. We confirm availability, inspect the paint and put the scope in writing before any material is ordered.</p>
        <div class="sp-hero__cta">
          <a class="btn btn--solid" href="/#book">Request a vehicle review <span aria-hidden="true">&rarr;</span></a>
          <a class="btn btn--ghost" href="/films/">Browse the full color catalog</a>
        </div>
      </div>
    </section>
  </main>

`;

const ld = [
  {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    "@id": URL + "#tool",
    name: "Zap Wrap Naples car wrap color visualizer",
    url: URL,
    description: desc,
    applicationCategory: "DesignApplication",
    operatingSystem: "Any browser",
    browserRequirements: "Requires JavaScript",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    provider: { "@id": ORIGIN + "/#business" },
    featureList: [
      "Preview wrap colors on a car body",
      `Search ${filmCount} films by colour name or film code`,
      "Filter by brand and finish",
      "Animated preview of colour-shift films",
    ],
  },
  {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Zap Wrap Naples", item: ORIGIN + "/" },
      { "@type": "ListItem", position: 2, name: "Visualizer", item: URL },
    ],
  },
].map((o) => '  <script type="application/ld+json">\n  ' + JSON.stringify(o, null, 2).replace(/\n/g, "\n  ") + "\n  </script>\n").join("");

const page =
  head + intro + block + "\n\n" + outro + footer + ld +
  '  <script src="/app.js?v=66" defer></script>\n</body>\n</html>\n';

fs.mkdirSync(path.join(ROOT, "visualizer"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "visualizer", "index.html"), page);
console.log(`visualizer/index.html written (${(page.length / 1024).toFixed(0)} KB, block ${(block.length / 1024).toFixed(0)} KB)`);
