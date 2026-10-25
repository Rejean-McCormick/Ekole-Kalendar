'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {runInNewContext} = require('node:vm');
const read = rel => fs.readFileSync(path.join(__dirname,'..',rel),'utf8');

test('Kalendar is the visible product name and export name', () => {
  const html=read('index.html');
  const app=read('src/app.js');
  const meta=JSON.parse(read('package.json'));
  assert.equal(meta.name,'kalendar');
  assert.match(html, /Kalendar · Organisation familiale/);
  assert.match(html, /Kalendar · Outil familial indépendant/);
  assert.match(app, /kalendar-family-calendar\.json/);
});

test('Old localStorage key and file format remain accepted after the rename', () => {
  const app=read('src/app.js');
  const core=require('../src/core.js');
  assert.match(app,/KEY = 'kalendar\.state\.v1'/);
  assert.match(app,/LEGACY_KEY = 'kalendrier\.state\.v1'/);
  assert.match(app,/OLDEST_KEY = 'ekole\.calendrier\.v1'/);
  assert.match(app,/for \(const storageKey of \[KEY, LEGACY_KEY, OLDEST_KEY\]\)/);
  const original=core.defaultState('2026-10-24');
  original.colors.papa='#004488';
  assert.equal(core.sanitizeState(original).colors.papa, '#004488');
  assert.equal(original.format, 'ekole.calendrier/1');
});

test('Browser globals retain legacy aliases for old bundled integrations', () => {
  const ctx={window:{}};
  runInNewContext(read('src/core.js'),ctx);
  runInNewContext(read('src/school-catalog.js'),ctx);
  runInNewContext(read('data/cssbe-2026-2027.js'),ctx);
  runInNewContext(read('data/quebec-2026-2027.js'),ctx);
  assert.equal(ctx.window.KalendarCore,ctx.window.KalendrierCore);
  assert.equal(ctx.window.KalendarCore,ctx.window.EkoleCalendarCore);
  assert.equal(ctx.window.KalendarSchoolCatalog,ctx.window.KalendrierSchoolCatalog);
  assert.equal(ctx.window.KalendarSchoolCatalog,ctx.window.EkoleSchoolCatalog);
  assert.equal(ctx.window.KalendarSchoolData,ctx.window.KalendrierSchoolData);
  assert.equal(ctx.window.KalendarSchoolData,ctx.window.EkoleSchoolData);
  assert.equal(ctx.window.KalendarQuebecSchoolCatalog,ctx.window.KalendrierQuebecSchoolCatalog);
  assert.equal(ctx.window.KalendarQuebecSchoolCatalog,ctx.window.EkoleQuebecSchoolCatalog);
});
