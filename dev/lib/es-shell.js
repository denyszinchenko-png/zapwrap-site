/* Turn an English tool page (built on the chrome-delete shell) into its
   Spanish twin. Keyed content ([data-i18n]) comes from the es dictionary; the
   shell chrome that has no keys is swapped by exact text below, and every
   swap must match or the build fails, so a shell edit cannot silently leave
   English behind on /es/. */
"use strict";
const { swapContent, swapAttrs } = require("./i18n-tools");

const ORIGIN = "https://zapwrapnaples.com";

function hreflangPair(enUrl, esUrl) {
  return `  <link rel="alternate" hreflang="en" href="${enUrl}" />\n` +
         `  <link rel="alternate" hreflang="es" href="${esUrl}" />\n` +
         `  <link rel="alternate" hreflang="x-default" href="${enUrl}" />`;
}

/* the EN page gets its alternates too, right after the canonical */
function withHreflang(html, enUrl, esUrl) {
  return html.replace(/(<link rel="canonical" href="[^"]*" \/>)/, `$1\n${hreflangPair(enUrl, esUrl)}`);
}

function shellSwaps(d) {
  return [
    [">Skip to the main content<", ">Saltar al contenido principal<"],
    ['aria-label="Zap Wrap Naples - home"', 'aria-label="Zap Wrap Naples - inicio"'],
    ['<span class="nav__cta-full">Request an inspection</span><span class="nav__cta-short">Inspection</span>',
     `<span class="nav__cta-full">${d["nav.cta"]}</span><span class="nav__cta-short">${d["nav.cta.s"]}</span>`],
    ['<span class="nav__burger-label">Menu</span>', `<span class="nav__burger-label">${d["nav.menu"]}</span>`],
    ['aria-label="Primary"', 'aria-label="Principal"'],
    ['<a href="/#work">Work</a>', `<a href="/#work">${d["nav.work"]}</a>`],
    ['<a href="/#services">Services</a>', `<a href="/#services">${d["nav.services"]}</a>`],
    ['<a href="/#visualizer">Visualizer</a>', `<a href="/#visualizer">${d["nav.finishes"]}</a>`],
    ['<a href="/#faq">FAQ</a>', `<a href="/#faq">${d["nav.faq"]}</a>`],
    ['<a class="nav__call" href="tel:+12394065533">Call the studio</a>', `<a class="nav__call" href="tel:+12394065533">${d["nav.call"]}</a>`],
    ['aria-label="Breadcrumb"', 'aria-label="Ruta de navegaci&oacute;n"'],
    ['<a href="/work/">Builds</a>', '<a href="/work/">Trabajos</a>'],
    ['<a href="/films/">Color catalog</a>', '<a href="/films/">Cat&aacute;logo de colores</a>'],
    ['<a href="/visualizer/">Visualizer</a>', '<a href="/visualizer/">Visualizador</a>'],
    ['<a href="/color-change-wrap-naples/">Color change wraps</a>', '<a href="/color-change-wrap-naples/">Cambio de color</a>'],
    ['<a href="/fleet-wraps-naples/">Fleet wraps</a>', '<a href="/fleet-wraps-naples/">Flotas comerciales</a>'],
    ['<a href="/privacy.html">Privacy Policy</a>', `<a href="/privacy.html">${d["footer.privacy"]}</a>`],
    ['<a href="/terms.html">Terms of Service</a>', `<a href="/terms.html">${d["footer.terms"]}</a>`],
    ['<a href="/refunds.html">Refund Policy</a>', `<a href="/refunds.html">${d["footer.refunds"]}</a>`],
    ['<a href="/terms.html#accessibility">Accessibility</a>', `<a href="/terms.html#accessibility">${d["footer.a11y"]}</a>`],
    ['aria-label="Cookie notice"', 'aria-label="Aviso de cookies"'],
    ['id="consent-no">Decline<', `id="consent-no">${d["cookie.no"]}<`],
    ['id="consent-ok">Accept<', `id="consent-ok">${d["cookie.ok"]}<`],
    ['aria-label="Quick contact"', 'aria-label="Contacto r&aacute;pido"'],
  ];
}

function replaceOnce(html, from, to, label) {
  const i = html.indexOf(from);
  if (i === -1) throw new Error(`es page: text not found for swap (${label || from.slice(0, 50)})`);
  return html.slice(0, i) + to + html.slice(i + from.length);
}

/* opts: { enUrl, esUrl, title, desc, swaps: [[en, es], ...] } */
function toSpanish(html, dict, opts) {
  let out = swapAttrs(swapContent(html, dict, "es").html, dict);
  for (const [from, to] of shellSwaps(dict)) out = replaceOnce(out, from, to);
  for (const [from, to] of opts.swaps || []) out = replaceOnce(out, from, to);
  /* the long texts: consent and trademark line are whole-element swaps */
  out = out.replace(/(<p class="consent__text">)[\s\S]*?(<\/p>)/, `$1${dict["cookie.text"]}$2`);
  out = out.replace(/(<small class="footer__tm">)[\s\S]*?(<\/small>)/, `$1${dict["footer.tm"]}$2`);
  /* links: home, anchors on the home, and the two tool pages have Spanish twins */
  out = out
    .replace(/href="\/#/g, 'href="/es/#')
    .replace(/href="\/"/g, 'href="/es/"')
    .replace(/href="\/films\/"/g, 'href="/es/films/"')
    .replace(/href="\/visualizer\/"/g, 'href="/es/visualizer/"')
    .replace(/href="\/\?service=/g, 'href="/es/?service=')
    .replace(/href="\/\?visit=/g, 'href="/es/?visit=');
  /* head */
  const t = opts.title, d = opts.desc;
  out = out
    .replace(/<html lang="en">/, '<html lang="es" dir="ltr" data-baked="es">')
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${t}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, `$1${d}$2`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${t}$2`)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${d}$2`)
    .replace(/(<meta property="og:locale" content=")[^"]*(")/, "$1es_US$2")
    .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${opts.esUrl}$2`)
    .replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${t}$2`)
    .replace(/(<meta name="twitter:description" content=")[^"]*(")/, `$1${d}$2`)
    .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${opts.esUrl}$2`)
    .replace(/  <link rel="alternate" hreflang="[^\n]*\n/g, "");
  out = out.replace(/(<link rel="canonical" href="[^"]*" \/>)/, `$1\n${hreflangPair(opts.enUrl, opts.esUrl)}`);
  return out;
}

module.exports = { toSpanish, withHreflang, hreflangPair, ORIGIN };
