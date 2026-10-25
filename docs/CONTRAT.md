# Contrat fonctionnel — v0.8.1

- **Public cible** : parents et enfants, sans jargon administratif scolaire.
- **Semaine** : 7 jours, au choix **lundi à dimanche** (défaut) ou **dimanche à samedi**; mois précédents/suivants en bordure de grille. La préférence de présentation est conservée dans le stockage local et dans les fichiers exportés.
- **Congé** : libellé unique pour congé scolaire et pédagogique; la base initiale **Québec (province)** n’inclut que les jours fériés communs fournis, jamais de relâche ni de pédagogiques universelles. Le choix explicite d’un organisme, secteur et calendrier scolaire demeure nécessaire pour appliquer les congés locaux. Jours conditionnels séparés, non présumés libres.
- **Garde** : deux identités (`papa`, `maman`), couleurs configurables et nul (`sans couleur`). Les trois portions sont symboliques : `morning=8–12`, `afternoon=12–16`, `evening=16–dodo`.
- **Répétition** : ancrage de garde conservé au lundi, période 1 ou 2 semaines; un modèle par jour de semaine et par portion. Le changement de première colonne ne décale pas les jours de garde : indices des modèles = lundi 0 ... dimanche 6, affichés dans l’ordre choisi.
- **Exception** : priorité sur le modèle répété à la date précise. `null` explicite = aucun parent pour cette portion; propriété absente = suivre le modèle.
- **Confidentialité** : stockage local uniquement, JSON local sauvegardable, jamais transmis à Ekole. Pas d'inscription ni de profil enfant.
- **Impression** : mois courant sur une feuille Lettre portrait, lot de 12 mois sur 12 feuilles Lettre portrait, ou année 2026-07 à 2027-06 sur **une feuille Lettre paysage**, toujours 7 colonnes et 3 bandes par date. Les colonnes respectent la préférence de premier jour de semaine.
- **Hors périmètre v0.3** : calcul des nuits, durées exactes, calendrier partagé/synchronisé entre deux comptes, conflits de garde, notifications, reconnaissance automatique de nouveaux PDF externes ou extraction OCR à la volée.

## Horaires de service de garde et de trajet (v0.4)

- `logistics.schoolWindow.from/to` : bornes manuelles de la période scolaire ; absentes par défaut (ne jamais les déduire du calendrier de congés).
- `logistics.weeks[0|1][0..6]` : service de garde avant / après l'école, transfert et heures locales `HH:MM`. Répétition indexée comme la garde parentale, lundi=0. Chaque intervalle SG doit avoir les deux heures et arriver avant son départ ; le trajet doit avoir les deux heures, avec arrivée >= départ, même date.
- `logistics.overrides[YYYY-MM-DD]` : horaire ponctuel complet remplaçant le modèle (vide = aucune intervention ce jour), même pendant congé ou fin de semaine.
- Les plages récurrentes n'apparaissent que dans `schoolWindow`, du lundi au vendredi, hors `Congé`. Les exceptions explicitement choisies peuvent s'afficher n'importe quel jour.
- `displayCustodyAt` masque la couleur des deux tiers de la journée scolaire, sans changer la responsabilité du parent stockée dans `custodyAt`.
- Une impression mensuelle affiche les heures exactes; la feuille annuelle se limite à `SG` / `↔` (détails consultables en mois).
- Le format JSON existant `ekole.calendrier/1` reste compatible par ajout facultatif d'une propriété `logistics`. Les anciennes sauvegardes se chargent, les heures invalides importées sont rejetées.

## Interface v0.5.0 : semaine type

La semaine type A et, pour un cycle de deux semaines, la semaine B sont les seules bases récurrentes de garde et d’horaires. Pour chaque jour (index interne lundi=0 à dimanche=6) : trois attributions de garde et trois groupes logistiques optionnels (`before`, `after`, `transfer`). Les sélections d’horaire hebdomadaire se font sans choisir de date préalable; seules les exceptions utilisent un ISO. `copyTypicalWeek` copie ou inverse A→B (sans toucher aux exceptions), avec copie indépendante de tous les objets. SG ne s’applique que les jours de classe, mais un transfert récurrent peut s’appliquer aussi les jours sans école. Conserver les mêmes formats d’impression, les sauvegardes anciennes et le choix du premier jour d’affichage.

## Catalogue scolaire québécois (v0.7)

- Un centre de services scolaire ou une commission scolaire est choisi explicitement par `organizationId`, puis un calendrier/secteur/établissement par `calendarId` dans le même organisme.
- Le fichier source fourni reste disponible; l’index est compilé pour un usage `file://`, sans API ni serveur. La recherche normalise les accents et les tirets.
- Interdire le chargement des documents sans dates. Étiqueter les données automatiques non vérifiées, et ne pas propager un calendrier sectoriel à une école hors de sa portée.
- `schoolSelection` est ajoutée facultativement au JSON local et aux exports. Le changement ne modifie ni garde, ni horaires, ni exceptions. Le nouveau défaut est `Québec — base provinciale` (`cal-quebec`), sans événements scolaires inférés ; toute sélection ancienne est conservée lors de l’importation. Le modèle de garde initial est désormais 2–2–3 (Papa en premier, semaine B inversée) ; les horaires de garde sauvegardés ne changent pas.
- Événements connus sans cours : `conge_scolaire`, `journee_pedagogique`, `rencontre_pedagogique`, `hors_periode_de_cours`. Événements à confirmer : `pedagogique_conditionnelle`, `conge_mobile`, ainsi que dates en conflit signalé. Fériés communs : uniquement `ferie_legal`; ne pas imposer l’une des dates alternatives de Pâques.
- Les dates absentes ne signifient pas « cours » ou « service de garde ouvert »; les données ne sont pas temps réel. Les liens vers les documents sont ouverts seulement à l’initiative de l’utilisateur.
