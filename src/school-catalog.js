/* School selection is explicit. Never infer that a school-specific file applies to an entire organization. */
(function (global, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (global) { global.KalendarSchoolCatalog = api; global.KalendrierSchoolCatalog = api; global.EkoleSchoolCatalog = api; } // Legacy alias
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  const DEFAULT_SELECTION = Object.freeze({ organizationId:'quebec-base-provinciale', calendarId:'cal-quebec' });
  // This is an explicitly limited provincial fallback, NOT a school calendar.
  // It contains only the shared statutory holidays already present in the supplied dataset.
  const PROVINCIAL_ORGANIZATION = Object.freeze({
    id:'quebec-base-provinciale', name:'Québec — base provinciale (générique)',
    category:'BASE', status:'GENERIC', calendars:[{
      id:'cal-quebec', title:'Jours fériés communs (2026–2027)',
      scope:{level:'provincial',sector:null,school:null},
      extraction:'base_provinciale', warning:'Ce n’est pas le calendrier d’une école : vacances, journées pédagogiques et relâche non incluses.',
      url:null, events:[]
    }]
  });
  const CLOSED = new Set(['conge_scolaire','journee_pedagogique','rencontre_pedagogique','hors_periode_de_cours']);
  const CONDITIONAL = new Set(['pedagogique_conditionnelle','conge_mobile']);
  const unique = values => [...new Set(values)].sort();
  const safeText = value => typeof value === 'string' ? value : '';
  const normalize = value => safeText(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('fr-CA').replace(/[’'–—-]/g,' ').replace(/\s+/g,' ').trim();
  const organizations = catalog => catalog && Array.isArray(catalog.organizations) ? catalog.organizations : [];
  const selectableOrganizations = catalog => [PROVINCIAL_ORGANIZATION, ...organizations(catalog)];
  const search = (catalog, query) => {
    const needle=normalize(query);
    return selectableOrganizations(catalog).filter(o => !needle || normalize(o.name + ' ' + o.category).includes(needle));
  };
  const findSelection = (catalog, selection) => {
    const o = selectableOrganizations(catalog).find(x => x.id === selection?.organizationId);
    const c = o?.calendars?.find(x => x.id === selection?.calendarId);
    return o && c ? { organization:o, calendar:c } : null;
  };
  const isLoadable = calendar => !!calendar && (calendar.extraction === 'base_provinciale' || (calendar.extraction !== 'non_decode' && Array.isArray(calendar.events) && calendar.events.length > 0));
  const quality = calendar => {
    if (!isLoadable(calendar)) return 'Aucune date disponible';
    if (calendar.extraction === 'base_provinciale') return 'Fériés communs uniquement — base générique';
    if (calendar.extraction === 'verifie_visuellement') return 'Vérifié visuellement';
    if (calendar.extraction === 'extraction_structuree_ics') return 'Données structurées (ICS)';
    return 'Extraction partielle à vérifier';
  };
  const scopeLabel = calendar => {
    const p = calendar?.scope || {};
    if (p.level === 'provincial') return 'Québec (aucune école sélectionnée)';
    if (p.school) return `École : ${p.school}`;
    if (p.sector) return 'Secteur : ' + ({formation_generale_des_jeunes:'jeunes',formation_generale_des_adultes:'adultes',formation_professionnelle:'formation professionnelle'}[p.sector] || p.sector.replace(/_/g,' '));
    return 'Portée à confirmer';
  };
  const safeSourceUrl = url => /^https:\/\/[^\s"<>]+$/i.test(url || '') ? url : null;
  function build(catalog, selection) {
    const found = findSelection(catalog,selection);
    if (!found || !isLoadable(found.calendar)) return null;
    const {organization:o, calendar:c}=found;
    if (c.extraction === 'base_provinciale') return {
      id:c.id, title:c.title, organization:o.name, scope:scopeLabel(c),
      source_url:null, coverage:catalog.coverage, display_label:'Congé',
      holidays:unique(catalog.commonHolidays || []), conditional_school_days:[],
      quality:quality(c), extraction:c.extraction, eventsCount:0, excludedEvents:0,
      note:'Base indicative du Québec : seuls les jours fériés communs fournis sont affichés. La relâche, les journées pédagogiques et les autres congés scolaires dépendent de votre école.',
      warning:c.warning
    };
    const holidays = [...(catalog.commonHolidays || [])];
    const conditional = [];
    let excluded = 0;
    for (const event of c.events) {
      if (!Array.isArray(event) || !/^202[67]-\d\d-\d\d$/.test(event[0])) continue;
      const [date, type, validation] = event;
      if (CONDITIONAL.has(type) || validation === 'conflit_avec_jour_ferie_a_verifier') conditional.push(date);
      else if (CLOSED.has(type)) holidays.push(date);
      else excluded++;
    }
    const conditionalDates = unique(conditional);
    const holidayDates = unique(holidays).filter(d=>!conditionalDates.includes(d));
    return {
      id:c.id, title:c.title, organization:o.name, scope:scopeLabel(c),
      source_url:safeSourceUrl(c.url), coverage:catalog.coverage,
      display_label:'Congé', holidays:holidayDates, conditional_school_days:conditionalDates,
      quality:quality(c), extraction:c.extraction,
      note:'Les congés et journées pédagogiques repérés sont affichés comme « Congé ». Les dates conditionnelles ne sont pas marquées comme congés. Les journées absentes des données ne sont pas nécessairement des journées de classe.',
      warning:c.warning || '', eventsCount:c.events.length, excludedEvents:excluded
    };
  }
  return { DEFAULT_SELECTION, selectableOrganizations, search, findSelection, isLoadable, quality, scopeLabel, safeSourceUrl, build };
});
