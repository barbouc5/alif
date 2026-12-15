# Différenciation effective des programmes Alif 2P à 8P

L’analyse porte sur les sept JSON de `be1eadc`. Le programme annuel progresse sur le plan linguistique et discursif. La progression est plus faible dans ce que l’enfant manipule ou produit dans l’application. Le 3P possède un atelier syllabique supplémentaire. Les 4P–8P exposent ensuite le même ensemble d’instances malgré des objectifs annuels de plus en plus éloignés de l’assemblage de mots et de la copie.

## Mesure des activités et évaluations

| Niveau | Unités / séquences / leçons | Compétences annuelles / autres | Tâches totales, choix / ordre / observation | Évaluations | Écoute statique / lecteur adulte | Catégories / ateliers | Leçons avec un lien d’atelier |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2P | 4 / 8 / 10 | 10 / 22 | 35, 27 / 0 / 8 | 16 | 17 / 1 | 6 / 11 | 7 / 10 |
| 3P | 4 / 8 / 8 | 8 / 0 | 29, 23 / 0 / 6 | 14 | 6 / 0 | 3 / 7 | 5 / 8 |
| 4P | 5 / 10 / 10 | 10 / 0 | 35, 26 / 1 / 8 | 17 | 0 / 7 | 3 / 6 | 3 / 10 |
| 5P | 5 / 10 / 10 | 10 / 0 | 35, 25 / 1 / 9 | 17 | 0 / 6 | 3 / 6 | 2 / 10 |
| 6P | 5 / 10 / 10 | 10 / 0 | 35, 21 / 1 / 13 | 17 | 0 / 4 | 3 / 6 | 2 / 10 |
| 7P | 6 / 12 / 12 | 12 / 0 | 41, 26 / 0 / 15 | 20 | 0 / 4 | 3 / 6 | 0 / 12 |
| 8P | 6 / 12 / 12 | 12 / 0 | 41, 23 / 0 / 18 | 20 | 0 / 4 | 3 / 6 | 0 / 12 |
| Total | 35 / 70 / 72 | 72 / 22 | 251, 171 / 3 / 77 | 121 | 23 / 26 | 24 / 48 | 19 / 72 |

**Méthode.** Une tâche est une entrée dans `practice` ou dans `tasks[]` d’une évaluation. L’écoute est une propriété du stimulus qui peut se combiner avec les formes de réponse. « Lecteur adulte » désigne une entrée `listening` qui déclare un script sans `audioId`, quel que soit le mode choisi. Les catégories sont celles résolues depuis `themes[]`, hors utilitaire Accueil. Les ateliers sont les instances actives de `activities[]`. Une liaison de leçon exige un `activityIds` dans la leçon. Les totaux de catégories et d’ateliers additionnent des instances de niveaux. Ils ne mesurent pas des moteurs distincts.

**Diversité selon la réponse réellement saisie.** Les 251 tâches produisent trois interactions à l’écran. 171 (68,1 %) demandent une sélection unique, 3 (1,2 %) une remise en ordre et 77 (30,7 %) une déclaration via une grille adulte. Si l’on isole la réponse directe de l’enfant dans l’application, 171/174 (98,3 %) sont des choix. L’enfant peut effectivement écrire ou parler hors écran pour 77 tâches accompagnées. En 7P–8P, 33/82 (40,2 %) des tâches demandent cette observation et les 49 autres sont des choix. Le registre des ateliers a une diversité réelle, mais les trois traces de remise en ordre annuelles se situent uniquement en 4P–6P et aucune ne figure au bilan annuel.

**Évaluation.** Les 72 repères formatifs ont exactement un item. Les 121 évaluations demandent toutes la réussite de chaque item, bilan d’unité ou de niveau compris. Un item sauté rend la réussite indisponible sans compter comme erreur. Chacun des sept bilans annuels contient trois items dont deux reprennent des tâches déjà posées dans un bilan d’unité, après comparaison hors identifiant de tâche des consignes, supports et compétences. Les 14 reprises sur 21 items renseignent la consolidation. Elles ne démontrent pas le transfert sur 14 situations nouvelles. Exemple en 8P : lecture de `كتب` et inférence sur l’arrivée du bus reprises, proposition écrite au conseil nouvelle. Le diagnostic n’est pas persistant. Le contrôle par compétence des ateliers et la réussite du parcours annuel utilisent des mécanismes distincts. [Preuve dans le moteur](../../src/components/AnnualProgramModal.tsx#L160) · [Rapport de maîtrise](../../src/curriculum/progressionService.ts#L603).

Distribution des formes de réponse par phase. Chaque cellule donne choix / ordre / observation, en parcourant les tâches dans les propriétés indiquées.

| Niveau | `diagnostic.tasks` | `lesson.practice` | `lesson.assessment.tasks` | `unit.assessment.tasks` | `finalAssessment.tasks` |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2P | 2 / 0 / 0 | 9 / 0 / 1 | 7 / 0 / 3 | 8 / 0 / 2 | 1 / 0 / 2 |
| 3P | 2 / 0 / 0 | 7 / 0 / 1 | 5 / 0 / 3 | 7 / 0 / 1 | 2 / 0 / 1 |
| 4P | 2 / 0 / 0 | 8 / 1 / 1 | 7 / 0 / 3 | 7 / 0 / 3 | 2 / 0 / 1 |
| 5P | 2 / 0 / 0 | 8 / 1 / 1 | 8 / 0 / 2 | 6 / 0 / 4 | 1 / 0 / 2 |
| 6P | 2 / 0 / 0 | 7 / 0 / 3 | 7 / 0 / 3 | 4 / 1 / 5 | 1 / 0 / 2 |
| 7P | 2 / 0 / 0 | 8 / 0 / 4 | 7 / 0 / 5 | 8 / 0 / 4 | 1 / 0 / 2 |
| 8P | 2 / 0 / 0 | 9 / 0 / 3 | 6 / 0 / 6 | 5 / 0 / 7 | 1 / 0 / 2 |

Les trois exercices d’ordre illustrent le même geste à l’écran pour trois opérations pédagogiques distinctes. En 4P, `ordre-pratique` ordonne les actions d’un récit. En 5P, `deux-phrases-pratique` construit une phrase nominale. En 6P, `notice-transfert` vérifie l’ordre des consignes d’une notice dans un bilan d’unité. Les sept diagnostics recueillent uniquement des choix. Le diagnostic oral de 7P, lié à une compétence de reformulation, demande de choisir l’aide entendue. [4P](../../src/curriculum/levels/4p/curriculum.json) · [5P](../../src/curriculum/levels/5p/curriculum.json) · [6P](../../src/curriculum/levels/6p/curriculum.json) · [7P](../../src/curriculum/levels/7p/curriculum.json).

## Inventaire des unités et des opérations enseignées

Les codes entre parenthèses correspondent à la **famille principale retenue par l’audit**, selon le verbe d’action et la preuve demandée au contrôle de la leçon. Cette classification est analytique. Une leçon peut mobiliser d’autres familles en appui.

| Familles | Opération distinctive |
| --- | --- |
| A · code alphabétique | Percevoir un son initial, identifier, distinguer ou tracer un graphème et ses variantes. |
| B · code syllabique | Discriminer ou déchiffrer les voyelles, longueurs, soukoun, chadda, tanwin. |
| C · écoute/compréhension orale | Identifier ou reformuler une information entendue, y compris lexique et consigne orale. |
| D · expression/interaction orale | Présenter, prendre un tour, répondre, conseiller ou argumenter. |
| E · orthographe/encodage | Écrire ou choisir une forme orthographique à partir d’un son, d’une règle ou d’un contexte. |
| F · morphologie | Identifier une variation de genre, nombre ou accord, ou conjuguer dans un contexte. |
| G · syntaxe et cohésion | Construire, transformer ou analyser une phrase, ses relations, les reprises et les connecteurs. |
| H · compréhension explicite | Retrouver et comparer une information écrite. |
| I · structure, résumé et ordre | Ordonner les événements, choisir l’idée principale ou reformuler l’essentiel. |
| J · inférence et jugement | Déduire et justifier une lecture, ou distinguer une opinion d’un fait. |
| K · fluidité | Lire à voix haute en marquant des groupes de sens, avec observation de l’intelligibilité. |
| L · production écrite par genre | Rédiger, puis éventuellement relire, une trace écrite pour un but et un lecteur. |

| Niveau | Unités → leçons et opérations dominantes |
| --- | --- |
| 2P | **Bonjour et la famille** : dire son nom (D), reconnaître les mots de famille (C). **L’école et les premiers signes** : son initial (A), lettres à points (A), lettre liée (A), familles de lettres (A). **Les jouets et les syllabes** : voyelle entendue (B), nommer les couleurs (D). **La ferme et les premiers mots** : reconnaître l’animal (C), comprendre une quantité entendue (C). |
| 3P | **De la syllabe à la maison** : court ou long (B), soukoun (B). **Au marché** : liaison et copie (A), chadda (B). **Vêtements et personnes** : démonstratifs dans l’échange (D), tanwin (B). **Dans le quartier** : lieu dans une phrase (H), dictée de mot (E). |
| 4P | **Le corps et les gestes** : consigne entendue (C), duel (F). **Le temps et les saisons** : accord de l’adjectif (F), bulletin (H). **Le chemin de l’école** : agent et action (G), formuler un itinéraire (D). **Choisir un jeu** : question avec هل (D), préférence entendue (C). **Un petit récit au jardin** : ordonner les actions (I), légende écrite (L). |
| 5P | **Préparer un repas** : demande entendue et reformulée (C), phrase nominale/verbale (G). **Amis et émotions** : pronoms et adjectifs (F), négation (G). **Une journée bien remplie** : marques du présent (F), chronique en deux moments (L). **Au centre de soins** : indices entendus (C), ة/ت (E). **Deux livres, plusieurs histoires** : nombre et pluriel (F), recommandation écrite (L). |
| 6P | **Observer la nature** : repérage documentaire (H), lecture groupée (K). **Les métiers en action** : agent et objet (G), temps du verbe (F). **Organiser un jeu collectif** : règle entendue (C), notice (L). **Se repérer en ville** : lire une information avec moins de signes (H), hamza initiale (E). **Le journal de classe** : titre fidèle (I), compte rendu (L). |
| 7P | **L’entraide et les émotions** : inférence avec deux indices (J), reformulation et proposition (D). **Comprendre l’eau au quotidien** : cause et conséquence (J), explication écrite (L). **Raconter un incident** : anaphore (G), négation du passé (F). **Lire un avis ou une annonce** : fait et avis (J), invitation (L). **Proposer un jardin pour la classe** : argument oral (D), accord (F). **Réviser puis publier** : ponctuation (E), résumé (I). |
| 8P | **Choisir et vérifier sa lecture** : lecture d’un mot ambigu en contexte (J), inférence justifiée (J). **Comparer deux informations** : dates et consignes (H), message correctif (L). **Préciser les liens dans un texte** : relatif (G), pronom ambigu (G). **Préparer un débat** : positions entendues (C), réponse concessive (D). **Réviser une version** : hamza finale (E), connecteurs (G). **Un texte pour un vrai lecteur** : synthèse de deux avis (I), proposition révisée (L). |

Les **72 identifiants** désignent 72 objectifs de leçon traçables. À la granularité ci-dessus, leurs preuves se regroupent en **12 familles**. La formulation des cibles est souvent différente, mais « comprendre une consigne » revient avec des stimuli différents en 4P et 6P et « rédiger pour un lecteur » se décline en légende, notice, invitation et proposition. La seconde série montre une progression de genre et d’autonomie crédible. Elle ne représente pas quatre nouveaux mécanismes. Inversement, l’assemblage syllabique, l’inférence justifiée et la prise de tour oral demandent bien des opérations différentes. Sous un QCM de reconnaissance ou une case adulte, ces opérations restent inégalement vérifiables.

## Ce qui varie et ce qui reste à différencier

| Dimension | Ce que montrent les données | Interprétation |
| --- | --- | --- |
| Vocabulaire et médias | Lots `mots` de 6 entrées en 3P–4P, 8 en 5P–8P. En 3P–8P, quatre phrases de lot `phrases` par niveau, sans audio de phrase. Les mêmes manifestes et packs lexicaux sont réutilisés. Les audios des exercices annuels couvrent 18 identifiants par niveaux additionnés (14 en 2P, 4 en 3P), soit 15 identifiants uniques après déduplication. | Un changement de lot prouve une variation de contenu. Il ne prouve ni évolution de méthode ni progression hors écran. |
| Complexité des textes | Maximum approximatif de mots dans un `textAr` d’item : **1, 3, 12, 6, 13, 15, 17** de 2P à 8P. Dans les scripts d’écoute : **1, 1, 8, 8, 7, 7, 16**. Une unité est comptée à partir d’une suite de lettres arabes et signes, sans segmentation des clitiques. Les `modelAr` culminent à 23 mots en 8P, hors planches alphabétiques. | Sur ces échantillons, la longueur n’augmente pas chaque année. Le progrès tient aussi à la vocalisation, à la densité des reprises et à la relation entre deux énoncés. Un texte de quelques lignes reste un support de microtâche. |
| Difficulté linguistique | Voyelles courtes, longueur, soukoun/chadda et modèles vocalisés au début. Vocalisation réduite et lecture par contexte en haut du parcours. En 8P, comparer deux avis ou lever une ambiguïté lexicale. | Progrès réel des contenus. Absence d’une calibration expérimentale du passage entre deux niveaux et de véritables séries graduées de textes. |
| Méthodes | Tous les niveaux ont un modèle, une tâche de pratique, un contrôle, un conseil de révision et un bilan. Les consignes recommandent parfois cartes, lecture en plusieurs passes, jeu de rôle ou plan de texte. | Diversité documentaire de méthodes à la maison, mais mêmes gestes au sein du lecteur annuel. Il n’exécute pas lui-même ces scénarios guidés. |
| Ateliers | 2P : abécédaire, QCM syllabes/formes, ordre alphabétique, assemblage, deux ardoises, deux appariements, dessin, nombres et vocal. 3P : les six ateliers communs et `syllabes` (tracé guidé). 4P–8P : assemblage, mémo, copie de mot, dictée de mot, copie de phrase, lecture de phrase. La lecture a un plafond de prise de 9 s en 3P–4P et 12 s en 5P–8P. | Trois variantes annuelles d’usage ne deviennent pas des outils en changeant les textes. Les liens d’atelier diminuent de 7 en 2P à 0 en 7P–8P, au moment où les productions deviennent plus complexes. |
| Dépendance à l’accompagnant | 26 des 49 écoutes annuelles demandent un lecteur adulte, dont **25 sur 25 en 4P–8P**. Les 77 observations peuvent relever d’un adulte et ne produisent ni texte ni audio conservé par le parcours. | Progression des attentes de production, mais autonomie technique faible pour l’oral et l’écriture. Le fonctionnement du mode Live sur Redmi, confirmé par le pilote, concerne les fonctionnalités effectivement présentes. |
| Égalité des preuves | 72 références en lien structurel avec une compétence, 72 repères formatifs présents, zéro `masteryCriteria` sur les 72 fiches annuelles. La progression annuelle enregistre le bilan réussi comme étape. | Les coches de parcours et les preuves de maîtrise sont deux usages distincts. Impossible de conclure à la maîtrise d’une famille après une seule réponse guidée. |

L’[inventaire par identifiant du POC](../curriculum-poc/CURRICULUM-TRACEABILITY-MATRIX.md) et [l’inventaire des supports](../curriculum-poc/CURRICULUM-ASSET-GAP-ANALYSIS.md) complètent les tables. Les différences d’interaction ont été mesurées indépendamment des thèmes et du vocabulaire.
