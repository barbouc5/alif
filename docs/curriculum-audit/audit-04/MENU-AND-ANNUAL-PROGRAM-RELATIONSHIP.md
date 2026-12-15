# Menus et Mon programme

## Ce qu’organise Mon programme

Le bouton d’accueil ouvre le programme annuel du niveau. Il affiche le diagnostic, les unités, les repères réussis et le bilan final. Chaque unité présente son objectif, deux séquences et un bilan. Chaque leçon présente un modèle, l’entraînement, une évaluation formative, une reprise ou une remédiation et, selon les données, des ateliers liés. Les semaines sont stockées dans le JSON et le lecteur ne s’en sert pas pour verrouiller des contenus. Toutes les leçons ci-dessous sont visibles par ce parcours. **Menu** indique une des six leçons à accès direct. Les ateliers peuvent aussi être rejoints depuis le hub « Les ateliers ». [Entrée d’accueil](../../../src/components/HomeView.tsx#L206) · [Lecteur et bilans](../../../src/components/AnnualProgramPage.tsx#L126).

| 3P · unité et bilan | Première leçon et compétence | Deuxième leçon et compétence | Support, évaluation et ateliers |
|---|---|---|---|
| De la syllabe à la maison · 6 sem. · `maison-bilan` 2/2 | **Menu** `courtes-longues` · Distinguer bref/long et fusionner. | `soukoune` · Fermer une syllabe, `بَتْ`. | Discrimination, fusion, réponse écrite et lecture observée ; studio syllabique et ardoise de tracé. Le soukoune est travaillé en choix et via l’atelier d’assemblage. |
| Au marché · 6 sem. · `marche-bilan` 2/2 | **Menu** `liaison` · Repérer où la liaison s’arrête. | `chadda` · Entendre la consonne doublée. | Carottes, maison, porte et crayon ; assemblage, copie, mémoire et lecture observée. Pour la chadda, audio de « pomme » en pratique et repérage visuel dans `سُكَّر` au formatif. |
| Vêtements et personnes · 6 sem. · `vetements-bilan` 2/2 | `demonstratifs` · Montrer et nommer. | `tanwin` · Lire les marques `ـٌ`, `ـً`, `ـٍ`. | Énoncés de vêtements, choix puis prise de parole observée pour les démonstratifs. Repérage visuel des marques pour le tanwin. Aucun atelier lié. |
| Dans le quartier · 7 sem. · `quartier-bilan` 2/2 | `locatif` · Localiser l’animal dans une phrase. | **Menu** `ecriture` · Écouter et écrire un mot. | Animaux et lieux en choix, avec copie de phrases et studio. Pour la dictée : clips, réponse courte, ardoise en option et nouvelle dictée au formatif. |

[Unités 3P](../../../src/curriculum/levels/3p/curriculum.json#L561) · [Diagnostic et bilan final 3P](../../../src/curriculum/levels/3p/curriculum.json#L1343).

| 6P · unité et bilan | Première leçon et compétence | Deuxième leçon et compétence | Support, évaluation et ateliers |
|---|---|---|---|
| Observer la nature · 5 sem. · `nature-bilan` 2/2 | **Menu** `documentaire` · Repérer une information et la justifier. | `lecture-fluide` · Lire par groupes de sens. | Jardin et affiche, détail et indice corrigés, justification observée. Lecture de phrases sur les abeilles et observation du groupement. Les deux leçons proposent `lire`. |
| Les métiers en action · 5 sem. · `metiers-bilan-v2` 3/3 | `agent` · Trouver l’agent et l’objet. | **Menu** `temps` · Transformer le temps et accorder le nom et l’adjectif au duel. | Phrases de métiers en choix, puis jardin et affiche pour tuiles et réponses écrites. Trois compétences distinctes au bilan d’unité. |
| Organiser un jeu collectif · 5 sem. · `sport-bilan` 2/2 | `regle` · Identifier la règle entendue. | `notice` · Écrire une règle jouable. | L’adulte lit les consignes de ballon. La notice demande d’écrire deux actions et une observation ; le bilan propose aussi des tuiles à ordonner. Aucun atelier lié. |
| Se repérer en ville · 5 sem. · `ville-bilan` 2/2 | `voyelles-contexte` · Relire sans tous les signes. | `hamza` · Observer l’alif initial. | Contexte du marché et de la ville, compréhension en choix. Repérage de la hamza en choix ; atelier de dictée rattaché, avec lot lexical général du niveau. |
| Le journal de classe · 5 sem. · `journal-bilan` 2/2 | `idee` · Choisir un titre fidèle. | **Menu** `paragraphe` · Rédiger et réviser un compte rendu. | Cour d’école et bibliothèque pour le titre. Jardin et coin lecture pour plan, brouillon et relecture observée. Atelier de copie de phrases lié à `paragraphe`. |

[Unités 6P](../../../src/curriculum/levels/6p/curriculum.json#L504) · [Diagnostic et bilan final 6P](../../../src/curriculum/levels/6p/curriculum.json#L1444).

### Couverture mesurée

| Mesure | 3P | 6P |
|---|---:|---:|
| Unités · séquences · leçons | 4 · 8 · 8 | 5 · 10 · 10 |
| Leçons directement ciblées par un menu | 3/8 | 3/10 |
| Leçons accessibles comme leçons par Mon programme hors menu direct | 5/8 | 7/10 |
| Compétences qui disposent d’une tâche dans les leçons directement ciblées | 3/8 | 4/11 |
| Tâches dans les leçons ciblées, entraînements et formatifs | 14 | 14 |
| Tâches annuelles, bilans et diagnostic inclus | 37 | 44 |
| Évaluations annuelles, diagnostic inclus | 14 | 17 |
| Supports annuels nommés | 9 | 6 |
| Ateliers déclarés · distincts liés à une leçon · distincts liés à une leçon de menu | 8 · 8 · 6 | 6 · 3 · 2 |

Le comptage des compétences suit les `competencyId` distincts des tâches. Les ateliers n’entrent pas dans le nombre de tâches. En 3P, le studio de phrases `lire` et `copier-phrases` sont attachés à `locatif`, qui est hors menu direct. En 6P, `dictee` est liée à `hamza`. `construire`, `memoriser` et `copier-mots` 6P restent au hub. Le diagnostic couvre deux tâches par niveau. Le bilan final couvre trois tâches par niveau. Les bilans d’unités et de leçons restent nécessaires pour lire la couverture globale. Le rapport annuel confirme la maîtrise avec deux tâches distinctes réussies sans aide et au moins une tâche déclarée `evidenceRole: transfer`. Seules les 3 compétences directement travaillées en menu 3P et les 4 du menu 6P ont actuellement ce marqueur dans leurs tâches. Pour les 5 autres en 3P et les 7 autres en 6P, les réponses peuvent alimenter le suivi sans atteindre le statut « maîtrisée » avec cette règle. L’accès élargi doit donc afficher les repères réels et signaler les preuves de transfert à préparer. [Règle de maîtrise](../../../src/curriculum/progressionService.ts#L708). En 6P, le temps et l’accord sont évalués en leçon et en unité, et n’entrent pas dans les trois items du bilan final.

## Vocabulaire opérationnel

| Concept | Relation actuellement implémentée | Relation pédagogique cible |
|---|---|---|
| Niveau scolaire | `metadata.id` charge un curriculum et isole ses résultats. | Adapter l’offre à l’élève de ce niveau, avec ses prérequis et ses acquis. |
| Programme annuel | `annualPlan` imbrique unités, séquences, leçons, diagnostic et bilans. | Ordonner le travail guidé et les évaluations successives. |
| Unité | Un objectif, un nombre de semaines indicatif, des séquences et un bilan. | Situer une leçon dans une étape du parcours et garder une adresse stable. |
| Thématique | Contexte exprimé par les textes, lots et titres. Le champ `themes` encode la navigation. | Rendre sélectionnable un contexte partagé lorsque ce choix aide l’enfant. |
| Compétence | `competencies[].id` et objectif attendu. Les tâches ont un `competencyId` ; la compétence peut aussi référencer des ateliers. | Recevoir des preuves sur ce que sait faire l’enfant. |
| Domaine pédagogique | `lesson.domains`, étiquettes comme lecture, grammaire, écriture. | Servir à l’analyse et éventuellement au regroupement éditorial. Une leçon peut toucher plusieurs domaines. |
| Menu | Carte et dock issus de `themes[]`, avec une destination. | Un espace qui propose plusieurs notions cohérentes autour d’une intention d’apprentissage. |
| Notion | Pas d’entité dédiée. On la lit dans le titre, l’objectif ou le modèle de la leçon. | Une carte intelligible pour l’enfant, p. ex. « Fermer une syllabe », qui référence une leçon existante. |
| Leçon | Modèle et consigne, entraînements, remédiation, formatif et liens d’ateliers. | Définition commune aux parcours annuel et par compétence. |
| Support pédagogique | Texte, mots, image ou audio réutilisable via `supportRef` ; certains modèles et textes restent en ligne dans les tâches. | Rester unique lorsqu’il sert à plusieurs compétences. |
| Activité | Le mot recouvre les tâches annuelles et les instances `activities[]` d’ateliers. | Présenter ce que fait l’enfant en nommant le geste, p. ex. « Citer un indice ». |
| Outil pédagogique | Moteur réutilisable, lié par `toolId` aux ateliers ; interactions des tâches intégrées au lecteur. | Appliquer le geste et ses règles selon les données de l’activité. |
| Évaluation | Liste de tâches, correction ou observation et seuil de réussite. | Prélever la preuve visée, avec analyse du niveau d’aide et un contexte inédit quand le transfert est demandé. |
| Preuve d’apprentissage | Événement de réponse par niveau et tâche, ou résultat d’atelier. Le bilan validé est un repère, conservé à part. | Alimenter un suivi commun. Ouvrir un contenu ou y participer ne confirme pas sa maîtrise. |

[Structure des types annuels](../../../src/curriculum/annualPlan.ts#L22) · [Catégorie et cible de thème](../../../src/curriculum/types.ts#L419) · [Rapport de compétences](../../../src/curriculum/progressionService.ts#L670).

## Deux parcours, une leçon

```mermaid
flowchart TD
  A[Accueil ou dock] --> M[Menu pédagogique]
  A --> P[Mon programme]
  M --> N[Notion ou contexte au choix]
  P --> U[Unité dans l’ordre annuel]
  N --> L[Même leçon et même identifiant]
  U --> L
  L --> T[Tâche ou atelier référencé]
  T --> E[Réponse et preuve]
  L --> B[Même évaluation de leçon]
```

Le parcours guidé existe. Le menu actuel rejoint déjà la même leçon, en sautant directement à `L`. Il manque l’écran `N`. Les deux entrées ne dupliquent donc pas les données. Une nouvelle tentative distincte reste possible. Les repères validés sont dédupliqués par ID d’évaluation et les brouillons sont conservés par ID de tâche. Le rapport de compétences exploite les preuves par tâche, y compris lorsqu’une compétence annuelle n’a pas d’atelier associé. Une évaluation avec une tâche passée ou terminée sans évaluation ne valide pas le repère, même si le nombre de réponses correctes atteint son seuil. C’est particulièrement visible lorsqu’un formatif inclut une observation qui demande un adulte. [Clés et condition de validation](../../../src/components/AnnualProgramPage.tsx#L65) · [Conservation des écrits](../../../src/context/progressStorage.ts#L1187).
