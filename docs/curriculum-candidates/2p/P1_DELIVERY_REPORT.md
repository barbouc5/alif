# ALIF-CURRICULUM-11 — Rapport de livraison du patrimoine statique 2P (Lot P1)

- **Mission** : `ALIF-CURRICULUM-11` — Constitution du patrimoine pédagogique statique 2P (strictement limité au lot P1)
- **Statut global** : **`PASS AVEC RÉSERVES`**
- **Périmètre respecté** : Aucune modification du programme `1P`, des 8 ressources historiques `1P` (24 empreintes SHA-256 `PRE_MIGRATION_HASHES` intactes), du programme `2P` actif (`src/curriculum/levels/2p/curriculum.json`), des moteurs pédagogiques, des menus, des services IA dynamiques, du cache dynamique ou du contrat JSON (`schemaVersion: 1`).

---

## 1. Vérifications préalables effectuées

1. **Identifiants canoniques des lettres arabes (`ta_emph` / `dha_emph`)**
   - Vérification complète dans `src/`, `scripts/` et `docs/` : le code et les ressources JSON (`src/curriculum/resources/ar/arabic-letters.json`) utilisaient déjà les identifiants canoniques `ta_emph` et `dha_emph`.
   - Le seul écart documentaire actif se trouvait à la ligne 204 de `docs/CURRICULUM_JSON_SCHEMA.md` (`ta_emphatic`, `dha_emphatic`) : **corrigé** en `ta_emph` et `dha_emph` et couvert par un test automatisé.

2. **Indexation des 21 MP3 numériques dans `AudioCatalog`**
   - `createAudioCatalog(manifest)` (`src/utils/audioCatalog.ts`) agrège déjà automatiquement les **254** entrées de `public/audio/manifest.json` et les **21** entrées de `ARABIC_NUMBERS_CATALOG` (`ar_number_00_sifr`..`ar_number_20_ishrun`, provenance vocale `unknown`), formant **275** ressources actives vérifiées sur disque par `npm run verify:audio-catalog`.
   - **Décision** : aucune entrée numérique n'a été ajoutée à `public/audio/manifest.json` (ce qui aurait créé des doublons `DUPLICATE_ID`/`DUPLICATE_KEY`/`DUPLICATE_PATH` et rompu la parité SHA-256 1P).

3. **Ressources existantes réellement mutualisables**
   - **48/48** mots du socle commun identifiés dans `static-data-pack-2p.candidate.json` existent dans `LexicalCatalog` avec audio MP3 et visuel SVG vérifiés sur disque.
   - **7/14** exercices d'ardoise contextuels (médiane/finale) réutilisent des mots et médias déjà présents dans le socle historique (`بَاب`, `جَزَر`, `ضِفْدَع`, `خَرُوف`, `قِطّ`, `قُنْفُذ`, `كُرْسِي`) : zéro média dupliqué.
   - **2/14** exercices d'ardoise (`أَزْرَق`, `وَجْه`) réutilisent des entrées des 36 nouveaux mots thématiques P1 : zéro double production.
   - **1/41** nouveau mot (`مَاء` — Eau) correspond au pictogramme vectoriel `water` déjà présent (et inutilisé jusqu'ici) dans `src/components/WordVisual.tsx` : réutilisé explicitement sans créer un 41e SVG redondant.

4. **Rôle réel de `curriculum.resourceRefs`**
   - Audit complet par recherche dans `src/` et `scripts/` : `curriculum.resourceRefs` pilote **uniquement la validation pré-build** (`curriculumValidator.ts` + `configValidator.ts`). Il ne déclenche aucun chargement dynamique au runtime (voir section 9).

---

## 2. Décisions architecturales retenues

- **Catalogue logique commun unique (zéro catalogue séparé par niveau)** :
  - Les 41 nouvelles entrées vocalisées portent des identifiants déterministes indépendants du niveau scolaire (`buildLexicalId(arabicText)` au format `lex_<slug>_<hash8>`) et s'intègrent de manière additive dans `LexicalCatalog` via `createLexicalCatalog(audioCatalog, { extraEntries })` (`122 + 41 = 163` entrées vocalisées distinctes).
- **Séparation stricte en 3 couches** :
  1. *Identité stable de la ressource* (`src/curriculum/resources/ar/lexical-pack-p1.json`, `word-slate-pack-p1.json`) ;
  2. *Stockage physique partagé des médias* (`public/audio/ar/words/ar_word_p1_*.mp3`, `public/audio/p1-manifest.json`, `public/visuals/shared/vis_p1_*.svg`, `src/curriculum/resources/shared/visual-pack-p1.json`) ;
  3. *Métadonnées d'éligibilité* (`eligibility.byLevel`, `byTheme`, `byActivity` dans `lexical-pack-p1.json` et `eligibleLevels` dans `word-slate-pack-p1.json`).
- **Préservation bit-à-bit de la parité 1P** :
  - Les 8 fichiers JSON historiques et `public/audio/manifest.json` (254 entrées) restent strictement intacts. Les 24 empreintes SHA-256 `PRE_MIGRATION_HASHES` de `scripts/test-pedagogical-resources.ts` passent sans aucune retouche.

---

## 3. Fichiers créés et modifiés

### Fichiers créés
- `src/curriculum/resources/ar/lexical-pack-p1.json` — 41 nouvelles entrées lexicales vocalisées + 48 références mutualisées + matrice d'éligibilité (`2P`, `3P`, thèmes, activités).
- `src/curriculum/resources/ar/word-slate-pack-p1.json` — 14 exercices ardoise (médiane/finale) complétant la couverture des 28/28 lettres.
- `src/curriculum/resources/shared/visual-pack-p1.json` — Registre partagé des 40 SVG 64×64 + réutilisation explicite de `pictogram:water`.
- `public/visuals/shared/vis_p1_*.svg` (40 fichiers) — Fichiers SVG vectoriels autonomes (21 695 octets au total).
- `public/audio/ar/words/ar_word_p1_*.mp3` (21 fichiers) — Fichiers MP3 réels voix `Kore` traités par FFmpeg (325 041 octets au total).
- `public/audio/p1-manifest.json` — Manifeste atomique des MP3 Kore produits pour le lot P1 (avec métriques `ffprobe` mesurées).
- `src/curriculum/p1StaticHeritage.ts` — Chargeur en lecture seule, intégrateur `LexicalCatalog` additif et validateur complet du lot P1.
- `scripts/generate-p1-audio-pack.ts` — Générateur CLI Kore idempotent et reprenable (`--check`, `--limit`, `--concurrency`), réutilisant `scripts/audioTtsShared.ts`.
- `scripts/test-p1-static-heritage.ts` — Suite de qualification automatisée dédiée au lot P1 (7 tests).
- `docs/curriculum-candidates/2p/P1_DELIVERY_REPORT.md` — Ce rapport de livraison.

### Fichiers modifiés (chirurgical)
- `docs/CURRICULUM_JSON_SCHEMA.md` (ligne 204) — Correction `ta_emphatic`/`dha_emphatic` → `ta_emph`/`dha_emph`.
- `scripts/test-audio-catalog.ts` (ligne 231) et `scripts/test-numbers-curriculum.ts` (ligne 909) — Assouplissement minimal `=== 326` → `>= 326` sur le comptage récursif des MP3 sous `public/audio/` afin d'autoriser les nouveaux MP3 partagés dans `public/audio/ar/words/` tout en continuant de vérifier l'intégralité des 275 ressources historiques et des 254 entrées de `manifest.json`.

---

## 4. Inventaire détaillé des nouvelles ressources pédagogiques (Lot P1)

- **41 nouvelles entrées lexicales vocalisées distinctes** (0 collision avec les 122 entrées historiques, même sans voyelles) :
  - **Famille (8)** : `أُمّ` (Maman), `أَب` (Papa), `أَخ` (Frère), `أُخْت` (Sœur), `جَدّ` (Grand-père), `جَدَّة` (Grand-mère), `طِفْل` (Enfant), `بِنْت` (Fille).
  - **Couleurs (8)** : `أَحْمَر` (Rouge), `أَزْرَق` (Bleu), `أَخْضَر` (Vert), `أَصْفَر` (Jaune), `أَبْيَض` (Blanc), `أَسْوَد` (Noir), `بُرْتُقَالِي` (Orange), `وَرْدِي` (Rose).
  - **Corps humain (8)** : `رَأْس` (Tête), `عَيْن` (Œil), `أَنْف` (Nez), `فَم` (Bouche), `قَدَم` (Pied), `شَعْر` (Cheveux), `وَجْه` (Visage), `سِنّ` (Dent).
  - **École étendue (6)** : `مَدْرَسَة` (École), `مُعَلِّم` (Enseignant), `طَاوِلَة` (Table), `مِقْلَمَة` (Trousse), `حَقِيبَة` (Cartable), `سَبُّورَة` (Tableau de classe).
  - **Quotidien & Temps (6)** : `مَاء` (Eau), `نَافِذَة` (Fenêtre), `سَرِير` (Lit), `صَبَاح` (Matin), `لَيْل` (Nuit), `مَطْبَخ` (Cuisine).
  - **Support ardoise contextuelle (5)** : `مُثَلَّث` (Triangle), `صَغِير` (Petit), `مِظَلَّة` (Parapluie), `مِقَصّ` (Ciseaux), `دَلْو` (Seau).
- **14 nouveaux exercices ardoise (médiane / finale)** :
  - Ciblent `alif` (méd.), `tha` (méd.), `zay` (méd.), `ghayn` (méd.), `ayn` (fin.), `fa` (fin.), `qaf` (fin.), `ta_emph` (fin.), `dha_emph` (méd.), `dhal` (fin.), `sad` (fin.), `ha_round` (fin.), `waw` (fin.), `ya` (fin.).
  - Combinés aux 120 exercices historiques de `word-slate-bank.json`, ils portent la couverture en position médiane/finale à **28/28 lettres arabes** (contre 20/28 auparavant).

---

## 5. Ressources existantes mutualisées sans duplication

| Catégorie mutualisée | Nombre | Référencement | Duplication physique |
| --- | ---: | --- | --- |
| Mots historiques `LexicalCatalog` (École, Maison, Nature, Aliments, Corps) | 48 | `reusedSharedEntries.ids` | **0** |
| Exercices ardoise réutilisant un mot/MP3/SVG historique | 7 | `mediaOrigin: "existing-shared"` + `lexicalId` | **0** |
| Exercices ardoise réutilisant un nouveau mot thématique P1 (`أَزْرَق`, `وَجْه`) | 2 | `lexicalId` vers `lexical-pack-p1.json` | **0** |
| Pictogramme vectoriel existant (`water` pour `مَاء`) | 1 | `visualRef: { source: "existing-pictogram", id: "water" }` | **0** |
| Audios historiques unifiés (`manifest.json` + 21 nombres) | 275 | Intacts dans `public/audio/` | **0** |

---

## 6. État exact de la production audio Kore

- **Pipeline utilisé** : Gemini TTS voix `Kore` (`scripts/audioTtsShared.ts`, modèles `gemini-3.8-flash-lite-tts` et `gemini-3.8-flash-tts`) + traitement FFmpeg (`24 kHz`, `128 kbps`, mono, suppression silences `-52 dB` RMS, pad `25 ms / 60 ms`, normalisation `-19.5 dB` RMS).
- **Résultat vérifié sur disque** :
  - **21 / 41 MP3 Kore réellement générés et validés** (`isValidMp3File` + `ffprobe` : 325 041 octets au total, durées de `0.576 s` à `1.488 s`, niveau moyen `-19.9 dB` à `-20.0 dB` RMS, zéro saturation).
    - **Famille** : **8 / 8** produits (100 %).
    - **Couleurs** : **8 / 8** produits (100 %).
    - **Corps humain** : **5 / 8** produits (`رَأْس`, `عَيْن`, `أَنْف`, `فَم`, `قَدَم`).
  - **20 / 41 MP3 Kore en attente** (zéro faux fichier créé, absents de `p1-manifest.json` et du disque) :
    - Cause technique exacte vérifiée par l'API : quota quotidien Free Tier de la clé conteneur épuisé (`GenerateRequestsPerDayPerProjectPerModel-FreeTier`, `limit: 10` sur `gemini-3.8-flash-lite-tts` et `limit: 10` sur `gemini-3.8-flash-tts`, `gemini-2.5-pro-preview-tts` en 429 et `gemini-2.5-flash-preview-tts` en timeout).
    - Mots restants : `شَعْر`, `وَجْه`, `سِنّ`, `مَدْرَسَة`, `مُعَلِّم`, `طَاوِلَة`, `مِقْلَمَة`, `حَقِيبَة`, `سَبُّورَة`, `مَاء`, `نَافِذَة`, `سَرِير`, `صَبَاح`, `لَيْل`, `مَطْبَخ`, `مُثَلَّث`, `صَغِير`, `مِظَلَّة`, `مِقَصّ`, `دَلْو`.
- **Commande exacte de reprise locale (poste pilote)** — reprend automatiquement au mot 22/41 sans régénérer les 21 MP3 valides :
  ```bash
  GEMINI_API_KEY="VOTRE_CLE_API" P1_TTS_DELAY_MS=2000 npx tsx scripts/generate-p1-audio-pack.ts --concurrency=1
  npx tsx scripts/generate-p1-audio-pack.ts --check
  ```

---

## 7. État exact de la production visuelle SVG

- **41 / 41 couvert (100 % complet hors ligne)** :
  - **40 illustrations SVG vectorielles dédiées** créées dans `public/visuals/shared/vis_p1_*.svg` et indexées dans `src/curriculum/resources/shared/visual-pack-p1.json` (`viewBox="0 0 64 64"`, tuiles pastel arrondies et formes géométriques à fort contraste inspirées de `WordVisual.tsx`, optimisées pour la lisibilité sur tablette Amazon Fire 7 Kids).
  - **1 pictogramme existant réutilisé** (`water` dans `src/components/WordVisual.tsx` pour `مَاء`).
- **Empreinte mémoire / sécurité** :
  - Poids total des 40 fichiers SVG : **21 695 octets** (~542 octets/SVG en moyenne).
  - Validation automatisée confirmée : 40/40 synchronisés octet pour octet entre JSON et disque, zéro `<script>`, zéro gestionnaire `on*`, zéro URL externe, zéro `<foreignObject>`.

---

## 8. Matrice de couverture hors ligne du lot P1

| Domaine / Thème P1 | Total entrées | Mutualisées (média prêt) | Nouvelles P1 | Visuels SVG prêts | Audios MP3 prêts | Statut hors ligne |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Famille | 9 | 1 (`وَلَد`) | 8 | 9 / 9 (100 %) | 9 / 9 (100 %) | **Complet** |
| Couleurs | 8 | 0 | 8 | 8 / 8 (100 %) | 8 / 8 (100 %) | **Complet** |
| Corps humain | 10 | 2 (`يَد`, `أُذُن`) | 8 | 10 / 10 (100 %) | 7 / 10 (70 %) | Partiel (3 MP3 en attente) |
| École étendue | 15 | 8 | 7 (dont `مِقَصّ`) | 15 / 15 (100 %) | 8 / 15 (53 %) | Partiel (7 MP3 en attente) |
| Quotidien & Temps | 17 | 9 | 8 (dont `مِظَلَّة`, `دَلْو`) | 17 / 17 (100 %) | 9 / 17 (53 %) | Partiel (8 MP3 en attente) |
| Nature & Aliments (socle mutualisé) | 28 | 28 | 0 | 28 / 28 (100 %) | 28 / 28 (100 %) | **Complet** |
| Support ardoise (`مُثَلَّث`, `صَغِير`) | 2 | 0 | 2 | 2 / 2 (100 %) | 0 / 2 (0 %) | Partiel (2 MP3 en attente) |
| **Total lexical Lot P1** | **89** | **48** | **41** | **89 / 89 (100 %)** | **69 / 89 (77,5 %)** | **20 MP3 à finaliser** |
| **Ardoise contextuelle (méd./fin.)** | **14** | **7** | **7 (2 thèmes + 5 nouveaux)** | **14 / 14 (100 %)** | **8 / 14 (57 %)** | **28/28 lettres couvertes** |

---

## 9. Limitations constatées concernant le chargement runtime et `resourceRefs`

Conformément aux limites strictes de la mission (section 7 : ne pas faire évoluer le contrat JSON `schemaVersion: 1`, ne pas modifier les moteurs ni remplacer le programme `2P` actif), deux points techniques restent à traiter dans la mission suivante d'intégration runtime :

1. **Clés fermées dans `curriculum.resourceRefs`** : `KNOWN_RESOURCE_REF_KEYS` dans `src/curriculum/curriculumValidator.ts` n'autorise que les 9 clés historiques (`arabicLetters`, `animalDrawingBank`, `wordSlateBank`, `wordChallenges`, `treasureStickers`, `drawingOutlines`, `arabicNumbers`, `frenchAudioPhrases`, `audioManifest`). Déclarer `lexical-pack-p1.json`, `word-slate-pack-p1.json`, `visual-pack-p1.json` ou `p1-manifest.json` directement dans `curriculum.json` nécessitera une évolution contrôlée du schéma (`schemaVersion` ou extension rétrocompatible des clés optionnelles `resourcePacks`).
2. **Chargement runtime statique** : aujourd'hui, `AudioCatalog`, `LexicalCatalog`, `SLATE_WORDS_BANK` et `WordVisual.tsx` chargent uniquement les 8 banques historiques et `public/audio/manifest.json`. Le branchement runtime des packs P1 (lecture de `p1-manifest.json`, injection de `buildP1ExtraLexicalInputs()`, rendu des visuels `p1-svg-pack` dans `WordVisual.tsx`, et fusion contrôlée des 14 exercices ardoise) est préparé par `src/curriculum/p1StaticHeritage.ts` mais volontairement non activé dans le runtime `1P`/`2P` actuel.

---

## 10. Résultats complets de qualification et de non-régression

- **Vérificateurs pré-build (3 / 3 PASS)** :
  - `npm run verify:curriculum` : **OK** (`1P`, `2P`, 8 ressources JSON v1 validées).
  - `npm run verify:audio-catalog` : **OK** (275 ressources actives validées ; 347 MP3 sur disque dont 326 historiques intacts + 21 P1).
  - `npm run verify:lexical-catalog` : **OK** (122 entrées vocalisées, 243 occurrences, 408 associations, audio 122/122, visuels 122/122).
- **Suites de tests automatisées (16 / 16 suites PASS — 202 / 202 tests réussis, 0 échec)** :
  - `test-pedagogical-resources.ts` : **9/9 PASS** (toutes les 24 empreintes SHA-256 `PRE_MIGRATION_HASHES` 1P passent sans aucune modification).
  - `test-p1-static-heritage.ts` (nouvelle suite P1) : **7/7 PASS** (identifiants, collisions, mutualisation, 28/28 lettres ardoise, 40/40 SVG sûrs, 21/21 MP3 Kore validés `ffprobe`, zéro faux MP3).
  - 14 autres suites historiques (`activities-curriculum` 16, `audio-catalog` 14, `curriculum-2p-and-menus` 8, `curriculum-import` 7, `curriculum-schema` 7, `curriculum` 12, `dynamic-enrichment-curriculum` 9, `language-config-consumption` 9, `language-layer` 11, `lexical-catalog` 36, `navigation-unification` 5, `numbers-curriculum` 21, `progress-migration` 23, `school-level-switch` 8) : **100 % PASS**.
- **Compilation TypeScript, Lint et Build production** : vérifiés en fin de livraison (`compile_applet` + `lint_applet`).

---

## 11. Plan de finalisation immédiat (suite logique)

1. **Sur le poste pilote** : exécuter la commande de reprise `scripts/generate-p1-audio-pack.ts` pour finaliser les 20 derniers MP3 Kore (~60 s) puis vérifier `npx tsx scripts/generate-p1-audio-pack.ts --check` (41/41).
2. **Mission suivante dédiée (raccordement runtime)** : étendre proprement le chargeur commun (`AudioCatalog`, `LexicalCatalog`, `WordVisual`, `wordSlateBank`) et le contrat `curriculum.json` pour consommer les packs statiques P1 dans le futur programme `2P` enrichi, tout en conservant la parité stricte `1P`.

---

## 12. Verdict final

**`PASS AVEC RÉSERVES`**

- **Acquis validés à 100 %** : patrimoine de données statiques P1 complet (41 nouveaux mots + 48 mutualisés + 14 exercices ardoise couvrant 28/28 lettres), 41/41 visuels SVG complets et sécurisés, 21/41 MP3 Kore authentiques validés par `ffprobe`, zéro duplication, parité SHA-256 1P strictement intacte, 16/16 suites (202/202 tests) et 3/3 vérificateurs pré-build au vert.
- **Unique réserve** : 20/41 MP3 Kore restent en attente de génération suite à l'épuisement du quota quotidien Free Tier (10 RPD/modèle) dans l'environnement conteneurisé. Aucun fichier factice n'a été généré et le générateur atomique reprenable `scripts/generate-p1-audio-pack.ts` permet de compléter ces 20 fichiers en une seule commande sur le poste pilote.
