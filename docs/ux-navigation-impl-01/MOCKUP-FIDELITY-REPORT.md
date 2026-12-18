# Fidélité aux maquettes approuvées

[Comparer les vues](comparatif.html) ou [ouvrir les PNG](BEFORE-AFTER-UX-SCREENSHOTS.md). La comparaison suit les séquences A1 à A4 et C3 du prototype interactif dans cinq fenêtres. Les références initiales du pilote ont été examinées en complément. Les PNG de référence sont copiés tels quels. Aucune simulation de la maquette n’est chargée dans l’application.

| Écran | Situation FIX-02 | Concordance et écarts visibles |
|---|---|---|
| A · Accueil 3P | Accueil historique, action programme et accès par tiroir | Comme A1, logo à gauche, rang et niveau sur une ligne, compagnon, reprise bleue, cartes illustrées et compteurs. À 360 px, la grille commence à environ 251 px sur les deux vues. La couleur active des réglages et le dessin animé du Fennec peuvent varier. La reprise dépend des données réelles. |
| B · Mon programme | Les destinations étaient réunies dans le tiroir | Comme A2, les unités sont des cartes pastel avec nombre et barre de réussite. Les deux colonnes à 360 px laissent place à trois sur tablette. Les compteurs prennent les bilans réels. Les informations adultes et les deux évaluations restent accessibles plus bas. |
| C · Notre bibliothèque | Choix de leçon dans l’arbre | Comme A3, une carte par leçon avec numéro et état, puis bilan d’unité. Les pictogrammes sont choisis dans le répertoire disponible. Les objectifs textuels restent repliables. |
| D · Voyelle longue | Ancien cadre de lecture | Comme A4, contexte, quatre phases horizontales, Fennec à droite, maison, arabe vocalisé, audio, consigne et pied fixe. Les phases soumises à prérequis sont grisées. L’icône d’écoute et les espacements varient pour réserver une ligne au modèle et aux outils. La position est abrégée en 1/8. |
| D · Atelier des mots | Sélecteur de parcours en plus d’Alif | Même choix préalable que C2 et cadre de C3. Le moteur réel tire un mot, présente difficulté, remise à zéro, étoiles de la manche, tuiles et sens de lecture. Le contenu diffère donc de la démonstration fixe. |
| Collections, jeux et aide | Origine parfois perdue, dock 1P, accès concurrents | Le [filtre 6P](captures/redmi-filtre.png), la [grille 1P](captures/compact-jeux.png) et le [menu global](captures/menu.png) gardent la hiérarchie validée. Le panneau historique s’ouvre par le bas sur téléphone et latéralement sur tablette. Les jeux gardent leurs contrôles et graphismes. |

## Arbitrages mesurés

Le Fennec occupe l’emplacement prévu en haut. Sa position est ajustée pour préserver les gestes, en particulier sur écran court. La notification [de réussite](captures/notification.png) se retire sans déplacement de la commande. La [correction après erreur](captures/correction.png) reste disponible. À faible hauteur, le contenu est déroulable, y compris les phases. Les outils denses conservent leur propre défilement si nécessaire. [Mesures et limites](RESPONSIVE-AND-FIREOS5-QUALIFICATION.md).

Les captures sont comparées visuellement et par mesures de disposition. Les tests vérifient le chargement des 25 triptyques. Aucune équivalence pixel par pixel, latence physique ni validation de l’ergonomie par un enfant n’est présumée.
