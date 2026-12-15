# Qualification du POC Alif 2P à 8P

Branche `work/alif-curriculum-poc-2p-8p`, ouverte dans le worktree `D:\dev\IA\alif-codex-fireos5`. Base `387a72d`. Le répertoire demandé `D:\dev\IA\alif` était propre sur `work/restore-android`. Les références locales et distantes ont été vérifiées avant édition. Les profils de qualification, outils et téléchargements de travail vivent sur `D:`. Aucun merge ni push vers la branche principale.

## Parcours livré

Les sept programmes actifs s’ouvrent dans Réglages → Niveau scolaire → Mon programme. Chaque accueil ouvre le programme de son niveau. Depuis le programme, l’enfant accède aux unités, aux leçons, aux entraînements, aux révisions et aux bilans. Un atelier ouvert depuis une leçon peut revenir à cette leçon. Le diagnostic et le bilan annuel sont directement accessibles. Les repères réussis sont conservés avec la progression v2 du niveau. Les difficultés relevées renvoient aux leçons à reprendre après la séance. L’application ne conserve pas de brouillon ni d’enregistrement des productions libres du nouveau parcours.

Le programme utilise le contrat JSON v1 et ses champs historiques pour les instances, les packs, les objectifs et les compétences. `annualPlan` ajoute la hiérarchie du programme, les consignes, les preuves et les liens bibliographiques. Le chargeur existant découvre et valide les sept fichiers. Le dépôt contient la documentation d’édition et l’import build-time mais aucune instance indépendante de Curriculum Studio à laquelle soumettre les JSON. Cette qualification couvre le contrat et le flux d’import versionnés dans Alif. [Schéma](../CURRICULUM_JSON_SCHEMA.md).

Les anciens ateliers de 2P et leurs identifiants sont conservés, y compris leurs compétences historiques. Les titres et la présentation des niveaux 2P–8P décrivent les nouveaux programmes. Le niveau 1 conserve son JSON, ses médias et sa navigation historique. Les tests d’isolement vérifient aussi que la progression 2P ne pollue pas la 1P. La comparaison Git des répertoires du socle et des audios avec la base ne montre aucune modification.

## Indicateurs

| Indicateur | Mesure | Méthode |
| --- | ---: | --- |
| Références consultées | **31** | Publications et pages distinctes de contenu dans l’étude : 6 marocaines, 8 jordaniennes, 8 fascicules PER, 9 compléments. Inclut des extraits effectivement consultés. Exclut copies supplémentaires, catalogues repérés, index et sources de licence. |
| Programmes actifs livrés | **7** | `metadata.status` et `annualPlan` validés pour 2P à 8P. |
| Unités, séquences et leçons | **35 / 70 / 72** | Sommes dans `annualPlan.units`, `sequences` et `lessons`. |
| Compétences annuelles | **72** | Identifiants uniques de compétences enseignées dans les leçons, par niveau. Les compétences historiques d’atelier de 2P ne sont pas comptées. |
| Compétences référencées | **100 %** | 72 sur 72 au travers des `referenceIds` de leurs leçons. La présence de ces liens mesure la traçabilité, la pertinence fine relève d’une revue pédagogique. |
| Compétences évaluées | **100 %** | 72 sur 72 présentes dans au moins une évaluation formative et le bilan de leur unité. Une évaluation d’observation exige un adulte. |
| Activités, tâches et évaluations | **48 instances d’atelier / 251 tâches / 121 évaluations** | Somme des `activities[]` du contrat et des exercices annuels. Les 121 évaluations comprennent 72 formatives, 35 bilans d’unité, 7 diagnostics et 7 bilans de niveau. Les 251 tâches incluent 171 choix, 3 ordres et 77 observations. |
| Réemploi des médias référencés | **100 %** | 15 identifiants audio distincts dans les tâches annuelles, tous existants, et tous les packs d’ateliers pointent vers des fichiers préexistants. Mesure parmi les médias effectivement demandés par référence, sans compter les textes du programme. |
| Besoins audio couverts par le socle | **46,9 %** | 23 tâches avec audio statique sur 49 tâches d’écoute. À distinguer du fonctionnement Local accompagné. |
| Besoins d’enrichissement audio | **53,1 %** | 26 tâches sur 49 ont un script accessible mais demandent un média pour pouvoir être effectuées en écoute autonome. 24 scripts distincts. |
| Lacunes critiques | **1 catégorie** | Absence de média qualifié pour l’écoute autonome de dialogues ou textes liés, avec substitution par une lecture accompagnée. Compter les tâches concernées séparément des types de lacune. |
| Régressions détectées | **0 reproduite et attribuée au POC** | 1 incident de tracé Chromium reproduit avec le même test sur `387a72d`. Validation sur tablette physique encore ouverte. |

[Inventaire](EXISTING-ASSETS-INVENTORY.md) · [Besoins et substitutions](CURRICULUM-ASSET-GAP-ANALYSIS.md) · [Traçabilité](CURRICULUM-TRACEABILITY-MATRIX.md).

## Résultats techniques

| Contrôle | Résultat observé |
| --- | --- |
| Tests TypeScript | 33 suites réussies, 0 suite échouée, 351 scénarios selon les résumés des suites. `test-audio-production` rapporte un scénario agrégé. Le jeu de tests couvre notamment l’import, la compatibilité v1, le cache, la progression, les médias et le rendu hérité. |
| Lint et build | `npm run lint`, vérification de curriculum, catalogue audio, catalogue lexical et localisation, et build Vite réussis. |
| Parcours en Chromium | 10 contrôles réussis sur le build web dont le rechargement PWA entièrement hors réseau. 9 réussis sur les assets web intégrés à l’APK Fire OS 5. Ouverture des sept niveaux, écoute Kore et persistance du résultat en 2P, ordre du récit en 4P, lecture accompagnée en 8P et retour au 1P. |
| Android standard | APK debug assemblée par `npm run android:apk`. |
| Profil Fire OS 5 | APK debug construite par `npm run android:apk:fireos5` avec ciblage Chrome 84 et `lintDebug` réussi. Le binaire cible a été compilé et contrôlé par Gradle. Les tests Chromium de taille 600 × 1024 et 800 × 1280 sont des simulations de viewport. Aucune Amazon Fire 7 ou Fire HD 8 physique n’a été qualifiée. |
| Tracé Chromium historique | Les 7 premiers contrôles réussissent, puis le contrôle de redimensionnement pendant le tracé Alif expire. Même résultat sur le worktree détaché de `387a72d`, après build du même environnement. L’ardoise historique reste hors du périmètre des corrections. |
| Préservation du socle | Aucun ajout, retrait ni remplacement dans `public`, `resources`, les catalogues historiques, les manifestes audio externes ou le JSON 1P. Aucun média généré pendant la mission. |

Le JS web minifié passe de 1 650,27 kB sur la base à 1 852,47 kB pour le POC, soit 202,20 kB de plus. Le poids gzip passe de 419,06 à 467,69 kB. Le volume de médias versionnés est identique. Les programmes sont chargés avec la découverte existante. La mémoire, le temps de chargement et le comportement tactile restent à mesurer sur les tablettes cibles.

## Local, Live et limites à valider

En Local, les tâches utilisent les modèles et ressources intégrés. Un enregistrement statique est récupéré par le catalogue existant. Les dialogues dont le son manque affichent un script destiné à l’adulte et une possibilité de passer. Un exercice sauté n’obtient pas de réussite et ne compte pas comme erreur. Les exercices de lecture et de production écrite restent accessibles hors connexion. En particulier, les écoutes de 4P à 8P reposent sur le lecteur accompagnant dans ce POC.

En Live, les ateliers réutilisent les mêmes composants, les garde-fous et le cache dynamique persisté existant. Les tests de services injectent des réponses pour vérifier la réutilisation, le filtrage des médias incomplets, les limites de capacité et le passage Local↔Live sans perte du cache. L’import n’enrichit pas automatiquement le contenu. Une activité Live existante peut demander un enrichissement de vocabulaire. Aucun appel réel à Gemini ni contrôle de quotas facturés n’a été effectué. `dynamicNeedFr` décrit le manque de média par tâche. Les phrases et dialogues originaux ne disposent pas ici d’une chaîne de génération et de cache qualifiée. Le studio vocal facultatif n’attribue pas la réussite d’un bilan de prononciation.

La couverture documentaire est échantillonnée pour les semestres et guides jordaniens et les manuels marocains complémentaires. Les références nationales sont utilisées avec leur portée réelle. Les exercices, textes et grilles Alif ont été rédigés avec assistance d’IA puis contrôlés structurellement. Un enseignant d’arabe en contexte plurilingue doit encore revoir la vocalisation, le choix lexical, le dosage des notions, les rubriques orales et les seuils. À partir de la 6P, l’arabe est davantage présent dans les consignes, avec soutien français. Le contenu annuel reste conçu pour des accompagnants francophones.

Le pilote peut apprécier séparément le déploiement technique, la qualification sur les Fire cibles et la pertinence pédagogique. La disponibilité des enregistrements autonomes des dialogues est la décision de couverture principale. Les décisions de consolidation du socle, de dépense Live et d’intégration de médias externes gardent leur processus de validation. [Références](PEDAGOGICAL-REFERENCES.md) · [Progression](CURRICULUM-PROGRESSION-2P-8P.md) · [Licences](EDUCATIONAL-RESOURCES-LICENSES.md).
