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

function kicker(text) {
  return `<p class="kicker">// ${esc(text)}</p>`;
}

function renderHeader(t, shared, lang, root) {
  const links = t.nav
    .map((item) => `<li><a href="#${esc(item.id)}">${esc(item.label)}</a></li>`)
    .join("\n");
  const langs = shared.languages
    .map((code) => {
      const current = code === lang ? ` aria-current="page"` : "";
      return `<a href="${langHref(shared, lang, code)}" hreflang="${code}" lang="${code}" title="${esc(shared.i18nNames[code])}"${current}>${code.toUpperCase()}</a>`;
    })
    .join("\n");
  return `<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="#top"><img src="${root}assets/tsc-logo.svg" alt="" width="44" height="44" /><span>The Solid Chain</span></a>
    <nav class="main-nav" aria-label="Menu">
      <ul>
${indent(links, 8)}
      </ul>
    </nav>
    <nav class="langs" aria-label="Language">
${indent(langs, 6)}
    </nav>
    <a class="btn btn-small" href="#contact">${esc(t.navCta)}</a>
  </div>
</header>`;
}

function renderChat(t, shared, root) {
  const c = t.chat;
  const rows = shared.chatRows
    .map(
      ([id, pct], i) => `<tr>
  <td><span class="id">${esc(id)}</span></td>
  <td>${esc(c.zones[i])}</td>
  <td class="down">${esc(pct)}</td>
</tr>`,
    )
    .join("\n");
  return `<div class="demo">
  <figure class="chat" aria-label="${esc(c.label)}">
    <div class="chat-bar">
      <span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>
      <span>${esc(c.title)}</span>
      <span class="shield">🔒 ${esc(c.badge)}</span>
    </div>
    <div class="chat-body">
      <p class="q">${esc(c.question)}</p>
      <div class="a">
        <p>${esc(c.answer)}</p>
        <table>
          <tbody>
${indent(rows, 12)}
          </tbody>
        </table>
      </div>
    </div>
    <figcaption>ⓘ ${esc(c.note)}</figcaption>
  </figure>
  <a class="chip" href="#about">
    <img class="avatar" src="${root}${esc(shared.founder.avatar)}" alt="" width="54" height="54" />
    <span><b>${esc(shared.founder.name)}</b>${esc(t.chip)}</span>
  </a>
</div>`;
}

function renderHero(t, shared, root) {
  const [a, b, c] = t.hero.title;
  const stats = t.stats
    .map(
      (x) => `<li>
  <b>${esc(x.n)}</b>
  <span>${esc(x.l)}</span>
</li>`,
    )
    .join("\n");
  return `<section class="hero" id="top">
  <div class="wrap hero-grid">
    <div>
      ${kicker(t.hero.kicker)}
      <h1>${esc(a)} <span>${esc(b)}</span> ${esc(c)}</h1>
      <p class="lead">${esc(t.hero.lead)}</p>
      <p class="actions">
        <a class="btn" href="#contact">${esc(t.hero.cta)}</a>
        <a class="btn btn-ghost" href="#case">${esc(t.hero.secondary)} →</a>
      </p>
    </div>
${indent(renderChat(t, shared, root), 4)}
  </div>
  <div class="wrap">
    <ul class="stats">
${indent(stats, 6)}
    </ul>
  </div>
</section>`;
}

function renderAbout(t, shared, root) {
  const a = t.about;
  const badges = a.badges.map((x) => `<li>${esc(x)}</li>`).join("\n");
  const profiles = shared.founder.profiles
    .map((x) => `<a class="pill" href="${esc(x.url)}">${esc(x.label)}</a>`)
    .concat([
      `<a class="pill pill-cv" href="${esc(shared.founder.cv)}">⬇ ${esc(a.cvLabel)}</a>`,
    ])
    .join("\n");
  return `<section class="section" id="about">
  <div class="wrap about">
    <div class="photo">
      <img src="${root}${esc(shared.founder.photo)}" srcset="${root}${esc(shared.founder.photo)} 720w, ${root}${esc(shared.founder.photo2x)} 1440w" sizes="(max-width: 860px) 90vw, 480px" alt="${esc(a.photoAlt)}" width="720" height="900" loading="lazy" />
      <p class="sig"><b>${esc(shared.founder.name)}</b> · <span>${esc(a.founderRole)}</span><br />${esc(a.founderSub)}</p>
    </div>
    <div>
      ${kicker(a.kicker)}
      <h2>${esc(a.title)}</h2>
      <p class="text">${esc(a.text)}</p>
      <ul class="badges">
${indent(badges, 8)}
      </ul>
      <p class="profiles">
${indent(profiles, 8)}
      </p>
      <p><a href="${esc(shared.founder.url)}">${esc(a.founderLabel)} →</a></p>
    </div>
  </div>
</section>`;
}

function renderServices(t) {
  const cards = t.services.items
    .map(
      (s, i) => `<article class="card">
  <span class="num">0${i + 1}</span>
  <h3>${esc(s.title)}</h3>
  <p>${esc(s.text)}</p>
</article>`,
    )
    .join("\n");
  return `<section class="section" id="services">
  <div class="wrap">
    ${kicker(t.kickers.services)}
    <h2>${esc(t.services.title)}</h2>
    <p class="intro">${esc(t.services.intro)}</p>
    <div class="cards">
${indent(cards, 6)}
    </div>
  </div>
</section>`;
}

function renderProcess(t) {
  const steps = t.process.steps
    .map(
      (s) => `<li>
  <h3>${esc(s.title)}</h3>
  <p>${esc(s.text)}</p>
</li>`,
    )
    .join("\n");
  return `<section class="section section-alt" id="process">
  <div class="wrap">
    ${kicker(t.kickers.process)}
    <h2>${esc(t.process.title)}</h2>
    <p class="intro">${esc(t.process.intro)}</p>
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

function renderCase(t) {
  const c = t.case;
  const cols = [
    renderCaseColumn("problem", c.problemTitle, c.problem),
    renderCaseColumn("solution", c.solutionTitle, c.solution),
    renderCaseColumn("result", c.resultTitle, c.result),
  ].join("\n");
  return `<section class="section" id="case">
  <div class="wrap">
    ${kicker(t.kickers.case)}
    <h2>${esc(c.title)}</h2>
    <p class="intro">${esc(c.intro)}</p>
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

function renderFaq(t) {
  const items = t.faq.items
    .map(
      (i) => `<details>
  <summary>${esc(i.q)}</summary>
  <p>${esc(i.a)}</p>
</details>`,
    )
    .join("\n");
  return `<section class="section section-alt" id="faq">
  <div class="wrap narrow">
    ${kicker(t.kickers.faq)}
    <h2>${esc(t.faq.title)}</h2>
${indent(items, 4)}
  </div>
</section>`;
}

function renderContact(t, shared) {
  const c = t.contact;
  return `<section class="section contact" id="contact">
  <div class="wrap narrow">
    ${kicker(t.kickers.contact)}
    <h2>${esc(c.title)}</h2>
    <p class="intro">${esc(c.text)}</p>
    <p class="actions">
      <a class="btn" href="${esc(mailto(shared.email, c.subject))}">${esc(c.cta)}</a>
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
    `<div class="top">`,
    indent(
      [renderHeader(t, shared, lang, root), renderHero(t, shared, root)].join(
        "\n",
      ),
      2,
    ),
    `</div>`,
    `<main>`,
    indent(
      [
        renderAbout(t, shared, root),
        renderServices(t),
        renderProcess(t),
        renderCase(t),
        renderFaq(t),
        renderContact(t, shared),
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
    <link rel="preload" href="${root}assets/fonts/inter-latin.woff2" as="font" type="font/woff2" crossorigin />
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
