#!/usr/bin/env node
// Compiles the pages' JSX at deploy, so phones no longer download Babel (~550 KB compressed) and
// translate app.js on every load (433 ms for the RA profile at 4x CPU slowdown, 2026-12-20).
//
//   node scripts/build-jsx.js --version     prints the Babel version the pages pin (to install it)
//   node scripts/build-jsx.js <siteRoot>    compiles in place, in the assembled site only
//
// Locally nothing changes: the pages keep `<script type="text/babel" data-type="module" src>` and
// the pinned @babel/standalone translates them in the browser. Here each such app.js is compiled
// with the same Babel version and the same options Babel uses for those script tags (react classic
// + env, modules kept, ES module targets), the tag becomes `<script type="module" src>` and the
// Babel <script> is removed. A page with an inline text/babel script stops the build: it would
// break without Babel.
//
// Babel is loaded from BABEL_DIR (a folder holding node_modules/@babel/standalone), else the
// normal module path. deploy.yml installs it into a temp folder so the repo's own dependencies
// (sharp, the RA API) are not installed on every deploy.
'use strict';
const fs = require('fs');
const path = require('path');

const BABEL_TAG = /[ \t]*(?:<!--[^\n]*Babel[^\n]*-->\s*\n)?[ \t]*<script src="https:\/\/unpkg\.com\/@babel\/standalone@([^/"]+)\/babel\.min\.js"><\/script>[ \t]*\n?/;
const JSX_TAG = /<script type="text\/babel" data-type="module" src="([^"]+)"><\/script>/g;
const HAS_JSX = /<script type="text\/babel" data-type="module" src=/;
const INLINE_JSX = /<script type="text\/(?:babel|jsx)"(?![^>]*\ssrc=)/;
const SKIP_DIRS = new Set(['node_modules', 'data', '.git', 'admin', 'backlog', 'scripts', '--debug']);

function htmlFiles(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) htmlFiles(path.join(dir, e.name), out); }
    else if (e.name.endsWith('.html')) out.push(path.join(dir, e.name));
  }
  return out;
}

// Pages that use Babel, with the version each pins
function babelPages(root) {
  return htmlFiles(root).map(file => {
    const html = fs.readFileSync(file, 'utf8');
    const m = html.match(BABEL_TAG);
    return m || HAS_JSX.test(html) || INLINE_JSX.test(html) ? { file, html, version: m && m[1] } : null;
  }).filter(Boolean);
}

function pinnedVersion(pages) {
  const versions = [...new Set(pages.map(p => p.version))];
  if (!versions.length) throw new Error('no page loads @babel/standalone');
  if (versions.length > 1 || !versions[0]) {
    throw new Error('pages pin different Babel versions: ' + pages.map(p => `${p.file}=${p.version || 'none'}`).join(', '));
  }
  if (!/^\d+\.\d+\.\d+$/.test(versions[0])) throw new Error(`Babel is not pinned to an exact version: ${versions[0]}`);
  return versions[0];
}

function loadBabel() {
  const from = process.env.BABEL_DIR ? [path.resolve(process.env.BABEL_DIR)] : undefined;
  return require(require.resolve('@babel/standalone', from && { paths: from }));
}

function main() {
  const args = process.argv.slice(2);
  if (args[0] === '--version') {
    process.stdout.write(pinnedVersion(babelPages(path.resolve(args[1] || '.'))) + '\n');
    return;
  }
  const root = path.resolve(args[0] || '_site');
  const pages = babelPages(root);
  const version = pinnedVersion(pages);
  const Babel = loadBabel();
  if (Babel.version !== version) throw new Error(`pages pin Babel ${version}, but ${Babel.version} is installed`);

  const done = new Set();
  let before = 0, after = 0;
  for (const page of pages) {
    if (INLINE_JSX.test(page.html)) throw new Error(`${path.relative(root, page.file)} has an inline text/babel script`);
    let html = page.html.replace(JSX_TAG, (tag, src) => {
      const file = path.resolve(path.dirname(page.file), src);
      if (!done.has(file)) {
        const code = fs.readFileSync(file, 'utf8');
        const out = Babel.transform(code, {
          filename: src,
          presets: [['react', { runtime: 'classic' }], ['env', { modules: false }]],
          targets: { esmodules: true },
        }).code;
        fs.writeFileSync(file, out + '\n');
        done.add(file);
        before += code.length; after += out.length;
      }
      return `<script type="module" src="${src}"></script>`;
    });
    html = html.replace(BABEL_TAG, '');
    if (html.includes('@babel/standalone') || html.includes('text/babel')) {
      throw new Error(`${path.relative(root, page.file)} still loads Babel or has a text/babel script`);
    }
    fs.writeFileSync(page.file, html);
  }
  console.log(`build-jsx: Babel ${version}, ${pages.length} pages, ${done.size} scripts compiled (${Math.round(before / 1024)} KB -> ${Math.round(after / 1024)} KB)`);
}

try { main(); } catch (e) { console.error('build-jsx: ' + e.message); process.exit(1); }
