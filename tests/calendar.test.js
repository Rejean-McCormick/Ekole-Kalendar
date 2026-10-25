'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../src/core');
const data = require('../data/cssbe-2026-2027.json');

test('Grille de 7 jours du lundi au dimanche avec jours des mois voisins', () => {
  const cells = core.monthCells(2026, 9);
  assert.equal(cells[0].iso, '2026-09-28');
  assert.equal(cells[0].day, 28);
  assert.equal(cells[6].iso, '2026-10-04');
  assert.equal(cells.at(-1).iso, '2026-11-01');
  assert.equal(cells.length % 7, 0);
  assert.equal(cells.filter(c => c.inMonth).length, 31);
});


test('Le premier jour peut être dimanche ou lundi sans perdre de dates', () => {
  assert.deepEqual(core.weekdayOrder('monday'), [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(core.weekdayOrder('sunday'), [6, 0, 1, 2, 3, 4, 5]);
  const monday = core.monthCells(2026, 9, 'monday');
  const sunday = core.monthCells(2026, 9, 'sunday');
  assert.equal(monday[0].iso, '2026-09-28');
  assert.equal(sunday[0].iso, '2026-09-27');
  assert.equal(sunday[6].iso, '2026-10-03');
  assert.equal(sunday.at(-1).iso, '2026-10-31');
  assert.deepEqual(monday.filter(c => c.inMonth).map(c => c.iso), sunday.filter(c => c.inMonth).map(c => c.iso));
  for (const start of ['monday', 'sunday']) {
    for (let i = 0; i < 12; i++) {
      const d = new Date(Date.UTC(2026, i + 6, 1));
      const cells = core.monthCells(d.getUTCFullYear(), d.getUTCMonth(), start);
      const actual = cells.filter(c => c.inMonth);
      assert.equal(actual.length, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate());
      assert.equal(cells.length % 7, 0);
      assert.equal(core.dayIndex(cells[0].iso), start === 'sunday' ? 6 : 0);
    }
  }
});

test('La préférence de début de semaine survit à export/import et n’altère pas la garde', () => {
  const state = core.defaultState('2026-10-22');
  state.custody.enabled = true;
  state.weekStartsOn = 'sunday';
  assert.equal(core.sanitizeState(JSON.parse(JSON.stringify(state))).weekStartsOn, 'sunday');
  const copy = JSON.parse(JSON.stringify(state));
  delete copy.weekStartsOn; // ancien fichier JSON
  assert.equal(core.sanitizeState(copy).weekStartsOn, 'monday');
  copy.weekStartsOn = 'invalid';
  assert.equal(core.sanitizeState(copy).weekStartsOn, 'monday');
  const original = core.custodyAt(state, '2026-10-25', 'evening');
  state.weekStartsOn = 'monday';
  assert.equal(core.custodyAt(state, '2026-10-25', 'evening'), original);
});

test('Un passage de 16h au coucher colore seulement le troisième tiers', () => {
  const state = core.defaultState('2026-10-19');
  state.custody.repeatWeeks = 1;
  state.custody.enabled = true;
  state.custody.weeks[0][0] = {morning:'papa', afternoon:'papa', evening:'maman'};
  assert.equal(core.custodyAt(state, '2026-10-19', 'morning'), 'papa');
  assert.equal(core.custodyAt(state, '2026-10-19', 'afternoon'), 'papa');
  assert.equal(core.custodyAt(state, '2026-10-19', 'evening'), 'maman');
  assert.equal(core.custodyAt(state, '2026-10-26', 'evening'), 'maman');
});

test('Aux deux semaines, les semaines A/B alternent, y compris avant la date de référence', () => {
  const state = core.defaultState('2026-10-19');
  state.custody.enabled = true;
  assert.equal(core.custodyAt(state, '2026-10-19', 'morning'), 'papa');
  assert.equal(core.custodyAt(state, '2026-10-25', 'evening'), 'papa');
  assert.equal(core.custodyAt(state, '2026-10-26', 'morning'), 'maman');
  assert.equal(core.custodyAt(state, '2026-11-02', 'morning'), 'papa');
  assert.equal(core.custodyAt(state, '2026-10-12', 'morning'), 'maman');
  assert.equal(core.weekStart('2026-10-22'), '2026-10-19');
});

test('La répétition hebdomadaire réutilise toujours la semaine A', () => {
  const state = core.defaultState('2026-10-19');
  state.custody.enabled = true;
  state.custody.repeatWeeks = 1;
  assert.equal(core.custodyAt(state, '2026-10-26', 'evening'), 'papa');
  assert.equal(core.custodyAt(state, '2026-11-02', 'morning'), 'papa');
});

test('Les exceptions priment; un tiers peut être explicitement sans couleur', () => {
  const state = core.defaultState('2026-10-19');
  state.custody.enabled = true;
  core.setOverride(state, '2026-10-20', 'evening', 'maman');
  core.setOverride(state, '2026-10-20', 'morning', null);
  assert.equal(core.custodyAt(state, '2026-10-20', 'evening'), 'maman');
  assert.equal(core.custodyAt(state, '2026-10-20', 'morning'), null);
  assert.equal(core.custodyAt(state, '2026-10-20', 'afternoon'), 'papa');
  core.clearOverrides(state, '2026-10-20');
  assert.equal(core.custodyAt(state, '2026-10-20', 'evening'), 'papa');
});

test('Congé regroupe les deux catégories, sans présumer les jours conditionnels', () => {
  assert.equal(data.holidays.includes('2026-09-18'), true); // pédagogique
  assert.equal(data.holidays.includes('2026-10-12'), true); // congé
  assert.equal(data.holidays.includes('2027-05-21'), false);
  assert.equal(data.holidays.includes('2027-06-04'), false);
  assert.equal(data.holidays.includes('2027-06-18'), false);
  const state = core.defaultState();
  assert.equal(core.isDayOff(state, '2026-09-18', data), true);
  state.dayOffOverrides['2026-09-18'] = false;
  state.dayOffOverrides['2027-05-21'] = true;
  assert.equal(core.isDayOff(state, '2026-09-18', data), false);
  assert.equal(core.isDayOff(state, '2027-05-21', data), true);
});

test('Les 17 journées pédagogiques fixes du PDF sont présentes', () => {
  const pedagogic = ['2026-08-24','2026-08-25','2026-08-26','2026-08-27','2026-09-18','2026-10-05','2026-10-30','2026-11-13','2026-12-04','2027-01-06','2027-01-22','2027-02-12','2027-03-08','2027-04-23','2027-05-07','2027-06-25','2027-06-28'];
  assert.equal(pedagogic.length, 17);
  assert.ok(pedagogic.every(date => data.holidays.includes(date)));
  assert.equal(new Set(data.holidays).size, data.holidays.length);
});

test('Importation rejette les mauvais formats et nettoie les champs non fiables', () => {
  assert.throws(() => core.sanitizeState({version:42}), /format/i);
  const state = core.defaultState();
  state.colors.papa = 'url(evil)';
  state.overrides['2026-13-90'] = {morning:'maman'};
  state.overrides['2026-10-22'] = {morning:'autre', evening:null};
  state.dayOffOverrides['2026-10-22'] = 'non';
  const sanitized = core.sanitizeState(JSON.parse(JSON.stringify(state)));
  assert.equal(sanitized.colors.papa, '#77baf2');
  assert.equal(sanitized.overrides['2026-13-90'], undefined);
  assert.deepEqual(sanitized.overrides['2026-10-22'], {evening:null});
  assert.equal(sanitized.dayOffOverrides['2026-10-22'], undefined);
});

test('Validation ISO stricte; couleurs accessibles sur fond clair et sombre', () => {
  assert.equal(core.parseISO('2027-02-29'), null);
  assert.equal(core.parseISO('2028-02-29') instanceof Date, true);
  assert.equal(core.textColor('#ffffff'), '#152c3d');
  assert.equal(core.textColor('#000000'), '#ffffff');
});


test('Le fichier JS du calendrier scolaire correspond à son JSON canonique', () => {
  const vm = require('node:vm');
  const fs = require('node:fs');
  const ctx = {window:{}};
  vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname, '../data/cssbe-2026-2027.js'), 'utf8'), ctx);
  assert.equal(JSON.stringify(ctx.window.EkoleSchoolData), JSON.stringify(data));
});

test('Heures prévues à la minute, jamais arrondies, avec contrôle chronologique', () => {
  assert.equal(core.validTime('07:03'), true);
  assert.equal(core.validTime('17:42'), true);
  for (const time of ['7:03','24:00','10:60','09:3','demain','']) assert.equal(core.validTime(time), false);
  assert.deepEqual(core.normalizeLogistics({before:{arrival:'07:03',departure:'08:11'}}).before, {arrival:'07:03',departure:'08:11'});
  assert.equal(core.normalizeLogistics({after:{arrival:'17:42',departure:'16:00'}}).after, null);
  assert.equal(core.normalizeLogistics({transfer:{departure:'16:59',arrival:'16:58'}}).transfer, null);
  assert.deepEqual(core.normalizeLogistics({transfer:{departure:'16:01',arrival:'16:15',from:'papa',to:'maman'}}).transfer,
    {departure:'16:01',arrival:'16:15',from:'papa',to:'maman'});
});

test('Le service de garde répétitif apparaît seulement aux jours de classe dans la période choisie', () => {
  const state = core.defaultState('2026-10-19');
  state.logistics.schoolWindow = {from:'2026-09-01',to:'2027-06-18'};
  state.logistics.weeks[0][0] = {before:{arrival:'07:18',departure:'08:09'},after:{arrival:'15:18',departure:'17:04'},transfer:null};
  state.logistics.weeks[1][0] = {before:{arrival:'07:19',departure:'08:10'},after:null,transfer:null};
  assert.equal(core.logisticsAt(state,'2026-10-19',data).before.arrival,'07:18');
  assert.equal(core.logisticsAt(state,'2026-10-26',data).before.arrival,'07:19');
  assert.equal(core.logisticsAt(state,'2026-11-02',data).before.arrival,'07:18');
  assert.equal(core.logisticsAt(state,'2026-07-13',data).before,null);
  assert.equal(core.logisticsAt(state,'2026-10-12',data).before,null); // férié
  assert.equal(core.logisticsAt(state,'2026-11-01',data).before,null); // dimanche
  state.weekStartsOn = 'sunday';
  assert.equal(core.logisticsAt(state,'2026-10-26',data).before.arrival,'07:19');
});

test('Une exception d’horaire sur une date prévaut, y compris un congé', () => {
  const state = core.defaultState('2026-10-19');
  state.logistics.schoolWindow = {from:'2026-09-01',to:'2027-06-18'};
  state.logistics.weeks[1][0] = {before:{arrival:'07:22',departure:'08:12'},after:null,transfer:null};
  state.logistics.overrides['2026-10-26'] = {before:null,after:{arrival:'15:07',departure:'17:33'},transfer:{departure:'17:45',arrival:'18:12',from:'papa',to:'maman'}};
  assert.equal(core.logisticsAt(state,'2026-10-26',data).before,null);
  assert.equal(core.logisticsAt(state,'2026-10-26',data).after.departure,'17:33');
  state.logistics.overrides['2026-10-12'] = {before:{arrival:'08:04',departure:'08:33'}};
  assert.equal(core.logisticsAt(state,'2026-10-12',data).before.arrival,'08:04');
});

test('Les matins d’école sont blancs, mais la garde sous-jacente reste inchangée', () => {
  const state = core.defaultState('2026-10-19');
  state.custody.enabled = true;
  state.logistics.schoolWindow = {from:'2026-09-01',to:'2027-06-18'};
  assert.equal(core.displayCustodyAt(state,'2026-10-19','morning',data),null);
  assert.equal(core.displayCustodyAt(state,'2026-10-19','afternoon',data),null);
  assert.equal(core.displayCustodyAt(state,'2026-10-19','evening',data),'papa');
  assert.equal(core.custodyAt(state,'2026-10-19','morning'),'papa');
  assert.equal(core.displayCustodyAt(state,'2026-10-12','morning',data),'maman'); // congé
});

test('Compatibilité des sauvegardes anciennes et nettoyage des horaires importés', () => {
  const old = core.defaultState();
  delete old.logistics;
  const converted = core.sanitizeState(old);
  assert.deepEqual(converted.logistics.schoolWindow,{from:null,to:null});
  assert.equal(converted.logistics.weeks[0][0],null);
  const original = core.defaultState('2026-10-19');
  original.logistics.schoolWindow = {from:'2027-04-01',to:'2026-09-01'};
  original.logistics.weeks[0][0] = {before:{arrival:'8:00',departure:'09:30'},transfer:{departure:'14:15',arrival:'14:30',from:'unknown',to:'papa'}};
  original.logistics.overrides['2026-02-30'] = {before:{arrival:'07:00',departure:'08:00'}};
  original.logistics.overrides['2026-10-22'] = {before:{arrival:'07:05',departure:'08:23'},after:{arrival:'12:30',departure:'12:25'}};
  const clean = core.sanitizeState(original);
  assert.deepEqual(clean.logistics.schoolWindow, {from:null,to:null});
  assert.equal(clean.logistics.weeks[0][0].before,null);
  assert.equal(clean.logistics.weeks[0][0].transfer.from,null);
  assert.equal(clean.logistics.overrides['2026-02-30'],undefined);
  assert.deepEqual(clean.logistics.overrides['2026-10-22'].before,{arrival:'07:05',departure:'08:23'});
  assert.equal(clean.logistics.overrides['2026-10-22'].after,null);
});


test('Copier la semaine A vers B préserve les minutes de SG et les exceptions', () => {
  const state = core.defaultState('2026-10-19');
  state.custody.weeks[0][0] = { morning:'papa', afternoon:null, evening:'maman' };
  state.logistics.weeks[0][0] = { before:{arrival:'07:03',departure:'08:11'}, after:null,
    transfer:{departure:'16:02',arrival:'16:17',from:'papa',to:'maman'} };
  state.overrides['2026-10-26'] = { evening:'papa' };
  core.copyTypicalWeek(state, 0, 1);
  assert.deepEqual(state.custody.weeks[1][0], state.custody.weeks[0][0]);
  assert.equal(state.logistics.weeks[1][0].before.arrival, '07:03');
  assert.deepEqual(state.overrides['2026-10-26'], {evening:'papa'});
  state.logistics.weeks[0][0].before.arrival = '09:30';
  assert.equal(state.logistics.weeks[1][0].before.arrival, '07:03');
});

test('Inverser A vers B inverse les parents, y compris au transfert', () => {
  const state = core.defaultState('2026-10-19');
  state.custody.weeks[0][0] = { morning:'papa', afternoon:null, evening:'maman' };
  state.logistics.weeks[0][0] = { before:null, after:null,
    transfer:{departure:'16:03',arrival:'16:16',from:'papa',to:'maman'} };
  core.copyTypicalWeek(state, 0, 1, true);
  assert.deepEqual(state.custody.weeks[1][0], {morning:'maman',afternoon:null,evening:'papa'});
  assert.equal(state.logistics.weeks[1][0].transfer.from,'maman');
  assert.equal(state.logistics.weeks[1][0].transfer.to,'papa');
  assert.deepEqual(state.custody.weeks[0][0], {morning:'papa',afternoon:null,evening:'maman'});
});

test('Le transfert récurrent vaut aussi un samedi ou un congé, mais pas le SG scolaire', () => {
  const state = core.defaultState('2026-10-19');
  state.logistics.schoolWindow = {from:'2026-09-01',to:'2027-06-18'};
  const t={before:{arrival:'07:03',departure:'08:11'},after:null,
    transfer:{departure:'16:05',arrival:'16:25',from:'maman',to:'papa'}};
  state.logistics.weeks[0][5] = t; // samedi
  state.logistics.weeks[1][0] = t; // lundi congé 12 octobre = B
  assert.equal(core.logisticsAt(state,'2026-10-24',data).transfer.arrival,'16:25');
  assert.equal(core.logisticsAt(state,'2026-10-24',data).before,null);
  assert.equal(core.logisticsAt(state,'2026-10-12',data).transfer.arrival,'16:25');
  assert.equal(core.logisticsAt(state,'2026-10-12',data).before,null);
});
