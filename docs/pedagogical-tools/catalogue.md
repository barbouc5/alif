# Catalogue des outils pédagogiques

Neuf outils, quatorze associations outil/mode, onze noms historiques. Les exemples complets par mode se trouvent dans [le 4P compilable](../../scripts/fixtures/pedagogical-tools-4p/curriculum.json), y compris le lot numérique filtré. [Registre](../../src/curriculum/toolRegistry.ts#L15) · [Matrice des contenus](../../src/curriculum/pedagogicalResources.ts#L115) · [Routes](../../src/curriculum/navigationConfig.ts#L74)

**Lecture des tableaux** — A désigne l'instance, D la difficulté, R le lot. S désigne le contrôle structurel, M la validation métier du moteur, et « S seul » le type générique sans contrôle sémantique de la clé. Les règles de ressources et les paramètres communs s'ajoutent aux lignes propres à chaque mode. Les valeurs décrivent une instance valide. L'acceptation d'une clé plate inconnue ne constitue pas une preuve de consommation.

## Contrat commun

| Paramètre JSON | Type | Obligatoire | Défaut | Valeurs autorisées | Effet réel | Validé | Consommé |
|---|---|---|---|---|---|---|---|
| A.id | string | oui | — | kebab-case minuscule ≤64, unique par niveau | route, session et progression | S | oui |
| A.toolId | enum | nom inédit oui | liaison d'un des 11 noms historiques | 9 outils, un nom historique est réservé à son outil | moteur | S+M | oui |
| A.mode | enum | non | défaut outil, nom historique ou alias QCM | modes du tableau de chaque outil | variante et route | S+M | oui |
| A.enabled | bool | oui | — | true/false | disponibilité et navigation | S | oui |
| A.labelFr / A.labelAr | string | Fr oui, Ar non | Ar selon écran | non vides | libellé, titre et présentation arabe selon moteur | S | UI, Ar partiel |
| A.disciplineId | id | dans un programme à disciplines | — | référence cohérente | classement et validation | S | méta |
| A.difficulties | array | oui | — | [] sans profils, ≥1 si exigé par le mode | profils de l'instance | S+M variable | selon mode |
| D.id / D.labelFr / D.shortLabel | string | id/label oui | texte court selon moteur | id unique dans A, textes non vides | sélection, agrégats, résumé de difficulté et exceptionnellement sous-menu | S | selon UI |
| A.defaultDifficultyId | id | non | premier profil si applicable | profil déclaré | départ si ni cible de lancement ni préférence historique applicable | S+M | selon mode |
| A.params / D.params | objet plat | non | absent | string, nombre fini, booléen | seules les clés reconnues s'appliquent, aucune fusion universelle | S puis M par clé | variable |
| A.questionsPerSession | entier | non | QCM 8, assemblage 6, pratique 5 | >0, limite effective 30 en pratique | exercices demandés, bornés par les données | S+M variable | QCM, assemblage, practice |
| A.rewardStars | entier | non | par moteur | ≥0 | récompense, remplacée par des clés spécifiques dans certains modes | S+M variable | selon mode |
| A.usesDynamicEnrichment / A.consumesDynamicCache | bool | non | voir mode | true/false | la génération et la lecture du cache sont indépendantes, le lot peut les restreindre | S+M pour practice | selon mode |
| A.params.descriptionFr | string | non | absent | chaîne après trim | sous-titre des vues historiques qui lisent la valeur | S seul | partiel, practice ignoré |
| A.params.shortTagFr | string | non | étiquette de carte | chaîne après trim | badge du hub si carte construite | S seul | UI du hub |
| A.resourceSetId / A.params.resourceSetId | id | practice oui | aucun lot | référence existante, racine prioritaire sur alias | liste d'ids projetée ou objets de pratique | S+M, alias moins strict | selon mode |
| A.exerciseType | enum | practice oui | scénario du mode historique | combinaisons listées | choisit le scénario en practice, confirmation ailleurs | S+M | oui, dynamique en practice |
| A.contentType | hors contrat | — | — | type porté par R.contentType | sans effet au niveau de l'activité | — | non |

[Types](../../src/curriculum/types.ts#L159) · [Structure](../../src/curriculum/curriculumValidator.ts#L1750) · [Normalisation](../../src/curriculum/toolRegistry.ts#L449) · [Alias du lot](../../src/curriculum/pedagogicalResources.ts#L872)

## Ressources, présentation et progression

| Paramètre JSON | Type | Obligatoire | Défaut | Valeurs autorisées | Effet réel | Validé | Consommé |
|---|---|---|---|---|---|---|---|
| R.id / labelFr / descriptionFr | string | id et label oui | description absente | id unique, texte non vide | référence et documentation | S | id oui |
| R.contentType | enum | practice oui | vivier mixte | letter, syllable, word, sentence, number, text au schéma | branche du vivier; text est une réserve vide | S+M par mode | oui |
| R.itemIds | string[] | non | tout le vivier | ids/alias connus, sans doublons | appartenance, ordre du catalogue conservé | S+M | oui, projeté dans les modes historiques |
| R.categories / R.letterIds | string[] | non | toutes | noms/alias de catégories et ids de lettres | OU interne, intersection avec les autres filtres | S et contrôles M partiels | oui sur le lot statique |
| R.minWordLetters / maxWordLetters | entiers | non | aucune limite de lot | positifs, min≤max | longueur des mots seulement | S+M par mode | oui |
| R.requireAudio / R.requireVisual | bool | non | false | true/false | présence de médias statiques, audio vérifié avec manifeste chargé | S, vérification M partielle des capacités | oui dans le vivier |
| R.dynamicPolicy.includeDynamic / consumesDynamicCache | bool | non | true/true historique, practice statique | true/false, true explicite interdit en practice | veto du lot; includeDynamic=false ferme aussi le cache | S+M partiel | selon mode |
| R.dynamicPolicy.allowedDomains | string[] | non | absent | chaînes non vides | réservé, aucun filtrage effectif | S seul | non |
| resourceRefs.{alphabetRef,numbersRef,animalDrawingRef,wordSlateRef,wordChallengesRef,treasureStickersRef,animalShapesRef,audioPhrasesRef,audioManifestRef} | string | non | socle partagé | chemin relatif sûr/existant | références de validation du socle commun, pas de fonds de remplacement par niveau | S+CLI | pas comme remplacement |
| resourceRefs.{lexicalPackRefs,wordSlatePackRefs,visualPackRefs,audioManifestPackRefs,sentencePackRefs} | string[] | non | vide | fichiers aux formats et identifiants cohérents | compléments fusionnés au socle | S+chargeur+CLI | oui |
| enrichmentPolicy.{targetThemes,excludedDomains,preferredWordClasses,minWordLetters,maxWordLetters,requireDiacritics} | listes/entiers/bool | non | service | chaînes non vides et bornes cohérentes | contexte Live, bornes explicites du moteur prioritaires | S | selon service |
| enrichmentPolicy.requireCompleteMediaForSelection | bool | non | absent | true/false | réservé, exigences de complétude propres aux moteurs | S seul | non |
| themes[].{id,titleFr,descriptionFr,icon,tone,order,activityIds,enabled,showOnHome,showInNav} | objet | oui si thème | — | icônes/tons connus, ≤6 catégories visibles, références cohérentes | ordre et groupement communs, catégorie visible si l'un des deux flags, Accueil à part | S | UI |
| themes[].{dockLabelFr,shortLabelFr,target} | string/union | non | titleFr et premier membre actif | destination du groupe, difficulté facultative; anciennes cibles section/game compatibles | libellés et lancement direct | S | UI |
| homePresentation.{heroTitleFr,heroSubtitleFr,primaryCtaLabelFr,primaryCtaTarget,secondaryCtaLabelFr,secondaryCtaTarget} | objet | non | présentation historique | libellés et cibles valides; sous-titre facultatif | accueil et CTA, cible category possible | S | UI |
| objectives[].{id,titleFr,descriptionFr,perReference} | objet | non | aucun | id et titre, descriptif/référence facultatifs | référentiel | S | méta |
| competencies[].{id,labelFr,objectiveId,activityIds,implemented,masteryCriteria} | objet | non | aucun | références cohérentes, compétences différées possibles | calcul sur les activités liées | S | suivi |
| masteryCriteria.{minSessions,minExercises,minSuccessRate,minFirstTryRate,requiresMeasurableEvaluation} | entiers/taux/bool | non | si critères présents 1/1/0,8/0/true | compteurs positifs, taux 0…1 | seuils de maîtrise; sans critères, faits observés et non évalué | S | suivi |
| learningPaths[].{id,labelFr,descriptionFr,enabled,order,resourceSetId,competencyIds,steps} | objet | non | aucun | références valides, étapes | parcours et suivi, le lot du parcours ne remplace pas le lot de l'instance | S | UI/suivi |
| steps[].{id,activityId,difficultyId,labelFr,descriptionFr,optional} | objet | id/activité oui | label de l'activité, difficulté moteur, optional=false | id unique dans son parcours, instance et difficulté existantes | lancement et étapes obligatoires prises en compte | S | oui |

[Filtrage et capacités](../../src/curriculum/pedagogicalResources.ts#L743) · [Fusion](../../src/curriculum/curriculumResourceLoader.ts#L471) · [Contexte Live](../../src/curriculum/activityConfig.ts#L2437) · [Navigation](../../src/curriculum/navigationConfig.ts#L341) · [Parcours](../../src/curriculum/learningPaths.ts) · [Seuils](../../src/curriculum/progressionService.ts#L640)


## 1. lexical-explorer · default

`AlphabetExplorer` explore lettres, formes, voyelles et mots contextualisés. Les audios et illustrations viennent du socle et des packs en Local. Live peut ajouter des mots complets admissibles et lire le cache. Pas de difficulté. Validation manuelle, participation sans mesure. Événements `activity_started`, `question_presented` (exposition) et `exercise_completed`. Le badge historique de lettre maîtrisée est distinct de la maîtrise calculée. Raccourcis résolus dans le niveau actif par la liaison outil/mode. Si plusieurs cibles existent, indiquer la référence explicite.

| Paramètre JSON | Type | Obligatoire | Défaut | Autorisé | Effet réel | Validé | Consommé |
|---|---|---|---|---|---|---|---|
| A.params.traceActivityId / quizActivityId | id | non | unique activité compatible, sinon aucun raccourci | instance active : writing-slate/isolated-trace ou qcm-recognition | destinations dans le niveau | M | oui |
| A.params.allowedLetterIds | CSV | non | alphabet | ≥1 id connu | intersection avec les lettres du lot | M | oui |
| R.contentType | enum | non | aucun lot | letter, word | chapitres et mots associés, pas de lecture de phrase | M | oui |
| A.usesDynamicEnrichment / A.consumesDynamicCache | bool | non | true/true | booléens | activité Live selon lot et mode | S | oui |

[Résolution](../../src/curriculum/activityConfig.ts#L1452) · [Moteur](../../src/components/AlphabetExplorer.tsx#L67) · [Exemple audit-alphabet](../../scripts/fixtures/pedagogical-tools-4p/curriculum.json)

## 2. qcm-recognition · default, syllables-and-forms

`LetterHuntGame` génère des choix depuis les lettres et les mots associés. La variante syllabique choisit des syllabes, sons/voyelles et formes contextuelles selon la banque et ses règles. Un lot de syllabes est projeté en lettres, sans garantie de tester seulement chaque syllabe demandée. Audio et médias statiques en Local, contenus admissibles du cache/enrichissement en Live. Mesure des réponses et du premier essai. Événements `activity_started`, `question_presented`, `answer_correct/incorrect`, `exercise_completed`, `session_completed`. Le contexte actif utilise l'identifiant du catalogue pour les voyelles courtes reconnues. Les statistiques historiques peuvent porter une autre clé.

| Paramètre JSON | Type | Obligatoire | Défaut | Autorisé | Effet réel | Validé | Consommé |
|---|---|---|---|---|---|---|---|
| A.mode / A.params.focusMode | enum | non | default | default, syllables-and-forms | alias historique; conflit explicite refusé | S+M, type de l'alias partiel | oui |
| A.params.allowedLetterIds | CSV | non | toutes | ≥2 connues et assez pour choicesCount | cible et distracteurs | M | oui |
| A.params.choicesCount | entier | non | 4 | 2…6 ≤ lettres éligibles | nombre de choix | M | oui |
| A.questionsPerSession / A.rewardStars | entiers | non | 8/2 | ≥1 / ≥0 | questions et gain par premier essai | S+M | oui |
| A.params.retryRewardStars / highScoreBonusStars / standardBonusStars | entiers | non | 1/3/1 | ≥0 | gain après erreur et bonus de série | M | oui |
| A.params.highScoreThreshold | entier | non | min(7, questionsPerSession) | 1…questionsPerSession | seuil de bonus | M | oui |
| A.params.supportsChapterFilter / preferConfusableDistractors | bool | non | true/false | true/false au moteur | sélecteur de chapitre / distracteurs proches | S seul pour le type | oui |
| R.contentType / flags Live A | enum/bool | non | aucun lot, true/true | letter, word et syllable pour la variante | projection des lettres et mots; accès à des ressources Live | M/S | partiel pour syllabe |
| A.difficulties | array | tableau oui | [] | profils structurellement acceptés | l’instance définit ses paramètres QCM | S seul | non |

[Validation](../../src/curriculum/activityConfig.ts#L907) · [Moteur](../../src/components/games/LetterHuntGame.tsx#L367) · [Exemples audit-qcm-lettres et audit-letter-hunt](../../scripts/fixtures/pedagogical-tools-4p/curriculum.json)

## 3. tile-assembly · default

`WordBuilderGame` recompose des mots vocalisés en tuiles, avec visuel et audio si disponibles. Local : fonds statique. Live : sélection et enrichissement selon cache, réglages et contraintes de mots. Mesure de l'ordre des lettres. Événements `activity_started`, `question_presented`, `answer_correct/incorrect`, `hint_used`, `exercise_completed`, `session_completed`. Les lettres encore éligibles bornent le nombre de distracteurs générés.

| Paramètre JSON | Type | Obligatoire | Défaut | Autorisé | Effet réel | Validé | Consommé |
|---|---|---|---|---|---|---|---|
| A.params.allowedLetterIds / allowedLexicalIds | CSV | non | aucune restriction | ids/alias connus | filtres de lettres/mots, croisement avec lot | M sur ids, pool partiel | oui |
| R.contentType | enum | non | aucun lot | word | vivier lexical | M | oui |
| A.params.minWordLetters / maxWordLetters | entiers | non | 3/5 | effectif 2…10 et min≤max | intersection des bornes avec le lot, max déclaré supérieur à 10 refusé | M | oui |
| A.questionsPerSession / A.rewardStars | entiers | non | 6/3 | ≥1 / ≥0 | taille demandée et gain par mot | S+M | oui |
| A.params.completionBonusStars | entier | non | 2 | ≥0 | bonus fin de série | M | oui |
| A.difficulties / A.defaultDifficultyId | array/id | ≥1 profil | premier | ids déclarés | initialisation par la cible de lancement, puis sélection de l’enfant | S+M | oui |
| D.params.distractorCount / includeDistractors | entier/bool | non | 0 / nombre >0 | 0…6 et true/false | false ramène le nombre de distracteurs à 0 | M sur nombre, S seul bool | oui |
| A.usesDynamicEnrichment / A.consumesDynamicCache | bool | non | true/true | booléens | élargissement Live | S | oui |

[Validation](../../src/curriculum/activityConfig.ts#L975) · [Résolution](../../src/curriculum/activityConfig.ts#L1678) · [Moteur](../../src/components/games/WordBuilderGame.tsx#L148) · [Exemples audit-word-builder et audit-word-builder-colors](../../scripts/fixtures/pedagogical-tools-4p/curriculum.json)

## 4. pair-matching · memory-flip, drag-and-drop

`MemoryPairsGame` retourne des cartes mot/image, `TreasureChestView` et `treasureGameEngine` associent par glisser-déposer. Les mots exigent assez de visuels distincts. Local : fonds illustré statique. Live : Mémo lit les ressources complètes du cache sans lancer de génération. Le Coffre peut enrichir selon ses réglages. Les deux modes mesurent appariement ou dépôt, et émettent `activity_started`, `answer_correct/incorrect`, `exercise_completed`, `session_completed`. Le Coffre utilise les stickers et une plage de gains.

| Paramètre JSON | Type | Obligatoire | Défaut | Autorisé | Effet réel | Validé | Consommé |
|---|---|---|---|---|---|---|---|
| A.params.allowedLexicalIds / R.contentType | CSV/enum | non | vivier de mots | ids/alias connus / word | intersection du vivier, visuels distincts | M | oui |
| memory-flip A.params.pairsCount | entier | non | 6 | 2…10 et ≤ visuels distincts | taille du tableau | M | oui |
| memory-flip A.params.fastMovesThreshold | entier | non | 10 | ≥ pairsCount | seuil de gain rapide | M | oui |
| memory-flip A.params.fastRewardStars / standardRewardStars | entiers | non | 6/4 | ≥0 | récompense à la fin | M | oui |
| memory-flip A.difficulties | array | tableau oui | [] | profils sans effet | tailles de plateau via instances différentes | S seul | non |
| drag-and-drop A.difficulties / A.defaultDifficultyId | array/id | ≥1 | premier | profils déclarés | profil suivant et départ | S+M | oui |
| drag-and-drop D.params.pairsCount / wordsCount | entier | l'un des deux | — | 2…12, visuels distincts | choix de taille, pairsCount prioritaire | M | oui |
| drag-and-drop A.params.rewardStarsMin / rewardStarsMax | entiers | non | 1/10 | 0≤min≤max | plage de gains | M | oui |
| A.usesDynamicEnrichment / A.consumesDynamicCache | bool | non | false/true Mémo, true/true Coffre | true/false | cache effectif, génération ignorée dans Mémo | S | partiel |
| A.rewardStars | entier | non | — | ≥0 | récompenses définies par le mode | S seul | non |

[Validation](../../src/curriculum/activityConfig.ts#L1132) · [Mémo](../../src/components/games/MemoryPairsGame.tsx#L182) · [Coffre](../../src/components/TreasureChestView.tsx#L120) · [Exemples audit-memory et audit-treasure-chest](../../scripts/fixtures/pedagogical-tools-4p/curriculum.json)

## 5. sequence-ordering · default

`AlphabetOrderGame` ordonne des lettres arabes. Le groupe est la difficulté. Local et Live gardent lettres et consigne audio statiques. La précision d'ordre, les déplacements et indices sont comptabilisés. Événements `activity_started`, `answer_correct/incorrect`, `hint_used`, `exercise_completed`, `session_completed`. Noms et mélange sont des commandes internes.

| Paramètre JSON | Type | Obligatoire | Défaut | Autorisé | Effet réel | Validé | Consommé |
|---|---|---|---|---|---|---|---|
| A.difficulties / A.defaultDifficultyId | array/id | ≥1 | premier | profils déclarés | groupe actif | S+M | oui |
| D.params.letterIds | CSV | si pas de plage | — | ≥2 ids connus | priorité à la liste, ordre canonique | M | oui |
| D.params.startOrder / endOrder | entiers | si pas de CSV | — | 1≤start<end≤28 | groupe inclusif | M | oui |
| D.params.rewardStars | entier | non | 5 | ≥0 | gain pour groupe terminé | M | oui |
| R.contentType / itemIds / letterIds | enum/listes | non | aucun lot | letter | filtre le groupe, intersection de moins de deux lettres refusée | M | oui |
| A.rewardStars | entier | non | — | ≥0 | D.rewardStars seul détermine le gain | S seul | non |

[Validation](../../src/curriculum/activityConfig.ts#L1260) · [Résolution](../../src/curriculum/activityConfig.ts#L1940) · [Moteur](../../src/components/games/AlphabetOrderGame.tsx#L153) · [Exemple audit-alphabet-order](../../scripts/fixtures/pedagogical-tools-4p/curriculum.json)


## 6. writing-slate · isolated-trace, word-gap-trace, practice

`CalligraphyTraceGame` compare le tracé au guide d’une lettre. `DrawMissingLetterGame` propose un mot à trou et applique la même comparaison. Les audios et dessins viennent du fonds et des packs. Live peut rafraîchir les suggestions du scénario à trou. La comparaison d’encre est locale. Les deux outils enregistrent les événements `activity_started` et `exercise_completed` de pratique. Le corps peut être réalisé en plusieurs gestes dans un ordre libre. Chaque point constitutif du modèle exige un geste distinct. La commande de validation du mot à trou vérifie la même règle. Voir [les règles de tracé](README.md#évaluation-et-tracé).

`WritingSlateGame`, `PracticeActivity` et `SlateCanvas` utilisent le lot statique. `guided-trace`, `copy` et `dictation` prennent letter/syllable/word/sentence. `complete` accepte word avec mot à trou exploitable. Le tracé de points n'existe que pour une lettre isolée munie d'une trajectoire, les autres modèles sont typographiques et RTL. La dictée exclut les items sans audio statique après chargement du manifeste et le modèle est révélé après écoute et action. Pas de verdict de reconnaissance. Événements `activity_started`, `exercise_completed`, `session_completed` non mesurables.

| Paramètre JSON | Type | Obligatoire | Défaut | Autorisé | Effet réel | Validé | Consommé |
|---|---|---|---|---|---|---|---|
| isolated-trace A.exerciseType / R.contentType | enum | non | isolated-trace / letter | ces valeurs | scénario historique fixe | M | indirect |
| word-gap-trace A.exerciseType / R.contentType | enum | non | word-gap-trace / word | ces valeurs | mot à trou du fonds | M | oui |
| historiques A.params.allowedLetterIds | CSV | non | toutes | ≥1 connue | intersection avec le lot | M | oui |
| word-gap-trace A.params.allowedSlateIds | CSV | non | tous éligibles | ids ardoise connus, ≥1 | sélection des mots à trou | M | oui |
| historiques A.rewardStars | entier | non | 3 | ≥0 | récompense de réalisation | S+M | oui |
| word-gap-trace flags Live A | bool | non | true/true | true/false | suggestions de mots et cache | S | oui |
| historiques A.difficulties | array | tableau oui | [] | profils acceptés structurellement | paramètres de guide historiques fixes | S seul | non |
| practice A.resourceSetId / A.exerciseType / R.contentType | id/enums | oui | — | lot statique et combinaisons ci-dessus | objets du scénario et rendu de cible | S+M | oui |
| practice A.difficulties / defaultDifficultyId | array/id | ≥1 | premier | ids déclarés | personnalisation du profil | S+M | oui |
| practice A/D.params.minLetters / maxLetters | entiers | non | 1/120 | 1…120, min≤max | borne baseLetterCount après lot | M sur valeur effective | oui |
| practice A/D.params.questionsPerSession / rewardStars | entiers | non | champs racine puis 5/0 | 1…30 / 0…MAX_SAFE_INTEGER | limite de séance et gain par réalisation | S+M | oui |
| practice A/D.params.audioEnabled | bool | non | true | true/false, dictée exige true | lecture si audio statique prouvé | M | oui |
| practice A/D.params.showModel / showGuide | bool | non | true/true | copie exige modèle; tracé sans modèle exige guide et trajectoires | modèle/guide, avec priorité du scénario pour les révélations | M | oui |
| practice A/D.params.instructionFr / evaluationCriterion / maxRecordingMs | primitives | non | — | hors scénario écrit | champs du résolveur commun sans effet dans WritingSlateGame, consigne par scénario codée | S seul ici | non |

[Modes historiques](../../src/curriculum/activityConfig.ts#L1773) · [Validation pratique](../../src/curriculum/activityConfig.ts#L724) · [Priorité](../../src/curriculum/practiceConfig.ts#L31) · [Écriture](../../src/components/games/WritingSlateGame.tsx#L36) · [Exemples des modes d'écriture](../../scripts/fixtures/pedagogical-tools-4p/curriculum.json)

## 7. creative-canvas · default

`DrawAnimalsView` associe dessin libre ou guidé, lettre, modèle et vocabulaire. Local : SVG, mots et audios statiques. Live : renouvellement selon permissions et cache. Pas de profils D ni de mesure du dessin. Événements `activity_started`, `exercise_completed` non mesurable, gain de réalisation et indicateur de lettre historique.

| Paramètre JSON | Type | Obligatoire | Défaut | Autorisé | Effet réel | Validé | Consommé |
|---|---|---|---|---|---|---|---|
| A.params.allowedLetterIds | CSV | non | toutes | ≥1 id connu | filtre de lettres | M | oui |
| A.params.allowedAnimalIds | CSV | non | modèles éligibles | ids historiques connus | sélection du fonds animalier, avec suggestions lexicales possibles | M | oui |
| R.contentType | enum | non | aucun lot | letter, word | projection vers lettres, mots et modèles | M | oui |
| A.rewardStars | entier | non | 2 | ≥0 | réalisation | S+M | oui |
| A.usesDynamicEnrichment / A.consumesDynamicCache | bool | non | true/true | true/false | renouvellement Live | S | oui |
| A.difficulties | array | tableau oui | [] | profils sans effet | outils, couleurs et épaisseurs internes | S seul | non |

[Résolution](../../src/curriculum/activityConfig.ts#L1510) · [Vivier](../../src/components/DrawAnimalsView.tsx#L155) · [Exemple audit-draw-animals](../../scripts/fixtures/pedagogical-tools-4p/curriculum.json)

## 8. number-explorer · default

`NumbersView` utilise Apprendre, Reconnaître, Écouter et choisir, Compter comme onglets internes. Quantités et nombres jusqu'à 100, visuels de quantité et audio du catalogue/résolution locale. Le JSON ne crée aucun audio. Même mécanique d'exercice en Local et Live. L'audio essaie le MP3, le cache audio, le TTS Kore si le mode Live et les protections le permettent, puis Web Speech selon les capacités. Le moteur ne génère pas d'exercices numériques avec Gemini. Mesure dans les quiz/dénombrements. Événements `activity_started`, `question_presented`, `answer_correct/incorrect`, `exercise_completed`, `session_completed`, ids `num:N`.

| Paramètre JSON | Type | Obligatoire | Défaut | Autorisé | Effet réel | Validé | Consommé |
|---|---|---|---|---|---|---|---|
| A.difficulties / A.defaultDifficultyId | array/id | ≥1 | premier | profils déclarés | cible > préférence locale de l'id historique numbers > défaut | S+M | oui |
| D.params.min / max | entiers | oui | — | 0≤min≤max≤100 avec assez de valeurs | plage inclusive, intersection avec lot à l'exécution | M | oui |
| D.params.choicesCount / A.params.choicesCount | entier | non | 3 | 2…6 ≤ valeurs effectives, D > A | nombre de choix | M | oui |
| D.params.rewardStars / A.rewardStars | entier | non | 1 | ≥0, D > A | étoiles | S+M | oui |
| D.params.titleFr / rangeLabelFr | string | non | D.labelFr / min à max | chaînes après trim | titre et libellé court | S seul pour le type | oui |
| A.params.continuousCycles | bool | non | true | booléen lu | réservé pour compatibilité, aucun réglage de cycle exposé | S seul | non |
| R.contentType / R.itemIds / R.requireAudio | enum/liste/bool | non | aucun lot | number, ids num:N, audio statique si demandé | intersection lot/plage validée et consommée par le même résolveur | M avec contexte | oui |

[Bornes et priorité](../../src/curriculum/numbersConfig.ts#L148) · [Préférence](../../src/components/NumbersView.tsx#L145) · [Cycles](../../src/components/NumbersView.tsx#L190) · [Deux exemples compilables](../../scripts/fixtures/pedagogical-tools-4p/curriculum.json)


## 9. pronunciation-studio · letter, practice

`TestVocalView` sélectionne des lettres historiques. `PronunciationStudio` affiche l'objet du lot, propose le modèle audio statique s'il est disponible et adapte la capture au type de cible. Local : écoute et détection d'activité vocale, aucun verdict phonétique. Live : consentement parental et quota vocal séparé, verdict linguistique indicatif, sans score phonétique complet. Le mode historique conserve des replis backend et navigateur conditionnels. Ni contenu vocal ni transcription dans la progression. Historique : `activity_started`, `answer_correct/incorrect`, `exercise_completed`. Practice : ces types sur le flux de réussite/participation et `session_completed` à la fin. Une absence de verdict, un doute ou un incident technique ne sont pas une faute pédagogique.

| Paramètre JSON | Type | Obligatoire | Défaut | Autorisé | Effet réel | Validé | Consommé |
|---|---|---|---|---|---|---|---|
| letter A.params.targetType / A.exerciseType | enum | non | letter / pronounce-letter | uniquement ces valeurs | scénario vocal historique fixe | M | indirect |
| letter A.params.allowedLetterIds / R.contentType | CSV/enum | non | toutes / aucun lot | ≥1 lettre connue, letter | sélection des cibles | M | oui |
| letter A.rewardStars | entier | non | 2 | ≥0 | gain de réussite historique | S+M | oui |
| letter A.difficulties / A.params.maxRecordingMs | array/entier | tableau oui | [] / 3800 ms moteur | profils/valeur déclarés sans effet | fenêtre historique fixe | S seul | non |
| practice A.resourceSetId / A.exerciseType / R.contentType | id/enums | oui | — | pronounce-letter → letter, pronounce-syllable → syllable, pronounce-word → word, read-sentence → sentence | cible et scénario | S+M | oui |
| practice A.difficulties / A.defaultDifficultyId | array/id | ≥1 | premier | ids déclarés | réglages de cible, de durée et de participation | S+M | oui |
| practice A/D.params.minLetters / maxLetters | entiers | non | 1/120 | 1…120, min≤max | filtre de longueur après lot | M | oui |
| practice A/D.params.questionsPerSession / rewardStars | entiers | non | racine puis 5/0 | 1…30 / 0…MAX_SAFE_INTEGER | taille bornée par les items, récompense seulement après verdict correct | M | oui |
| practice A/D.params.audioEnabled | bool | non | true | true/false | écoute du modèle quand disponible | M | oui |
| practice A/D.params.instructionFr | string | non | consigne liée au type | 1…240 caractères | remplace la consigne | M | oui |
| practice A/D.params.evaluationCriterion | enum | non | lié au contenu | letter-identity / syllable-vowel / word-identity / sentence-reading, correspondance stricte | maintient le critère adapté sans permettre une grille arbitraire | M | oui |
| practice A/D.params.maxRecordingMs | entier | non | 12000 | 2000…12000 | plafond sur durée calculée : lettre 3800, syllabe 3400/4200, mot 3200+280×lettres, phrase 4200+240×lettres | M | oui |
| practice A/D.params.showModel / showGuide | bool | non | true/true | true/false | réservés au résolveur partagé, la cible vocale reste visible | M sur type | non |

[Durées](../../src/curriculum/vocalDuration.ts) · [Contrat linguistique](../../src/curriculum/languages/linguisticAdapter.ts#L28) · [Studio](../../src/components/PronunciationStudio.tsx#L45) · [Live et quotas](../../src/utils/vocalPractice.ts) · [Historique](../../src/components/TestVocalView.tsx#L111) · [Exemples vocal historique et quatre contenus](../../scripts/fixtures/pedagogical-tools-4p/curriculum.json)

## Cartographie historique et limites de périmètre

`alphabet` → lexical-explorer, `letter-hunt` → qcm-recognition, `word-builder` → tile-assembly, `memory` et `treasure-chest` → pair-matching, `alphabet-order` → sequence-ordering, `calligraphy` et `draw-missing-letter` → writing-slate, `draw-animals` → creative-canvas, `numbers` → number-explorer et `vocal` → pronunciation-studio. Aucun moteur pédagogique supplémentaire exécutable identifié. Accueil, salle de jeux, réglages, progression et parcours sont des surfaces transversales. Les statistiques de langue, badges et récompenses historiques ne doivent pas être confondus avec les événements mesurables.

Les plafonds numériques, l'alphabet arabe et ses trajectoires, les thèmes visuels finaux, les conditions de média, le glisser-déposer, les instructions standard et les heuristiques ne deviennent pas de nouveaux modes par simple JSON. Un nouvel outil, une autre écriture ou une capacité non listée exigent du code. Une instance supplémentaire des capacités décrites utilise le même moteur et ses mêmes médias partagés. [Carte historique](../../src/curriculum/toolRegistry.ts#L369) · [Exécution App](../../src/App.tsx#L469) · [Stockage](../../src/context/progressStorage.ts#L58)


## Filtres de lots par mode

I = itemIds, C = categories, L = letterIds, N = minWordLetters/maxWordLetters, A = requireAudio, V = requireVisual, D = dynamicPolicy. La liste décrit le contrat de capacité, puis son mode de consommation. Le fait qu'une clé hors liste soit acceptée par le schéma ne rend pas ce scénario supporté.

| Outil et mode | Contenu du lot | Filtres annoncés | Projection ou consommation |
|---|---|---|---|
| lexical-explorer/default | letter, word | I C L N A V D | ids de lettres et mots |
| qcm-recognition/default | letter, word | I C L N A D | ids de lettres et mots |
| qcm-recognition/syllables-and-forms | letter, syllable, word | I C L N A D | ids de lettres/mots; syllabe exacte pas imposée |
| tile-assembly/default | word | I C L N A V D | ids de mots, lettres et bornes |
| pair-matching/memory-flip et drag-and-drop | word | I C L N A V D | ids de mots, admissibilité et visuels distincts, Live a ses règles propres |
| sequence-ordering/default | letter | I L | filtre des groupes, repli si intersection <2 |
| writing-slate/isolated-trace | letter | I L | lettres du catalogue |
| writing-slate/word-gap-trace | word | I C L N A V D | ids d'ardoise et lettres |
| writing-slate/practice | letter, syllable, word, sentence | I C L N A V | objets statiques, bornes min/max propres à D |
| creative-canvas/default | letter, word | I C L D | ids de modèle, mot ou lettre |
| number-explorer/default | number | I A | valeurs filtrées au résolveur et vérifiées au CLI |
| pronunciation-studio/letter | letter | I L | lettres historiques |
| pronunciation-studio/practice | letter, syllable, word, sentence | I C L N A V | objets statiques, bornes et critère propres à D |

[Capacités par mode](../../src/curriculum/pedagogicalResources.ts#L115) · [Compatibilité effective](../../src/curriculum/pedagogicalResources.ts#L900)
