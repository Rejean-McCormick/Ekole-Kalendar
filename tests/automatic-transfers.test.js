'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const core = require('../src/core.js');
const school = require('../data/cssbe-2026-2027.json');
function iso(d){return d;}

test('7–7 changé vendredi 15:10 : pas de bascule lundi, transfert le vendredi', () => {
 const s=core.defaultState('2026-10-19');
 s.dayMarks={start:'08:00',middle:'12:00',evening:'15:10'};
 core.applyPresetWithTransfers(s,'alternating','papa',{day:4,time:'15:10'});
 assert.equal(s.logistics.weeks[0][0].transfer,null);
 assert.equal(s.logistics.weeks[0][4].transfer.from,'papa');
 assert.equal(s.logistics.weeks[0][4].transfer.to,'maman');
 assert.equal(s.logistics.weeks[1][4].transfer.from,'maman');
 assert.equal(s.logistics.weeks[1][4].transfer.to,'papa');
 assert.equal(core.custodyBandAt(s, '2026-10-23','evening',school).to,'maman');
 assert.equal(core.custodyBandAt(s, '2026-10-23','afternoon',school).to,'papa');
});

test('7–7 vendredi à 18 h coupe la bande du soir à la minute prévue', () => {
 const s=core.defaultState('2026-10-19');
 core.applyPresetWithTransfers(s,'alternating','papa',{day:4,time:'18:00'});
 const band=core.custodyBandAt(s,'2026-10-23','evening',school);
 assert.equal(band.from,'papa');assert.equal(band.to,'maman');
 assert.equal(band.time,'18:00');assert.ok(band.split>0 && band.split<1);
 const restored=core.sanitizeState(JSON.parse(JSON.stringify(s)));
 assert.equal(core.custodyBandAt(restored,'2026-10-23','evening',school).time,'18:00');
});

test('2–2–3 : transferts au début, mercredi et vendredi, sur les deux semaines', () => {
 const s=core.defaultState('2026-10-19');
 s.logistics.weeks[0][2]={before:{arrival:'07:10',departure:'08:10'},after:null,transfer:null};
 s.dayOffOverrides['2026-10-19']=true;
 s.overrides['2026-10-23']={evening:'papa'};
 core.applyPresetWithTransfers(s,'223','papa',{time:'15:10'});
 for(const w of [0,1]) for(const d of [0,2,4]) assert.equal(s.logistics.weeks[w][d].transfer.departure,'15:10');
 assert.equal(s.logistics.weeks[0][2].before.arrival,'07:10');
 assert.equal(s.dayOffOverrides['2026-10-19'],true);
 assert.equal(core.custodyBandAt(s,'2026-10-23','evening',school).to,'papa');
});

test('Fins de semaine : vendredi chez l’autre parent, retour dimanche à une heure distincte', () => {
 const s=core.defaultState('2026-10-19');
 core.applyPresetWithTransfers(s,'weekends','papa',{time:'15:10',returnTime:'18:30'});
 assert.equal(s.logistics.weeks[1][4].transfer.to,'maman');
 assert.equal(s.logistics.weeks[1][6].transfer.to,'papa');
 assert.equal(s.logistics.weeks[1][6].transfer.departure,'18:30');
 assert.equal(s.logistics.weeks[1][0].transfer,null);
});

test('Les anciens transferts manuels sont préservés sur les journées non touchées', () => {
 const s=core.defaultState('2026-10-19');
 s.logistics.weeks[0][1]={before:null,after:null,transfer:{departure:'10:00',arrival:'10:30',from:null,to:null}};
 core.applyPresetWithTransfers(s,'alternating','papa',{time:'15:10',day:4});
 assert.equal(s.logistics.weeks[0][1].transfer.arrival,'10:30');
 assert.throws(()=>core.applyPresetWithTransfers(s,'223','papa',{time:'99:99'}));
});

test('L’interface offre une seule étape modèle + heure précise', () => {
 const html=fs.readFileSync(require('node:path').join(__dirname,'..','index.html'),'utf8');
 for(const id of ['preset-exchange-day','preset-exchange-mode','preset-exchange-custom','preset-exchange-daycare','preset-return-time']) assert.match(html,new RegExp(`id="${id}"`));
 assert.match(fs.readFileSync(require('node:path').join(__dirname,'..','src/app.js'),'utf8'),/core\.applyPresetWithTransfers/);
});
