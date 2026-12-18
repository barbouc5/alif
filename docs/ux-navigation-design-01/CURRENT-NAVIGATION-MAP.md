# Cartographie de la navigation actuelle

Référence applicative `715c8f3`, livraison FIX-02, tête documentaire `f831a76`. Le navigateur affiche des états React, sans URL par leçon. Le schéma décrit les chemins réels. Les numéros renvoient aux familles de l’[audit](CURRENT-NAVIGATION-AUDIT.md).

```text
AppShell + fournisseurs de progression, interface, curriculum et superviseur
├─ En-tête partout → À propos, son, mode, réglages, quitter                 G
│  └─ Hors accueil → panneau Alif → accueil, programme si configuré, thèmes,
│     acquis, aide conditionnelle + arbre annuel si annualPage
├─ Accueil du niveau                                                       A
│  ├─ 1P → Jouer maintenant → Chasse aux Lettres
│  │      → Accueil / Abécédaire / Les chiffres / Dessiner / Test Vocal
│  │      → Mini-jeux → Chasse aux Lettres → Activités → 7 jeux
│  ├─ 2P, 4P, 5P, 7P, 8P → Mon programme XP → première fiche
│  ├─ 3P, 6P → Continuer → première position inachevée valide ou début
│  ├─ 3P à 8P → Les ateliers → Salle de jeux → instances                      H
│  ├─ 1P, 2P, 4P, 5P, 7P, 8P → thème → instance par défaut → alternatives    T
│  └─ 3P, 6P → collection → filtre éventuel → notion → étape partagée         C
├─ Programme annuel                                                        P
│  ├─ Index, atteint entre autres en remontant depuis l’unité
│  │  ├─ Prochain apprentissage si éligible / repères / pour l’adulte
│  │  ├─ Diagnostic ou bilan du niveau → questions → résultat
│  │  └─ Unité → séquences → leçons ou bilan d’unité
│  ├─ Fiche → modèle / réviser / pratique / activité liée / évaluation
│  ├─ Étapes → démonstrations → entraînements → récapitulatif
│  └─ Évaluation ou transfert → résultat → relecture / leçon suivante
├─ Moteurs en page, dont jeux et ardoise                                    T
│  └─ Options de la tâche, sélecteurs, essais, aide, fin de série
└─ Utilitaires, suivi, préférences, contenus vocaux et états de sortie        U
```

## Index exhaustifs à lire ensemble

1. [Matrice par niveau](NAVIGATION-MAP-1P-8P.md) pour les 29 rubriques hors Accueil, cibles initiales, 34 entrées de notions, filtres, 60 instances, moteurs, modes et difficultés, 37 unités, séquences, 83 leçons, 204 étapes et liaisons d’activités. Une même instance est comptée une fois par niveau. Une notion est un lien, plusieurs liens peuvent partager une leçon.
2. [Correspondance des tâches](TASKS-MAP.md) pour les 387 identifiants, types, supports, seuils et rattachements aux 155 évaluations, transferts et bilans compris. Les tâches de pratique sont indiquées sur la ligne de la leçon. Les codes communs à plusieurs niveaux se lisent avec leur niveau.
3. [Audit des écrans](CURRENT-NAVIGATION-AUDIT.md) pour la sémantique de chaque famille, ses commandes, ses titres et les règles de sortie héritées par les lignes des deux matrices.
4. [Mesures initiales](observations.json) et [nouveau relevé](preuves/inventaire.json) pour les textes, contrôles et identifiants observés. Les tableaux de commandes reflètent le DOM, qui peut conserver des éléments sous un panneau. Les captures font foi pour la simultanéité visuelle.

## Différences selon la provenance

| Origine et action | Destination effective | Retour actuel |
|---|---|---|
| Programme depuis Accueil ou Alif | Première leçon réelle, première étape si définie | Leçon → unité → index → fermeture. La destination d’entrée peut ainsi se trouver à plusieurs retours. |
| Continuer en 3P ou 6P | Première position admissible selon l’ordre des leçons | Même remontée structurelle. |
| Menu Alif ouvert dans l’annuel | Diagnostic, unité repliable, ouvrir l’unité, séquence repliable, leçon directe, activité, évaluation, transfert, bilans | Les choix annuels remplacent la localisation et peuvent abandonner la session de collection. Fermer seul rend le focus au déclencheur. |
| Unité → leçon | Fiche via `openLesson(item)`, sans étape passée | Unité. La même leçon par l’arbre reçoit sa première étape. |
| Collection → notion | Même leçon et étape désignée, contexte et filtre | Retour à la collection. En fin de démonstration, « Aux idées » y revient également. |
| Évaluation ouverte depuis une leçon | Exercice puis résultat | Quitte l’exercice ou le récapitulatif. Une relecture depuis le bilan dispose d’un retour dédié. |
| Activité liée lancée par l’annuel | Instance résolue avec repère annuel | Rouvre l’annuel si l’instance correspond encore. Sélectionner une autre activité peut perdre ce repère. |
| Salle de jeux → activité | Parent recalculé par appartenance à une catégorie | Avec catégorie, Accueil. Sans catégorie, Salle de jeux. |
| Activité → autre activité du même thème | Remplacement de l’instance | Pas de pile des instances. |
| Accueil via Alif | Section home, fermeture de l’annuel et remise à zéro de la sélection transitoire | Pas de retour vers l’activité par une pile applicative. |
| Niveau par le profil ou les réglages | Nouveau curriculum, remontage de la coque | Accueil du niveau choisi. |

**Cas du 1P.** Le programme scolaire est organisé en activités historiques. Aucun plan annuel ni parcours `learningPaths` n’est déclaré dans les huit JSON pour ce dernier mécanisme. Le code du panneau historique et du bandeau de parcours reste présent, hors graphe actif. Les branches pour `targetAnnualLocation` ne doivent pas être confondues avec les collections actuellement résolues.
