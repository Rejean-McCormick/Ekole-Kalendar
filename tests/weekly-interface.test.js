'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const app = fs.readFileSync(path.join(__dirname,'../src/app.js'),'utf8');

test('La configuration principale distingue semaine habituelle et exception à une date', () => {
  assert.ok(html.indexOf('id="pattern-switch"') < html.indexOf('id="template-grid"'));
  assert.ok(html.indexOf('id="template-grid"') < html.indexOf('id="selected-date"'));
  assert.match(html, /data-repeat="1"/);
  assert.match(html, /data-repeat="2"/);
  assert.match(html, /id="copy-week"/);
  assert.match(html, /id="invert-week"/);
});

test('Le service de garde et les transferts peuvent se régler sur une semaine type', () => {
  for (const key of ['week-before-arrival','week-before-departure','week-after-arrival','week-after-departure','week-transfer-arrival','week-transfer-departure']) {
    assert.ok(html.includes(`id="${key}"`));
  }
  assert.match(app, /readTypicalLogisticsForm/);
  assert.match(app, /core\.copyTypicalWeek/);
  assert.match(app, /state\.logistics\.weeks\[activeWeek\]\[activeDay\]/);
});
