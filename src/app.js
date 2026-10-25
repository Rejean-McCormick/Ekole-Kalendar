/* Kalendar — interface locale, sans serveur de données ni suivi. */
(() => {
  'use strict';
  const core = window.KalendarCore || window.KalendrierCore || window.EkoleCalendarCore;
  const fallbackSchool = window.KalendarSchoolData || window.KalendrierSchoolData || window.EkoleSchoolData;
  const schoolCatalog = window.KalendarSchoolCatalog || window.KalendrierSchoolCatalog || window.EkoleSchoolCatalog;
  const quebecCatalog = window.KalendarQuebecSchoolCatalog || window.KalendrierQuebecSchoolCatalog || window.EkoleQuebecSchoolCatalog;
  if (!fallbackSchool || !schoolCatalog || !quebecCatalog) throw new Error('Les données scolaires locales sont manquantes.');
  const KEY = 'kalendar.state.v1';
  const LEGACY_KEY = 'kalendrier.state.v1'; // v0.8.x browser storage
  const OLDEST_KEY = 'ekole.calendrier.v1'; // v0.7.x and earlier
  const DAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  function orderedDays() { return core.weekdayOrder(state.weekStartsOn).map(i => DAYS[i]); }
  function orderedWeekHeadings() { return core.weekdayOrder(state.weekStartsOn).map(i => `<div class="${i >= 5 ? 'weekend-heading' : ''}">${DAYS[i]}</div>`).join(''); }
  const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const SLOT_LABELS = core.daySlotLabels(core.DEFAULT_MARKS);
  const PARENT_LABELS = { papa: 'Papa', maman: 'Maman' };
  const PRESET_DESCRIPTIONS = {
    alternating: 'Chaque parent reçoit sept jours consécutifs. Choisissez le jour et l’heure du changement.',
    weekly: 'La semaine A se répète toutes les semaines. Personnalisez ensuite les sept jours.',
    '223': 'Semaine A : 2 jours chez le parent de référence, 2 chez l’autre, puis 3 chez le premier. La semaine B est inversée.',
    '5225': 'Lundi et mardi chez le premier parent, mercredi et jeudi chez l’autre. Les vendredis, samedis et dimanches alternent.',
    weekends: 'Une fin de semaine sur deux, avec un départ le vendredi et un retour le dimanche. Les heures peuvent être distinctes.'
  };

  const elem = id => document.getElementById(id);
  const dateNow = new Date();
  const today = [dateNow.getFullYear(), String(dateNow.getMonth() + 1).padStart(2, '0'), String(dateNow.getDate()).padStart(2, '0')].join('-');
  const loaded = (() => {
    // Prefer the new name, but honor existing family calendars stored under the old app name.
    try {
      for (const storageKey of [KEY, LEGACY_KEY, OLDEST_KEY]) {
        const raw = localStorage.getItem(storageKey);
        if (!raw) continue;
        try { return core.sanitizeState(JSON.parse(raw)); } catch { /* Try the other saved version. */ }
      }
    } catch { /* Storage can be unavailable on locked-down browsers. */ }
    return core.defaultState(today);
  })();
  let state = loaded;
  let school = schoolCatalog.build(quebecCatalog, state.schoolSelection) || fallbackSchool;
  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  function sourceShort() { return school.extraction === 'base_provinciale' ? 'Québec — fériés communs' : (school.organization || 'Québec'); }
  function buildOrganizationList(searchTerm = '', selectedId = '') {
    const select = elem('school-organization');
    const results = schoolCatalog.search(quebecCatalog,searchTerm);
    select.replaceChildren(new Option(results.length ? 'Choisir un organisme' : 'Aucun organisme trouvé',''));
    for (const org of results) select.add(new Option(`${org.name} (${org.category})`,org.id));
    select.value = results.some(x=>x.id === selectedId) ? selectedId : '';
    elem('school-search-count').textContent = `${results.length} choix trouvé${results.length === 1 ? '' : 's'} · 72 organismes + base Québec`;
    return !!select.value;
  }
  function buildCalendarList(orgId, selectedId = '') {
    const select = elem('school-calendar');
    const org = schoolCatalog.selectableOrganizations(quebecCatalog).find(o=>o.id === orgId);
    select.replaceChildren(new Option(org ? 'Choisir le secteur ou l’école' : 'Choisir d’abord un organisme',''));
    for (const item of org?.calendars || []) {
      const enabled=schoolCatalog.isLoadable(item);
      const label=`${schoolCatalog.scopeLabel(item)} — ${item.title} (${enabled ? schoolCatalog.quality(item) : 'dates indisponibles'})`;
      const option = new Option(label,item.id);
      option.disabled = !enabled;
      select.add(option);
    }
    const items=(org?.calendars || []).filter(schoolCatalog.isLoadable);
    const desired=selectedId && items.some(c=>c.id === selectedId) ? selectedId : items.length===1 ? items[0].id : '';
    select.value=desired;
    renderSchoolDraft();
  }
  function renderSchoolDraft() {
    const orgId=elem('school-organization').value;
    const calId=elem('school-calendar').value;
    const org=schoolCatalog.selectableOrganizations(quebecCatalog).find(o=>o.id===orgId);
    const cal=org?.calendars.find(c=>c.id===calId);
    const loadable=schoolCatalog.isLoadable(cal);
    elem('load-school-calendar').disabled=!loadable;
    const preview=elem('school-preview');
    preview.classList.toggle('warn',!loadable || (cal && ['extraction_partielle_automatique','base_provinciale'].includes(cal.extraction)));
    preview.replaceChildren();
    if (!org) {preview.textContent='Commencez par rechercher un organisme.';return;}
    if (!org.calendars.length) {preview.textContent='Aucun calendrier disponible dans ce fichier pour cet organisme. Vous pouvez conserver la base actuelle.';return;}
    if (!cal) {
      preview.textContent=`${org.calendars.length} calendrier(s) recensé(s), dont ${org.calendars.filter(schoolCatalog.isLoadable).length} avec dates. Choisissez le calendrier exact avant de charger.`;
      return;
    }
    if (!loadable) {preview.textContent='Ce document est répertorié, mais ses dates ne sont pas décodées. Il ne peut pas servir de base automatique.';return;}
    const resolved=schoolCatalog.build(quebecCatalog,{organizationId:orgId,calendarId:calId});
    preview.textContent=cal.extraction === 'base_provinciale'
      ? `Base Québec — ${resolved.holidays.length} jours fériés communs. Aucun congé scolaire propre à une école n’est présumé. Choisissez ensuite l’école ou le secteur pour les journées pédagogiques et la relâche.`
      : `${schoolCatalog.scopeLabel(cal)} · ${schoolCatalog.quality(cal)} · ${resolved.holidays.length} congés repérés (incluant les fériés communs) · ${resolved.conditional_school_days.length} dates conditionnelles. ${cal.warning || ''} Vérifiez le document source.`;
    if (resolved.source_url) {
      const link=document.createElement('a');
      link.href=resolved.source_url;link.target='_blank';link.rel='noopener noreferrer';link.textContent=' Voir le calendrier source ↗';
      preview.append(link);
    }
  }
  function renderSchoolCurrent() {
    const active=elem('school-current');
    active.replaceChildren();
    const label=document.createElement('strong');
    label.textContent=`Base chargée : ${school.organization || fallbackSchool.organization} · ${school.scope || school.title}`;
    active.append(label);
    active.append(document.createTextNode(` — ${school.quality || 'Base locale vérifiée'} · Vos semaines de garde sont indépendantes.`));
    elem('footer-school-source').textContent=`Données : ${sourceShort()} · Vérifiez les avis de votre école.`;
  }
  function setupSchoolPicker() {
    elem('school-search').value='';
    const chosen=state.schoolSelection || schoolCatalog.DEFAULT_SELECTION;
    buildOrganizationList('', chosen.organizationId);
    buildCalendarList(elem('school-organization').value, chosen.calendarId);
    renderSchoolCurrent();
  }
  elem('school-search').addEventListener('input',event=>{
    const old=elem('school-organization').value;
    const retained=buildOrganizationList(event.target.value,old);
    buildCalendarList(retained ? old : '');
  });
  elem('school-organization').addEventListener('change',event=>buildCalendarList(event.target.value));
  elem('school-calendar').addEventListener('change',renderSchoolDraft);
  elem('load-school-calendar').addEventListener('click',()=>{
    const choice={organizationId:elem('school-organization').value,calendarId:elem('school-calendar').value};
    const result=schoolCatalog.build(quebecCatalog,choice);
    if (!result) {showStatus('Choisissez un calendrier contenant des dates avant de continuer.');return;}
    if (weekDraftDirty && !confirmDiscardWeekDraft()) return;
    if (!window.confirm(`Charger « ${result.title} » comme base scolaire ? Vos congés personnalisés, semaines types, couleurs et horaires restent inchangés. ${result.extraction === 'base_provinciale' ? 'Cette base ne contient pas les congés spécifiques d’une école.' : 'Les données extraites peuvent être incomplètes.'}`)) return;
    state.schoolSelection=choice;
    school=result;
    saveRender();
    renderSchoolCurrent();
    showStatus('Calendrier scolaire chargé. Les périodes de garde sont conservées.');
  });
  let viewYear = dateNow.getFullYear(), viewMonth = dateNow.getMonth();
  let selectedDate = today;
  let activeWeek = 0;
  let activeDay = 0;
  let weekDraftDirty = false;
  let weekFormContext = null;
  let paint = 'papa';
  let statusTimer = null;
  let printMode = 'month';

  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch { showStatus('Stockage local indisponible : exportez votre copie JSON.'); }
  }
  function showStatus(message) {
    const node = elem('status');
    node.textContent = message;
    node.classList.add('visible');
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => node.classList.remove('visible'), 3800);
  }
  function syncSlotLabels() {
    Object.assign(SLOT_LABELS, core.daySlotLabels(state.dayMarks));
    for (const slot of core.SLOTS) elem(`template-head-${slot}`).textContent = SLOT_LABELS[slot];
    elem('calendar-slot-legend').textContent = `3 portions : ${SLOT_LABELS.morning} · ${SLOT_LABELS.afternoon} · ${SLOT_LABELS.evening}`;
  }
  function refreshMarkPreview() {
    const marks = {start:elem('mark-start').value,middle:elem('mark-middle').value,evening:elem('mark-evening').value};
    const labels = core.daySlotLabels(marks);
    elem('marks-preview-one').textContent = labels.morning;
    elem('marks-preview-two').textContent = labels.afternoon;
    elem('marks-preview-three').textContent = labels.evening;
    elem('marks-save-feedback').textContent = core.validateDayMarks(marks) ? 'Aperçu · à appliquer' : 'Les trois heures doivent être croissantes';
  }
  function renderDayMarks() {
    const marks = state.dayMarks;
    elem('mark-start').value = marks.start;
    elem('mark-middle').value = marks.middle;
    elem('mark-evening').value = marks.evening;
    const joined = [marks.start,marks.middle,marks.evening].join('|');
    elem('day-marks-preset').value = [...elem('day-marks-preset').options].some(o => o.value === joined) ? joined : '';
    refreshMarkPreview();
    elem('marks-save-feedback').textContent = 'Enregistré ✓';
    elem('preset-description').textContent = PRESET_DESCRIPTIONS[elem('custody-preset').value] || '';
  }
  function cssColorVars() {
    document.documentElement.style.setProperty('--papa', state.colors.papa);
    document.documentElement.style.setProperty('--maman', state.colors.maman);
    elem('color-papa').value = state.colors.papa;
    elem('color-maman').value = state.colors.maman;
  }
  function styleFor(parent) {
    if (!parent) return '--shade:#ffffff;--foreground:#93a0a4';
    const color = state.colors[parent];
    return `--shade:${color};--foreground:${core.textColor(color)}`;
  }
  const getScheduleField = id => elem(id).value;
  function shortWho(person) { return {papa:'Papa', maman:'Maman', autre:'Autre'}[person] || ''; }
  function scheduleTags(iso) {
    const l = core.logisticsAt(state, iso, school);
    const result = [];
    if (l.before) result.push({kind:'sg', text:`SG matin ${l.before.arrival}–${l.before.departure}`});
    if (l.after) result.push({kind:'sg', text:`SG soir ${l.after.arrival}–${l.after.departure}`});
    if (l.transfer) {
      const people = l.transfer.from || l.transfer.to ? ` ${shortWho(l.transfer.from) || '?'} → ${shortWho(l.transfer.to) || '?'}` : '';
      result.push({kind:'transfer', text:`Trajet ${l.transfer.departure} → ${l.transfer.arrival}${people}`});
    }
    return result;
  }
  function renderLogisticsForm() {
    const l = core.logisticsAt(state, selectedDate, school);
    const win = state.logistics.schoolWindow;
    elem('school-from').value = win.from || '';
    elem('school-to').value = win.to || '';
    elem('schedule-date-title').textContent = `Horaire prévu · ${selectedDate}`;
    const week = core.cycleIndex(state, selectedDate);
    elem('schedule-repeat-hint').textContent = `${DAYS[core.dayIndex(selectedDate)]} · semaine ${week ? 'B' : 'A'}`;
    elem('before-arrival').value = l.before?.arrival || '';
    elem('before-departure').value = l.before?.departure || '';
    elem('after-arrival').value = l.after?.arrival || '';
    elem('after-departure').value = l.after?.departure || '';
    elem('transfer-departure').value = l.transfer?.departure || '';
    elem('transfer-arrival').value = l.transfer?.arrival || '';
    elem('transfer-from').value = l.transfer?.from || '';
    elem('transfer-to').value = l.transfer?.to || '';
    elem('clear-schedule-date').disabled = !Object.prototype.hasOwnProperty.call(state.logistics.overrides, selectedDate);
  }
  function readScheduleValues(prefix = '') {
    const field = name => elem(prefix + name).value;
    const interval = (name, label) => {
      const arrival = field(`${name}-arrival`);
      const departure = field(`${name}-departure`);
      if (!arrival && !departure) return null;
      if (!core.validTime(arrival) || !core.validTime(departure) || core.timeMinutes(arrival) >= core.timeMinutes(departure)) {
        throw new Error(`${label} : renseignez les deux heures (arrivée avant départ).`);
      }
      return { arrival, departure };
    };
    const departure = field('transfer-departure');
    const arrival = field('transfer-arrival');
    const from = field('transfer-from');
    const to = field('transfer-to');
    let transfer = null;
    if (departure || arrival || from || to) {
      if (!core.validTime(departure) || !core.validTime(arrival) || core.timeMinutes(departure) > core.timeMinutes(arrival)) {
        throw new Error('Transfert : indiquez le départ et l’arrivée, dans cet ordre, le même jour.');
      }
      transfer = {departure, arrival, from:from || null, to:to || null};
    }
    return {before:interval('before','Service de garde du matin'),after:interval('after','Service de garde du soir'),transfer};
  }
  function readLogisticsForm() { return readScheduleValues(); }
  function sameMonth(iso, year, month) { const parsed = core.parseISO(iso); return parsed && parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month; }
  function selectedChanged(iso) {
    if (!core.parseISO(iso)) return;
    selectedDate = iso;
    elem('selected-date').value = selectedDate;
    elem('selected-dayoff').checked = core.isDayOff(state, selectedDate, school);
    elem('reset-day').disabled = !state.overrides[selectedDate];
    elem('reset-dayoff').disabled = !Object.prototype.hasOwnProperty.call(state.dayOffOverrides, selectedDate);
    renderLogisticsForm();
    renderCalendar();
  }
  function safeWeekSlot(week, day, slot) { return state.custody.weeks[week][day][slot]; }
  function typicalLogistics() {
    return core.normalizeLogistics(state.logistics.weeks[activeWeek][activeDay]);
  }
  function confirmDiscardWeekDraft() {
    return !weekDraftDirty || window.confirm('Les heures de ce jour type ne sont pas enregistrées. Les abandonner ?');
  }
  function renderWeekLogisticsForm() {
    const context = `${activeWeek}-${activeDay}`;
    if (weekDraftDirty && weekFormContext === context) return;
    const logi = typicalLogistics();
    elem('week-logistics-heading').textContent = `${DAYS[activeDay]} · semaine ${activeWeek ? 'B' : 'A'}`;
    for (const part of ['before','after']) {
      elem(`week-${part}-arrival`).value = logi[part]?.arrival || '';
      elem(`week-${part}-departure`).value = logi[part]?.departure || '';
    }
    elem('week-transfer-departure').value = logi.transfer?.departure || '';
    elem('week-transfer-arrival').value = logi.transfer?.arrival || '';
    elem('week-transfer-from').value = logi.transfer?.from || '';
    elem('week-transfer-to').value = logi.transfer?.to || '';
    elem('week-save-feedback').textContent = '';
    weekDraftDirty = false;
    weekFormContext = context;
  }
  function readTypicalLogisticsForm() { return readScheduleValues('week-'); }
  function renderTemplate() {
    const repeat = state.custody.repeatWeeks;
    elem('repeat').value = String(repeat);
    elem('anchor').value = state.custody.anchor;
    elem('custody-state').textContent = state.custody.enabled ? 'Garde active · sauvegardée sur cet appareil' : 'Garde désactivée · activer pour la voir sur le calendrier';
    elem('enable-custody').textContent = state.custody.enabled ? 'Désactiver' : 'Activer la garde';
    if (repeat === 1) activeWeek = 0;
    document.querySelectorAll('#pattern-switch [data-repeat]').forEach(button => {
      const active = Number(button.dataset.repeat) === repeat;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    document.querySelectorAll('.two-week-action').forEach(node => node.hidden = repeat === 1);
    document.querySelectorAll('#week-tabs [data-week]').forEach(button => {
      button.hidden = repeat === 1 && button.dataset.week === '1';
      button.classList.toggle('active', Number(button.dataset.week) === activeWeek);
      button.setAttribute('aria-pressed', String(Number(button.dataset.week) === activeWeek));
    });
    const rows = core.weekdayOrder(state.weekStartsOn).map(i => {
      const label = DAYS[i];
      const slots = core.SLOTS.map(slot => {
        const value = safeWeekSlot(activeWeek, i, slot);
        return `<div class="template-slot"><span class="template-slot-label">${SLOT_LABELS[slot]}</span><select class="template-choice" data-day="${i}" data-slot="${slot}" style="${styleFor(value)}" aria-label="${label} · ${SLOT_LABELS[slot]}">
          <option value="papa"${value === 'papa' ? ' selected' : ''}>Papa</option>
          <option value="maman"${value === 'maman' ? ' selected' : ''}>Maman</option>
          <option value="none"${value === null ? ' selected' : ''}>Blanc</option>
        </select></div>`;
      }).join('');
      const logi = core.normalizeLogistics(state.logistics.weeks[activeWeek][i]);
      const tags = [];
      if (logi.before || logi.after) tags.push('SG');
      if (logi.transfer) tags.push('↔');
      return `<div class="template-day${activeDay === i ? ' is-selected' : ''}">
        <button type="button" class="template-day-label" data-configure-day="${i}" aria-pressed="${activeDay === i}">${label}</button>${slots}
        <button type="button" class="template-day-schedule" data-configure-day="${i}" aria-label="Configurer les heures de ${label}">${tags.join(' · ') || 'Ajouter'} <span aria-hidden="true">→</span></button>
      </div>`;
    }).join('');
    elem('template-grid').innerHTML = rows;
    renderWeekLogisticsForm();
  }
  function styleForBand(band) {
    if (!band || band.split === null) return styleFor(band?.to || null);
    const from = band.from ? state.colors[band.from] : '#ffffff';
    const to = band.to ? state.colors[band.to] : '#ffffff';
    const stop = (band.split * 100).toFixed(2) + '%';
    return `--shade:linear-gradient(to bottom,${from} 0%,${from} ${stop},${to} ${stop},${to} 100%);--foreground:#16384b`;
  }
  function renderDay(iso, day, inMonth, year, month, interactive) {
    const weekend = core.dayIndex(iso) >= 5;
    const isOff = core.isDayOff(state, iso, school);
    const isConditional = school.conditional_school_days.includes(iso) && !isOff;
    const hasOverride = !!state.overrides[iso];
    const items = scheduleTags(iso);
    const timeline = items.length ? `<div class="day-schedule">${items.map(item => `<span class="schedule-tag ${item.kind}" title="Heure prévue">${item.text}</span>`).join('')}</div>` : '';
    const isSelected = interactive && selectedDate === iso;
    const badges = isOff ? '<span class="day-holiday">Congé</span>' : isConditional ? '<span class="day-conditional">À confirmer</span>' : '';
    const layers = core.SLOTS.map(slot => {
      const band = core.custodyBandAt(state,iso,slot,school);
      const pName = band.split !== null ? `${PARENT_LABELS[band.from]} → ${PARENT_LABELS[band.to]} à ${band.time}` : (band.to ? PARENT_LABELS[band.to] : 'Libre');
      return `<button type="button" class="time-band" style="${styleForBand(band)}" data-date="${iso}" data-slot="${slot}" ${!interactive ? 'tabindex="-1"' : ''} aria-label="${iso} · ${SLOT_LABELS[slot]} · ${pName}"><span class="time-name">${SLOT_LABELS[slot]}</span><b>${band.split !== null ? '↔ '+band.time : band.to ? PARENT_LABELS[band.to] : '—'}</b></button>`;
    }).join('');
    return `<div class="day-card${weekend ? ' weekend' : ''}${!inMonth ? ' outside' : ''}${isSelected ? ' selected' : ''}${iso === today ? ' today' : ''}${hasOverride ? ' is-edited' : ''}" data-cell="${iso}"><div class="day-header"><button type="button" class="day-num" data-select="${iso}" aria-label="Choisir le ${iso}" ${!interactive ? 'tabindex="-1"' : ''}>${day}</button>${badges}</div>${timeline}<div class="day-content">${layers}</div></div>`;
  }
  function monthTitle(year, month) { return MONTHS[month].charAt(0).toUpperCase() + MONTHS[month].slice(1) + ' ' + year; }
  function renderMonthMarkup(year, month, interactive) {
    return core.monthCells(year, month, state.weekStartsOn).map(cell => renderDay(cell.iso, cell.day, cell.inMonth, year, month, interactive)).join('');
  }
  function renderCalendar() {
    elem('month-title').textContent = monthTitle(viewYear, viewMonth);
    elem('calendar-grid').innerHTML = renderMonthMarkup(viewYear, viewMonth, true);
    elem('weekday-headings').innerHTML = orderedWeekHeadings();
    const start = new Date(`${school.coverage.from}T00:00:00Z`), end = new Date(`${school.coverage.to}T00:00:00Z`);
    const viewDate = new Date(Date.UTC(viewYear, viewMonth, 15));
    const out = viewDate < start || viewDate > end;
    const conditional = school.conditional_school_days.some(date => sameMonth(date, viewYear, viewMonth));
    elem('month-note').textContent = out ? 'Données scolaires 2026–2027 seulement. Vous pouvez ajouter des congés manuellement.' :
      conditional ? `${sourceShort()} · Certaines dates conditionnelles ne sont pas considérées comme des congés automatiques. ${school.quality || ''}` :
      `${sourceShort()} · ${school.quality || 'Données locales'} · Les dates absentes de la source ne garantissent pas qu’il y a classe.`;
  }
  function render() {
    syncSlotLabels(); renderDayMarks();
    cssColorVars();
    elem('week-start').value = state.weekStartsOn;
    renderTemplate(); renderCalendar();
    elem('paint-parent').value = paint;
    elem('selected-date').value = selectedDate;
    elem('selected-dayoff').checked = core.isDayOff(state, selectedDate, school);
    elem('reset-day').disabled = !state.overrides[selectedDate];
    elem('reset-dayoff').disabled = !Object.prototype.hasOwnProperty.call(state.dayOffOverrides, selectedDate);
    renderLogisticsForm();
  }
  function saveRender() { persist(); render(); }
  function changeMonth(delta) {
    const d = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    viewYear = d.getUTCFullYear(); viewMonth = d.getUTCMonth();
    renderCalendar();
  }
  elem('day-marks-preset').addEventListener('change', event => {
    if (!event.target.value) return;
    const [start,middle,evening] = event.target.value.split('|');
    elem('mark-start').value = start;
    elem('mark-middle').value = middle;
    elem('mark-evening').value = evening;
    refreshMarkPreview();
  });
  for (const key of ['start','middle','evening']) elem(`mark-${key}`).addEventListener('input', () => {
    elem('day-marks-preset').value = '';
    refreshMarkPreview();
  });
  elem('save-day-marks').addEventListener('click', () => {
    const marks = { start:elem('mark-start').value,middle:elem('mark-middle').value,evening:elem('mark-evening').value };
    if (!core.validateDayMarks(marks)) {
      showStatus('Repères invalides : indiquez trois heures dans l’ordre (matin < midi < après-école).');
      return;
    }
    state.dayMarks = marks;
    saveRender();
    showStatus(`Bandes de garde : ${SLOT_LABELS.morning}, ${SLOT_LABELS.afternoon}, ${SLOT_LABELS.evening}.`);
  });
  elem('custody-preset').addEventListener('change', event => {
    elem('preset-description').textContent = PRESET_DESCRIPTIONS[event.target.value] || '';
  });
  function updateExchangeFields() {
    const preset = elem('custody-preset').value;
    const mode = elem('preset-exchange-mode').value;
    elem('preset-exchange-day-wrap').hidden = preset !== 'alternating';
    elem('preset-return-time-wrap').hidden = preset !== 'weekends';
    elem('preset-exchange-custom-wrap').hidden = mode !== 'custom';
    elem('preset-exchange-daycare-wrap').hidden = mode !== 'daycare';
  }
  elem('custody-preset').addEventListener('change', updateExchangeFields);
  elem('preset-exchange-mode').addEventListener('change', updateExchangeFields);
  elem('apply-custody-preset').addEventListener('click', () => {
    if (!confirmDiscardWeekDraft()) return;
    const preset = elem('custody-preset').value;
    const parent = elem('preset-parent').value;
    const mode = elem('preset-exchange-mode').value;
    const time = mode === 'school' ? state.dayMarks.evening :
      mode === 'daycare' ? elem('preset-exchange-daycare').value :
      mode === 'custom' ? elem('preset-exchange-custom').value : mode;
    const day = Number(elem('preset-exchange-day').value);
    const returnTime = elem('preset-return-time').value;
    if (!core.validTime(time) || (preset === 'weekends' && !core.validTime(returnTime))) {
      showStatus('Indiquez une heure de transfert valide.'); return;
    }
    if (!window.confirm('Générer ce modèle et ses changements de garde à l’heure choisie ? Les transferts automatiques précédents seront remplacés; les congés, heures de service de garde et exceptions de dates restent conservés.')) return;
    core.applyPresetWithTransfers(state,preset,parent,{day,time,returnTime});
    activeWeek = 0;
    activeDay = 0;
    weekDraftDirty = false;
    saveRender();
    showStatus(`Modèle ${preset} généré avec transfert${preset === 'weekly' ? ' (aucun changement de parent requis)' : 's'} à ${time}.`);
  });
  elem('apply-exchange-preset').addEventListener('click', () => {
    if (!confirmDiscardWeekDraft()) return;
    const [dayText, timeText] = elem('exchange-preset').value.split('|');
    const day = Number(dayText);
    const hour = timeText === 'after' ? state.dayMarks.evening : timeText;
    if (!Number.isInteger(day) || day < 0 || day > 6 || !core.validTime(hour)) return;
    const original = core.normalizeLogistics(state.logistics.weeks[activeWeek][day]);
    state.logistics.weeks[activeWeek][day] = { ...original,
      transfer: { departure:hour, arrival:hour, from:null, to:null }
    };
    activeDay = day;
    weekDraftDirty = false;
    saveRender();
    showStatus(`Transfert suggéré placé le ${DAYS[day]} à ${hour}. Précisez l’itinéraire et la vraie durée du trajet si nécessaire.`);
  });
  elem('prev').addEventListener('click', () => changeMonth(-1));
  elem('next').addEventListener('click', () => changeMonth(1));
  elem('today').addEventListener('click', () => { viewYear = dateNow.getFullYear(); viewMonth = dateNow.getMonth(); selectedChanged(today); });
  elem('week-start').addEventListener('change', event => {
    state.weekStartsOn = event.target.value === 'sunday' ? 'sunday' : 'monday';
    saveRender();
    showStatus(state.weekStartsOn === 'sunday' ? 'Calendriers : dimanche à samedi.' : 'Calendriers : lundi à dimanche.');
  });
  elem('pattern-switch').addEventListener('click', event => {
    const button = event.target.closest('[data-repeat]');
    if (!button || !confirmDiscardWeekDraft()) return;
    weekDraftDirty = false;
    state.custody.repeatWeeks = Number(button.dataset.repeat) === 1 ? 1 : 2;
    state.custody.enabled = true;
    activeWeek = 0;
    saveRender();
    showStatus(state.custody.repeatWeeks === 1 ? 'Une semaine type se répète chaque semaine.' : 'Semaines A et B en alternance.');
  });
  elem('anchor').addEventListener('change', event => {
    if (!core.parseISO(event.target.value)) return;
    state.custody.anchor = core.weekStart(event.target.value);
    saveRender(); showStatus('La semaine de référence est maintenant le lundi ' + state.custody.anchor + '.');
  });
  for (const parent of core.PARENTS) elem('color-' + parent).addEventListener('input', event => {
    const color = event.target.value;
    if (/^#[a-f0-9]{6}$/i.test(color)) { state.colors[parent] = color; saveRender(); }
  });
  elem('enable-custody').addEventListener('click', () => {
    state.custody.enabled = !state.custody.enabled;
    saveRender();
    showStatus(state.custody.enabled ? 'Le modèle de garde partagée est activé.' : 'Le modèle de garde partagée est désactivé. Vos choix sont conservés.');
  });
  elem('week-tabs').addEventListener('click', event => {
    const button = event.target.closest('[data-week]');
    if (!button || !confirmDiscardWeekDraft()) return;
    weekDraftDirty = false;
    activeWeek = Number(button.dataset.week); renderTemplate();
  });
  elem('paint-parent').addEventListener('change', event => { paint = event.target.value; });
  elem('template-grid').addEventListener('change', event => {
    const select = event.target.closest('.template-choice');
    if (!select) return;
    state.custody.weeks[activeWeek][Number(select.dataset.day)][select.dataset.slot] = select.value === 'none' ? null : select.value;
    state.custody.enabled = true;
    saveRender();
  });
  elem('template-grid').addEventListener('click', event => {
    const button = event.target.closest('[data-configure-day]');
    if (!button || !confirmDiscardWeekDraft()) return;
    weekDraftDirty = false;
    activeDay = Number(button.dataset.configureDay);
    renderTemplate();
    elem('week-logistics').scrollIntoView({behavior:'smooth',block:'nearest'});
  });
  for (const parent of core.PARENTS) elem('fill-week-' + parent).addEventListener('click', () => {
    state.custody.weeks[activeWeek] = core.blankWeek(parent);
    state.custody.enabled = true;
    saveRender();
    showStatus(`Semaine ${activeWeek ? 'B' : 'A'} attribuée à ${PARENT_LABELS[parent]}.`);
  });
  elem('copy-week').addEventListener('click', () => {
    if (state.custody.repeatWeeks !== 2 || !confirmDiscardWeekDraft()) return;
    weekDraftDirty = false;
    core.copyTypicalWeek(state, 0, 1, false);
    activeWeek = 1;
    state.custody.enabled = true;
    saveRender(); showStatus('Semaine A copiée dans la semaine B (garde et horaires).');
  });
  elem('invert-week').addEventListener('click', () => {
    if (state.custody.repeatWeeks !== 2 || !confirmDiscardWeekDraft()) return;
    weekDraftDirty = false;
    core.copyTypicalWeek(state, 0, 1, true);
    activeWeek = 1;
    state.custody.enabled = true;
    saveRender(); showStatus('Semaine B créée en inversant Papa et Maman, horaires copiés.');
  });
  elem('reset-template').addEventListener('click', () => {
    if (!window.confirm('Réinitialiser la garde des semaines A et B ? Les horaires et exceptions seront conservés.')) return;
    core.applyCustodyPreset(state, '223', 'papa');
    elem('custody-preset').value = '223';
    activeWeek = 0;
    saveRender(); showStatus('Exemple 2–2–3 rétabli : Papa lundi–mardi et vendredi–dimanche en A, inverse en B.');
  });
  elem('week-logistics').addEventListener('input', event => {
    if (!event.target.matches('[id^=week-before-], [id^=week-after-], [id^=week-transfer-]')) return;
    weekDraftDirty = true;
    elem('week-save-feedback').textContent = 'Non enregistré';
  });
  elem('week-logistics').addEventListener('change', event => {
    if (!event.target.matches('[id^=week-before-], [id^=week-after-], [id^=week-transfer-]')) return;
    weekDraftDirty = true;
    elem('week-save-feedback').textContent = 'Non enregistré';
  });
  elem('save-week-logistics').addEventListener('click', () => {
    try {
      const edited = readTypicalLogisticsForm();
      const previous = core.normalizeLogistics(state.logistics.weeks[activeWeek][activeDay]);
      if (previous.transfer?.custodyChange && edited.transfer &&
          edited.transfer.from === previous.transfer.from && edited.transfer.to === previous.transfer.to) {
        edited.transfer.custodyChange = true;
      }
      state.logistics.weeks[activeWeek][activeDay] = edited;
      weekDraftDirty = false;
      state.custody.enabled = true;
      saveRender();
      elem('week-save-feedback').textContent = 'Enregistré ✓';
      showStatus(`Heures du ${DAYS[activeDay]} · semaine ${activeWeek ? 'B' : 'A'} enregistrées.`);
    } catch (error) { showStatus(error.message); }
  });
  elem('copy-week-logistics-days').addEventListener('click', () => {
    try {
      const value = readTypicalLogisticsForm();
      if (!window.confirm('Copier seulement les heures du service de garde du lundi au vendredi ? Les transferts propres à chaque journée ne seront pas modifiés.')) return;
      for (let d = 0; d < 5; d++) {
        const original = core.normalizeLogistics(state.logistics.weeks[activeWeek][d]);
        state.logistics.weeks[activeWeek][d] = {before:value.before,after:value.after,transfer:original.transfer};
      }
      weekDraftDirty = false;
      saveRender(); showStatus('Service de garde copié du lundi au vendredi. Transferts conservés.');
    } catch(error) {showStatus(error.message);}
  });
  elem('clear-week-logistics').addEventListener('click', () => {
    state.logistics.weeks[activeWeek][activeDay] = null;
    weekDraftDirty = false;
    saveRender();showStatus('Horaires de ce jour type effacés.');
  });
  elem('calendar-grid').addEventListener('click', event => {
    const pick = event.target.closest('[data-select]');
    if (pick) { selectedChanged(pick.dataset.select); return; }
    const button = event.target.closest('[data-slot][data-date]');
    if (!button || button.closest('.outside')) return;
    core.setOverride(state, button.dataset.date, button.dataset.slot, paint === 'none' ? null : paint);
    selectedDate = button.dataset.date;
    saveRender(); showStatus('Garde modifiée uniquement pour le ' + selectedDate + '.');
  });
  elem('selected-date').addEventListener('change', event => {
    if (!core.parseISO(event.target.value)) return;
    const d = core.parseISO(event.target.value);
    if (viewMonth !== d.getUTCMonth() || viewYear !== d.getUTCFullYear()) { viewMonth = d.getUTCMonth(); viewYear = d.getUTCFullYear(); }
    selectedChanged(event.target.value);
  });
  elem('selected-dayoff').addEventListener('change', event => {
    state.dayOffOverrides[selectedDate] = event.target.checked;
    saveRender(); showStatus(event.target.checked ? 'Congé ajouté pour le ' + selectedDate + '.' : 'Congé retiré pour le ' + selectedDate + '.');
  });
  elem('reset-day').addEventListener('click', () => { core.clearOverrides(state, selectedDate); saveRender(); showStatus('Exceptions de garde retirées pour le ' + selectedDate + '.'); });
  elem('reset-dayoff').addEventListener('click', () => { delete state.dayOffOverrides[selectedDate]; saveRender(); showStatus('Statut du congé scolaire d’origine rétabli.'); });
  elem('save-school-window').addEventListener('click', () => {
    const from = elem('school-from').value;
    const to = elem('school-to').value;
    if (!(from === '' && to === '') && (!core.parseISO(from) || !core.parseISO(to) || from > to)) {
      showStatus('Indiquez un début et une fin de période scolaire valides, ou laissez les deux champs vides.');
      return;
    }
    state.logistics.schoolWindow = { from:from || null, to:to || null };
    saveRender();
    showStatus(from ? `Période scolaire enregistrée : ${from} au ${to}.` : 'Période scolaire effacée.');
  });
  elem('save-schedule-date').addEventListener('click', () => {
    try {
      state.logistics.overrides[selectedDate] = readLogisticsForm();
      saveRender(); showStatus(`Heures prévues enregistrées pour le ${selectedDate}.`);
    } catch(error) { showStatus(error.message); }
  });
  elem('clear-schedule-date').addEventListener('click', () => {
    delete state.logistics.overrides[selectedDate];
    saveRender(); showStatus('Horaire du modèle rétabli pour cette date.');
  });
  elem('export').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2) + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = 'kalendar-family-calendar.json'; document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showStatus('Une copie du calendrier a été exportée.');
  });
  elem('import').addEventListener('click', () => elem('import-file').click());
  elem('import-file').addEventListener('change', async event => {
    const file = event.target.files && event.target.files[0]; event.target.value = '';
    if (!file) return;
    if (file.size > 1024 * 1024) { showStatus('Ce fichier est trop volumineux (maximum : 1 Mo).'); return; }
    try {
      const imported = core.sanitizeState(JSON.parse(await file.text()));
      if (!window.confirm('Remplacer le calendrier enregistré sur cet appareil par ce fichier ?')) return;
      state = imported; activeWeek = 0; activeDay = 0; weekDraftDirty = false;
      school = schoolCatalog.build(quebecCatalog,state.schoolSelection) || fallbackSchool;
      setupSchoolPicker();saveRender();showStatus('Calendrier importé avec succès.');
    } catch (error) { showStatus('Import impossible : ' + (error && error.message ? error.message : 'fichier non valide.')); }
  });
  // Les deux mises en page lisent le même état que l'interface :
  // un mois / feuille Lettre portrait, ou 12 mois / feuille Lettre paysage.
  function printLegend(compact = false) {
    return `<div class="print-legend${compact ? ' print-legend-compact' : ''}">
      <span><i class="legend-mark papa-mark"></i> Papa</span>
      <span><i class="legend-mark maman-mark"></i> Maman</span>
      <span><i class="legend-holiday"></i> Congé</span>
      <span>SG = service de garde · Trajet = transfert prévu</span>
      <span>Bandes : ${SLOT_LABELS.morning} · ${SLOT_LABELS.afternoon} · ${SLOT_LABELS.evening}</span>
      ${compact ? '<span>* Reprise possible</span>' : ''}
    </div>`;
  }
  function printMonth(year, month) {
    return `<section class="print-page month-print-page"><header class="print-head">
      <div class="print-title-group"><img class="print-brand-logo" src="assets/logo-kalendar.svg" alt=""><div><p>Kalendar · Calendrier familial</p><h1>${monthTitle(year, month)}</h1></div></div>
      <p>7 jours sur 7 · Feuille Lettre</p></header>
      ${printLegend()}
      <div class="print-grid print-month-grid" style="--weeks:${core.monthCells(year, month, state.weekStartsOn).length / 7}">
        <div class="weekdays">${orderedWeekHeadings()}</div>
        <div class="calendar-grid">${renderMonthMarkup(year, month, false)}</div>
      </div>
      <footer class="print-footer"><span>Les couleurs montrent les trois moments de la journée.</span><span>Congés : ${escapeHtml(sourceShort())} · ${escapeHtml(school.quality || 'À vérifier')}.</span></footer>
    </section>`;
  }
  // Mini cases annuelles : le point orange = congé ; l'astérisque = date à confirmer.
  // Une case conserve trois bandes, même lorsque deux parents se partagent le jour.
  function renderYearDay(cell) {
    if (!cell || !cell.inMonth) return '<div class="year-day outside"></div>';
    const off = core.isDayOff(state, cell.iso, school);
    const schedule = core.logisticsAt(state, cell.iso, school);
    const sgMark = (schedule.before || schedule.after) ? 'SG' : '';
    const tripMark = schedule.transfer ? '↔' : '';
    const conditional = !off && school.conditional_school_days.includes(cell.iso);
    const stripes = core.SLOTS.map(slot => {
      const band = core.custodyBandAt(state,cell.iso,slot,school);
      return `<span class="year-mini-band" style="${styleForBand(band)}"></span>`;
    }).join('');
    return `<div class="year-day${off ? ' has-dayoff' : ''}${conditional ? ' conditional' : ''}" title="${cell.iso}">
      <span class="year-day-number">${cell.day}</span>${conditional ? '<span class="year-asterisk">*</span>' : ''}
      ${(sgMark || tripMark) ? `<span class="year-schedule-symbol" title="Service de garde / transfert : voir le mois">${sgMark}${tripMark}</span>` : ''}
      <div class="year-day-bands">${stripes}</div>
    </div>`;
  }
  function renderYearMonth(year, month) {
    const cells = core.monthCells(year, month, state.weekStartsOn);
    const padded = cells.concat(Array.from({length: Math.max(0, 42 - cells.length)}, () => null));
    return `<section class="year-month-card">
      <h2>${monthTitle(year, month)}</h2>
      <div class="year-weekdays">${orderedDays().map(day => `<span>${day}</span>`).join('')}</div>
      <div class="year-day-grid">${padded.map(renderYearDay).join('')}</div>
    </section>`;
  }
  function printYear() {
    const months = Array.from({length: 12}, (_, n) => {
      const d = new Date(Date.UTC(2026, 6 + n, 1));
      return renderYearMonth(d.getUTCFullYear(), d.getUTCMonth());
    }).join('');
    return `<section class="print-page year-print-page">
      <header class="print-head"><div class="print-title-group"><img class="print-brand-logo" src="assets/logo-kalendar.svg" alt=""><div><p>Kalendar · Calendrier familial</p>
      <h1>Année scolaire 2026–2027</h1></div></div><p>Juillet 2026 — juin 2027 · Feuille Lettre</p></header>
      ${printLegend(true)}
      <div class="year-print-grid">${months}</div>
      <footer class="print-footer"><span>Chaque journée contient 3 bandes de garde (matin, après-midi, soir).</span>
      <span>SG / ↔ = horaires dans la vue mensuelle · Congés : ${escapeHtml(sourceShort())} · ${escapeHtml(school.quality || 'À vérifier')}.</span></footer>
    </section>`;
  }
  function buildPrint() {
    if (printMode === 'year') elem('print-root').innerHTML = printYear();
    else if (printMode === 'months') elem('print-root').innerHTML = Array.from({length: 12}, (_, n) => {
      const d = new Date(Date.UTC(2026, 6 + n, 1));
      return printMonth(d.getUTCFullYear(), d.getUTCMonth());
    }).join('');
    else elem('print-root').innerHTML = printMonth(viewYear, viewMonth);
  }
  function startPrint(mode) { printMode = mode; buildPrint(); window.print(); }
  elem('print-month').addEventListener('click', () => startPrint('month'));
  elem('print-year').addEventListener('click', () => startPrint('year'));
  elem('print-months').addEventListener('click', () => startPrint('months'));
  window.addEventListener('beforeprint', () => { if (!elem('print-root').childElementCount) buildPrint(); });
  window.addEventListener('afterprint', () => { elem('print-root').innerHTML = ''; printMode = 'month'; });
  // Show the starter 2–2–3 option only if the saved pattern matches it exactly.
  // Previously saved/custom family schedules remain untouched.
  const example = core.defaultState(today);
  updateExchangeFields();
  if (state.custody.repeatWeeks === 2 && JSON.stringify(state.custody.weeks) === JSON.stringify(example.custody.weeks)) {
    elem('custody-preset').value = '223';
  }
  setupSchoolPicker();
  render();
})();
