/* Kalendar — deterministic, dependency-free calendar functions. */
(function (global, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (global) { global.KalendarCore = api; global.KalendrierCore = api; global.EkoleCalendarCore = api; } // Legacy alias
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  const VERSION = 1;
  const SLOTS = Object.freeze(['morning', 'afternoon', 'evening']);
  const PARENTS = Object.freeze(['papa', 'maman']);
  const WEEK_STARTS = Object.freeze(['monday', 'sunday']);
  const MS_WEEK = 7 * 86400000;
  const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
  const DEFAULT_MARKS = Object.freeze({ start:'08:00', middle:'12:00', evening:'16:00' });
  const OWN = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const EMPTY = () => ({ morning: null, afternoon: null, evening: null });

  function parseISO(iso) {
    if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    const [y, m, d] = iso.split('-').map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date : null;
  }
  function isoOf(date) {
    return [date.getUTCFullYear(), String(date.getUTCMonth() + 1).padStart(2, '0'), String(date.getUTCDate()).padStart(2, '0')].join('-');
  }
  function weekStart(iso) {
    const date = parseISO(iso);
    if (!date) throw new Error('Date invalide');
    date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
    return isoOf(date);
  }
  function dayIndex(iso) {
    const date = parseISO(iso);
    if (!date) throw new Error('Date invalide');
    return (date.getUTCDay() + 6) % 7;
  }
  // Les indices internes des modèles de garde restent toujours lundi=0..dimanche=6.
  // Modifier le premier jour change uniquement l'ordre d'affichage.
  function weekdayOrder(firstDay = 'monday') {
    return firstDay === 'sunday' ? [6, 0, 1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6];
  }
  function weekNumber(iso, anchor) {
    const d = parseISO(weekStart(iso));
    const a = parseISO(weekStart(anchor));
    return Math.round((d.getTime() - a.getTime()) / MS_WEEK);
  }
  function monthCells(year, monthIndex, firstDay = 'monday') {
    if (!Number.isInteger(year) || year < 1900 || year > 2100 || !Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex > 11) throw new Error('Mois invalide');
    const first = new Date(Date.UTC(year, monthIndex, 1));
    const padding = firstDay === 'sunday' ? first.getUTCDay() : (first.getUTCDay() + 6) % 7;
    const length = Math.max(35, Math.ceil((padding + new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate()) / 7) * 7);
    const start = new Date(Date.UTC(year, monthIndex, 1 - padding));
    return Array.from({ length }, (_, i) => {
      const d = new Date(start.getTime() + i * 86400000);
      return { iso: isoOf(d), day: d.getUTCDate(), inMonth: d.getUTCMonth() === monthIndex };
    });
  }
  function blankWeek(parent = null) {
    return Array.from({ length: 7 }, () => ({ morning: parent, afternoon: parent, evening: parent }));
  }
  function defaultState(today = '2026-10-22') {
    const valid = parseISO(today) ? today : '2026-10-22';
    const state = {
      format: 'ekole.calendrier/1', version: VERSION,
      colors: { papa: '#77baf2', maman: '#f3a2c6' },
      weekStartsOn: 'monday',
      dayMarks: { ...DEFAULT_MARKS },
      schoolSelection: { organizationId:'quebec-base-provinciale', calendarId:'cal-quebec' },
      custody: { enabled: true, repeatWeeks: 2, anchor: weekStart(valid), weeks: [blankWeek('papa'), blankWeek('maman')] },
      overrides: {}, dayOffOverrides: {},
      logistics: { schoolWindow: { from: null, to: null }, weeks: [Array(7).fill(null), Array(7).fill(null)], overrides: {} }
    };
    // Different starter example: alternating 2–2–3 blocks, not a presumed legal agreement.
    // A: Papa Mon–Tue and Fri–Sun; Maman Wed–Thu. B is the reverse.
    applyCustodyPreset(state, '223', 'papa');
    return state;
  }
  // Reproduire une semaine complète de façon atomique : garde + horaires prévus.
  // L'inversion A→B change les parents mais ne touche ni les exceptions ni les congés.
  function copyTypicalWeek(state, from, to, invert = false) {
    if (![0, 1].includes(from) || ![0, 1].includes(to) || from === to) throw new Error('Semaines invalides');
    const flip = value => invert ? (value === 'papa' ? 'maman' : value === 'maman' ? 'papa' : value) : value;
    const sourceCustody = normalizeWeek(state.custody.weeks[from]);
    const sourceLogistics = Array.from({length:7}, (_, d) => normalizeLogistics(state.logistics.weeks[from][d]));
    state.custody.weeks[to] = sourceCustody.map(day => Object.fromEntries(SLOTS.map(slot => [slot, flip(day[slot])])));
    state.logistics.weeks[to] = sourceLogistics.map(item => ({
      before: item.before && {...item.before},
      after: item.after && {...item.after},
      transfer: item.transfer && {...item.transfer, from:flip(item.transfer.from), to:flip(item.transfer.to)}
    }));
  }
  // Les bornes des trois tiers sont des repères de calendrier, pas des présences observées.
  function validateDayMarks(value) {
    if (!value || !['start','middle','evening'].every(key => validTime(value[key]))) return false;
    return timeMinutes(value.start) < timeMinutes(value.middle) &&
      timeMinutes(value.middle) < timeMinutes(value.evening);
  }
  function daySlotLabels(marks) {
    const m = validateDayMarks(marks) ? marks : DEFAULT_MARKS;
    return {
      morning: `${m.start}–${m.middle}`,
      afternoon: `${m.middle}–${m.evening}`,
      evening: `${m.evening}–dodo`
    };
  }
  function applyCustodyPreset(state, preset, firstParent = 'papa') {
    if (!['alternating','weekly','223','5225','weekends'].includes(preset)) throw new Error('Modèle de garde inconnu');
    if (!PARENTS.includes(firstParent)) throw new Error('Parent de référence inconnu');
    const other = firstParent === 'papa' ? 'maman' : 'papa';
    const fill = values => values.map(parent => ({ morning:parent, afternoon:parent, evening:parent }));
    let weeks;
    let repeat = 2;
    if (preset === 'alternating') weeks = [blankWeek(firstParent), blankWeek(other)];
    if (preset === 'weekly') { weeks = [blankWeek(firstParent), blankWeek(firstParent)]; repeat = 1; }
    if (preset === '223') weeks = [
      fill([firstParent,firstParent,other,other,firstParent,firstParent,firstParent]),
      fill([other,other,firstParent,firstParent,other,other,other])
    ];
    if (preset === '5225') weeks = [
      fill([firstParent,firstParent,other,other,firstParent,firstParent,firstParent]),
      fill([firstParent,firstParent,other,other,other,other,other])
    ];
    if (preset === 'weekends') {
      weeks = [blankWeek(firstParent),blankWeek(firstParent)];
      weeks[1][4].evening = other;
      weeks[1][5] = {morning:other,afternoon:other,evening:other};
      weeks[1][6] = {morning:other,afternoon:other,evening:other};
    }
    state.custody.weeks = weeks;
    state.custody.repeatWeeks = repeat;
    state.custody.enabled = true;
    return state;
  }
  // Génère un horaire récurrent et ses changements exacts : une seule action utilisateur.
  // Les tranches qui chevauchent un changement seront représentées par deux couleurs.
  // L'heure prévue est un transfert de responsabilité, pas une durée de transport.
  function applyPresetWithTransfers(state, preset, firstParent, options = {}) {
    const day = Number.isInteger(options.day) && options.day >= 0 && options.day <= 6 ? options.day : 4;
    const hour = options.time;
    if (!validTime(hour)) throw new Error('Heure de changement invalide');
    const returnTime = options.returnTime || hour;
    if (!validTime(returnTime)) throw new Error('Heure de retour invalide');
    applyCustodyPreset(state, preset, firstParent);
    const other = firstParent === 'papa' ? 'maman' : 'papa';
    let owners = state.custody.weeks.map(week => week.map(x => x.evening));
    if (preset === 'alternating') {
      // Changement le jour choisi plutôt que lundi minuit.
      owners = [
        Array.from({length:7}, (_, d) => d < day ? firstParent : other),
        Array.from({length:7}, (_, d) => d < day ? other : firstParent)
      ];
    } else if (preset === 'weekends') {
      // Retour explicite dimanche; on évite un changement invisible lundi minuit.
      owners = [Array(7).fill(firstParent), Array.from({length:7}, (_, d) => (d === 4 || d === 5) ? other : firstParent)];
    }
    for (let w = 0; w < 2; w++) for (let d = 0; d < 7; d++) {
      const from = d ? owners[w][d - 1] : owners[(w + state.custody.repeatWeeks - 1) % state.custody.repeatWeeks][6];
      const to = owners[w][d];
      const time = preset === 'weekends' && w === 1 && d === 6 ? returnTime : hour;
      // Les heures de service de garde existantes sont conservées.
      const entry = normalizeLogistics(state.logistics.weeks[w][d]);
      // Un transfert saisi à la main n'est pas supprimé sur une journée sans nouvel échange.
      if (from !== to) {
        entry.transfer = { departure:time, arrival:time, from, to, custodyChange:true };
      } else if (entry.transfer && entry.transfer.custodyChange) {
        entry.transfer = null;
      }
      state.logistics.weeks[w][d] = entry;
      const boundaries = [state.dayMarks.start, state.dayMarks.middle, state.dayMarks.evening];
      // La case du soir représente la responsabilité au terme de la journée;
      // les bandes subdivisées précisent la transition réellement programmée.
      state.custody.weeks[w][d] = Object.fromEntries(SLOTS.map((slot, i) => [slot,
        from !== to && timeMinutes(boundaries[i]) < timeMinutes(time) && i < 2 ? from : to]));
    }
    return state;
  }

  function custodyBandAt(state, iso, slot, schoolData) {
    if (schoolData && schoolDay(state, iso, schoolData) && slot !== 'evening') return {from:null,to:null,split:null};
    const override = state.overrides && state.overrides[iso];
    if (override && OWN(override,slot)) return {from:override[slot],to:override[slot],split:null};
    const parent = custodyAt(state, iso, slot);
    const index = SLOTS.indexOf(slot);
    const boundaries = [state.dayMarks.start,state.dayMarks.middle,state.dayMarks.evening,'24:00'];
    const transfer = normalizeLogistics(state.logistics?.weeks?.[cycleIndex(state,iso)]?.[dayIndex(iso)]).transfer;
    if (!transfer || !transfer.custodyChange || !state.custody.enabled || !transfer.from || !transfer.to) return {from:parent,to:parent,split:null};
    const start = timeMinutes(boundaries[index]);
    const end = index === 2 ? 1440 : timeMinutes(boundaries[index + 1]);
    const t = timeMinutes(transfer.arrival);
    if (t <= start) return {from:transfer.to,to:transfer.to,split:null};
    if (t >= end) return {from:transfer.from,to:transfer.from,split:null};
    return {from:transfer.from,to:transfer.to,split:(t-start)/(end-start),time:transfer.arrival};
  }
  function normalizeParent(value) { return PARENTS.includes(value) ? value : null; }
  function validColor(s) { return typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s); }
  function normalizeWeek(week) {
    return Array.from({ length: 7 }, (_, i) => {
      const day = Array.isArray(week) ? week[i] : null;
      return Object.fromEntries(SLOTS.map(slot => [slot, normalizeParent(day && day[slot])]));
    });
  }
  // Les rendez-vous sont des heures locales prévues (HH:MM), jamais des horodatages ou des observations réelles.
  function validTime(value) { return typeof value === 'string' && TIME_RE.test(value); }
  function timeMinutes(value) { return Number(value.slice(0, 2)) * 60 + Number(value.slice(3)); }
  function emptyLogistics() { return { before: null, after: null, transfer: null }; }
  function normalizeInterval(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    if (!validTime(value.arrival) || !validTime(value.departure)) return null;
    if (timeMinutes(value.arrival) >= timeMinutes(value.departure)) return null;
    return { arrival: value.arrival, departure: value.departure };
  }
  function normalizeTransfer(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    if (!validTime(value.departure) || !validTime(value.arrival)) return null;
    if (timeMinutes(value.departure) > timeMinutes(value.arrival)) return null;
    const person = item => ['papa', 'maman', 'autre'].includes(item) ? item : null;
    return { departure: value.departure, arrival: value.arrival, from: person(value.from), to: person(value.to), ...(value.custodyChange === true ? {custodyChange:true} : {}) };
  }
  function normalizeLogistics(value) {
    const object = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    return { before: normalizeInterval(object.before), after: normalizeInterval(object.after), transfer: normalizeTransfer(object.transfer) };
  }
  function cycleIndex(state, iso) {
    return ((weekNumber(iso, state.custody.anchor) % state.custody.repeatWeeks) + state.custody.repeatWeeks) % state.custody.repeatWeeks;
  }
  function schoolDay(state, iso, schoolData) {
    const window = state.logistics && state.logistics.schoolWindow;
    return !!(window && parseISO(window.from) && parseISO(window.to) &&
      iso >= window.from && iso <= window.to && dayIndex(iso) < 5 && !isDayOff(state, iso, schoolData));
  }
  function logisticsAt(state, iso, schoolData) {
    if (!parseISO(iso)) throw new Error('Date invalide');
    const settings = state.logistics || {};
    if (settings.overrides && OWN(settings.overrides, iso)) return normalizeLogistics(settings.overrides[iso]);
    const entry = settings.weeks && settings.weeks[cycleIndex(state, iso)] && settings.weeks[cycleIndex(state, iso)][dayIndex(iso)];
    const planned = normalizeLogistics(entry);
    // Les transferts peuvent être prévus la fin de semaine ou lors d'un congé;
    // seul le service de garde scolaire est conditionné à un jour de classe.
    if (!schoolDay(state, iso, schoolData)) return { before:null, after:null, transfer:planned.transfer };
    return planned;
  }
  function displayCustodyAt(state, iso, slot, schoolData) {
    if (schoolDay(state, iso, schoolData) && slot !== 'evening') return null;
    return custodyAt(state, iso, slot);
  }
  function sanitizeState(data) {
    if (!data || data.format !== 'ekole.calendrier/1' || data.version !== 1) throw new Error('Ce fichier ne correspond pas au format du calendrier (version 1).');
    const state = defaultState();
    state.weekStartsOn = data.weekStartsOn === 'sunday' ? 'sunday' : 'monday';
    if (data.schoolSelection && typeof data.schoolSelection === 'object' &&
      typeof data.schoolSelection.organizationId === 'string' &&
      typeof data.schoolSelection.calendarId === 'string' &&
      /^[a-z0-9-]{1,120}$/.test(data.schoolSelection.organizationId) &&
      /^(?:cal-\d{3}|cal-quebec)$/.test(data.schoolSelection.calendarId)) {
      state.schoolSelection = { organizationId:data.schoolSelection.organizationId, calendarId:data.schoolSelection.calendarId };
    }
    state.dayMarks = validateDayMarks(data.dayMarks) ? {...data.dayMarks} : {...DEFAULT_MARKS};
    if (data.colors && typeof data.colors === 'object') {
      for (const parent of PARENTS) if (validColor(data.colors[parent])) state.colors[parent] = data.colors[parent].toLowerCase();
    }
    const c = data.custody || {};
    state.custody.enabled = c.enabled === true;
    state.custody.repeatWeeks = c.repeatWeeks === 1 ? 1 : 2;
    if (parseISO(c.anchor)) state.custody.anchor = weekStart(c.anchor);
    state.custody.weeks = [normalizeWeek(c.weeks && c.weeks[0]), normalizeWeek(c.weeks && c.weeks[1])];
    if (data.overrides && typeof data.overrides === 'object' && !Array.isArray(data.overrides)) {
      for (const [iso, values] of Object.entries(data.overrides)) {
        if (!parseISO(iso) || !values || typeof values !== 'object' || Array.isArray(values)) continue;
        const day = {};
        for (const slot of SLOTS) if (OWN(values, slot) && (values[slot] === null || PARENTS.includes(values[slot]))) day[slot] = values[slot];
        if (Object.keys(day).length) state.overrides[iso] = day;
      }
    }
    if (data.dayOffOverrides && typeof data.dayOffOverrides === 'object' && !Array.isArray(data.dayOffOverrides)) {
      for (const [iso, value] of Object.entries(data.dayOffOverrides)) {
        if (parseISO(iso) && typeof value === 'boolean') state.dayOffOverrides[iso] = value;
      }
    }
    const logistics = data.logistics;
    if (logistics && typeof logistics === 'object' && !Array.isArray(logistics)) {
      const win = logistics.schoolWindow || {};
      if (parseISO(win.from) && parseISO(win.to) && win.from <= win.to) {
        state.logistics.schoolWindow = { from: win.from, to: win.to };
      }
      state.logistics.weeks = [0, 1].map(w => Array.from({ length: 7 }, (_, d) =>
        normalizeLogistics(Array.isArray(logistics.weeks && logistics.weeks[w]) ? logistics.weeks[w][d] : null)));
      if (logistics.overrides && typeof logistics.overrides === 'object' && !Array.isArray(logistics.overrides)) {
        for (const [iso, entry] of Object.entries(logistics.overrides)) if (parseISO(iso)) {
          state.logistics.overrides[iso] = normalizeLogistics(entry);
        }
      }
    }
    return state;
  }
  function custodyAt(state, iso, slot) {
    if (!parseISO(iso) || !SLOTS.includes(slot)) throw new Error('Date ou tranche invalide');
    const override = state.overrides && state.overrides[iso];
    if (override && OWN(override, slot)) return override[slot];
    if (!state.custody.enabled) return null;
    const week = cycleIndex(state, iso);
    return state.custody.weeks[week][dayIndex(iso)][slot];
  }
  function isDayOff(state, iso, schoolData) {
    if (state.dayOffOverrides && OWN(state.dayOffOverrides, iso)) return state.dayOffOverrides[iso];
    return schoolData.holidays.includes(iso);
  }
  function setOverride(state, iso, slot, parent) {
    if (!parseISO(iso) || !SLOTS.includes(slot) || !(parent === null || PARENTS.includes(parent))) throw new Error('Modification invalide');
    if (!state.overrides[iso]) state.overrides[iso] = {};
    state.overrides[iso][slot] = parent;
  }
  function clearOverrides(state, iso) { delete state.overrides[iso]; }
  function textColor(hex) {
    if (!validColor(hex)) return '#172a38';
    const channels = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(x => x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4));
    const l = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
    return l > 0.32 ? '#152c3d' : '#ffffff';
  }
  return { VERSION, SLOTS, PARENTS, WEEK_STARTS, DEFAULT_MARKS, validateDayMarks, daySlotLabels, applyCustodyPreset, applyPresetWithTransfers, custodyBandAt, EMPTY, copyTypicalWeek, validTime, timeMinutes, emptyLogistics, normalizeLogistics, cycleIndex, schoolDay, logisticsAt, displayCustodyAt, parseISO, isoOf, weekStart, dayIndex, weekdayOrder, weekNumber, monthCells, blankWeek, defaultState, sanitizeState, custodyAt, isDayOff, setOverride, clearOverrides, textColor };
});
