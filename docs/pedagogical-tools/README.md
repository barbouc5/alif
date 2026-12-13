# Configurer les outils pédagogiques d’Alif

Le [catalogue](catalogue.md) décrit les neuf outils, leurs quatorze modes et les champs JSON réellement utilisés. Le [programme 4P de qualification](../../scripts/fixtures/pedagogical-tools-4p/curriculum.json) comporte 23 instances, cinq catégories et un parcours qui assemble, fait écrire puis fait prononcer. Chaque mode du registre figure dans la fixture. Son emplacement la laisse hors de la découverte des programmes actifs.

Les [preuves de qualification](qualification.md) décrivent la comparaison des références et les contrôles de non-régression.

## Créer un programme

1. Créer un `curriculum.json` sous `src/curriculum/levels/<niveau>/`. Renseigner le niveau correspondant dans `metadata.id` et `metadata.code`, un `programId` unique et le statut voulu. La découverte connaît 1P à 8P et le dossier utilise le code en minuscules. Utiliser `schemaVersion: 1` et reprendre les métadonnées obligatoires de la fixture. Le 1P est le programme de démarrage et de secours.
2. Déclarer la discipline et ses `activityIds`, puis chaque `activities[]` avec un identifiant propre au niveau, `toolId`, `mode`, `enabled`, `labelFr` et `difficulties`. Indiquer explicitement le mode évite de dépendre des alias historiques. Plusieurs identifiants peuvent désigner le même couple outil/mode.
3. Déclarer les `resourceSets`, les packs éventuels et les paramètres consommés par le mode. Utiliser des identifiants du catalogue, des `num:N` ou des identifiants de phrases réels. Pour une dictée, vérifier chaque audio dans le manifeste et sur disque. Les champs `resourceRefs` du socle décrivent les ressources vérifiées. Les références de packs étendent le socle.
4. Déclarer jusqu’à six catégories pédagogiques visibles via `themes` et lier leurs `activityIds`. Le `target` facultatif peut cibler une instance membre et sa difficulté. Le premier membre disponible dans l’ordre JSON sert de destination par défaut. Les listes de plusieurs membres donnent la sous-navigation.
5. Lier les objectifs, compétences et parcours. `steps[].difficultyId` fixe la difficulté de lancement et identifie le profil requis pour la validation automatique de cette étape. Certaines activités historiques demandent de valider l’étape manuellement. Un `resourceSetId` de parcours ne remplace pas celui de chaque moteur.
6. Exécuter `npm run verify:curriculum`, puis les suites ciblées, TypeScript et le build PWA. `scripts/verify-curriculum.ts --levels-dir <dossier>` teste un répertoire isolé qui inclut un 1P actif. Ouvrir au moins un exercice et vérifier les changements de profil ou de ressources dans son moteur.

Pour l’Abécédaire, `params.traceActivityId` peut désigner une ardoise `isolated-trace` et `params.quizActivityId` un QCM. Chacune de ces clés accepte uniquement une instance active et compatible du même niveau. Si la clé est omise, le raccourci apparaît lorsque la cible compatible est unique. Voir `audit-alphabet` dans la [fixture 4P](../../scripts/fixtures/pedagogical-tools-4p/curriculum.json).

### Difficulté et paramètres

- Pour les variantes à profils, le lancement initialise la session avec la difficulté demandée, ou le `defaultDifficultyId`, puis le premier profil si nécessaire. Les nombres de l’instance historique `numbers` peuvent restaurer la préférence par niveau. Une instance numérique personnalisée suit les règles ordinaires de lancement. `lastDifficultyId` dans la progression décrit le dernier profil observé.
- Pendant l’exercice, un choix autorisé remplace le profil de lancement. Les modes `practice` conservent leur restriction de changement quand ils sont lancés dans un parcours. Une nouvelle navigation démarre une nouvelle session.
- La priorité dépend de la clé. En `practice`, `difficulties[].params` est prioritaire sur `activities[].params`, puis sur les champs racine applicables et les valeurs moteur. Pour les nombres, le profil peut surcharger les choix et les gains de l’instance, tandis que le nombre de choix reste borné par les valeurs effectives. Pour l’assemblage, le profil pilote les distracteurs et les limites de mots restent celles de l’instance et du lot.
- Les options d’interface telles que chapitre du QCM, modes internes des nombres ou couleurs de dessin ne sont pas toutes des difficultés déclaratives. Les lignes marquées réservées ou non consommées dans le catalogue peuvent être conservées dans les anciens JSON. Un éditeur de programmes ne doit pas les proposer comme commandes actives.

## Évaluation et tracé

Les modes `isolated-trace` et `word-gap-trace` comparent le dessin au **guide historique** à la fin d’un geste. Sur une ardoise normalisée de 0 à 100, le validateur aligne le dessin avec une translation limitée à environ 8 à 10 unités et une mise à l’échelle uniforme limitée à ±22 %. Il vérifie la couverture du guide par l’encre et la proximité de l’encre avec le guide. Les repères verts servent d’aide visuelle. L’ordre des segments est libre et le dessin peut se faire en plusieurs gestes. Chaque point constitutif exige un geste compact à proximité du point du modèle. Un point étranger loin du corps empêche la réussite. Un geste annulé ne contribue pas à l’évaluation. Effacer ou changer d’exercice réinitialise la comparaison. Cette comparaison ne couvre que les guides disponibles et ne mesure pas la maîtrise de l’écriture manuscrite.

La même règle contrôle le bouton **Valider** du complément de mot. Le contrôle reste géométrique. Il ne juge ni la qualité calligraphique, ni une trajectoire enseignée pour chaque allographe contextuel. Le complément de mot présente une lettre dans un mot et utilise les repères de la lettre issus du fonds historique. Les deux moteurs conservent `measurable: false` dans les agrégats de maîtrise.

En `writing-slate/practice`, les variantes sans trajectoire disponible utilisent le modèle typographique arabe. Copie, dictée, tracé visuel, compléments en pratique et dessin libre comptent la participation et la réalisation déclarée. Aucun résultat d’écriture manuscrite automatique n’en est déduit. La prononciation en Local ne produit pas de verdict linguistique. Les incidents techniques et les verdicts incertains restent distincts d’une réponse incorrecte.

La progression v2 rattache les événements au niveau, à l’instance, au profil actif et à la ressource quand ces informations s’appliquent. Les réalisations inscrites avec une clé de déduplication la conservent en cas de rejeu. Une nouvelle session dispose d’un identifiant neuf. La récompense associée est appliquée avec la réalisation acceptée. La fenêtre de déduplication historique reste bornée, et les compteurs de parties et d’étoiles restent partagés selon le contrat v2.

## Contexte destiné au futur tuteur

Le [POC du compagnon](companion.md) utilise ce contexte pour expliquer un exercice, proposer un indice et relayer un encouragement.

Les moteurs publient les faits de l’exercice courant via `useReportPedagogicalExercise`. Le lecteur `useActivePedagogicalContext()` reçoit le contexte de la session montée dans `App`. Le registre résout les anciens et les nouveaux identifiants. La remontée du contexte ne lance ni évaluation ni progression.

| Champs | Signification |
|---|---|
| `schoolLevelId`, `languageId`, `disciplineId` | Niveau et langue de la discipline du programme |
| `activityId`, `toolId`, `mode` | Instance et liaison normalisée du registre |
| `difficultyId`, `resourceSetId`, `resourceId`, `contentType` | Profil réellement actif, lot et ressource courante quand applicables |
| `exerciseType`, `interaction` | Type d’exercice du JSON et scénario actif du moteur quand disponibles |
| `competencyIds`, `objectiveIds` | Compétences implémentées liées à l’instance et objectifs référencés |
| `path.pathId`, `path.stepId`, `path.difficultyId` | Étape active pour cette instance et profil prévu quand déclaré |
| `outcome` | `correct`, `incorrect`, `practiced`, `uncertain`, `not-evaluated` ou `technical` quand le moteur dispose de ce résultat |

Les champs facultatifs peuvent rester absents. Par exemple, un jeu de plateau peut être entre deux ressources ciblées. Les résultats historiques restent accessibles dans `buildTutorPedagogicalSnapshot`, qui lit les agrégats et parcours existants. Le contexte actif est éphémère. La progression et le bilan n’enregistrent ni enregistrement vocal ni transcription. Voir [contrat actif et bilan rétrospectif](../../src/curriculum/tutorConsultationService.ts) et [point de publication](../../src/curriculum/ActivePedagogyContext.tsx).

## Matrice de conformité

**Conforme** désigne une capacité dans son périmètre déclaré. **Partiel** signale une projection du lot, une variante sans profils ou une limite précisée dans le catalogue. **S.O.** signifie sans objet.

| Outil | Indépendant du niveau | Multi-instance | Variantes JSON | Difficultés JSON | Ressources JSON | Progression indépendante |
|---|---|---|---|---|---|---|
| `lexical-explorer` | Conforme | Conforme | S.O. | S.O. | Conforme | Conforme |
| `qcm-recognition` | Conforme | Conforme | Conforme | S.O. | Partiel pour les lots de syllabes | Conforme |
| `tile-assembly` | Conforme | Conforme | S.O. | Conforme | Conforme pour le vivier statique | Conforme |
| `pair-matching` | Conforme | Conforme | Conforme | Partiel, tailles du Mémo par instance | Conforme pour le vivier statique | Conforme |
| `sequence-ordering` | Conforme | Conforme | S.O. | Conforme | Conforme | Conforme |
| `writing-slate` | Conforme | Conforme | Conforme | Partiel, profils dans `practice` | Conforme | Conforme |
| `creative-canvas` | Conforme | Conforme | S.O. | S.O. | Partiel pour les modèles historiques | Conforme |
| `number-explorer` | Conforme | Conforme | S.O. | Conforme | Conforme | Conforme |
| `pronunciation-studio` | Conforme | Conforme | Conforme | Partiel, profils dans `practice` | Conforme | Conforme |

## Limites à prendre en compte dans Curriculum Studio

- Le QCM syllabique projette son lot en lettres et construit les syllabes et formes soutenues par son moteur. Une liste exacte de syllabes est exploitable dans les modes `practice` compatibles.
- Les listes lexicales de l’assemblage, du Mémo et du Coffre filtrent le vivier statique. Live peut ajouter des mots compatibles aux médias complets selon le contrat historique qualifié. Déclarer `dynamicPolicy.includeDynamic: false` pour fermer l’élargissement du lot. Un vivier explicitement vide demeure vide dans le constructeur de paquets. Les seuils de taille du mode restent requis.
- `continuousCycles`, `allowedDomains`, `requireCompleteMediaForSelection`, ainsi que `showModel` et `showGuide` en prononciation pratique, restent réservés ou sans effet dans les modes concernés. Les paramètres d’exercice, la grille d’évaluation, les règles de tracé et les durées doivent suivre les limites du catalogue.
- La préférence des nombres historiques, les badges globaux et certaines fins d’étape manuelles restent des comportements de compatibilité. Le contexte courant donne un résultat synthétique quand il existe. Il ne classe pas les causes pédagogiques détaillées d’une erreur.
