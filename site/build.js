#!/usr/bin/env node
"use strict";

/**
 * Zero-dependency static site generator.
 *
 * Reads ./content.json (resolved relative to this script, not the caller's
 * cwd) and writes the complete ./index.html. Deterministic and idempotent:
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
const OUTPUT_PATH = path.join(__dirname, "index.html");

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

function mailto(contact) {
  const subject = encodeURIComponent("Proyecto para The Solid Chain");
  return `mailto:${contact.email}?subject=${subject}`;
}

function renderNav(nav, contact) {
  const links = nav
    .map(
      (item) => `<li><a href="${esc(item.href)}">${esc(item.label)}</a></li>`,
    )
    .join("\n");
  return `<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="#top"><img src="assets/tsc-logo-dark.svg" alt="" width="40" height="40" /><span>The Solid Chain</span></a>
    <nav aria-label="Principal">
      <ul>
${indent(links, 8)}
      </ul>
    </nav>
    <a class="btn btn-small" href="#contacto">${esc(contact.cta)}</a>
  </div>
</header>`;
}

function renderHero(hero, trust) {
  const tiles = trust
    .map(
      (t) => `<li>
  <span class="n">${esc(t.n)}</span>
  <span class="l">${esc(t.l)}</span>
</li>`,
    )
    .join("\n");
  return `<section class="hero" id="top">
  <div class="wrap">
    <p class="eyebrow">${esc(hero.eyebrow)}</p>
    <h1>${esc(hero.title)}</h1>
    <p class="lead">${esc(hero.lead)}</p>
    <p class="actions">
      <a class="btn" href="#contacto">${esc(hero.cta)}</a>
      <a class="btn btn-ghost" href="${esc(hero.secondary.href)}">${esc(hero.secondary.label)}</a>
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
      (s) => `<article class="card">
  <span class="num">${esc(s.icon)}</span>
  <h3>${esc(s.title)}</h3>
  <p>${esc(s.text)}</p>
</article>`,
    )
    .join("\n");
  return `<section class="section" id="servicios">
  <div class="wrap">
${indent(sectionHead(services.title, services.intro), 4)}
    <div class="cards">
${indent(cards, 6)}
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
  return `<section class="section section-alt" id="proceso">
  <div class="wrap">
${indent(sectionHead(proc.title, proc.intro), 4)}
    <ol class="steps">
${indent(steps, 6)}
    </ol>
  </div>
</section>`;
}

function renderProjects(projects) {
  const cards = projects.items
    .map((p) => {
      const name = p.url
        ? `<a href="${esc(p.url)}">${esc(p.name)}</a>`
        : esc(p.name);
      return `<article class="card project">
  <p class="sector">${esc(p.sector)}<span class="status">${esc(p.status)}</span></p>
  <h3>${name}</h3>
  <p>${esc(p.text)}</p>
</article>`;
    })
    .join("\n");
  return `<section class="section" id="proyectos">
  <div class="wrap">
${indent(sectionHead(projects.title, projects.intro), 4)}
    <div class="cards cards-2">
${indent(cards, 6)}
    </div>
  </div>
</section>`;
}

function renderAbout(about) {
  const paras = about.text.map((t) => `<p>${esc(t)}</p>`).join("\n");
  const f = about.founder;
  return `<section class="section section-dark" id="nosotros">
  <div class="wrap about">
    <div>
      <h2>${esc(about.title)}</h2>
${indent(paras, 6)}
    </div>
    <aside class="founder">
      <img src="assets/tsc-logo.svg" alt="" width="72" height="72" />
      <p class="founder-name">${esc(f.name)}</p>
      <p class="founder-role">${esc(f.role)}</p>
      <a href="${esc(f.url)}">${esc(f.label)} →</a>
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
  return `<section class="section" id="preguntas">
  <div class="wrap narrow">
    <h2>${esc(faq.title)}</h2>
${indent(items, 4)}
  </div>
</section>`;
}

function renderContact(contact) {
  return `<section class="section contact" id="contacto">
  <div class="wrap narrow">
    <h2>${esc(contact.title)}</h2>
    <p class="intro">${esc(contact.text)}</p>
    <p class="actions">
      <a class="btn" href="${esc(mailto(contact))}">${esc(contact.cta)}</a>
    </p>
    <p class="email"><a href="mailto:${esc(contact.email)}">${esc(contact.email)}</a></p>
  </div>
</section>`;
}

function renderFooter(footer, socials) {
  const links = socials
    .map((s) => `<a href="${esc(s.url)}">${esc(s.label)}</a>`)
    .join("\n");
  return `<footer class="site-footer">
  <div class="wrap footer-inner">
    <p>© ${esc(footer.year)} ${esc(footer.text)} · ${esc(footer.founder)} <a href="${esc(footer.founderUrl)}">${esc(footer.founderName)}</a></p>
    <p class="social">
${indent(links, 6)}
    </p>
  </div>
</footer>`;
}

function render(content) {
  const { meta } = content;
  const body = [
    renderNav(content.nav, content.contact),
    `<main>`,
    indent(
      [
        renderHero(content.hero, content.trust),
        renderServices(content.services),
        renderProcess(content.process),
        renderProjects(content.projects),
        renderAbout(content.about),
        renderFaq(content.faq),
        renderContact(content.contact),
      ].join("\n"),
      2,
    ),
    `</main>`,
    renderFooter(content.footer, content.socials),
  ].join("\n");
  return `<!doctype html>
<html lang="${esc(meta.lang)}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="description" content="${esc(meta.description)}" />
    <title>${esc(meta.title)}</title>
    <link rel="icon" href="favicon.ico" sizes="32x32" />
    <link rel="icon" type="image/svg+xml" href="tsc-favicon.svg" />
    <link rel="icon" type="image/png" sizes="32x32" href="favicon-32.png" />
    <link rel="icon" type="image/png" sizes="16x16" href="favicon-16.png" />
    <link rel="apple-touch-icon" href="apple-touch-icon.png" />
    <link rel="stylesheet" href="styles.css" />
  </head>
  <body>
${indent(body, 4)}
  </body>
</html>
`;
}

function main() {
  const content = JSON.parse(fs.readFileSync(CONTENT_PATH, "utf8"));
  fs.writeFileSync(OUTPUT_PATH, render(content));
}

main();
