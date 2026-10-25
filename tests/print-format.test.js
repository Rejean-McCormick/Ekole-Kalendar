'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

test('Les deux impressions ont des pages Lettre distinctes', () => {
  const css = read('styles.css');
  assert.match(css, /@page month-sheet\s*\{\s*size:\s*letter portrait\s*;/);
  assert.match(css, /@page year-sheet\s*\{\s*size:\s*letter landscape\s*;/);
  assert.match(css, /\.month-print-page\s*\{\s*page:\s*month-sheet\s*\}/);
  assert.match(css, /\.year-print-page\s*\{[^}]*page:\s*year-sheet\b/);
});

test('La version annuelle prévoit exactement 12 mois sur un seul feuillet 4 × 3', () => {
  const css = read('styles.css');
  const js = read('src/app.js');
  assert.match(css, /\.year-print-grid\s*\{[^}]*grid-template-columns:\s*repeat\(4,/);
  assert.match(css, /\.year-print-grid\s*\{[^}]*grid-template-rows:\s*repeat\(3,/);
  assert.match(js, /Array\.from\(\{length:\s*12\}/);
  assert.match(js, /core\.SLOTS\.map\(slot =>/);
});


test('Chaque sortie imprimable utilise l’ordre de semaine enregistré', () => {
  const js = read('src/app.js');
  const html = read('index.html');
  assert.match(html, /id="week-start"/);
  assert.match(html, /value="monday"/);
  assert.match(html, /value="sunday"/);
  assert.match(js, /core\.monthCells\(year, month, state\.weekStartsOn\)/);
  assert.match(js, /orderedWeekHeadings\(\)/);
  assert.match(js, /core\.weekdayOrder\(state\.weekStartsOn\)\.map\(i =>/);
});
