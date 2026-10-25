'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

test('Le SVG fourni est inclus et référencé dans l’interface et les impressions', () => {
  const svg = read('assets/logo-kalendar.svg');
  const html = read('index.html');
  const app = read('src/app.js');
  const css = read('styles.css');
  assert.match(svg, /viewBox="0 0 209 92"/);
  assert.match(svg, /fill="#1e6864"/);
  assert.doesNotMatch(svg, /<script|onload=|javascript:/i);
  assert.match(html, /class="brand-logo" src="assets\/logo-kalendar\.svg"/);
  assert.match(html, /rel="icon" href="assets\/logo-kalendar\.svg"/);
  assert.equal((app.match(/class="print-brand-logo" src="assets\/logo-kalendar\.svg"/g)||[]).length,2);
  assert.match(css, /\.print-brand-logo\{[^}]*width:18mm;/);
  assert.doesNotMatch(html, /brand-emblem/);
  assert.match(html, /<title>Kalendar \| Calendrier familial et scolaire<\/title>/);
  assert.match(html, /class="brand-name">Kalendar/);
  assert.equal((app.match(/Kalendar · Calendrier familial/g) || []).length, 2);
  assert.doesNotMatch(html, /Calendrier familial · Ekole/);
});
