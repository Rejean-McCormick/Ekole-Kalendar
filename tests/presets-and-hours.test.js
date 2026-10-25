'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');
const read = p => fs.readFileSync(path.join(__dirname,'..',p),'utf8');

test('Les repères acceptent 15 h 10, génèrent les bonnes étiquettes et persistent', () => {
  const state = core.defaultState('2026-10-19');
  state.dayMarks = {start:'08:00',middle:'12:00',evening:'15:10'};
  assert.equal(core.validateDayMarks(state.dayMarks),true);
  assert.equal(core.daySlotLabels(state.dayMarks).afternoon,'12:00–15:10');
  assert.equal(core.daySlotLabels(state.dayMarks).evening,'15:10–dodo');
  assert.deepEqual(core.sanitizeState(JSON.parse(JSON.stringify(state))).dayMarks,state.dayMarks);
});

test('Les heures invalides ne sont pas acceptées et la migration reste à 16 h', () => {
  const state = core.defaultState();
  assert.equal(core.validateDayMarks({start:'08:00',middle:'12:00',evening:'11:50'}),false);
  assert.equal(core.validateDayMarks({start:'08:00',middle:'12:00',evening:'15:70'}),false);
  delete state.dayMarks;
  assert.equal(core.sanitizeState(state).dayMarks.evening,'16:00');
});

test('Modèle 2-2-3 alterne bien les deux semaines, sans toucher aux exceptions', () => {
  const s = core.defaultState('2026-10-19');
  s.overrides['2026-10-20'] = { evening:'maman' };
  core.applyCustodyPreset(s,'223','papa');
  const labels = w => s.custody.weeks[w].map(day=>day.evening[0]).join('');
  assert.equal(labels(0),'ppmmppp');
  assert.equal(labels(1),'mmppmmm');
  assert.equal(core.custodyAt(s,'2026-10-20','evening'),'maman');
  assert.equal(s.custody.repeatWeeks,2);
});

test('Modèles 5-2-2-5, une fin de semaine sur deux, semaine unique', () => {
  const s = core.defaultState('2026-10-19');
  core.applyCustodyPreset(s,'5225','maman');
  assert.deepEqual(s.custody.weeks[0].map(x=>x.evening),['maman','maman','papa','papa','maman','maman','maman']);
  assert.deepEqual(s.custody.weeks[1].map(x=>x.evening),['maman','maman','papa','papa','papa','papa','papa']);
  core.applyCustodyPreset(s,'weekends','papa');
  assert.equal(s.custody.weeks[1][4].morning,'papa');
  assert.equal(s.custody.weeks[1][4].evening,'maman');
  assert.equal(s.custody.weeks[1][6].evening,'maman');
  core.applyCustodyPreset(s,'weekly','maman');
  assert.equal(s.custody.repeatWeeks,1);
  assert.equal(s.custody.weeks[0][1].morning,'maman');
});

test('Application d’un modèle conserve les heures et les congés existants', () => {
  const s = core.defaultState();
  s.dayOffOverrides['2026-10-26']=true;
  s.logistics.weeks[0][4] = {before:null, after:null, transfer:{departure:'15:10',arrival:'15:10',from:null,to:null}};
  core.applyCustodyPreset(s,'alternating','maman');
  assert.equal(s.logistics.weeks[0][4].transfer.departure,'15:10');
  assert.equal(s.dayOffOverrides['2026-10-26'],true);
});

test('Interface inclut les trois repères, modèles de garde et transfert prédéfini', () => {
  const html = read('index.html');
  const js = read('src/app.js');
  for (const id of ['mark-start','mark-middle','mark-evening','save-day-marks','custody-preset','preset-parent','apply-custody-preset','exchange-preset','apply-exchange-preset']) assert.match(html,new RegExp(`id="${id}"`));
  assert.match(js,/core\.applyCustodyPreset\(/);
  assert.match(js,/core\.validateDayMarks\(/);
  assert.match(js,/SLOT_LABELS\.evening/);
  assert.match(js,/printLegend\(compact/);
});
