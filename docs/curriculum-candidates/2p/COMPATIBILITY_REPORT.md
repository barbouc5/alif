# ALIF-CURRICULUM-10 — Rapport de compatibilité du programme arabe 2P candidat indépendant

- **Programme candidat évalué** : `docs/curriculum-candidates/2p/curriculum.json` (`programId: "alif-2p-per-candidate"`, `version: "1.0.0-candidate"`)
- **Paquet de données statiques candidates** : `docs/curriculum-candidates/2p/static-data-pack-2p.candidate.json`
- **Inventaire détaillé & architecture de mutualisation** : `docs/curriculum-candidates/2p/RESOURCE_INVENTORY_AND_ARCHITECTURE.md`
- **Contrat de référence** : `docs/CURRICULUM_JSON_SCHEMA.md` (`schemaVersion: 1`)
- **Périmètre respecté** : aucune modification du programme `1P`, du programme `2P` actif (`src/curriculum/levels/2p/curriculum.json`), des moteurs, des menus, des services IA, du cache, ni des validateurs.

---

## 1. Références pédagogiques : PER Cycle 1 & orientations genevoises vs adaptations Alif

### 1.1 Ce qui provient directement des références officielles (CIIP PER & Canton de Genève)

- **Cadre scolaire genevois (1P–2P, cycle élémentaire)** (`ge.ch` / `edu.ge.ch`) :
  - À Genève, la **2P** correspond à la 2e année du cycle élémentaire (**5 – 6 ans**, fin du sous-cycle 1–2H), fondée sur des apprentissages ludiques non cloisonnés (jeu, manipulation, imitation), une priorité forte donnée au **langage oral** et au **vocabulaire de l'environnement immédiat** (classe, famille, corps, maison, nature, aliments, vivant), l'éveil à la **conscience phonologique** (comptines, syllabes, sons), l'entrée dans l'écrit (albums, graphisme, écriture émergente) et la construction concrète du nombre.
- **Plan d'études romand — PER Cycle 1 (1re–2e années)** (`portail.ciip.ch` / `ciip.ch`) :
  - **L1 11-12** : *Lire et écrire des textes d'usage familier et scolaire et s'approprier le système de la langue écrite* (liens oral/écrit, conscience phonologique, syllabes, principes du code alphabétique, identification de premiers mots).
  - **L1 13-14** : *Comprendre et produire des textes oraux d'usage familier et scolaire* (écoute active de consignes et courts récits, prise de parole, articulation, comptines).
  - **L1 15** : *Apprécier des ouvrages littéraires* (découverte d'albums et d'histoires courtes lues/écoutées, compréhension globale).
  - **L1 16** : *Observer le fonctionnement de la langue* (enrichissement lexical thématique, premiers repères morphologiques).
  - **L1 17** : *Éveil aux langues* (comparaison et ouverture entre français et langue d'apprentissage).
  - **L1 18** : *Découvrir et utiliser la technique de l'écriture* (geste graphique, tracé contrôlé).
  - **MSN 12** : *Construire et structurer des représentations des nombres naturels* — en 1re–2e années : **nombres familiers jusqu'à 12** (voire 16–19), **fréquentés jusqu'à 30** (comptine/exposition), dénombrement de petites collections, comparaison terme à terme (plus/moins/autant), lien oral ↔ chiffre écrit.

### 1.2 Ce qui constitue une adaptation pédagogique propre à Alif pour l'arabe 2P

Le PER étant conçu pour le français langue de scolarisation, les choix suivants sont explicitement des **adaptations Alif à la langue arabe** :
- **Système graphique cursif et formes contextuelles** : apprentissage structuré des 4 positions (isolée, initiale, médiane, finale), isolement explicite des **6 lettres non-liantes** (`أ د ذ ر ز و`) et des **familles à points diacritiques proches** (`ب ت ث`, `ج ح خ`, `د ذ`, `ر ز`, `س ش`, `ص ض`, `ط ظ`, `ع غ`, `ف ق`).
- **Vocalisation courte (`harakat`)** : passage des lettres isolées aux syllabes à voyelles courtes (*fatha*, *kasra*, *damma*), puis préparation aux voyelles longues (*madoud*) et au soukoun.
- **Écriture en contexte** : ciblage spécifique des positions **médiane et finale** dans des mots vocalisés (et non des lettres isolées en position initiale comme en 1P).
- **Tranche d'âge et progression** : `ageRangeFr` est aligné sur le cadre officiel genevois **`"5 – 6 ans"`** (contrairement au `2P` actuel qui affichait `6 – 7 ans`), tout en proposant une progression progressive adaptée à des élèves bilingues français–arabe (0–12 familiers PER comme point d'entrée par défaut, puis 0–20 et 10–20).

---

## 2. Progression pédagogique du programme candidat 2P (11 domaines)

| # | Domaine pédagogique 2P | Progression visée pour le 2P | Représentation dans `curriculum.json` candidat |
| :-: | --- | --- | --- |
| 1 | **Formes contextuelles des lettres** | 4 positions, 6 lettres non-liantes, familles à points proches | Activé : `alphabet`, `letter-hunt` (`syllables-and-forms` + `preferConfusableDistractors: true`), `alphabet-order` (4 paliers : non-liantes, points 1, points 2, 28 lettres). |
| 2 | **Syllabes & conscience phonologique** | Voyelles courtes (fatha/kasra/damma), puis voyelles longues (*madoud*), soukoun, tanwin | Voyelles courtes activées (`letter-hunt`, `alphabet`). *Madoud*/soukoun/tanwin déclarés `implemented: false`. |
| 3 | **Lecture & décodage de mots** | Mots vocalisés courts à moyens (2–5 lettres) du quotidien avec distracteurs croissants | Activé : `word-builder` (48 mots vérifiés du quotidien + cache IA, 3 difficultés : guidé, +2 intrus, +3 intrus). |
| 4 | **Phrases simples** | Lecture et remise en ordre de phrases simples (2–4 mots vocalisés) | Non activé (`implemented: false` ; 12 phrases préparées dans `static-data-pack-2p.candidate.json`). |
| 5 | **Vocabulaire thématique** | École, maison, nature/météo, aliments, vivant + famille, couleurs, corps humain | 5 thèmes activés hors ligne (48 mots + 75 animaux) + enrichissement IA en ligne. Famille/couleurs/corps hors ligne déclarés `implemented: false` (36 nouveaux mots prêts dans le pack candidat). |
| 6 | **Écriture de mots** | Geste des 28 lettres + lettre manquante en position **médiane et finale** ; puis mot cursif complet | Activé : `calligraphy` + `draw-missing-letter` filtré sur les **42 items médians et finaux** (25+17). Écriture cursive complète d'un mot déclarée `implemented: false`. |
| 7 | **Compréhension orale** | Compréhension de mots isolés, puis consignes scolaires et courts énoncés en arabe | Mots isolés activés (`treasure-chest`, `memory`, `letter-hunt`). Consignes scolaires et énoncés AR déclarés `implemented: false`. |
| 8 | **Prononciation / expression orale** | Prononciation des 28 lettres, puis syllabes vocalisées et mots complets | Lettres activées (`vocal`, `targetType: "letter"`). Syllabes et mots déclarés `implemented: false`. |
| 9 | **Nombres (MSN 12)** | Maîtrise des familiers **0–12** (défaut PER 2P), consolidation **0–20**, passage **10–20** ; fréquentation **21–30** et comparaison de collections | 0–12, 0–20, 10–20 activés (`numbers`, difficulté par défaut `familiers-0-12`). 21–30 et comparaison déclarés `implemented: false`. |
| 10 | **Histoires courtes (L1 15)** | Albums courts de 4 planches audio-synchronisées avec question de compréhension | Non activé (`implemented: false` ; 2 histoires préparées dans le pack candidat). |
| 11 | **Jeux de compréhension** | Association son–image–mot + intrus sémantique, catégorisation, image–phrase | Association son–image–mot activée (`treasure-chest`, `memory`). Intrus/catégorisation/image–phrase déclarés `implemented: false` (8 grilles préparées). |

---

## 3. Classification de compatibilité (les 6 catégories)

### Catégorie 1 — Directement supportées par l'application telle quelle
- Exploration des **28 lettres**, de leurs **4 formes contextuelles** et des **84 syllabes courtes** (`alphabet`).
- Consolidation du **geste graphique** sur les 28 lettres (`calligraphy`).
- **Prononciation des 28 lettres** avec reconnaissance vocale (`vocal`, `targetType: "letter"`).
- **Vocabulaire du monde vivant / animaux** avec dessin guidé sur 75 modèles vérifiés (`draw-animals`).
- **Compréhension orale de mots isolés** et association son–image–mot (`treasure-chest`, `memory`).
- **Enrichissement dynamique IA** en mode En ligne (Gemini mots/SVG + audio Kore + cache persistant partagé + anti-répétition), automatiquement influencé par les nouveaux thèmes du 2P via `buildCurriculumEnrichmentContext`.

### Catégorie 2 — Supportées par simple paramétrage JSON (sans toucher au code)
- **Navigation, accueil et parcours propres au 2P** (`homePresentation`, `themes` : 6 cartes accueil + 6 onglets dock distincts du 1P, zéro activité fantôme).
- **Ciblage phonologique et visuel** dans `letter-hunt` (`focusMode: "syllables-and-forms"`, `preferConfusableDistractors: true`, `choicesCount: 4`, `questionsPerSession: 10`).
- **Groupements pédagogiques spécifiques à l'arabe** dans `alphabet-order` grâce à `letterIds` : palier 1 = **6 lettres non-liantes** (`alif,dal,dhal,ra,zay,waw`), paliers 2 & 3 = **familles à points diacritiques proches**, palier 4 = 28 lettres.
- **Progression authentique PER MSN 12** dans `numbers` : difficulté par défaut `familiers-0-12` (`0..12`, 3 choix), suivie de `consolidation-0-20` (`0..20`, 4 choix) et `dizaine-10-20` (`10..20`, 4 choix).
- **Socle lexical thématique 2P** (`48` mots du quotidien : école, maison, nature, aliments) injecté par `allowedLexicalIds` dans `word-builder`, `memory` et `treasure-chest` (tout en laissant le cache dynamique IA ouvert).
- **Écriture ciblée en position médiane et finale** dans `draw-missing-letter` grâce à `allowedSlateIds` filtré sur les **42 items médians et finaux** existants.

### Catégorie 3 — Nécessitant de nouvelles ressources statiques ou dynamiques (sans nouveau moteur)
- **Thèmes 2P absents du socle statique hors ligne** : *Famille* (0 mot existant), *Couleurs* (0 mot existant), *Corps humain* (2 mots seulement), *École étendue* et *Temps/Quotidien* → **36 nouvelles fiches lexicales + 36 MP3 + 36 visuels** (Lot P1 du pack candidat).
  - *Note IA* : en mode En ligne, Gemini peut déjà enrichir partiellement les noms concrets (famille, corps, école), mais **ne suffit pas pour l'autonomie hors ligne obligatoire** et convient mal aux **couleurs** (adjectifs abstraits peu lisibles en contour SVG pointillé).
- **Complétion des positions médianes/finales pour les 28 lettres** dans `draw-missing-letter` : 8 lettres manquent actuellement en position médiane ou finale dans `word-slate-bank.json` → **14 nouveaux items `word-slate` (dont 5 nouveaux MP3 et 5 visuels)**.

### Catégorie 4 — Nécessitant une adaptation minimale des moteurs existants
1. **Nombres 21–30 (PER MSN 12)** : relever `NUMBERS_ENGINE_MAX_VALUE` de `20` à `30` dans `numbersConfig.ts` + ajouter 10 entrées dans `numbers.json` et 10 MP3 (`public/audio/ar/numbers/21..30.mp3`) + les indexer dans `manifest.json`.
2. **Prononciation de syllabes et mots (`vocal`)** : autoriser `targetType: "syllable" | "word"` dans `activityConfig.ts` et adapter la normalisation/comparaison ASR dans `VocalChallengeView` (peut réutiliser les 84 syllabes et 122 mots existants !).
3. **Atelier syllabes longues (*madoud*) / soukoun / tanwin (`letter-hunt`)** : ajouter un mode dédié (ex. `focusMode: "long-vowels"` ou `"syllables-only"`) permettant de travailler les oppositions courtes/longues sans mélanger les étapes noms de lettres + produire les MP3 de voyelles longues (18 à 84 MP3).

### Catégorie 5 — Nécessitant un nouveau moteur pédagogique
1. **Phrases simples (2–4 mots)** : moteur de lecture / remise en ordre de mots / association image–phrase + banque de phrases (`12` phrases candidates + 12 MP3 + 12 scènes).
2. **Histoires courtes illustrées (PER L1 15)** : moteur lecteur d'album page par page audio-synchronisé avec mini-question de compréhension finale (`2` histoires × 4 planches préparées).
3. **Jeux de compréhension sémantique (intrus / catégorisation)** : moteur léger de tri thématique / « trouve l'intrus » (**très fort levier coût/valeur** : les 8 premières grilles réutilisent **100 % des mots et médias déjà existants**, 0 média à produire pour démarrer !).
4. **Compréhension de consignes orales en arabe** : moteur d'écoute de consignes courtes en arabe (ex. « اضْغَطْ عَلَى القَلَمِ ») avec scène interactive.
5. **Écriture cursive complète d'un mot lié** : ardoise multi-lettres validant la ligature entre lettres (complexité élevée, non prioritaire en 2P par rapport à la lettre manquante en contexte).
6. **Comparaison et décomposition de collections (MSN 12)** : moteur visuel comparant deux collections (*plus / moins / autant*).

### Catégorie 6 — Limites précises du contrat JSON commun (`docs/CURRICULUM_JSON_SCHEMA.md` v1)
1. **Une seule instance par moteur (`ActivityId` unique)** : impossible de déclarer deux parcours distincts utilisant le même moteur (ex. un `treasure-chest` « École » et un `treasure-chest` « Nature », ou un `letter-hunt` « Formes » et un `letter-hunt` « Syllabes »).
2. **Clés `resourceRefs` figées (`9` clés fixes)** : impossible de déclarer de nouvelles banques (`sentencesRef`, `storiesRef`, `syllablesRef`, `lexicalPacksRef`) sans évolution du validateur.
3. **Paramètres `params` strictement plats (`string | number | boolean`)** : oblige à répéter de longues chaînes CSV (`allowedLexicalIds` de 48 IDs dupliquée dans 3 activités) sans notion de packs thématiques réutilisables.
4. **Pilotage IA trop sommaire** : seuls `usesDynamicEnrichment` et `consumesDynamicCache` existent ; impossible de déclarer dans le JSON les thèmes prioritaires/interdits pour Gemini, la classe grammaticale ou le niveau de vocalisation souhaité.
5. **Absence de séquençage pédagogique** : `objectives` et `competencies` sont plats (pas de périodes/trimestres, ni prérequis, ni statut technique détaillé autre que `implemented: boolean`).
6. **Navigation / accueil bornés** : `homePresentation` est fixé à 2 CTA, `themes[].icon` à 11 icônes fixes, et `target` aux 6 sections + 7 `gameId` actuels.
7. **Écart documentaire concret découvert pendant le test** : `docs/CURRICULUM_JSON_SCHEMA.md` (§4, ligne 204) documente les identifiants `ta_emphatic` et `dha_emphatic`, alors que les ressources réelles (`alphabet.json`) et le validateur (`validateCurriculumActivitiesCompatibility`) exigent **`ta_emph`** et **`dha_emph`**. Un auteur externe suivant uniquement la documentation se heurte immédiatement à `UNKNOWN_LETTER_ID`.

---

## 4. Résultats de la validation en environnement isolé

Exécutée en mémoire via les vrais validateurs et résolveurs d'Alif (`npx tsx`), **sans modifier aucun fichier de l'application ni contourner aucune règle**.

### 4.1 Validation du candidat strict (`docs/curriculum-candidates/2p/curriculum.json`)

| Vérificateur exécuté | Résultat | Détails observés |
| --- | --- | --- |
| `validateCurriculum(candidate)` | **PASS (0 erreur)** | `valid: true`, `issues: 0`. |
| `validateConfigurationStack({ application, language, curricula: [1P, candidate 2P] })` | **PASS (0 erreur)** | `valid: true`, `issues: 0` (cohabitation saine avec `1P` actif). |
| Vérification disque des `resourceRefs` | **PASS (9/9)** | Les 9 ressources partagées existent sur disque (`missing: 0`). |
| `validateCurriculumActivitiesCompatibility(candidate)` | **PASS (0 erreur)** | `valid: true`, `totalIssues: 0` après correction de `ta_emphatic`/`dha_emphatic` → `ta_emph`/`dha_emph`. Les 48 `allowedLexicalIds`, 42 `allowedSlateIds` et 28 lettres sont 100 % vérifiés. |
| `validateNumbersActivityConfig(numbers)` | **PASS (0 erreur)** | `valid: true`, `pedagogicallyValid: true`, `engineCompatible: true`. |
| `createCurriculumManager` + 11 résolveurs d'activités + navigation | **PASS (0 fallback)** | `resolvedLevelId: "2P"`, `usedFallback: false` sur **11/11 activités**, 6 cartes d'accueil + 6 onglets de dock résolus, 0 activité fantôme. |
| `buildCurriculumEnrichmentContext(candidate)` | **PASS** | Retourne `levelCode: "2P"`, `ageRangeFr: "5 – 6 ans"`, `themeHints: ["Formes & Syllabes", "Positions des lettres et voyelles courtes", "Mots du quotidien", "École, maison, nature et aliments (2 à 5 lettres)", "Écriture en contexte", "Tracer la lettre médiane ou finale dans un mot"]`. |

### 4.2 Sondes diagnostiques hors-contrat (exécutées en mémoire uniquement, jamais sauvegardées)

Ces 4 sondes prouvent concrètement comment les garde-fous d'Alif protègent l'application face à des besoins 2P non encore outillés :

| Sonde simulée | Code de rejet exact | Message retourné par le validateur |
| --- | --- | --- |
| **A.** Ajouter la plage PER `0..30` dans `numbers` | `engine:ENGINE_RANGE_UNSUPPORTED` | `La plage [0..30] de "comptine-21-30" dépasse les capacités actuelles du moteur visuel et audio [0..20].` |
| **B.** Activer la prononciation de mots (`vocal`, `targetType: "word"`) | `vocal:engine:ENGINE_UNSUPPORTED_TARGET_TYPE` | `Le moteur Test Vocal actuel supporte uniquement targetType="letter" (reçu "word").` |
| **C.** Ajouter une 12e activité `short-stories` + `resourceRefs.storiesRef` | `INVALID_RESOURCE_REFS` + `INVALID_ACTIVITY_ID` | `Unknown curriculum resourceRef key "storiesRef"` ; `Unknown or invalid activity id "short-stories"`. |
| **D.** Référencer un mot 2P Famille non produit (`lex_umm_missing`) | `word-builder:engine:UNKNOWN_LEXICAL_ID` | `Référence lexicale inconnue dans LexicalCatalog : "lex_umm_missing".` |

---

## 5. Verdict final et évolutions techniques minimales recommandées

### Verdict

> **OUI — avec réserves ciblées.**
> L'application Alif **peut déjà recevoir, valider et exécuter dès aujourd'hui un programme arabe 2P conçu indépendamment** (hors de tout copier-coller du 1P) sans modifier une seule ligne de code TypeScript, comme le démontre la validation à **0 erreur / 0 fallback** de `docs/curriculum-candidates/2p/curriculum.json`.
>
> **En revanche**, pour que ce programme 2P devienne un **véritable 2P complet et autonome hors ligne** couvrant l'ensemble des 11 domaines pédagogiques inspirés du PER Cycle 1 (notamment Famille/Couleurs/Corps hors ligne, nombres 21–30, prononciation de mots, phrases simples, histoires courtes et jeux de compréhension), le socle actuel atteint ses frontières exactes (documentées ci-dessus) tant en **patrimoine statique** qu'en **moteurs** et **contrat JSON**.

### Évolutions techniques minimales réellement nécessaires (par ordre de priorité)

1. **Correction immédiate (0 risque)** : corriger `ta_emphatic`/`dha_emphatic` → `ta_emph`/`dha_emph` dans `docs/CURRICULUM_JSON_SCHEMA.md` §4 et indexer les 21 MP3 de `public/audio/ar/numbers/` dans `public/audio/manifest.json`.
2. **Priorité 1 — Patrimoine statique 2P hors ligne (Lot P1, zéro changement moteur)** : produire et intégrer dans le catalogue commun mutualisé les **36 nouveaux mots 2P** (Famille, Couleurs, Corps, École étendue, Quotidien) et **14 mots d'ardoise médians/finaux** (41 MP3 + 41 visuels) afin d'assurer une autonomie hors ligne complète sur les 11 moteurs existants.
3. **Priorité 2 — Contrat JSON v1.1 (minimal, rétro-compatible)** :
   - Autoriser des **packs thématiques nommés** (éviter les CSV répétés de 48 IDs) et un bloc optionnel `enrichmentPolicy` guidant Gemini par thèmes.
   - Permettre d'instancier plusieurs variantes d'un même moteur (ou un filtre thématique dans `target`) si un niveau souhaite séparer ses parcours thématiques.
4. **Priorité 3 — Adaptations mineures des moteurs existants (Lot P2)** :
   - Étendre `numbers` à `0..30` (+10 MP3).
   - Étendre `vocal` à `targetType: "syllable" | "word"`.
   - Ajouter un mode syllabes longues (*madoud*) dans `letter-hunt`.
5. **Priorité 4 — Premiers nouveaux moteurs 2P à fort impact pédagogique (Lot P3)** :
   - **Jeu d'intrus sémantique / catégorisation** (coût média = **0** pour le 1er lot de 8 grilles, réutilisation immédiate du socle commun).
   - **Constructeur / lecture de phrases simples (2–4 mots)**, puis **lecteur de mini-histoires illustrées** (PER L1 15).
