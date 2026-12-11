# Alif — Contrat JSON unique des programmes scolaires (`curriculum.json`)

Ce document spécifie le **format JSON unique** partagé par tous les programmes scolaires Alif (`1P`, `2P`, et futurs `3P` à `8P`).

Un outil externe ou une IA peut générer directement un fichier `src/curriculum/levels/<niveau>/curriculum.json` conforme à ce contrat : il sera automatiquement découvert au build (`src/curriculum/curriculumDiscovery.ts`), validé par `npm run verify:curriculum`, et consommé sans aucune modification du code TypeScript, du registre ou des moteurs pédagogiques.

---

## 1. Emplacement et découverte automatique

- **Chemin attendu** : `src/curriculum/levels/<code-minuscule>/curriculum.json`
  - Exemples : `src/curriculum/levels/1p/curriculum.json`, `src/curriculum/levels/2p/curriculum.json`, `src/curriculum/levels/3p/curriculum.json`…
- **Contrainte de dossier** : le nom du dossier en majuscules (`1p` → `1P`, `2p` → `2P`, `3p` → `3P`, …, `8p` → `8P`) doit correspondre exactement à `metadata.id`.
- **Niveaux scolaires reconnus** (`KNOWN_SCHOOL_LEVEL_IDS`) : `"1P" | "2P" | "3P" | "4P" | "5P" | "6P" | "7P" | "8P"`.
- **Langue active** : `metadata.languageId` doit correspondre à `src/config/application.json` (`"ar"` dans la version actuelle).

---

## 2. Structure racine (`CurriculumDefinition`)

| Champ | Type | Requis | Description |
| --- | --- | --- | --- |
| `schemaVersion` | `1` | **Oui** | Version du contrat (`CURRICULUM_SCHEMA_VERSION = 1`). |
| `metadata` | `CurriculumMetadata` | **Oui** | Identité du niveau, programme, cycle, libellés et statut. |
| `objectives` | `CurriculumObjectiveConfig[]` | Recommandé | Objectifs pédagogiques déclaratifs du niveau (ex. références PER adaptées). |
| `competencies` | `CurriculumCompetencyConfig[]` | Recommandé | Compétences visées, liées aux objectifs et activités (avec `implemented: true/false`). |
| `homePresentation` | `CurriculumHomePresentation` | Recommandé | Titre, sous-titre et deux boutons CTA de la page d'accueil (`HomeView`). |
| `themes` | `CurriculumThemeConfig[]` | Recommandé | Thèmes pédagogiques pilotant dynamiquement les cartes de `HomeView` et la barre `BottomPedagogicalNav`. |
| `resourceRefs` | `CurriculumResourceRefs` | Recommandé | Chemins relatifs vers les ressources JSON partagées (vérifiés sur disque avant build). |
| `disciplines` | `DisciplineConfig[]` | Recommandé | Disciplines du programme et activités rattachées. |
| `activities` | `ActivityConfig[]` | **Oui** | Configuration détaillée de chaque activité pédagogique du niveau. |

---

## 3. Détail de chaque bloc

### 3.1 `metadata` (`CurriculumMetadata`)

| Champ | Type | Requis | Contraintes |
| --- | --- | --- | --- |
| `id` | `SchoolLevelId` | Oui | `"1P"` à `"8P"`. Doit correspondre au nom du dossier. |
| `programId` | `string` | Recommandé | Identifiant stable indépendant de la discipline (ex. `"alif-2p"`). Regex : `/^[a-z0-9][a-z0-9._:-]{0,63}$/i`. |
| `version` | `string` | Recommandé | Version sémantique (ex. `"1.0.0"`). |
| `languageId` | `string` | Recommandé | Code langue (ex. `"ar"`), doit correspondre à `application.json`. |
| `cycleId` | `string` | Optionnel | Cycle scolaire (ex. `"cycle-1"`, `"cycle-2"`). |
| `defaultDisciplineId` | `string` | Optionnel | Doit correspondre à un `id` présent dans `disciplines`. |
| `code` | `string` | Oui | Code court affiché dans l'UI (ex. `"1P"`, `"2P"`). |
| `labelFr` | `string` | Oui | Libellé français (ex. `"Primaire 2P"`). |
| `labelAr` | `string` | Oui | Libellé dans la langue cible (ex. `"السنة الثانية ابتدائي"`). |
| `ageRangeFr` | `string` | Oui | Tranche d'âge affichée dans les paramètres (ex. `"6 – 7 ans"`). |
| `descriptionFr` | `string` | Oui | Résumé pédagogique du niveau. |
| `status` | `"active" \| "coming-soon" \| "disabled"` | Oui | Seuls les programmes `"active"` sont sélectionnables dans l'application. |

---

### 3.2 `objectives` (`CurriculumObjectiveConfig[]`)

```json
{
  "id": "obj-2p-syllables-phonology",
  "titleFr": "Renforcer la conscience phonologique et les syllabes à voyelles courtes",
  "descriptionFr": "Identifier à l'écoute des syllabes avec fatha, kasra et damma...",
  "perReference": "PER Cycle 1 · L1 13-14 (adaptation arabe Alif)"
}
```

- `id` : identifiant unique valide (obligatoire).
- `titleFr` : chaîne non vide (obligatoire).
- `descriptionFr`, `perReference` : chaînes non vides optionnelles.

---

### 3.3 `competencies` (`CurriculumCompetencyConfig[]`)

```json
{
  "id": "comp-2p-short-vowel-syllables",
  "labelFr": "Identifier des syllabes à voyelles courtes parmi 5 choix",
  "objectiveId": "obj-2p-syllables-phonology",
  "activityIds": ["letter-hunt", "vocal"],
  "implemented": true
}
```

- `id` : identifiant unique valide.
- `labelFr` : libellé non vide.
- `objectiveId` : optionnel ; s'il est fourni et que `objectives` est défini, il doit exister dans `objectives`.
- `activityIds` : tableau d'identifiants d'activités déclarées dans `activities`.
- `implemented` : booléen (`false` permet de documenter honnêtement une compétence reportée sans jamais l'exposer dans les menus enfant).

---

### 3.4 `homePresentation` (`CurriculumHomePresentation`)

Pilote le héros de `HomeView` sans changer le design commun (mascotte lion, palette, dimensions) :

```json
{
  "heroTitleFr": "Consolide ton arabe en 2P !",
  "heroSubtitleFr": "Syllabes, formes des lettres, premiers mots et nombres de 0 à 20.",
  "primaryCtaLabelFr": "Défi Syllabes",
  "primaryCtaTarget": { "kind": "game", "gameId": "letter-hunt", "chapter": "all" },
  "secondaryCtaLabelFr": "Atelier 2P",
  "secondaryCtaTarget": { "kind": "section", "section": "games" }
}
```

- Si l'activité ciblée par un CTA est désactivée (`enabled: false`) ou non implémentée, le bouton CTA correspondant est automatiquement masqué.

---

### 3.5 `themes` (`CurriculumThemeConfig[]`)

Pilote **à la fois** les cartes de thèmes sur `HomeView` (`showOnHome: true`) et les onglets de `BottomPedagogicalNav` (`showInNav: true`).

| Champ | Type | Requis | Valeurs / règles |
| --- | --- | --- | --- |
| `id` | `string` | Oui | Identifiant unique dans le programme. |
| `titleFr` | `string` | Oui | Libellé principal sur la carte d'accueil. |
| `dockLabelFr` | `string` | Optionnel | Libellé dans le dock desktop/tablette (défaut : `titleFr`). |
| `shortLabelFr` | `string` | Optionnel | Libellé court sur mobile étroit (défaut : `dockLabelFr`). |
| `descriptionFr` | `string` | Oui | Sous-libellé de carte. Supporte la variable `{{alphabetCount}}`. |
| `icon` | `ThemeIconId` | Oui | `"home" \| "book-open" \| "numbers-blocks" \| "palette" \| "mic" \| "sparkles" \| "gamepad" \| "pen-tool" \| "puzzle" \| "shuffle" \| "gem"` |
| `tone` | `ThemeTone` | Oui | `"slate" \| "sky" \| "amber" \| "emerald" \| "rose" \| "violet" \| "indigo"` |
| `order` | `number` | Oui | Entier `>= 0` fixant l'ordre d'affichage. |
| `activityIds` | `ActivityId[]` | Oui | Activités couvertes par ce thème (doivent toutes exister dans `activities`). Peut être `[]` pour `home`. |
| `enabled` | `boolean` | Oui | `false` masque totalement le thème des menus enfant. |
| `showOnHome` | `boolean` | Oui | Affiche la carte sur `HomeView`. |
| `showInNav` | `boolean` | Oui | Affiche l'onglet dans `BottomPedagogicalNav`. |
| `target` | `CurriculumThemeTarget` | Oui | `{ "kind": "section", "section": "home" \| "games" \| "alphabet" \| "numbers" \| "draw" \| "vocal" }` ou `{ "kind": "game", "gameId": "letter-hunt" \| "word-builder" \| "calligraphy" \| "memory" \| "alphabet-order" \| "draw-word" \| "treasure-chest", "chapter"?: "all" \| <entier >= 1> }`. |

**Garantie anti-activité fantôme** : tout thème dont `enabled === false`, dont la cible pointe vers une activité désactivée/non implémentée, ou dont aucune activité de `activityIds` n'est active est **automatiquement filtré** à l'exécution.

**Accessibilité complète dans le Hub (`MiniGamesHub`)** : toute activité d'atelier activée (`draw-animals`, `vocal`) non épinglée dans le dock inférieur est automatiquement exposée dans `MiniGamesHub` afin que 100 % des activités activées restent accessibles.

---

### 3.6 `resourceRefs` (`CurriculumResourceRefs`)

Clés autorisées (tous chemins relatifs sûrs, sans `..` ni `/` initial, vérifiés sur disque par `verify:curriculum`) :

- `alphabetRef` → `"src/curriculum/resources/ar/alphabet.json"`
- `numbersRef` → `"src/curriculum/resources/ar/numbers.json"`
- `animalDrawingRef` → `"src/curriculum/resources/ar/animal-drawing-bank.json"`
- `wordSlateRef` → `"src/curriculum/resources/ar/word-slate-bank.json"`
- `wordChallengesRef` → `"src/curriculum/resources/ar/word-challenges.json"`
- `treasureStickersRef` → `"src/curriculum/resources/ar/treasure-stickers.json"`
- `animalShapesRef` → `"src/curriculum/resources/shared/animal-shapes.json"`
- `audioPhrasesRef` → `"src/curriculum/resources/instructions/fr/audio-phrases.json"`
- `audioManifestRef` → `"public/audio/manifest.json"`

Les programmes ne dupliquent **jamais** les ressources communes : ils référencent ces catalogues partagés et sélectionnent éventuellement des sous-ensembles par identifiants.

---

### 3.7 `disciplines` (`DisciplineConfig[]`)

```json
{
  "id": "arabic-language",
  "labelFr": "Langue arabe",
  "kind": "language",
  "languageId": "ar",
  "enabled": true,
  "activityIds": ["alphabet", "numbers", "..."]
}
```

- `kind` : `"language" | "general"`. Si `"language"`, `languageId` est obligatoire.
- Chaque `activityId` listé doit être présent dans `activities`.

---

### 3.8 `activities` (`ActivityConfig[]`) — Catalogue des 11 moteurs et paramètres supportés

Identifiants reconnus (`KNOWN_ACTIVITY_IDS`) :
`alphabet`, `numbers`, `draw-animals`, `vocal`, `letter-hunt`, `word-builder`, `calligraphy`, `draw-missing-letter`, `memory`, `alphabet-order`, `treasure-chest`.

Champs communs d'une activité :
- `id` (`ActivityId`, requis), `enabled` (`boolean`, requis), `labelFr` (`string`, requis), `labelAr?`, `disciplineId?`, `defaultDifficultyId?`, `difficulties` (`ActivityDifficultyConfig[]`, requis, peut être `[]`), `params?` (objet plat `string | number | boolean` uniquement), `rewardStars?` (entier `>= 0`), `questionsPerSession?` (entier `>= 1`), `usesDynamicEnrichment?` (`boolean`), `consumesDynamicCache?` (`boolean`).
- Paramètre UI commun dans `params` : `shortTagFr` (`string`, optionnel) affiché comme sous-titre de la carte dans `MiniGamesHub`.

#### Paramètres spécifiques par moteur (validés par `activityConfig.ts` et `numbersConfig.ts`)

| Activité (`id`) | Paramètres `params` supportés | Difficultés (`difficulties[].params`) | Bornes moteur vérifiées |
| --- | --- | --- | --- |
| `alphabet` | `allowedLetterIds?` (CSV d'IDs de lettres, ex. `"alif,ba,ta"`) | `[]` | Au moins 1 lettre valide |
| `numbers` | `continuousCycles?` (`boolean`), `choicesCount?` (`2..6`) | **Obligatoires** (`>= 1`) : `min`, `max`, `choicesCount?`, `rewardStars?`, `titleFr?`, `rangeLabelFr?` | `0 <= min <= max <= 20`, `choicesCount <= 6` et `<= max - min + 1`, audio présent pour chaque nombre |
| `draw-animals` | `allowedLetterIds?` (CSV), `allowedAnimalIds?` (CSV d'IDs de `animal-drawing-bank.json`), `shortTagFr?` | `[]` | Tous les IDs doivent exister dans la banque |
| `vocal` | `allowedLetterIds?` (CSV), `targetType?` (`"letter"` uniquement actuellement), `shortTagFr?` | `[]` | `targetType` doit valoir `"letter"` |
| `letter-hunt` | `allowedLetterIds?` (CSV), `choicesCount?` (`2..6`), `retryRewardStars?`, `highScoreThreshold?` (`1..questionsPerSession`), `highScoreBonusStars?`, `standardBonusStars?`, `supportsChapterFilter?` (`boolean`), `focusMode?` (`"default" \| "syllables-and-forms"`), `preferConfusableDistractors?` (`boolean`), `shortTagFr?` | `[]` | `choicesCount <= 6` et `<= nb lettres` ; `focusMode` valide |
| `word-builder` | `allowedLetterIds?` (CSV), `allowedLexicalIds?` (CSV d'IDs `LexicalCatalog`), `minWordLetters?` (`>= 2`), `maxWordLetters?` (`<= 10`), `completionBonusStars?`, `shortTagFr?` | **Obligatoires** (`>= 1`) : `includeDistractors` (`boolean`), `distractorCount` (`0..6`) | Au moins 1 mot vérifié dans `[minWordLetters..maxWordLetters]` |
| `calligraphy` | `allowedLetterIds?` (CSV), `shortTagFr?` | `[]` | Au moins 1 lettre valide |
| `draw-missing-letter` | `allowedLetterIds?` (CSV), `allowedSlateIds?` (CSV d'IDs de `word-slate-bank.json`), `shortTagFr?` | `[]` | Tous les IDs doivent exister dans `word-slate-bank.json` |
| `memory` | `pairsCount?` (`2..10`), `fastMovesThreshold?` (`>= pairsCount`), `fastRewardStars?`, `standardRewardStars?`, `allowedLexicalIds?` (CSV), `shortTagFr?` | `[]` | Au moins `pairsCount` visuels distincts dans le pool sélectionné |
| `alphabet-order` | `shortTagFr?` | **Obligatoires** (`>= 1`) : soit `letterIds` (CSV `>= 2` lettres), soit `startOrder` & `endOrder` (`1..28`, `startOrder < endOrder`), plus `rewardStars?` | Tous les IDs valides ou plage dans `1..28` |
| `treasure-chest` | `rewardStarsMin?`, `rewardStarsMax?`, `allowedLexicalIds?` (CSV), `shortTagFr?` | **Obligatoires** (`>= 1`) : `pairsCount` (`2..12`) | Au moins `pairsCount` visuels distincts dans le pool sélectionné |

---

## 4. Liste des identifiants de lettres (`ARABIC_LETTERS`)

Ordre canonique `1..28` :
`alif`, `ba`, `ta`, `tha`, `jim`, `ha`, `kha`, `dal`, `dhal`, `ra`, `zay`, `sin`, `shin`, `sad`, `dad`, `ta_emphatic`, `dha_emphatic`, `ayn`, `ghayn`, `fa`, `qaf`, `kaf`, `lam`, `mim`, `nun`, `ha_round`, `waw`, `ya`.

---

## 5. Checklist de création d'un nouveau programme (`3P`..`8P`)

1. Créer `src/curriculum/levels/<niveau>/curriculum.json` (ex. `src/curriculum/levels/3p/curriculum.json`) en respectant strictement le contrat ci-dessus.
2. Vérifier que tous les identifiants `allowedLexicalIds`, `allowedSlateIds`, `allowedAnimalIds` et `allowedLetterIds` existent dans les ressources partagées (et possèdent leur MP3 dans `public/audio/manifest.json`).
3. Ne déclarer aucune compétence non implémentée dans `themes` ou `activities` activées (les noter dans `competencies` avec `"implemented": false`).
4. Exécuter les vérificateurs automatiques :
   ```bash
   npm run verify:curriculum
   npm run verify:audio-catalog
   npm run verify:lexical-catalog
   npm run build
   ```
5. Aucune modification du code TypeScript, du registre ou des moteurs n'est nécessaire si le programme utilise les moteurs et ressources existants.
