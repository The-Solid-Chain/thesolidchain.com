#!/usr/bin/env node
"use strict";

/**
 * Zero-dependency static site generator.
 *
 * Reads ./content.json (resolved relative to this script, not the caller's
 * cwd) and writes one page per language: ./index.html for the default
 * language and ./<lang>/index.html for the rest. Deterministic and idempotent:
 * running this twice against the same content.json produces byte-identical
 * output. The generated HTML is written already in the exact shape Prettier
 * expects (see site/.prettierrc.json), so `pnpm run lint` passes on the
 * committed file without ever invoking Prettier from here.
 *
 * Styles live in ./styles.css (hand-written, formatted by Prettier); this
 * script only emits markup.
 *
 * Editing flow: edit content.json -> `node build.js` -> commit both files.
 */

const fs = require("fs");
const path = require("path");

const CONTENT_PATH = path.join(__dirname, "content.json");
const SECTION_IDS = ["services", "process", "case", "about", "faq"];

/** HTML-escape a value before interpolating it into markup. */
function esc(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Indent every line of a block by `n` spaces. */
function indent(block, n) {
  const pad = " ".repeat(n);
  return block
    .split("\n")
    .map((line) => (line ? pad + line : line))
    .join("\n");
}

function mailto(email, subject) {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}`;
}

/** Relative href from page `lang` to the page of `target`. */
function langHref(shared, lang, target) {
  const root = lang === shared.defaultLang ? "" : "../";
  if (target === shared.defaultLang) return root || "./";
  return `${root}${target}/`;
}

function renderHeader(t, shared, lang, root) {
  const links = t.nav
    .map(
      (label, i) => `<li><a href="#${SECTION_IDS[i]}">${esc(label)}</a></li>`,
    )
    .join("\n");
  const langs = shared.languages
    .map((code) => {
      const current = code === lang ? ` aria-current="page"` : "";
      return `<a href="${langHref(shared, lang, code)}" hreflang="${code}" lang="${code}" title="${esc(shared.i18nNames[code])}"${current}>${code.toUpperCase()}</a>`;
    })
    .join("\n");
  return `<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="#top"><img src="${root}assets/tsc-logo-dark.svg" alt="" width="40" height="40" /><span>The Solid Chain</span></a>
    <nav class="main-nav" aria-label="Menu">
      <ul>
${indent(links, 8)}
      </ul>
    </nav>
    <nav class="langs" aria-label="Language">
${indent(langs, 6)}
    </nav>
    <a class="btn btn-small" href="#contact">${esc(t.contact.cta)}</a>
  </div>
</header>`;
}

function renderHero(t) {
  const tiles = t.trust
    .map(
      (x) => `<li>
  <span class="n">${esc(x.n)}</span>
  <span class="l">${esc(x.l)}</span>
</li>`,
    )
    .join("\n");
  return `<section class="hero" id="top">
  <div class="wrap">
    <p class="eyebrow">${esc(t.hero.eyebrow)}</p>
    <h1>${esc(t.hero.title)}</h1>
    <p class="lead">${esc(t.hero.lead)}</p>
    <p class="actions">
      <a class="btn" href="#contact">${esc(t.hero.cta)}</a>
      <a class="btn btn-ghost" href="#services">${esc(t.hero.secondary)}</a>
    </p>
    <ul class="trust">
${indent(tiles, 6)}
    </ul>
  </div>
</section>`;
}

function sectionHead(title, intro) {
  return `<h2>${esc(title)}</h2>
<p class="intro">${esc(intro)}</p>`;
}

function renderServices(services) {
  const cards = services.items
    .map(
      (s, i) => `<article class="card">
  <span class="num">0${i + 1}</span>
  <h3>${esc(s.title)}</h3>
  <p>${esc(s.text)}</p>
</article>`,
    )
    .join("\n");
  const h = services.highlight;
  return `<section class="section" id="services">
  <div class="wrap">
${indent(sectionHead(services.title, services.intro), 4)}
    <div class="cards">
${indent(cards, 6)}
    </div>
    <div class="highlight">
      <div>
        <h3>${esc(h.title)}</h3>
        <p>${esc(h.text)}</p>
      </div>
      <p class="example">${esc(h.example)}</p>
    </div>
  </div>
</section>`;
}

function renderProcess(proc) {
  const steps = proc.steps
    .map(
      (s) => `<li>
  <h3>${esc(s.title)}</h3>
  <p>${esc(s.text)}</p>
</li>`,
    )
    .join("\n");
  return `<section class="section section-alt" id="process">
  <div class="wrap">
${indent(sectionHead(proc.title, proc.intro), 4)}
    <ol class="steps">
${indent(steps, 6)}
    </ol>
  </div>
</section>`;
}

function renderCaseColumn(cls, title, items) {
  const lis = items.map((x) => `<li>${esc(x)}</li>`).join("\n");
  return `<div class="case-col ${cls}">
  <h3>${esc(title)}</h3>
  <ul>
${indent(lis, 4)}
  </ul>
</div>`;
}

function renderCase(c) {
  const cols = [
    renderCaseColumn("problem", c.problemTitle, c.problem),
    renderCaseColumn("solution", c.solutionTitle, c.solution),
    renderCaseColumn("result", c.resultTitle, c.result),
  ].join("\n");
  return `<section class="section" id="case">
  <div class="wrap">
${indent(sectionHead(c.title, c.intro), 4)}
    <div class="case">
${indent(cols, 6)}
    </div>
    <div class="next">
      <div>
        <h3>${esc(c.nextTitle)}</h3>
        <p>${esc(c.nextText)}</p>
      </div>
      <a class="btn" href="#contact">${esc(c.nextCta)}</a>
    </div>
  </div>
</section>`;
}

function renderAbout(about, shared, root) {
  const paras = about.text.map((x) => `<p>${esc(x)}</p>`).join("\n");
  return `<section class="section section-dark" id="about">
  <div class="wrap about">
    <div>
      <h2>${esc(about.title)}</h2>
${indent(paras, 6)}
    </div>
    <aside class="founder">
      <img src="${root}assets/tsc-logo.svg" alt="" width="72" height="72" />
      <p class="founder-name">${esc(shared.founder.name)}</p>
      <p class="founder-role">${esc(about.founderRole)}</p>
      <a href="${esc(shared.founder.url)}">${esc(about.founderLabel)} →</a>
    </aside>
  </div>
</section>`;
}

function renderFaq(faq) {
  const items = faq.items
    .map(
      (i) => `<details>
  <summary>${esc(i.q)}</summary>
  <p>${esc(i.a)}</p>
</details>`,
    )
    .join("\n");
  return `<section class="section" id="faq">
  <div class="wrap narrow">
    <h2>${esc(faq.title)}</h2>
${indent(items, 4)}
  </div>
</section>`;
}

function renderContact(contact, shared) {
  return `<section class="section contact" id="contact">
  <div class="wrap narrow">
    <h2>${esc(contact.title)}</h2>
    <p class="intro">${esc(contact.text)}</p>
    <p class="actions">
      <a class="btn" href="${esc(mailto(shared.email, contact.subject))}">${esc(contact.cta)}</a>
    </p>
    <p class="email"><a href="mailto:${esc(shared.email)}">${esc(shared.email)}</a></p>
  </div>
</section>`;
}

function renderFooter(t, shared) {
  const links = shared.socials
    .map((s) => `<a href="${esc(s.url)}">${esc(s.label)}</a>`)
    .join("\n");
  return `<footer class="site-footer">
  <div class="wrap footer-inner">
    <p>© ${esc(shared.year)} The Solid Chain · ${esc(t.footer.founder)} <a href="${esc(shared.founder.url)}">${esc(shared.founder.name)}</a></p>
    <p class="social">
${indent(links, 6)}
    </p>
  </div>
</footer>`;
}

function pageUrl(shared, code) {
  return code === shared.defaultLang
    ? `${shared.site}/`
    : `${shared.site}/${code}/`;
}

function render(content, lang) {
  const { shared } = content;
  const t = content.i18n[lang];
  t.case.nextCta = t.hero.cta;
  const root = lang === shared.defaultLang ? "" : "../";
  const alternates = shared.languages
    .map(
      (code) =>
        `<link rel="alternate" hreflang="${code}" href="${pageUrl(shared, code)}" />`,
    )
    .concat([
      `<link rel="alternate" hreflang="x-default" href="${pageUrl(shared, shared.defaultLang)}" />`,
    ])
    .join("\n");
  const body = [
    renderHeader(t, shared, lang, root),
    `<main>`,
    indent(
      [
        renderHero(t),
        renderServices(t.services),
        renderProcess(t.process),
        renderCase(t.case),
        renderAbout(t.about, shared, root),
        renderFaq(t.faq),
        renderContact(t.contact, shared),
      ].join("\n"),
      2,
    ),
    `</main>`,
    renderFooter(t, shared),
  ].join("\n");
  return `<!doctype html>
<html lang="${esc(lang)}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="description" content="${esc(t.meta.description)}" />
    <title>${esc(t.meta.title)}</title>
    <link rel="canonical" href="${pageUrl(shared, lang)}" />
${indent(alternates, 4)}
    <link rel="icon" href="${root}favicon.ico" sizes="32x32" />
    <link rel="icon" type="image/svg+xml" href="${root}tsc-favicon.svg" />
    <link rel="icon" type="image/png" sizes="32x32" href="${root}favicon-32.png" />
    <link rel="icon" type="image/png" sizes="16x16" href="${root}favicon-16.png" />
    <link rel="apple-touch-icon" href="${root}apple-touch-icon.png" />
    <link rel="stylesheet" href="${root}styles.css" />
  </head>
  <body>
${indent(body, 4)}
  </body>
</html>
`;
}

function main() {
  const content = JSON.parse(fs.readFileSync(CONTENT_PATH, "utf8"));
  content.shared.i18nNames = {};
  for (const code of content.shared.languages) {
    content.shared.i18nNames[code] = content.i18n[code].langName;
  }
  for (const lang of content.shared.languages) {
    const dir =
      lang === content.shared.defaultLang
        ? __dirname
        : path.join(__dirname, lang);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "index.html"), render(content, lang));
  }
}

main();
