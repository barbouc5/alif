# Alif — Contrat JSON des programmes scolaires, registre des outils et instances d'activités

Ce document spécifie le **contrat JSON unique** (`curriculum.json`) partagé par tous les programmes scolaires Alif (`1P`, `2P`, et futurs `3P` à `8P`), ainsi que l'architecture **outils pédagogiques ↔ instances d'activités** introduite par `ALIF-TOOLS-01`.

Un outil externe ou une IA peut générer directement un fichier `src/curriculum/levels/<niveau>/curriculum.json` conforme à ce contrat : il sera automatiquement découvert au build (`src/curriculum/curriculumDiscovery.ts`), validé par `npm run verify:curriculum`, et résolu côté TypeScript sans modification du registre pour toute instance exploitant un outil existant.

---

## 1. Architecture en 4 couches (ALIF-TOOLS-01)

Alif sépare explicitement quatre concepts indépendants :

1. **Outil pédagogique (`ToolId`, 9 outils dans `src/curriculum/toolRegistry.ts`)** : capacité technique réutilisable portée par un moteur applicatif (ex. `number-explorer`, `qcm-recognition`, `writing-slate`).
2. **Instance d'activité (`activity.id`, `ActivityInstanceId`)** : déclinaison concrète déclarée dans un programme scolaire JSON (identifiant kebab-case unique au sein du programme, ex. `numbers-0-20`, `numbers-20-50`, `numbers-50-100`).
3. **Mode pédagogique (`mode`)** : variante de comportement déclarée et validée par l'outil (ex. `writing-slate` expose `isolated-trace` et `word-gap-trace` ; `pair-matching` expose `memory-flip` et `drag-and-drop`).
4. **Programme scolaire (`curriculum.json`)** : sélectionne, paramètre et assemble des instances d'outils, des thèmes, des compétences et des ressources partagées pour un niveau donné (`1P`..`8P`).

Un même outil peut donc être instancié **plusieurs fois dans un même niveau** avec des identifiants, libellés, difficultés, plages, `choicesCount`, `questionsPerSession` et `rewardStars` totalement distincts.

---

## 2. Emplacement et découverte automatique

- **Chemin attendu** : `src/curriculum/levels/<code-minuscule>/curriculum.json`
  - Exemples : `src/curriculum/levels/1p/curriculum.json`, `src/curriculum/levels/2p/curriculum.json`, `src/curriculum/levels/3p/curriculum.json`…
- **Contrainte de dossier** : le nom du dossier en majuscules (`1p` → `1P`, `2p` → `2P`, `3p` → `3P`, …, `8p` → `8P`) doit correspondre exactement à `metadata.id`.
- **Niveaux scolaires reconnus** (`KNOWN_SCHOOL_LEVEL_IDS`) : `"1P" | "2P" | "3P" | "4P" | "5P" | "6P" | "7P" | "8P"`.
- **Langue active** : `metadata.languageId` doit correspondre à `src/config/application.json` (`"ar"` dans la version actuelle).

---

## 3. Structure racine (`CurriculumDefinition`)

| Champ | Type | Requis | Description |
| --- | --- | --- | --- |
| `schemaVersion` | `1` | **Oui** | Version du contrat (`CURRICULUM_SCHEMA_VERSION = 1`). |
| `metadata` | `CurriculumMetadata` | **Oui** | Identité du niveau, programme, cycle, libellés et statut. |
| `objectives` | `CurriculumObjectiveConfig[]` | Recommandé | Objectifs pédagogiques déclaratifs du niveau (ex. références PER adaptées). |
| `competencies` | `CurriculumCompetencyConfig[]` | Recommandé | Compétences visées, liées aux objectifs et aux `activityIds` déclarés dans `activities`. |
| `homePresentation` | `CurriculumHomePresentation` | Recommandé | Titre, sous-titre et deux boutons CTA de la page d'accueil (`HomeView`). |
| `themes` | `CurriculumThemeConfig[]` | Recommandé | Thèmes pédagogiques pilotant dynamiquement les cartes de `HomeView` et la barre `BottomPedagogicalNav`. |
| `resourceRefs` | `CurriculumResourceRefs` | Recommandé | Chemins relatifs vers les ressources JSON partagées et packs de niveau (vérifiés sur disque avant build). |
| `enrichmentPolicy` | `CurriculumEnrichmentPolicy` | Optionnel | Politique déclarative guidant la génération et le filtrage d'enrichissement IA dynamique. |
| `annualPlan` | `AnnualPlan` | Optionnel | Programme annuel, séquences, leçons, exercices, évaluations et besoins de supports. |
| `disciplines` | `DisciplineConfig[]` | Recommandé | Disciplines du programme et instances d'activités rattachées. |
| `activities` | `ActivityConfig[]` | **Oui** | Configuration détaillée de chaque instance d'activité pédagogique du niveau. |

---

### Programme annuel 2P à 8P

Le bloc `annualPlan` du contrat v1 est facultatif. L’import au démarrage et `npm run verify:curriculum` emploient le même validateur. Un JSON historique qui omet ce bloc conserve le parcours et les menus décrits par ses clés existantes.

| Champ | Rôle |
| --- | --- |
| `prerequisitesFr`, `approachFr` | Liste de prérequis et consignes d’accompagnement du programme. |
| `references[]` | `id`, `title`, `url` HTTPS et `section` effectivement consultée. Chaque leçon pointe sur des `referenceIds` de cette liste. |
| `supports[]` | Facultatif. Un support local défini une fois par `id`, avec `titleFr`, `textAr`, `wordsAr`, `audioId` et/ou `illustration: { path, altFr }`. Le CLI vérifie les médias statiques. |
| `units[]` | Identifiant, titres FR et AR, `objectiveFr`, durée `weeks`, liste de `sequences` et `assessment` de fin d’unité. |
| `sequences[].lessons[]` | Identifiant, titres FR et AR, `modelAr`, `instructionFr`, `domains`, `referenceIds`, exercice `practice`, évaluation `assessment`, `remediationFr`, et `activityIds` d’ateliers facultatifs du niveau. |
| `diagnostic`, `finalAssessment`, `assessment` | Identifiant, `tasks` et `minCorrect` entre 1 et le nombre de tâches. Chaque compétence enseignée figure dans un repère de leçon et le bilan de son unité. Les réussites sont isolées par niveau dans la progression existante. |
| `tasks[]` et `practice` | Identifiant, `competencyId` déclaré, `promptFr`, et optionnellement `promptAr`, `textAr` et `listening`. `choice` contient `options`, `correctIndex` à partir de zéro et `feedbackFr`. `ordering` contient `tokens` dans l’ordre de référence et `feedbackFr`. `observation` contient des `criteriaFr` explicites, cochés par l’adulte. |
| `listening` | `audioId` référence un média arabe statique dans les manifestes du programme. `scriptAr` permet une lecture accompagnée. `dynamicNeedFr` décrit un manque de média pour un import ou un examen dans Studio. La description ne déclenche aucune génération. Le validateur CLI vérifie le média de référence et son fichier lorsqu’un `audioId` est fourni. |

Une catégorie peut utiliser `"target": { "kind": "annual-lesson", "lessonId": "documentaire" }` avec `activityIds: []`. La cible doit désigner une leçon du même programme. Le lecteur résout l’unité, et la leçon déclare ses propres ateliers liés. Les cibles historiques restent valides. L’export d’une nouvelle cible exige une version de l’application qui l’interprète.

Une leçon peut compléter `practice` par une suite obligatoire ordonnée `practiceFollowUps`. Les tâches peuvent référencer un `supportRef` local et proposer un `hintFr`. `listenToSupport: true` joue l’audio du support et masque son texte, notamment pour la dictée. Cette option exclut les champs `textAr` et `listening` dans la même tâche. Un ordre accepte des jetons répétés, avec au moins deux valeurs distinctes. `short-answer` contient `answersAr`, `feedbackFr` et une politique `diacritics` qui vaut `required` pour conserver les marques ou `ignore` pour ignorer les marques vocaliques. Les lettres et la ponctuation restent significatives dans les deux cas. `revision` présente des `criteriaFr` et utilise un brouillon et une version révisée stockés sur l’appareil. Leur enregistrement seul est une participation. Un item inédit peut déclarer `evidenceRole: "transfer"`.

Le menu Programme utilise les titres et l’ordre des unités et séquences déclarés. Une évaluation ignorée reste à reprendre et n’est pas enregistrée comme réussite. Les ateliers référencés conservent leurs propres configurations et règles de progression. Exemples complets dans [2P](../src/curriculum/levels/2p/curriculum.json) et [8P](../src/curriculum/levels/8p/curriculum.json). Voir aussi la [qualification](curriculum-poc/ALIF-CURRICULUM-POC-01-QUALIFICATION.md).

---

## 4. Détail de chaque bloc

### 4.1 `metadata` (`CurriculumMetadata`)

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

### 4.2 `objectives` (`CurriculumObjectiveConfig[]`)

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

### 4.3 `competencies` (`CurriculumCompetencyConfig[]`)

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
- `activityIds` : tableau d'`ActivityInstanceId` (identifiants historiques ou personnalisés) tous déclarés dans `activities`.
- `implemented` : booléen (`false` permet de documenter honnêtement une compétence reportée sans jamais l'exposer dans les menus enfant).

---

### 4.4 `homePresentation` (`CurriculumHomePresentation`) et `target`

Pilote le héros de `HomeView` sans changer le design commun (mascotte lion, palette, dimensions) :

```json
{
  "heroTitleFr": "Consolide ton arabe en 2P !",
  "heroSubtitleFr": "Syllabes, formes des lettres, premiers mots et nombres de 0 à 20.",
  "primaryCtaLabelFr": "Défi Syllabes",
  "primaryCtaTarget": { "kind": "activity", "activityId": "hunt-syllables", "chapter": "all" },
  "secondaryCtaLabelFr": "Atelier 2P",
  "secondaryCtaTarget": { "kind": "section", "section": "games" }
}
```

Trois variantes de cibles (`CurriculumThemeTarget`) sont supportées par le contrat et le validateur :

1. `{ "kind": "activity", "activityId": "<instanceId>", "chapter"?: "all" | <entier >= 1>, "difficultyId"?: "<diffId>" }` — **recommandé pour les nouveaux programmes et les instances multiples** ; `activityId` doit exister dans `activities` et `difficultyId` (s'il est fourni) doit exister dans les difficultés de cette instance.
2. `{ "kind": "section", "section": "home" | "games" | "alphabet" | "numbers" | "draw" | "vocal" }` — navigation historique par vue.
3. `{ "kind": "game", "gameId": "letter-hunt" | "word-builder" | "calligraphy" | "memory" | "alphabet-order" | "draw-word" | "treasure-chest", "chapter"?: "all" | <entier >= 1> }` — navigation historique par mini-jeu.

- Si l'activité ciblée par un CTA est désactivée (`enabled: false`) ou non implémentée, le bouton CTA correspondant est automatiquement masqué.

---

### 4.5 `themes` (`CurriculumThemeConfig[]`)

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
| `activityIds` | `ActivityInstanceId[]` | Oui | Instances couvertes par ce thème (doivent toutes exister dans `activities`). Peut être `[]` pour `home`. |
| `enabled` | `boolean` | Oui | `false` masque totalement le thème des menus enfant. |
| `showOnHome` | `boolean` | Oui | Affiche la carte sur `HomeView`. |
| `showInNav` | `boolean` | Oui | Affiche l'onglet dans `BottomPedagogicalNav`. |
| `target` | `CurriculumThemeTarget` | Oui | `kind: "activity"` (recommandé pour instances personnalisées), `kind: "section"`, ou `kind: "game"`. |

**Garantie anti-activité fantôme** : tout thème dont `enabled === false`, dont la cible pointe vers une activité désactivée/non implémentée, ou dont aucune activité de `activityIds` n'est active est **automatiquement filtré** à l'exécution.

---

### 4.6 `resourceRefs` (`CurriculumResourceRefs`)

Clés autorisées (chemins relatifs sûrs, sans `..` ni `/` initial, vérifiés sur disque par `verify:curriculum`) :

- Catalogues de base partagés :
  - `alphabetRef` → `"src/curriculum/resources/ar/alphabet.json"`
  - `numbersRef` → `"src/curriculum/resources/ar/numbers.json"`
  - `animalDrawingRef` → `"src/curriculum/resources/ar/animal-drawing-bank.json"`
  - `wordSlateRef` → `"src/curriculum/resources/ar/word-slate-bank.json"`
  - `wordChallengesRef` → `"src/curriculum/resources/ar/word-challenges.json"`
  - `treasureStickersRef` → `"src/curriculum/resources/ar/treasure-stickers.json"`
  - `animalShapesRef` → `"src/curriculum/resources/shared/animal-shapes.json"`
  - `audioPhrasesRef` → `"src/curriculum/resources/instructions/fr/audio-phrases.json"`
  - `audioManifestRef` → `"public/audio/manifest.json"`
- Packs additionnels par niveau / mutualisés :
  - `lexicalPackRefs?: string[]` (ex. `["src/curriculum/resources/ar/lexical-pack-p1.json"]`)
  - `wordSlatePackRefs?: string[]` (ex. `["src/curriculum/resources/ar/word-slate-pack-p1.json"]`)
  - `visualPackRefs?: string[]` (ex. `["src/curriculum/resources/shared/visual-pack-p1.json"]`)
  - `audioManifestPackRefs?: string[]` (ex. `["public/audio/p1-manifest.json"]`)

Les programmes ne dupliquent **jamais** les ressources communes : ils référencent ces catalogues et sélectionnent des sous-ensembles par identifiants.

---

### 4.7 `disciplines` (`DisciplineConfig[]`)

```json
{
  "id": "arabic-language",
  "labelFr": "Langue arabe",
  "kind": "language",
  "languageId": "ar",
  "enabled": true,
  "activityIds": ["alphabet", "numbers-0-20", "numbers-20-50"]
}
```

- `kind` : `"language" | "general"`. Si `"language"`, `languageId` est obligatoire.
- Chaque `activityId` listé doit exister dans `activities` (identifiant historique ou personnalisé).

---

## 5. Référentiel des 9 outils pédagogiques (`TOOL_REGISTRY`) et contrat d'instance

Le registre central `src/curriculum/toolRegistry.ts` définit **9 outils pédagogiques implémentés** (`KNOWN_TOOL_IDS`). Chaque élément de `activities[]` déclare une **instance** unique liée à un outil et à un mode.

### 5.1 Champs d'une instance d'activité (`ActivityConfig`)

| Champ | Type | Requis | Rôle |
| --- | --- | --- | --- |
| `id` | `ActivityInstanceId` | **Oui** | Identifiant kebab-case unique dans le programme (`/^[a-z0-9]+(?:-[a-z0-9]+)*$/`, max 64 car.). |
| `toolId` | `ToolId` | Requis pour tout ID personnalisé (optionnel pour les 11 IDs historiques) | Identifiant de l'outil enregistré dans `TOOL_REGISTRY`. |
| `mode` | `string` | Optionnel | Mode supporté par `toolId` (défaut : mode inféré par ID historique ou `tool.defaultMode`). |
| `enabled` | `boolean` | **Oui** | Active/désactive l'instance dans le programme. |
| `labelFr` | `string` | **Oui** | Libellé français affiché pour cette instance. |
| `labelAr` | `string` | Optionnel | Libellé arabe optionnel. |
| `disciplineId` | `string` | Optionnel | Discipline de rattachement (doit exister dans `disciplines`). |
| `defaultDifficultyId` | `string` | Optionnel | Doit exister dans `difficulties[].id`. |
| `difficulties` | `ActivityDifficultyConfig[]` | **Oui** | Tableau des niveaux de difficulté propres à cette instance (`[]` autorisé si l'outil ne l'exige pas). |
| `params` | `Record<string, string \| number \| boolean>` | Optionnel | Paramètres plats spécifiques à l'outil/mode (`shortTagFr` commun pour le sous-titre carte). |
| `rewardStars` | `number` | Optionnel | Entier `>= 0` propre à cette instance. |
| `questionsPerSession` | `number` | Optionnel | Entier `>= 1` propre à cette instance. |
| `usesDynamicEnrichment` | `boolean` | Optionnel | Active le déclenchement de l'enrichissement Gemini sur cette instance. |
| `consumesDynamicCache` | `boolean` | Optionnel | Consomme les mots dynamiques déjà en cache. |

### 5.2 Table de référence des 9 outils enregistrés

| `toolId` | `kind` | Modes supportés (`defaultMode` en gras) | IDs historiques compatibles | Capacités clés | Contrat `params` / `difficulties` & bornes validées |
| --- | --- | --- | --- | --- | --- |
| `lexical-explorer` | `explorer` | **`default`** | `alphabet` | Filtre lettres, enrichissement IA, multi-instances | `params.allowedLetterIds?` (CSV `>= 1` lettre valide), `usesDynamicEnrichment?`, `consumesDynamicCache?` ; `difficulties: []` |
| `qcm-recognition` | `game` | **`default`**, `syllables-and-forms` | `letter-hunt` | Filtre lettres, session, `choicesCount`, enrichissement IA, multi-instances | `questionsPerSession?` (`>= 1`), `rewardStars?`, `params.{allowedLetterIds?, choicesCount? (2..6 <= nb lettres), focusMode? ("default"\|"syllables-and-forms"), preferConfusableDistractors?, supportsChapterFilter?, retryRewardStars?, highScoreThreshold? (1..questionsPerSession), highScoreBonusStars?, standardBonusStars?}` |
| `tile-assembly` | `game` | **`default`** | `word-builder` | Difficultés **requises**, lettres, lexique, session, enrichissement IA, multi-instances | `questionsPerSession?`, `rewardStars?`, `defaultDifficultyId?`, `difficulties[]` (`>= 1`) avec `params.{includeDistractors?, distractorCount (0..6)}`, `params.{allowedLetterIds?, allowedLexicalIds?, minWordLetters? (>= 2), maxWordLetters? (<= 10), completionBonusStars?}` ; >= 1 mot vérifié dans `[min..max]` |
| `pair-matching` | `game` | **`memory-flip`**, `drag-and-drop` | `memory` (`memory-flip`), `treasure-chest` (`drag-and-drop`) | Difficultés (optionnelles en `memory-flip`, **requises** en `drag-and-drop`), lexique, enrichissement IA, multi-instances | **`memory-flip`** : `params.{pairsCount? (2..10), fastMovesThreshold? (>= pairsCount), fastRewardStars?, standardRewardStars?, allowedLexicalIds?}`.<br>**`drag-and-drop`** : `difficulties[]` (`>= 1`) avec `params.{pairsCount \| wordsCount}` (`2..12`), `params.{rewardStarsMin?, rewardStarsMax? (min <= max), allowedLexicalIds?}`.<br>Les deux modes vérifient un nombre suffisant de visuels distincts. |
| `sequence-ordering` | `game` | **`default`** | `alphabet-order` | Difficultés **requises**, multi-instances | `defaultDifficultyId?`, `difficulties[]` (`>= 1`) avec soit `params.letterIds` (CSV `>= 2` lettres valides), soit `params.{startOrder, endOrder}` (`1 <= startOrder < endOrder <= 28`), plus `params.rewardStars?` |
| `writing-slate` | `exercise` | **`isolated-trace`**, `word-gap-trace` | `calligraphy` (`isolated-trace`), `draw-missing-letter` (`word-gap-trace`) | Filtre lettres, enrichissement IA, multi-instances | `rewardStars?`, `params.allowedLetterIds?`.<br>En `word-gap-trace` : `params.allowedSlateIds?` vérifié dans `word-slate-bank` / `wordSlatePackRefs`.<br>En `isolated-trace` : `allowedSlateIds` est **rejeté** (`INCOMPATIBLE_TOOL_PARAMS`). |
| `creative-canvas` | `creative` | **`default`** | `draw-animals` | Filtre lettres, enrichissement IA, multi-instances | `rewardStars?`, `params.{allowedLetterIds?, allowedAnimalIds?}` (`allowedAnimalIds` vérifié dans `animal-drawing-bank`) |
| `number-explorer` | `explorer` | **`default`** | `numbers` | Difficultés **requises**, `choicesCount`, multi-instances | `rewardStars?`, `defaultDifficultyId?`, `params.{continuousCycles?, choicesCount? (2..6)}`, `difficulties[]` (`>= 1`) avec `params.{min, max, choicesCount?, rewardStars?, titleFr?, rangeLabelFr?}` ; `0 <= min <= max <= 100` et `choicesCount <= max - min + 1` |
| `pronunciation-studio` | `oral` | **`letter`** | `vocal` | Filtre lettres, multi-instances | `rewardStars?`, `params.{allowedLetterIds?, targetType? ("letter" uniquement actuellement)}` |

### 5.3 Rétrocompatibilité automatique en mémoire (`LEGACY_ACTIVITY_MAP`)

Les programmes existants (`1p/curriculum.json`, `2p/curriculum.json`) n'ont pas besoin d'être modifiés. Lorsque `toolId` est absent pour l'un des **11 identifiants historiques** (`KNOWN_ACTIVITY_IDS`), `normalizeActivityToolBinding` et `normalizeActivityConfig` infèrent automatiquement en mémoire (sans jamais muter l'objet JSON d'entrée) :

| ID historique (`activity.id`) | `toolId` inféré | `mode` inféré |
| --- | --- | --- |
| `alphabet` | `lexical-explorer` | `default` |
| `letter-hunt` | `qcm-recognition` | `default` (ou `syllables-and-forms` si `params.focusMode === "syllables-and-forms"`) |
| `word-builder` | `tile-assembly` | `default` |
| `memory` | `pair-matching` | `memory-flip` |
| `treasure-chest` | `pair-matching` | `drag-and-drop` |
| `alphabet-order` | `sequence-ordering` | `default` |
| `calligraphy` | `writing-slate` | `isolated-trace` |
| `draw-missing-letter` | `writing-slate` | `word-gap-trace` |
| `draw-animals` | `creative-canvas` | `default` |
| `numbers` | `number-explorer` | `default` |
| `vocal` | `pronunciation-studio` | `letter` |

Inversement, pour un ID historique, déclarer un `toolId` incompatible avec cet ID (ex. `id: "numbers"` avec `toolId: "writing-slate"`) ou un `mode` appartenant à un autre ID historique (ex. `id: "memory"` avec `mode: "drag-and-drop"`) est explicitement rejeté avec `INCOMPATIBLE_TOOL_BINDING`.

---

## 6. Règles de validation et codes d'erreur

La validation s'effectue en deux niveaux complémentaires (`curriculumValidator.ts` + `activityConfig.ts` / `numbersConfig.ts`), exécutés par `npm run verify:curriculum` :

| Code | Déclencheur |
| --- | --- |
| `INVALID_ACTIVITY_ID` | `activity.id` invalide (non kebab-case ou > 64 car.), ou identifiant personnalisé déclaré **sans `toolId`**. |
| `DUPLICATE_ACTIVITY_ID` | Deux entrées de `activities[]` partagent le même `id`. |
| `UNKNOWN_TOOL_ID` | `activity.toolId` n'appartient pas à `KNOWN_TOOL_IDS`. |
| `UNSUPPORTED_TOOL_MODE` | `activity.mode` n'est pas déclaré dans `TOOL_REGISTRY[toolId].modes`. |
| `INCOMPATIBLE_TOOL_BINDING` | Conflit entre un ID historique et un `toolId` ou `mode` incompatible. |
| `INCOMPATIBLE_TOOL_PARAMS` | Paramètre incompatible avec le mode (ex. `allowedSlateIds` passé à `writing-slate` en mode `isolated-trace`). |
| `UNSUPPORTED_TOOL` | Outil valide référencé mais non marqué `implemented: true` dans l'ensemble actif. |
| `UNKNOWN_TARGET_ACTIVITY` | Cible `{ kind: "activity", activityId }` ou `difficultyId` absente du programme (dans `homePresentation` ou `themes`). |
| `THEME_ACTIVITY_MISMATCH` / `DISCIPLINE_ACTIVITY_MISMATCH` / `COMPETENCY_ACTIVITY_MISMATCH` | Référence dans `themes[].activityIds`, `disciplines[].activityIds` ou `competencies[].activityIds` absente de `activities[]`. |
| `ENGINE_*` / `INVALID_*` / `EMPTY_*` / `UNKNOWN_*` | Contraintes métier/moteur par outil et mode (bornes `[0..100]`, `choicesCount`, longueurs de mots, `allowedLexicalIds`, `allowedSlateIds`, `allowedAnimalIds`, etc.). |

---

## 7. API de résolution côté moteur et registre

Les résolveurs restent strictement purs, sans repli silencieux lorsqu'un `activityId` explicite est demandé :

- **Registre de niveau (`CurriculumRegistry` / `CurriculumContext`)** :
  - `getActivityConfig(activityId, levelId?)` : retourne la configuration d'une instance par `activityId` (historique ou personnalisé).
  - `getActivitiesByTool(toolId, levelId?)` : liste toutes les instances du niveau liées à `toolId`.
  - `getActivityToolBinding(activityId, levelId?)` : retourne le couple normalisé `(toolId, mode, bindingSource)`.
- **Résolveur générique (`src/curriculum/activityConfig.ts`)** :
  - `resolveToolInstanceConfig(curriculum, activityId, options?)` : résout strictement une instance par son `id` via son `(toolId, mode)` sans jamais tomber en repli sur une autre instance. Lève une erreur explicite si l'instance est introuvable ou invalide.
- **Résolveur numérique strict (`src/curriculum/numbersConfig.ts`)** :
  - `resolveNumbersInstanceConfig(curriculum, activityId, audioCatalog?)` : résout strictement l'instance `number-explorer` demandée avec ses plages, `choicesCount` et `rewardStars` propres (sans repli silencieux).
- **Résolveurs spécialisés avec `activityId?` optionnel** :
  - `resolveAlphabetConfig(curriculum, activityId?)`
  - `resolveDrawAnimalsConfig(curriculum, activityId?)`
  - `resolveLetterHuntConfig(curriculum, activityId?)`
  - `resolveWordBuilderConfig(curriculum, activityId?)`
  - `resolveCalligraphyConfig(curriculum, activityId?)`
  - `resolveDrawMissingLetterConfig(curriculum, activityId?)`
  - `resolveMemoryConfig(curriculum, activityId?)`
  - `resolveAlphabetOrderConfig(curriculum, activityId?)`
  - `resolveVocalConfig(curriculum, activityId?)`
  - `resolveTreasureChestConfig(curriculum, activityId?)`
  - *(Lorsque `activityId` est omis, le résolveur privilégie l'ID historique puis la première instance correspondant au couple `(toolId, mode)` ; lorsque `activityId` est fourni explicitement et absent/invalide, `resolveToolInstanceConfig` rejette sans repli silencieux.)*

---

## 8. Exemples JSON annotés (multi-instances)

### 8.1 Trois instances indépendantes de `number-explorer` dans un même niveau

```json
{
  "id": "numbers-0-20",
  "toolId": "number-explorer",
  "mode": "default",
  "enabled": true,
  "labelFr": "Révision nombres 0–20",
  "disciplineId": "arabic-numeracy",
  "defaultDifficultyId": "rev-0-20",
  "rewardStars": 2,
  "params": { "choicesCount": 4, "continuousCycles": false },
  "difficulties": [
    {
      "id": "rev-0-20",
      "labelFr": "0 à 20",
      "params": { "min": 0, "max": 20, "choicesCount": 4, "rewardStars": 2, "titleFr": "Consolidation 0–20" }
    }
  ]
},
{
  "id": "numbers-20-50",
  "toolId": "number-explorer",
  "mode": "default",
  "enabled": true,
  "labelFr": "Dizaines 20–50",
  "disciplineId": "arabic-numeracy",
  "defaultDifficultyId": "palier-20-50",
  "rewardStars": 4,
  "params": { "choicesCount": 5, "continuousCycles": true },
  "difficulties": [
    {
      "id": "palier-20-50",
      "labelFr": "20 à 50",
      "params": { "min": 20, "max": 50, "choicesCount": 5, "rewardStars": 4, "titleFr": "Palier 20–50" }
    }
  ]
},
{
  "id": "numbers-50-100",
  "toolId": "number-explorer",
  "mode": "default",
  "enabled": true,
  "labelFr": "Grands nombres 50–100",
  "disciplineId": "arabic-numeracy",
  "defaultDifficultyId": "expert-50-100",
  "rewardStars": 6,
  "params": { "choicesCount": 6, "continuousCycles": true },
  "difficulties": [
    {
      "id": "expert-50-100",
      "labelFr": "50 à 100",
      "params": { "min": 50, "max": 100, "choicesCount": 6, "rewardStars": 6, "titleFr": "Maîtrise 50–100" }
    }
  ]
}
```

### 8.2 Instances multiples de `writing-slate` et `pair-matching` + cible `kind: "activity"`

```json
{
  "id": "slate-isolated-vowels",
  "toolId": "writing-slate",
  "mode": "isolated-trace",
  "enabled": true,
  "labelFr": "Tracé lettres emphatiques",
  "difficulties": [],
  "rewardStars": 3,
  "params": { "allowedLetterIds": "sad,dad,ta_emph,dha_emph" }
},
{
  "id": "slate-gap-colors",
  "toolId": "writing-slate",
  "mode": "word-gap-trace",
  "enabled": true,
  "labelFr": "Lettre manquante : couleurs",
  "difficulties": [],
  "rewardStars": 4,
  "params": { "allowedLetterIds": "alif,ba,ha,ra,sin,sad" }
},
{
  "id": "pair-memory-animals",
  "toolId": "pair-matching",
  "mode": "memory-flip",
  "enabled": true,
  "labelFr": "Mémo lexique",
  "difficulties": [],
  "params": { "pairsCount": 8, "fastMovesThreshold": 12, "fastRewardStars": 5, "standardRewardStars": 2 }
},
{
  "id": "pair-chest-vocab",
  "toolId": "pair-matching",
  "mode": "drag-and-drop",
  "enabled": true,
  "labelFr": "Coffres du vocabulaire",
  "defaultDifficultyId": "standard",
  "difficulties": [
    { "id": "standard", "labelFr": "6 mots", "params": { "pairsCount": 6 } }
  ],
  "params": { "rewardStarsMin": 2, "rewardStarsMax": 6 }
}
```

Thème pointant directement vers une instance personnalisée :

```json
{
  "id": "theme-numbers-50-100",
  "titleFr": "Nombres 50–100",
  "dockLabelFr": "50–100",
  "descriptionFr": "Compter et reconnaître jusqu'à 100.",
  "icon": "numbers-blocks",
  "tone": "emerald",
  "order": 3,
  "activityIds": ["numbers-50-100"],
  "enabled": true,
  "showOnHome": true,
  "showInNav": true,
  "target": { "kind": "activity", "activityId": "numbers-50-100", "difficultyId": "expert-50-100" }
}
```

---

## 9. Limites temporaires assumées (`ALIF-TOOLS-01` → `ALIF-TOOLS-02`)

La mission `ALIF-TOOLS-01` fonde le **registre des outils** et le **contrat d'instance** (modèle, validation, résolution, documentation et qualification), sans refondre encore la couche de navigation UI :

- **Routage applicatif (`src/App.tsx`)** : l'état de navigation actif reste encore indexé sur les vues historiques (`SectionId` / `GameId`). La résolution dynamique d'une cible `{ kind: "activity", activityId }` vers une instance UI dédiée relève de `ALIF-TOOLS-02`.
- **Affichage du hub (`src/components/MiniGamesHub.tsx`)** : les cartes restent actuellement regroupées autour des entrées historiques ; l'affichage automatique d'une carte par instance déclarée relève de `ALIF-TOOLS-02`.
- **Progression stockée (`src/context/progressStorage.ts`)** : l'isolation de la progression fine par `activityId` personnalisé (au-delà des clés historiques par niveau) est différée à l'étape UI/stockage suivante.

---

## 10. Procédures d'extension

### 10.1 Déclarer une nouvelle instance d'activité dans un programme (JSON uniquement)

1. Choisir un outil existant dans `TOOL_REGISTRY` (`toolId`) et un `mode` supporté.
2. Ajouter un objet dans `activities[]` de `src/curriculum/levels/<niveau>/curriculum.json` avec un `id` kebab-case unique (ex. `"numbers-20-50"`), `"toolId"`, `"mode"`, les `difficulties` / `params` attendus par l'outil.
3. Référencer ce même `id` dans `disciplines[].activityIds`, `themes[].activityIds` (avec `target: { "kind": "activity", "activityId": "<id>" }`) et `competencies[].activityIds` le cas échéant.
4. Valider avant build avec `npm run verify:curriculum` et `npm run build` — **aucune modification TypeScript requise**.

### 10.2 Ajouter un nouvel outil pédagogique (évolution applicative)

1. Ajouter le nouvel identifiant dans `KNOWN_TOOL_IDS` et sa fiche complète (`modes`, `capabilities`, `limitations`, `configContractSummary`) dans `TOOL_REGISTRY` (`src/curriculum/toolRegistry.ts`).
2. Implémenter la validation des paramètres et la résolution typée dans `src/curriculum/activityConfig.ts` (ou un module dédié importé par `activityConfig.ts` et `resolveToolInstanceConfig`).
3. Raccorder le composant moteur React (étape UI) et ajouter les scénarios de qualification dans `scripts/test-tools-registry-and-instances.ts`.

---

## 11. Liste canonique des identifiants de lettres (`ARABIC_LETTERS`)

Ordre canonique `1..28` :
`alif`, `ba`, `ta`, `tha`, `jim`, `ha`, `kha`, `dal`, `dhal`, `ra`, `zay`, `sin`, `shin`, `sad`, `dad`, `ta_emph`, `dha_emph`, `ayn`, `ghayn`, `fa`, `qaf`, `kaf`, `lam`, `mim`, `nun`, `ha_round`, `waw`, `ya`.

---

## 12. Checklist de création ou validation d'un programme (`3P`..`8P`)

1. Créer `src/curriculum/levels/<niveau>/curriculum.json` (ex. `src/curriculum/levels/3p/curriculum.json`) conforme au contrat ci-dessus.
2. Pour toute instance personnalisée (`id` hors des 11 IDs historiques), renseigner explicitement `"toolId"` (et `"mode"` si pertinent).
3. Vérifier que tous les identifiants `allowedLexicalIds`, `allowedSlateIds`, `allowedAnimalIds` et `allowedLetterIds` existent dans les ressources partagées (et possèdent leur MP3 dans `public/audio/manifest.json` ou `audioManifestPackRefs`).
4. Ne déclarer aucune compétence non implémentée dans `themes` ou `activities` activées (les noter dans `competencies` avec `"implemented": false`).
5. Exécuter les vérificateurs automatiques :
   ```bash
   npm run verify:curriculum
   npm run verify:audio-catalog
   npm run verify:lexical-catalog
   npx tsx scripts/test-tools-registry-and-instances.ts
   npm run lint
   npm run build
   ```

