#!/usr/bin/env node
/* Build /work from work/projects.json.
 *
 * One catalog page with filter tabs plus one page per published build. The
 * shell (head, nav, footer, mobile bar, scripts) is lifted from an existing
 * service page, so the portfolio cannot drift away from the rest of the site.
 * Nothing here invents content: a project without photos stays unpublished.
 *
 * Run: node dev/build-work.js   (from the repository root)
 */
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const ORIGIN = "https://zapwrapnaples.com";
const SHELL = path.join(ROOT, "chrome-delete-naples", "index.html");

const CATEGORIES = [
  { key: "all", label: "All builds" },
  { key: "full-color-change", label: "Full color change" },
  { key: "chrome-delete", label: "Chrome delete" },
  { key: "partial-wrap", label: "Partial wrap" },
  { key: "exotics-luxury", label: "Exotics &amp; luxury" },
  { key: "commercial", label: "Commercial" },
];

const shell = fs.readFileSync(SHELL, "utf8");
const HEAD = shell.slice(0, shell.indexOf('    <section class="sp-hero'));
const FOOTER = shell.slice(
  shell.indexOf('  <footer class="footer">'),
  shell.indexOf('  <script type="application/ld+json">')
);
const CLOSING = '  <script src="/app.js?v=81-inspection-cta" defer></script>\n</body>\n</html>\n';

const esc = (s) => String(s).replace(/&(?![a-z#0-9]+;)/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/* A build page shares its own car, not the home-page card: og.jpg is a
   1200x630 crop of the lead photo, kept next to the photos. No file, no change. */
function ogImage(html, image) {
  if (!image) return html;
  return html
    .replace(/(<meta property="og:image" content=")[^"]*(")/, `$1${image.url}$2`)
    .replace(/(<meta name="twitter:image" content=")[^"]*(")/, `$1${image.url}$2`)
    .replace(/(<meta property="og:image:alt" content=")[^"]*(")/, `$1${esc(image.alt)}$2`);
}

function head(title, desc, url, image) {
  return ogImage(HEAD, image).replace(/<title>.*?<\/title>/s, `<title>${title}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, `$1${desc}$2`)
    .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${url}$2`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${title}$2`)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${desc}$2`)
    .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${url}$2`)
    .replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${title}$2`)
    .replace(/(<meta name="twitter:description" content=")[^"]*(")/, `$1${desc}$2`);
}

function ldjson(obj) {
  return '  <script type="application/ld+json">\n  ' +
    JSON.stringify(obj, null, 2).replace(/\n/g, "\n  ") + "\n  </script>\n";
}

/* "2026 BMW X6 M Competition" with the year dropped when it is not confirmed */
function vehicleName(p) {
  return [p.year, p.make, p.model].filter(Boolean).join(" ");
}

function filmLabel(p) {
  const brand = [p.filmBrand, p.filmName].filter(Boolean).join(" ");
  return p.filmCode ? `${brand} (${p.filmCode})` : brand;
}

function title(p) {
  if (p.title) return p.title;   // a commercial job reads better written by hand
  const film = filmLabel(p);
  return film ? `${vehicleName(p)}: ${p.service} in ${film}` : `${vehicleName(p)}: ${p.service}`;
}

/* the <title> tag is read in a 60-character search snippet, so it drops the
   model trim, the film code and the series number that the h1 keeps */
function seoTitle(p) {
  if (p.seoTitle) return p.seoTitle;
  const vehicle = [p.year, p.make, p.model.split(" ").slice(0, 2).join(" ")].filter(Boolean).join(" ");
  const film = [p.filmBrand ? p.filmBrand.split(" ")[0] : "", p.filmName].filter(Boolean).join(" ");
  return film ? `${vehicle} in ${film} | Zap Wrap Naples` : `${vehicle} Wrap | Zap Wrap Naples`;
}

function metaLine(p) {
  const bits = [`Service: ${p.service}`];
  if (p.turnaround) bits.push(`Turnaround: ${p.turnaround}`);
  bits.push("Studio: Naples, FL");
  if (p.clientCity) bits.push(`Client from ${p.clientCity}`);
  return bits.join(" &middot; ");
}

/* photos live in assets/<photoDir>/; the X6 predates the work/ folder */
function photoDir(p) { return p.photoDir || "x6"; }

function picture(photo, eager, p) {
  const base = `/assets/${photoDir(p)}/${photo.file}`;
  const small = photo.w ? `${base}-w${photo.w}.webp` : `${base}.webp`;
  return `<img class="work__shot" src="${small}" alt="${esc(photo.alt)}" width="1200" height="800" loading="${eager ? "eager" : "lazy"}" ${eager ? 'fetchpriority="high"' : ""} decoding="async" />`;
}

function specList(p) {
  const rows = [
    ["Vehicle", vehicleName(p)],
    ["Original finish", p.originalFinish],
    ["Film installed", filmLabel(p)],
    ["Scope of work", (p.scope || []).join(". ")],
    ["Protection add-on", p.addOn],
    ["Turnaround", p.turnaround],
    ["Installed by", "Denys Zinchenko, Zap Wrap Naples, 524-A Industrial Blvd, Naples, FL"],
  ].filter(([, v]) => v);
  return `<dl class="specs">\n${rows
    .map(([k, v]) => `          <div class="specs__row"><dt>${k}</dt><dd>${v}</dd></div>`)
    .join("\n")}\n        </dl>`;
}

function projectPage(p) {
  const url = `${ORIGIN}/work/${p.slug}/`;
  const t = title(p);
  const desc = p.desc || `${p.service} on a ${vehicleName(p)}${filmLabel(p) ? " in " + filmLabel(p) : ""} at Zap Wrap Naples. Paint inspected first, panels off for tucked edges.`;
  const finishParam = encodeURIComponent(filmLabel(p) || "");
  const cta = `/?service=${p.serviceKey}${finishParam ? "&amp;film=" + finishParam : ""}#book`;
  const secondaryCta = p.secondaryServiceKey
    ? `/?service=${p.secondaryServiceKey}${finishParam ? "&amp;film=" + finishParam : ""}#book`
    : "";

  const gallery = (p.photos || [])
    .map((photo, i) => `          <figure class="work__fig">${picture(photo, i === 0, p)}${photo.caption ? `<figcaption class="work__note">${esc(photo.caption)}</figcaption>` : ""}</figure>`)
    .join("\n");

  const body =
`    <section class="sp-hero" aria-labelledby="sp-h">
      <div class="wrap">
        <nav class="sp-crumbs" aria-label="Breadcrumb">
          <a href="/">Zap Wrap Naples</a><span class="sp-crumbs__sep" aria-hidden="true">/</span><a href="/work/">Work</a><span class="sp-crumbs__sep" aria-hidden="true">/</span><span>${vehicleName(p)}</span>
        </nav>
        <p class="sp-hero__eyebrow">${metaLine(p)}</p>
        <h1 id="sp-h" class="sp-hero__h">${t}<span class="dot">.</span></h1>
        <p class="sp-hero__lead">${p.summary} <strong class="sp-tag">No shortcuts.</strong></p>
      </div>
    </section>

    <section class="sp-section" aria-labelledby="shots-h">
      <div class="wrap">
        <h2 id="shots-h" class="section__h">The car<span class="dot">.</span></h2>
        <div class="work__gallery">
${gallery}
        </div>
      </div>
    </section>

    <section class="sp-section" aria-labelledby="specs-h">
      <div class="wrap">
        <h2 id="specs-h" class="section__h">Build specs<span class="dot">.</span></h2>
        ${specList(p)}
      </div>
    </section>

    <section class="sp-section sp-cta" aria-labelledby="cta-h">
      <div class="wrap">
        <h2 id="cta-h" class="section__h">Want this finish on your car<span class="dot">?</span></h2>
        <p class="sp-prose">${p.secondaryServiceKey ? "Choose Chrome Delete or Partial Wrap to send your vehicle details and photos. Denys confirms the coverage and written quote after an in-person inspection at the studio, by appointment only." : "The form opens with this service and film already filled in. Add your car and photos, and you get a read on scope before anything is ordered."}</p>
        <div class="sp-hero__cta">
          <a class="btn btn--solid" href="${cta}">${p.secondaryServiceKey ? "Request a chrome delete inspection" : "Request a vehicle review"} <span aria-hidden="true">&rarr;</span></a>${secondaryCta ? `
          <a class="btn btn--ghost" href="${secondaryCta}">Request a partial wrap inspection</a>` : ""}
          <a class="btn btn--ghost" href="/work/">See other builds</a>
        </div>
      </div>
    </section>
  </main>

`;

  const schema = [
    {
      "@context": "https://schema.org",
      "@type": "CreativeWork",
      "@id": url + "#build",
      name: t,
      url,
      description: desc,
      about: {
        "@type": "Vehicle",
        name: vehicleName(p),
        manufacturer: { "@type": "Organization", name: p.make },
        model: p.model,
        ...(p.year ? { vehicleModelDate: String(p.year) } : {}),
      },
      ...(filmLabel(p) ? { material: filmLabel(p) } : {}),
      creator: { "@id": ORIGIN + "/#business" },
      locationCreated: {
        "@type": "Place",
        name: "Zap Wrap Naples",
        address: {
          "@type": "PostalAddress",
          streetAddress: "524-A Industrial Blvd",
          addressLocality: "Naples",
          addressRegion: "FL",
          postalCode: "34104",
          addressCountry: "US",
        },
      },
      image: (p.photos || []).map((ph) => `${ORIGIN}/assets/${photoDir(p)}/${ph.file}.webp`),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Zap Wrap Naples", item: ORIGIN + "/" },
        { "@type": "ListItem", position: 2, name: "Work", item: ORIGIN + "/work/" },
        { "@type": "ListItem", position: 3, name: vehicleName(p), item: url },
      ],
    },
  ];

  const ogFile = path.join("assets", photoDir(p), "og.jpg");
  const image = fs.existsSync(path.join(ROOT, ogFile))
    ? { url: `${ORIGIN}/${ogFile.split(path.sep).join("/")}`, alt: p.photos[0].alt }
    : null;
  return head(seoTitle(p), desc, url, image) + body + FOOTER + schema.map(ldjson).join("") + CLOSING;
}

function catalogPage(published) {
  const url = `${ORIGIN}/work/`;
  const t = "Wrap Builds and Case Studies | Zap Wrap Naples";
  const desc =
    "Real vinyl wrap projects from Zap Wrap Naples: vehicles, film and scope. Color changes, chrome delete, partial wraps and commercial work.";

  const tabs = CATEGORIES.map(
    (c) =>
      `          <button class="work__tab${c.key === "all" ? " is-on" : ""}" type="button" data-filter="${c.key}" aria-pressed="${c.key === "all"}">${c.label}</button>`
  ).join("\n");

  const cards = published
    .map((p) => {
      const first = p.photos[0];
      return `          <li class="work__card reveal" data-cats="${p.categories.join(" ")}">
            <a class="work__link" href="/work/${p.slug}/">
              ${first ? picture(first, false, p) : ""}
              <span class="work__meta">${p.service}${p.turnaround ? " &middot; " + p.turnaround : ""}</span>
              <span class="work__title">${title(p)}</span>
            </a>
          </li>`;
    })
    .join("\n");

  const body =
`    <section class="sp-hero" aria-labelledby="sp-h">
      <div class="wrap">
        <nav class="sp-crumbs" aria-label="Breadcrumb">
          <a href="/">Zap Wrap Naples</a><span class="sp-crumbs__sep" aria-hidden="true">/</span><span>Work</span>
        </nav>
        <p class="sp-hero__eyebrow">Naples, FL &middot; vinyl-only studio</p>
        <h1 id="sp-h" class="sp-hero__h">Builds out of the Naples bay<span class="dot">.</span></h1>
        <p class="sp-hero__lead">Every build lists the vehicle, the exact film and what came apart to get the edges clean. <strong class="sp-tag">No shortcuts.</strong></p>
      </div>
    </section>

    <section class="sp-section" aria-labelledby="builds-h">
      <div class="wrap">
        <h2 id="builds-h" class="section__h">The work<span class="dot">.</span></h2>
        <div class="work__tabs" role="group" aria-label="Filter builds">
${tabs}
        </div>
        <ul class="work__grid" id="work-grid" role="list">
${cards}
        </ul>
        <p class="sp-prose work__note">More builds go up as cars leave the bay. Want to see a specific finish on your own car before booking? The <a href="/#visualizer">visualizer</a> puts it on your body style.</p>
      </div>
    </section>

    <section class="sp-section sp-cta" aria-labelledby="cta-h">
      <div class="wrap">
        <h2 id="cta-h" class="section__h">Bring the next one<span class="dot">.</span></h2>
        <p class="sp-prose">Year, make, model and clear photos get you a read on scope. The written quote follows an inspection at the studio.</p>
        <div class="sp-hero__cta">
          <a class="btn btn--solid" href="/#book">Request a vehicle review <span aria-hidden="true">&rarr;</span></a>
        </div>
      </div>
    </section>
  </main>

`;

  const schema = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      "@id": url + "#collection",
      name: "Wrap builds by Zap Wrap Naples",
      url,
      description: desc,
      about: { "@id": ORIGIN + "/#business" },
      mainEntity: {
        "@type": "ItemList",
        itemListElement: published.map((p, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: title(p),
          url: `${ORIGIN}/work/${p.slug}/`,
        })),
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Zap Wrap Naples", item: ORIGIN + "/" },
        { "@type": "ListItem", position: 2, name: "Work", item: url },
      ],
    },
  ];

  return head(t, desc, url) + body + FOOTER + schema.map(ldjson).join("") + CLOSING;
}

/* ---------------- main ---------------- */
const data = JSON.parse(fs.readFileSync(path.join(ROOT, "work", "projects.json"), "utf8"));
const published = data.projects.filter((p) => p.published);

for (const p of published) {
  if (!p.photos || !p.photos.length) throw new Error(`published build without photos: ${p.slug}`);
  if (!p.summary) throw new Error(`published build without a summary: ${p.slug}`);
  const dir = path.join(ROOT, "work", p.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), projectPage(p));
  console.log(`work/${p.slug}/index.html written`);
}

fs.writeFileSync(path.join(ROOT, "work", "index.html"), catalogPage(published));

/* ---- "Recent builds" strip on the hand-authored service and area pages ----
   Those pages are not build output, so the strip lives between two marker
   comments and only that block is rewritten here. New builds appear on all
   six pages the moment they are published; nothing is typed by hand. */
const STRIP_PAGES = [
  "color-change-wrap-naples", "chrome-delete-naples", "fleet-wraps-naples",
  "car-wrap-bonita-springs", "car-wrap-marco-island", "car-wrap-fort-myers-cape-coral",
];
function strip(list) {
  if (!list.length) return "";
  const cards = list.slice(0, 3).map((p) => {
    const first = p.photos[0];
    return `          <li class="work__card reveal">
            <a class="work__link" href="/work/${p.slug}/">
              ${first ? picture(first, false, p) : ""}
              <span class="work__meta">${p.service}${p.turnaround ? " &middot; " + p.turnaround : ""}</span>
              <span class="work__title">${title(p)}</span>${list.length === 1 && p.summary ? `
              <span class="work__sum">${esc(p.summary)}</span>` : ""}
            </a>
          </li>`;
  }).join("\n");
  return `
    <section class="sp-section sp-recent${list.length === 1 ? " sp-recent--one" : ""}" aria-labelledby="recent-h">
      <div class="wrap">
        <div class="sp-recent__head">
          <h2 id="recent-h" class="section__h">Recent builds<span class="dot">.</span></h2>
          <a class="sp-recent__all" href="/work/">All builds <span aria-hidden="true">&rarr;</span></a>
        </div>
        <ul class="work__grid" role="list">
${cards}
        </ul>
      </div>
    </section>
`;
}
const START = "<!-- recent-builds:start -->";
const END = "<!-- recent-builds:end -->";
let stripped = 0;
for (const page of STRIP_PAGES) {
  const file = path.join(ROOT, page, "index.html");
  if (!fs.existsSync(file)) continue;
  const html = fs.readFileSync(file, "utf8");
  const a = html.indexOf(START);
  const b = html.indexOf(END);
  if (a === -1 || b === -1) continue;
  // Match service examples on the dedicated Chrome Delete page. Other existing
  // Recent builds strips keep their current generic ordering.
  const matching = page === "chrome-delete-naples"
    ? published.filter((p) => p.categories.includes("chrome-delete"))
    : [];
  const next = html.slice(0, a + START.length) + strip(matching.length ? matching : published) + "    " + html.slice(b);
  if (next !== html) { fs.writeFileSync(file, next); stripped++; }
}
console.log(`recent builds strip refreshed on ${stripped} page(s)`);
console.log(`work/index.html written (${published.length} published, ${data.projects.length - published.length} waiting on photos)`);
