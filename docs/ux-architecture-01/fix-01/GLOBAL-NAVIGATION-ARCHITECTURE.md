# Navigation globale et en-tête des outils

AppShell contient une seule barre, à l’extérieur de la page active. De gauche à droite figurent le menu, la marque Alif, le solde historique d’étoiles, le son, le mode, les réglages et Quitter. Les mêmes gestionnaires ouvrent les écrans historiques et utilisent les mêmes données. Les contrôles tactiles mesurent au moins 44 × 44 px CSS. Sur les écrans les plus étroits, les libellés secondaires cèdent la place aux icônes avec leurs noms accessibles.

Le panneau global utilise les entrées, icônes et destinations du niveau actif, issues de resolveCurriculumNavEntries. Il contient Accueil, Mon programme quand le niveau le propose, les menus pédagogiques et l’accès aux acquis. Le panneau se ferme lorsqu’une destination est choisie. Le bouton Accueil et la sélection de niveau ont quitté la barre.

ActivityStage transmet à LearningPage le titre produit par l’outil, le détail contextuel, le retour et les commandes de l’outil. Le panneau local expose les activités de la catégorie lorsque l’enfant a plusieurs choix. Les leçons conservent leur liste locale et leurs phases horizontales. Les écrans du 1P gardent leur ActivityStage et leurs raccourcis historiques. Les bilans des jeux intégrés réutilisent le retour de l’en-tête commun.

## Fennec

Depuis 2d2e8dc, la condition du superviseur réservait son avatar et son calcul de position au 1P. HomeView continuait de réserver un emplacement vide lorsque le Fennec était le compagnon sélectionné. Le correctif rétablit le superviseur historique sur tous les niveaux. Il prend l’emplacement à gauche du profil à l’accueil et une place dans l’en-tête pédagogique sur les autres pages des niveaux 2P à 8P. Le dessin, les réactions, les animations, le panneau d’aide, le choix du compagnon et les règles de récompense proviennent des composants existants. Le 1P garde son emplacement et sa bulle historique. Les niveaux 2P à 8P gardent leurs notifications éphémères indépendantes.

Quand l’utilisateur désactive le superviseur ou choisit un autre compagnon, les réglages du profil continuent de déterminer l’illustration affichée. Pendant un dialogue bloquant ou une écoute micro, les règles historiques de visibilité continuent de s’appliquer.

[Structure de référence](../TARGET-UX-ARCHITECTURE.md) · [Comparatifs](BEFORE-AFTER-SCREENSHOTS.md)
