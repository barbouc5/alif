# Architecture cible · choisir, apprendre, revenir

## Décision proposée

Un niveau actif, une barre et une seule pile de visites. L’enfant choisit sa destination sur une carte et retrouve cette carte avec Retour. Les commandes nécessaires à l’exercice restent à côté du contenu. L’accueil conserve seulement l’icône Alif à gauche. Ailleurs, le bouton Alif ouvre les destinations de niveau, sans liste d’unités, d’activités ou de leçons.

| Type | Ce que l’enfant cherche | Structure | Sortie |
|---|---|---|---|
| A · Accueil | Où commencer ou reprendre | Barre historique, profil, Fennec et rang, niveau, bandeau Continuer, grille de rubriques illustrées | B, C ou D suivant la cible. Pas de carte Accueil. |
| B · Menu | Quelle unité, quel projet ou quel atelier | Contexte de niveau, titre, invitation, grandes cartes, quantité et progression justifiée | C pour un ensemble, D pour une activité. Diagnostic et bilan du niveau sous les unités. |
| C · Unité ou collection | Quelle leçon, idée, thématique ou activité | Même grille, numéro si ordre, filtre facultatif, état réel, bilan d’unité éventuel | D, avec retour au déclencheur exact. |
| D · Pédagogie | Que dois-je faire maintenant | Titre unique, contexte court, avatar compact, phases valides, support et action, retour au modèle, résultat | Précédent/Suivant à l’intérieur, Retour/Accueil entre pages. |

Le type suit la fonction. Une famille de jeux qui ne contient que des jeux mène directement à D depuis sa grille. Une destination unique se lance sans grille vide de sens. Une unité mono-leçon qui offre aussi un objectif, un choix de reprise ou un bilan a plusieurs actions et peut conserver C. Aucun emplacement vide pour un programme absent.

## Deux chemins vers la même ressource

```text
A 6P → B Mon programme → C Le coin lecture → D coin-indice → indice
A 6P → C Je lis et je vérifie → filtre Le coin lecture → D coin-indice / indice
A 6P → Continuer → D dernière étape annuelle valide
```

La première voie propose l’ordre du programme, la deuxième explique ou entraîne une compétence précise. Les deux référencent les mêmes supports, tâches et évaluations. Le retour de la première restaure l’unité, celui de la deuxième la collection filtrée, celui de la troisième l’accueil effectivement visité. Une destination lancée par le menu hors accueil place la page courante sous la nouvelle. Fermer le panneau ne change pas de page.

## Répartition des responsabilités

| Existant à conserver | Responsabilité proposée pour une intégration ultérieure |
|---|---|
| `CurriculumProvider`, validation Studio, `navigationConfig`, `annualCollections`, résolveur de lancement | Fournir les destinations autorisées, leur ordre, les liens de contenu, modes et difficultés. Appliquer le filtre du niveau avant de compter les choix. |
| `AppShell` et fournisseurs de préférences | Gérer une pile de visites, le niveau, les panneaux et une seule instance de la barre. Distinguer l’état audio demandé et le service réellement disponible. |
| `BottomPedagogicalNav` en cartes et `HomeView` | Extraire ultérieurement une présentation de grille réutilisable pour A/B/C, avec la même cible entière et le même vocabulaire. Garder le dock 1P sous réserve de décision. |
| `GlobalNavigation` et `SlidingPanel` | Raccourcis de niveau, fermeture et restitution du focus. Retirer les détails annuels après parité sur B/C. Garder À propos dans l’icône d’accueil et les réglages. |
| `AnnualProgramPage` et `AnnualCollectionContents` | Exposer les projections programme, unité, collection. Préserver objectifs, ordre des séquences, repères, états, filtres et informations adultes. |
| `LearningPage`, `AnnualLearningPresentation`, `AnnualTaskPanel` | Héberger D, les étapes, les exemples et les preuves pédagogiques. Éviter de confier la pile aux lecteurs individuels. |
| `ActivityStage`, `LearningInteractionHost`, `PracticeActivity` et moteurs | Fournir contenu, options et événements d’atelier. Le choix de l’instance passe sur B/C. Les réglages d’une tâche restent dans D. |
| `ProgressContext`, `progressStorage`, `progressionService` | Conserver l’autorité sur les acquis, les tentatives, les récompenses et les brouillons. La pile ne porte que des références. |
| Superviseur, `FennecHead`, `LearningNotification` | Un avatar selon les préférences, pas de doublon avec son ancre. Aide rappelable, priorités audio et récompenses. |

La navigation annuelle détaillée sort du panneau global. L’entrée « Parcours thématiques » des réglages peut devenir un renvoi explicite vers Mon programme quand un plan existe. La salle et les groupes d’écriture ou de lecture continuent de référencer les mêmes instances. L’indexation transversale reste utile si l’enfant reconnaît un atelier par son nom. Tester sa compréhension en 4P, 5P, 7P et 8P.

## Arbitrages du pilote

1. **1P**. Recommandation de geler le parcours livré. Tester la variante à cartes seule, sans retirer le dock historique avant accord spécifique.
2. **Reprise**. En l’absence d’interruption, proposer le premier apprentissage réel, comme dans la référence. Lors d’un lancement direct, Retour retrouve la page de départ. La maquette propose aussi « Voir les leçons » depuis le bilan.
3. **Progrès**. Recommander le nombre de bilans de leçon réussis rapporté aux leçons de l’unité. Conserver séparément les repères du niveau et la maîtrise par compétence. Aucun point d’exercice supplémentaire à introduire en production sans règle existante.
4. **Espace réduit**. Garder Retour et Accueil ancrés et autoriser le défilement des commandes d’étape avec le contenu. Confirmer sur appareils la lecture des phases et la saisie à 320 px de large.

[Contrat de navigation](UNIVERSAL-NAVIGATION-CONTRACT.md) · [Modèles](SCREEN-TEMPLATES-SPECIFICATION.md) · [Différences entre niveaux](LEVELS-1P-8P-NAVIGATION-MAPPING.md)
