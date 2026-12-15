# ALIF-UX-ARCHITECTURE-01-FIX-02 — Rapport

## Résultat

La mission réduit le bloc principal des accueils, place les actions principales dans la grille de cartes et regroupe la navigation annuelle et globale dans le panneau Alif. Les écrans des huit niveaux conservent leurs destinations configurées. Les contenus pédagogiques et les programmes n'ont pas été modifiés.

## Changements

- Le profil Fennec, son rang et le sélecteur de niveau tiennent sur une ligne. Le sélecteur reste à côté du profil.
- Le bloc d'accueil ne s'étire plus pour remplir la hauteur disponible. La grille commence immédiatement après lui et les actions principales y utilisent les cartes communes.
- Une destination déjà représentée par une carte de menu n'est pas ajoutée une deuxième fois.
- « Mon programme » ouvre la première étape de la première leçon. « Continuer mon programme » reprend la première leçon inachevée ayant un point de reprise valide, avec l'étape enregistrée. Sans point valide, l'action revient à la première leçon.
- Dans un programme, le menu Alif affiche d'abord « Programme {niveau} » : évaluation initiale, unités repliables, séquences, leçons ouvrables directement, activités, évaluations, transferts et bilans. La navigation globale apparaît ensuite, séparée par un trait discret.
- L'ancien panneau « Liste des leçons » de l'en-tête de leçon est retiré. La navigation entre les phases et les actions du bas restent en place.

## Accès conservés

Les liens de leçon ouvrent directement la leçon. Les groupes d'unité permettent toujours d'ouvrir l'unité et de choisir ensuite une leçon; cette voie conserve l'écran de présentation de l'unité. Les évaluations, bilans, activités, menus libres et destinations globales restent accessibles. Les collections thématiques continuent d'utiliser les données du programme.

Les états de progression restent attachés au niveau et aux identifiants existants. L'entrée normale au programme n'utilise pas une position sauvegardée implicitement. La reprise est réservée à l'action explicite « Continuer ».

## Limites de qualification

Les tests ont été exécutés dans Chromium sur les bundles Web et Fire OS 5, avec plusieurs dimensions simulées. Aucun Redmi ni tablette Fire physique n'a été installé ou testé pendant cette mission. La recette physique du pilote reste nécessaire. Les fonctionnalités de mode et de progression historiques ont fait l'objet de tests navigateur; Gemini Live n'a pas été qualifié avec un service distant réel.

Captures de référence : [captures](captures/). Les images `after-*` sont des captures Chromium; `before-6P-home.png` provient de la qualification UX précédente. Elles ne constituent pas des captures de recette physique Redmi.

| Avant FIX-02 | Après FIX-02 |
|---|---|
| ![Accueil 6P avant : CTA dans le héros et navigation supérieure concurrente](captures/before-6P-home.png) | ![Accueil 6P après : actions sous le bloc profil](captures/after-home-6P.png) |

Menus programme : [3P](captures/after-program-menu-3P.png) · [6P](captures/after-program-menu-6P.png). Autres accueils : [1P](captures/after-home-1P.png), [2P](captures/after-home-2P.png), [3P](captures/after-home-3P.png), [8P](captures/after-home-8P.png).

## Commits

- `3e8651a` — navigation unifiée et cartes d'accueil.
- `bb08d6b` — bloc d'accueil compact et alignement des scénarios de navigation.
- `715c8f3` — reprise exclusive via « Continuer ».
- Le commit documentaire contenant ce rapport et les autres livrables est indiqué dans l'accusé de livraison final.
