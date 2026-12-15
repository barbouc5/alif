# Audit de la structure thématique

Une thématique peut donner du sens à plusieurs apprentissages. En 6P, les enfants lisent pourquoi un pot a été déplacé, transforment une phrase sur le jardin et rédigent un compte rendu de la situation. Dans le programme livré, ce lien est inscrit dans les données et les consignes. L’enfant le découvre en ouvrant les exercices.

## Les quatre emplois actuels

| Donnée | Rôle réel | Ce que voit l’enfant |
|---|---|---|
| `themes[]` | Catégories de navigation. Leur configuration unifie carte, dock, ordre et destination. Dans les programmes examinés les libellés sont des intentions, p. ex. « Lire et vérifier ». | Les six entrées et leurs descriptions. Aucune liste de contextes issue de ce champ. |
| `annualPlan.units[]` | Ordre de progression, objectif, semaines indicatives, séquences et bilan. Les intitulés évoquent souvent un contexte. Une leçon appartient à une unité et peut utiliser des supports de plusieurs contextes. | Les intitulés « Au marché », « Observer la nature » ou « Le journal de classe » dans Mon programme. |
| `annualPlan.supports[]` et `resourceSets[]` | Les supports portent le stimulus annuel et les lots sélectionnent les ressources d’un atelier. Un même support peut être référencé par plusieurs tâches ; un même lot par plusieurs ateliers. Les deux listes sont indépendantes. | Un titre de texte, des mots ou des images à l’intérieur de l’exercice ; en atelier, les ressources de son lot. Aucun lien de navigation par contexte. |
| `enrichmentPolicy.targetThemes` | Chaînes utilisées comme indications pour l’enrichissement lexical, par exemple « Au marché » ou « Se repérer en ville ». Elles reprennent les intitulés d’unités en 3P et 6P, sans leur être reliées par ID. Les recommandations dérivées des catégories d’atelier ignorent nos six menus, dont `activityIds` est vide. | Elles peuvent influencer le vocabulaire généré dans un atelier admissible. Aucun choix de thème ne leur est associé dans l’interface. |

[Contrat des catégories et ressources](../../CURRICULUM_JSON_SCHEMA.md#L156) · [Politique d’enrichissement 3P](../../../src/curriculum/levels/3p/curriculum.json#L17) · [Assemblage du contexte pour le service](../../../src/curriculum/activityConfig.ts#L2490) · [Indications dans Gemini](../../../src/utils/firebaseAiService.ts#L1470).

## Exemples réellement mutualisés

| Contexte ou ressource | Usage dans les leçons ou ateliers | Ce que le réemploi établit |
|---|---|---|
| **La porte** · 3P · `mot-porte` | Quatre tâches dans trois leçons et trois menus. Fusion et lecture dans `courtes-longues`, repérage de la lettre de coupure dans `liaison`, dictée dans `ecriture`. | Une seule définition annuelle avec `بَاب` et `ar_word_sl_sw_ba_4`. Le rendu change selon l’objectif. En dictée, le son est accessible et le texte masqué avant réponse. |
| **La maison et les animaux** · 3P · lot atelier `mots` | `construire`, `memoriser`, `copier-mots` et `dictee` utilisent le même lot de six ressources. `maison-construction` utilise séparément `mot-maison` dans l’annuel. | Les lots et le catalogue statique se réutilisent déjà. Un thème choisi dans une page ne pourrait pas aujourd’hui reparamétrer ces ateliers. |
| **Le jardin de l’école** · 6P · `jardin-ecole` et `phrase-jardin` | Le passage est référencé par quatre tâches de compréhension et par la révision du compte rendu. L’exercice du présent utilise une phrase extraite via `phrase-jardin`. | Le passage est défini une fois pour cinq tâches et deux menus. La phrase a sa propre définition courte. Le JSON n’exprime pas sa filiation avec le passage. |
| **L’affiche du club** · 6P · `affiche-club`, `phrase-affiche`, `accord-affiche` | Le passage sert à deux questions de transfert. Deux phrases adaptées servent au présent et au duel. | Le vocabulaire et la situation circulent entre compréhension et langue. Les trois supports ont des IDs indépendants et aucun ID de contexte commun. |
| **La météo et la nature** · 6P · lot atelier `mots` | Lot des ateliers d’assemblage, d’association, de copie de mots et de dictée. Seule la dictée est rattachée à une leçon annuelle dans ce groupe, `hamza`, située dans « Se repérer en ville ». | Le titre d’un lot ne détermine ni le parcours annuel ni le contexte de la tâche. L’association serait à contrôler avant de présenter l’atelier comme une dictée ciblée sur la hamza. |

[Supports 3P](../../../src/curriculum/levels/3p/curriculum.json#L1424) · [Supports 6P](../../../src/curriculum/levels/6p/curriculum.json#L1526) · [Lecture du support avec la tâche](../../../src/components/AnnualProgramPage.tsx#L118) · [Masquage de la dictée](../../../src/components/AnnualTaskPanel.tsx#L166).

## Doublons et contextes peu exploités

- Les quatre paires d’items ci-dessous ont le même contenu sous deux IDs d’évaluation. Elles donnent au bilan final des exemples que l’enfant a pu voir au bilan d’unité. Conserver les historiques. Pour une recette de transfert, différencier les nouveaux stimuli ou désigner explicitement ces reprises comme consolidation. Ce risque vient des données, indépendamment des deux chemins vers une même leçon. Leurs IDs diffèrent et aucune de ces paires ne déclare `evidenceRole: transfer`.
- Le diagnostic 3P référence directement le même enregistrement de `بَاب` que le support `mot-porte`. Le média garde un seul ID, avec deux formes d’appel dans les données. Ce diagnostic classe l’identification du mot sous « Entendre la consonne doublée », alors que le mot est sans chadda. Il ne permet pas d’isoler la compétence annoncée. [Item de diagnostic](../../../src/curriculum/levels/3p/curriculum.json#L1360).
- En 6P, `voyelles-contexte` et `idee` répètent chacune la même chaîne arabe dans `modelAr` et dans la tâche d’entraînement. C’est une répétition de présentation qui peut rester utile. Une source partagée aurait un intérêt lors d’une prochaine révision éditoriale. La forme actuelle de `modelAr` est une chaîne, distincte de `supportRef`.
- Des intitulés correspondent au contexte du parcours annuel, avec des exemples en dehors de ce contexte. `liaison` est au marché et assemble aussi un mot de la maison. `temps` est dans les métiers et travaille le jardin et l’affiche. `paragraphe` est dans le journal et réemploie le jardin. Une unité n’est donc pas une étiquette thématique fiable à elle seule.

| Niveau | Items dupliqués entre unité et bilan final | Preuve |
|---|---|---|
| 3P | Voyelle longue et dictée de `كِتَاب` | [Voyelle unité et final](../../../src/curriculum/levels/3p/curriculum.json#L754), [bilan final](../../../src/curriculum/levels/3p/curriculum.json#L1397), [dictée unité](../../../src/curriculum/levels/3p/curriculum.json#L1326). |
| 6P | Lieu de vie de la grenouille et pause dans « Au printemps, les fleurs apparaissent… » | [Bilan de l’unité nature](../../../src/curriculum/levels/6p/curriculum.json#L695), [bilan final](../../../src/curriculum/levels/6p/curriculum.json#L1498). |

## Rendre les contextes navigables

Pour une première version, indiquer l’unité d’origine et les supports connus sur la carte de notion. Pour un réel filtre transversal, déclarer un contexte avec un ID stable et rattacher les supports de pratique à cet ID. Une phrase autonome peut partager l’ID du passage sans recopier son texte. Une tâche sans support peut déclarer le contexte si nécessaire. Un filtre change les cartes affichées. La leçon garde son ordre et ses évaluations ; les supports inédits restent réservés au bilan.

Ces métadonnées couvrent les usages Local et Live de la même manière. En Local, les textes, clips et lots restent embarqués. En Live, l’enrichissement conditionnel d’un atelier conserve sa propre configuration et son cache. La capacité de choisir « Jardin » ne suppose aucune génération de contenu ou d’audio.
