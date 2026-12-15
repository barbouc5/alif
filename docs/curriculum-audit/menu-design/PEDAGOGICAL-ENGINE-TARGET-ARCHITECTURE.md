# Architecture pédagogique cible et options

Le moteur se choisit d’après le geste à entraîner, la réponse attendue et le niveau d’aide. Le lecteur annuel assemble les tâches et les observations. Les ateliers historiques gardent leurs contrôles spécialisés. Les deux points d’entrée convergent vers une preuve qui identifie le niveau et la compétence. Le résolveur de ressources fournit la disponibilité et une alternative de mode. [Convergence des preuves](ANNUAL-COMPETENCY-PROGRESSION-DESIGN.md).

```mermaid
flowchart LR
  S[Curriculum Studio ou édition JSON] --> V[Validation et chargement par niveau]
  V --> L[Menu et leçon]
  L --> U[Support partagé et tâche]
  U --> E[Lecteur annuel ou atelier existant]
  U --> R[Ressource et disponibilité du mode]
  R --> E
  E --> P[Résultat par compétence]
  P --> F[Acquis et reprise]
```

| Option | Valeur et réutilisation | Coût, dépendances et risques | Rétrocompatibilité et qualification |
|---|---|---|---|
| **A · Composition actuelle** | Ateliers et modes ciblés, ordres annuels, contenus originaux, preuves observées par l’adulte. Teste le geste fondamental 3P et la justification/révision 6P. | Faible à modéré, surtout calibration, accessibilité et duplication temporaire du passage dans un item. Dépend d’audios exacts ou d’un adulte. | Contrat v1, lots et IDs contrôlés. Vérifier Redmi, web et modes existants. Niveau 1, données d’acquis et médias restent hors périmètre. |
| **B1 · Support et questions** | Support référencé, groupe ordonné de tâches, accès au même passage et à la même grille depuis plusieurs contextes. Réutilise lecteur et rendu RTL. | Moyen. Dépend d’un besoin démontré de relecture du support et d’un contrat annoncé. Sur petits écrans éviter deux zones qui défilent et le stockage dupliqué de contenus. | Champs facultatifs, modèles historiques possibles. Cas incompatibles repérés au validateur. Vérifier rendu, retour au passage, profils Fire et données v1 historiques. |
| **B2 · Réponse, correction et preuve** | Contrôle court commun pour dictée ciblée, accord, temps, réponse de sens bornée et transfert. Sépare résultats, aides et incidents. Un lien de reprise par compétence suffit au départ. | Moyen. Clavier RTL, variantes, normalisation et qualification de l’héritage de progression. Peut découpler la preuve des trois formats existants pour traiter plus tôt la progression. | Opt-in par item, aucune conversion rétroactive de coche annuelle en maîtrise. Tester normalisation, interruption, relecture du niveau 1 et fonctionnement hors réseau. |
| **C · Rédiger, réviser et dialoguer** | Étapes de brouillon et relecture explicites. Dialogue à tours conditionnel, avec rôle, intention et contrôle de l’échange. Les grilles existantes restent utilisables. | Moyen à élevé. États de pause/reprise, coût de maintenance et Live, consentement et clavier sur appareils modestes. Dépend de l’écart observé lors de la recette et d’une validation propre. | Stockage borné et local si brouillon retenu. Courtes étapes compatibles avec la mémoire cible. Qualifier interruption, alternatives accompagnées, perte réseau et non-régression avant publication. |

## Premiers arbitrages après POC-03

- Support et groupe peuvent rester dans le lecteur annuel. Une tâche annote `supportRef` facultatif et le groupe conserve l’ordre déclaratif. Chaque référence est stable et résolue dans le niveau actif.
- Élargir la réponse courte d’abord sur des corrections explicables. La politique déclare si marques vocaliques, ponctuation et variantes comptent. Tester `بَاب` versus `بَابٌ` selon l’objectif et `بَاب` versus `بَار` dans tous les cas où une lettre est évaluée. L’équivalence Unicode et le traitement des espaces servent au clavier. La suppression automatique de signes pourrait masquer une différence attendue.
- Pour analyse et grammaire, utiliser les mêmes contrôles d’ordre, de sélection d’indice et de saisie courte. La morphologie simple n’exige pas un moteur séparé. Un moteur spécialisé éventuel répondrait à un besoin prouvé, par exemple état conversationnel, contraintes et retour d’un échange à plusieurs tours.
- Proposer l’interface à deux entrées uniquement quand elle ouvre la même ressource et la même activité ou un exercice explicitement équivalent. Garder un retour vers le contexte d’origine et une reprise sans double enregistrement.
- Conserver les media IDs existants. En Local, résoudre le contenu statique et embarqué. En Live, rechercher la ressource compatible avant génération autorisée et conserver les objets dynamiques dans le périmètre du cache qualifié.

Options B et C sont des conceptions qui nécessitent une autorisation distincte. [Projection Studio et contrat](CURRICULUM-STUDIO-MENU-DESIGN.md) · [Feuille de route](CURRICULUM-EVOLUTION-ROADMAP-V2.md).
