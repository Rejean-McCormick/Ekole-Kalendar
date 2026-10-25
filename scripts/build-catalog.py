#!/usr/bin/env python3
"""Compile the supplied Quebec source dataset for file:// use, preserving provenance.
Only data is exported; all school assignment and confidence decisions occur in src/school-catalog.js.
"""
from pathlib import Path
import json
root=Path(__file__).resolve().parents[1]
s=json.loads((root/'data/quebec-source-2026-2027.json').read_text(encoding='utf-8'))
result={
 'schema': 'ekole.quebec-school-catalog/1',
 'schoolYear':s['annee_scolaire'],
 'coverage':{'from':s['periode_couverte']['de'],'to':s['periode_couverte']['a']},
 'commonHolidays': [entry['date'] for entry in s['calendrier_normal']['jours_feries_quebec'] if entry['statut']=='ferie_legal'],
 'organizations':[]
}
for o in s['organismes']:
 item={'id':o['id'],'name':o['nom'],'category':o['categorie'],'status':o['statut_documents'],'calendars':[]}
 for c in o.get('calendriers',[]):
  p=c.get('portee') or {}
  extraction=c.get('extraction') or {}
  item['calendars'].append({
   'id':c['id'],'title':c['intitule'],
   'scope':{'level':p.get('niveau'),'sector':p.get('secteur'),'school':p.get('etablissement'),'comment':p.get('commentaire')},
   'extraction':extraction.get('statut'), 'warning':extraction.get('avertissement'),
   'url':(c.get('source') or {}).get('url'),
   'events':[[e['date'],e['type'],e.get('validation','')] for e in c.get('evenements_speciaux',[])],
  })
 result['organizations'].append(item)
blob='window.KalendarQuebecSchoolCatalog = '+json.dumps(result,ensure_ascii=False,separators=(',',':'))+';\nwindow.KalendrierQuebecSchoolCatalog = window.KalendarQuebecSchoolCatalog;\nwindow.EkoleQuebecSchoolCatalog = window.KalendarQuebecSchoolCatalog; // Legacy alias\n'
(root/'data/quebec-2026-2027.js').write_text(blob,encoding='utf-8')
print(len(result['organizations']),'organismes,',sum(len(o['calendars']) for o in result['organizations']),'calendriers,',len(blob),'octets compilés')
