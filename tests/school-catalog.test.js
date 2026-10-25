'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const cat=require('../src/school-catalog.js');
const core=require('../src/core.js');
const source=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/quebec-source-2026-2027.json'),'utf8'));
const compiled=require('node:vm').runInNewContext(fs.readFileSync(path.join(__dirname,'../data/quebec-2026-2027.js'),'utf8')+';window.EkoleQuebecSchoolCatalog;', {window:{}});

test('Index local : 72 organismes, 212 calendriers, aucun besoin de réseau',()=>{
  assert.equal(compiled.organizations.length,72);
  assert.equal(compiled.organizations.reduce((n,x)=>n+x.calendars.length,0),212);
  assert.equal(source.organismes.length,compiled.organizations.length);
});
test('Recherche tolère les accents et les sigles; aucune substitution entre organismes',()=>{
  const result=cat.search(compiled,'BEAUCE etchemin');
  assert.equal(result.length,1);
  assert.equal(result[0].name, 'Centre de services scolaire de la Beauce-Etchemin');
  assert.equal(cat.search(compiled,'').length,73); // provincial starter + 72 school organizations
});
test('Sélection d’un secteur validé et fusion des dates pertinentes',()=>{
  const selection={organizationId:'centre-de-services-scolaire-de-la-beauce-etchemin', calendarId:'cal-025'};
  const selected=cat.findSelection(compiled,selection);
  assert.equal(selected.calendar.id,'cal-025');
  assert.equal(selected.calendar.scope.sector,'formation_generale_des_jeunes');
  const base=cat.build(compiled,selection);
  assert.equal(base.quality,'Vérifié visuellement');
  assert.ok(base.holidays.includes('2026-09-18'));
  assert.ok(base.holidays.includes('2026-07-01'));
  assert.ok(base.conditional_school_days.includes('2027-05-21'));
  assert.equal(base.holidays.includes('2027-05-21'),false);
  assert.equal(base.holidays.includes('2027-03-26'),true); // confirmed by source calendar
});
test('Les calendriers non décodés restent visibles mais ne chargent aucune base',()=>{
  const o=compiled.organizations.find(x=>x.calendars.some(c=>c.extraction==='non_decode'));
  const c=o.calendars.find(c=>c.extraction==='non_decode');
  assert.equal(cat.isLoadable(c),false);
  assert.equal(cat.build(compiled,{organizationId:o.id,calendarId:c.id}),null);
});
test('Ne jamais charger le calendrier d’une autre école du même organisme',()=>{
  const multi=compiled.organizations.find(o=>o.calendars.some(x=>x.events.length) && o.calendars.length>2);
  const c=multi.calendars.find(x=>cat.isLoadable(x));
  assert.equal(cat.build(compiled,{organizationId:compiled.organizations[0].id,calendarId:c.id}),null);
});
test('Changement de base n’écrase pas les exceptions ni les modèles de garde',()=>{
  const state=core.defaultState('2026-10-24');
  state.overrides['2026-11-02']={evening:'maman'};
  state.dayOffOverrides['2026-11-03']=true;
  state.schoolSelection={...cat.DEFAULT_SELECTION};
  state.schoolSelection={organizationId:'centre-de-services-scolaire-de-charlevoix',calendarId:'cal-001'};
  const saved=core.sanitizeState(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(saved.schoolSelection,state.schoolSelection);
  assert.equal(saved.dayOffOverrides['2026-11-03'],true);
  assert.equal(saved.overrides['2026-11-02'].evening,'maman');
});
test('Exclusions prudentes pour les jours conditionnels et les jours absents',()=>{
  const mock={coverage:{from:'2026-07-01',to:'2027-06-30'},commonHolidays:['2026-10-12'],organizations:[{
    id:'a',name:'A',calendars:[{id:'cal-111',title:'Test',scope:{},extraction:'extraction_partielle_automatique',events:[['2026-10-05','journee_pedagogique','extraction_automatique_a_verifier'],['2026-10-12','pedagogique_conditionnelle','extraction_automatique_a_verifier'],['2026-10-13','conge_mobile','extraction_automatique_a_verifier']]}]}]};
  const result=cat.build(mock,{organizationId:'a',calendarId:'cal-111'});
  assert.deepEqual(result.holidays,['2026-10-05']);
  assert.deepEqual(result.conditional_school_days,['2026-10-12','2026-10-13']);
  assert.equal(result.holidays.includes('2026-10-14'),false);
});

test('La base par défaut « Québec » ne fabrique aucun congé scolaire',()=>{
  assert.deepEqual(cat.DEFAULT_SELECTION,{organizationId:'quebec-base-provinciale',calendarId:'cal-quebec'});
  const selected=cat.findSelection(compiled,cat.DEFAULT_SELECTION);
  assert.equal(selected.organization.category,'BASE');
  assert.equal(cat.isLoadable(selected.calendar),true);
  const school=cat.build(compiled,cat.DEFAULT_SELECTION);
  assert.equal(school.organization,'Québec — base provinciale (générique)');
  assert.deepEqual(school.holidays,[...compiled.commonHolidays].sort());
  assert.deepEqual(school.conditional_school_days,[]);
  assert.equal(school.holidays.includes('2027-03-01'),false); // relâche non universelle
  assert.equal(school.holidays.includes('2026-09-18'),false); // pédagogique locale non universelle
  assert.match(school.note,/relâche/);
  assert.equal(cat.search(compiled,'québec')[0].id,'quebec-base-provinciale');
  assert.equal(cat.search(compiled,'QUEBEC')[0].id,'quebec-base-provinciale');
});

test('Le nouvel exemple de garde est 2–2–3 et ne remplace pas les sauvegardes existantes',()=>{
  const defaultState=core.defaultState('2026-10-24');
  const monday='2026-10-19';
  assert.deepEqual(defaultState.schoolSelection,cat.DEFAULT_SELECTION);
  assert.equal(defaultState.custody.repeatWeeks,2);
  assert.deepEqual(defaultState.custody.weeks[0].map(d=>d.evening),['papa','papa','maman','maman','papa','papa','papa']);
  assert.deepEqual(defaultState.custody.weeks[1].map(d=>d.evening),['maman','maman','papa','papa','maman','maman','maman']);
  assert.equal(core.custodyAt(defaultState,monday,'evening'),'papa');
  assert.equal(core.custodyAt(defaultState,'2026-10-21','evening'),'maman');
  const previous=core.defaultState('2026-10-24');
  previous.schoolSelection={organizationId:'centre-de-services-scolaire-de-la-beauce-etchemin',calendarId:'cal-025'};
  previous.custody.weeks=[core.blankWeek('maman'),core.blankWeek('papa')];
  const migrated=core.sanitizeState(JSON.parse(JSON.stringify(previous)));
  assert.deepEqual(migrated.schoolSelection,previous.schoolSelection);
  assert.equal(migrated.custody.weeks[0][0].evening,'maman');
  assert.deepEqual(core.sanitizeState(defaultState).schoolSelection,cat.DEFAULT_SELECTION);
});
