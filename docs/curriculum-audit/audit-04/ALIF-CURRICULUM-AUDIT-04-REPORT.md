# AUDIT-04 · Menus, thématiques et programme annuel

**Le lien existe dans les données, mais il est peu visible pour l’enfant.** Chacune des six entrées porte le nom d’une famille d’apprentissages et ouvre immédiatement une seule leçon. Le titre du menu est alors remplacé par celui de la leçon, et aucun écran ne montre les autres notions de la famille. Les thèmes apparaissent sous trois formes dispersées : titres d’unités dans **Mon programme**, situations dans les exercices et titres de lots dans les outils. Ainsi, l’enfant peut travailler le jardin en lecture, en grammaire et en rédaction sans voir que cette situation relie ses trois menus.

**Décision proposée.** Conserver les six menus. Donner à chacun une page de choix courte qui référence les leçons existantes et montre leur rattachement à Mon programme. Commencer par ouvrir les notions ; ajouter un choix thématique à certains menus seulement si plusieurs contextes réels aident l’enfant à choisir.

| Dimension | Livraison testée | Cible proposée |
|---|---|---|
| Menu | Nom pédagogique, carte et dock ; ouverture immédiate d’une leçon. | Intention visible, notions ordonnées et reprise à portée de main. La leçon et les outils gardent le même cadre. |
| Programme annuel | 4 unités et 8 leçons en 3P ; 5 unités et 10 leçons en 6P. | Même ordre et mêmes bilans. Le rattachement d’une notion au programme devient visible. |
| Couverture des accès directs | 3 leçons sur 8 en 3P et 3 sur 10 en 6P. Ces leçons contiennent des tâches pour 3 compétences sur 8 et 4 sur 11 respectivement. | Sélection éditoriale de leçons déjà livrées pour couvrir une famille de gestes. Les leçons à vocation distincte gardent l’entrée guidée. |
| Thématiques | Situations déjà réutilisées et parfois partagées. Aucun choix de contexte dans les menus. | Contexte affiché au niveau de la notion. Filtre facultatif seulement lorsqu’il évite un parcours ou distingue réellement des exemples. |
| Évaluation | Même leçon, mêmes tâches et mêmes preuves depuis les deux accès. Certains bilans d’unité et de niveau réemploient à l’identique un exemple. | Même identité de preuve quel que soit l’accès. En élargissant les menus, afficher l’état constaté : 5 compétences 3P et 7 compétences 6P disposent de tâches mais d’aucun item qui déclare le transfert nécessaire à la maîtrise. |

[Inventaire des menus](CURRENT-MENU-CONTENT-INVENTORY.md) · [Unités et comptage](MENU-AND-ANNUAL-PROGRAM-RELATIONSHIP.md) · [Réemploi thématique et doublons](CURRICULUM-THEMATIC-STRUCTURE-AUDIT.md).

## Menus et contenus retenus

| Niveau | Menu | Contenus directement ouvrables après ajout de la liste | Priorité pédagogique après cette première étape |
|---|---|---|---|
| 3P | Lire les syllabes | Voyelles brèves et longues, soukoune, chadda, tanwin. | Faire lire une syllabe ou un mot inédit, avec un geste de fusion distinct du choix visuel. |
| 3P | Fabriquer des mots | Assemblage, lecture et liaisons, avec reprise de la syllabe fermée. | Enrichir l’échantillon de mots inédits avec et sans coupure de liaison. |
| 3P | Écouter et écrire | Mot entendu, préparation de la consonne doublée, copie et tracé liés à la leçon. | Qualifier l’accès à l’ardoise sur Redmi et distinguer les réussites en copie, en dictée et en production manuscrite. |
| 6P | Lire et vérifier | Passage et indices, titre fidèle, voyelles sélectives, lecture par groupes. | Ajouter une preuve de compréhension du vocabulaire et une reformulation hors modèle. |
| 6P | Transformer une phrase | Agent et objet, temps verbal et accord au duel. | Calibrer les pronoms et les transformations supplémentaires à partir de productions réelles. |
| 6P | Rédiger et relire | Compte rendu avec brouillon, notice accompagnée, orthographe de l’alif initial en appui. | Appliquer le cycle d’écriture à la notice puis l’étendre à un autre genre court. |

Les adaptations suivent les références marocaines et jordaniennes déjà étudiées et les repères de langue supplémentaire, sans équivalence automatique entre années scolaires. [Progression et pages sources par menu](PEDAGOGICAL-MENU-CONTENT-TARGET-3P-6P.md) · [Six maquettes de pages](MENU-CONTENT-UX-WIREFRAMES.md).

## Contrat et Curriculum Studio

La cible `annual-lesson` répond exactement au besoin d’ouvrir une leçon par ID. Sa forme, le résolveur et le validateur ne portent aucune association à plusieurs leçons. Les catégories d’ateliers peuvent grouper plusieurs instances, mais elles ne peuvent pas les remplacer par une liste de leçons. `domains` est une propriété de la leçon. Un filtrage automatique par domaine mêlerait des usages différents, par exemple la prononciation de la chadda et l’écriture de la même consonne. [Types de navigation](../../../src/curriculum/types.ts#L397) · [Validation de la cible](../../../src/curriculum/curriculumValidator.ts#L687) · [Contrôle des références au niveau](../../../src/curriculum/curriculumValidator.ts#L2459).

| Solution | Ce qu’elle permet | Limite ou coût |
|---|---|---|
| Configuration v1 | Décrire plus clairement chaque raccourci, choisir sa leçon de départ et l’enrichir avec les tâches, supports et ateliers déjà admis. | Une seule leçon par entrée. Mettre toute une famille dans sa suite de tâches brouille les notions et fusionne leur bilan. Les groupes d’ateliers ne sont pas une liste annuelle. |
| **Extension ciblée proposée** | Ajouter une destination `annual-collection` avec une liste ordonnée de `lessonIds` locaux. Réutiliser le titre et la description du menu, résoudre les mêmes leçons et ouvrir le lecteur actuel. | Ajouter le type, son contrôle, la résolution déclarative et une page de choix générique. L’édition Studio doit préserver les références et l’ordre. |
| Index thématique facultatif | Rendre consultables les contextes de pratique, par exemple `jardin-ecole` comme contexte de lecture, langue et rédaction. | Ajouter un catalogue de contextes avec IDs et liens explicites aux supports ou aux tâches qui n’ont pas de support. Nécessaire seulement pour proposer de vrais filtres. Aucun catalogue de tâches parallèle. |

Exemple de forme à examiner, avec des identifiants effectivement présents en 6P :

```json
{
  "kind": "annual-collection",
  "lessonIds": ["documentaire", "idee", "voyelles-contexte", "lecture-fluide"]
}
```

La validation refuserait une liste vide, un doublon et une absence de leçon dans le niveau actif. Deux menus peuvent référencer le même ID. Une collection référence des leçons, sans chaîne de destinations à résoudre. Les cibles historiques, dont `annual-lesson`, gardent leur comportement. La compatibilité va des anciens programmes vers le futur lecteur. L’export d’une collection devra indiquer la version d’Alif capable de la lire. Retour depuis une leçon vers la collection, ou vers l’unité lorsqu’elle a été ouverte dans Mon programme. Les IDs de tâche, d’évaluation et de brouillon sont conservés dans les deux chemins.

**Studio.** Le contrat et les tests locaux savent déjà éditer ou transporter les niveaux, catégories, leçons, compétences, supports, ateliers, évaluations et paramètres d’interaction. Le validateur local qualifie l’import des formes prises en charge. L’organisation par notions demanderait la nouvelle destination et un sélecteur ordonné de leçons du niveau. L’index thématique demanderait un éditeur de références et une prévisualisation de l’association. Aucun accès à une instance indépendante n’a été utilisé. Après autorisation, qualifier import → modification de l’ordre → export → comparaison des IDs → import Alif ; rejouer le même bilan depuis les deux entrées et vérifier un export historique. [Intégration locale et protocole Studio existant](../../curriculum-impl-03/CURRICULUM-CONTRACT-AND-STUDIO-CHANGES.md).

## Vérifications et décision du pilote

Sur la branche `work/alif-curriculum-impl-03`, l’audit reprend `0e15c0f` comme point de lecture. Les 22 cas des suites `annual-capabilities`, `annual-competency-evidence`, `navigation-hierarchy` et `curriculum-import` ont réussi. `npm run verify:curriculum` a validé les huit programmes. Ces tests vérifient l’existant. La proposition de collection et les maquettes sont des documents de conception.

La recette Redmi du pilote valide les pages principales, le clavier arabe intégré et les diacritiques. L’accessibilité et l’usage de l’ardoise sur l’appareil restent à vérifier. Cet audit ajoute six documents, sans nouvel APK et sans modification des programmes, du niveau 1, des médias, des acquis ou des modes d’exécution.

Le pilote peut valider le périmètre initial des collections et l’ordre des notions d’après les maquettes. Le choix de rendre les contextes filtrables peut être différé. La prochaine recette devra montrer qu’un enfant peut choisir une deuxième notion depuis le même menu, atteindre ensuite la même leçon par Mon programme et observer le même résultat dans les deux parcours.
