'use strict';

// One script and one stylesheet instead of ~30 files per visit.
//
// index.html keeps listing every script (the sandbox build and `?nobundle`
// use it as it is). When the server sends the page it swaps those tags for
// /v/<version>/app.js and /v/<version>/app.css: the files joined in the same
// order. The version changes with every deploy, so those two URLs can be
// cached for a year by browsers, the installed app and Vercel's CDN, and the
// serverless function builds them about once per deploy instead of answering
// dozens of requests for every player.

const fs = require('fs');
const path = require('path');

const PUBLIC = path.join(__dirname, '..', 'public');
const VERSION = (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 10) ||
  `dev${Date.now().toString(36)}`;

const SCRIPT_TAG = /^[ \t]*<script src="(\/js\/[\w-]+\.js)"><\/script>\r?\n/gm;
const STYLE_TAG = /^[ \t]*<link rel="stylesheet" href="(\/css\/[\w-]+\.css)">\r?\n/gm;

let cache = null;

function read(rel) {
  return fs.readFileSync(path.join(PUBLIC, rel.replace(/^\//, '')), 'utf8');
}

function build() {
  const html = read('index.html');
  const scripts = [...html.matchAll(SCRIPT_TAG)].map(m => m[1]);
  const styles = [...html.matchAll(STYLE_TAG)].map(m => m[1]);

  // Classic scripts already share one global scope, so joining them keeps
  // every top-level declaration visible to the files after it. The `;`
  // guards against a file that ends without one.
  const js = scripts.map(src => `// ${src}\n${read(src)}\n;`).join('\n');
  const css = styles.map(href => `/* ${href} */\n${read(href)}`).join('\n');

  let first = true;
  const bundled = html
    .replace(STYLE_TAG, (m) => {
      if (!first) return '';
      first = false;
      return m.replace(/href="[^"]+"/, `href="/v/${VERSION}/app.css"`);
    });
  let firstScript = true;
  const page = bundled.replace(SCRIPT_TAG, (m) => {
    if (!firstScript) return '';
    firstScript = false;
    return m.replace(/src="[^"]+"/, `src="/v/${VERSION}/app.js"`);
  });

  return { page, js, css, scripts, styles };
}

function get() {
  // Rebuilt on every call while developing, so edits show up on reload.
  if (!cache || VERSION.startsWith('dev')) cache = build();
  return cache;
}

module.exports = { VERSION, get, build };
