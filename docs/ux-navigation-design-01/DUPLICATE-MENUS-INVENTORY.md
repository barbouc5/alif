# Menus concurrents et répétitions de titre

## Où se produit le conflit

| Situation | Preuve dans l’application de référence | Décision proposée |
|---|---|---|
| 1P hors accueil, 11 instances | [Chasse aux Lettres](captures/jeu-1p.png) et [Alif ouvert](preuves/global-1.png). La barre donne accès aux mêmes familles que le dock. Sept jeux ajoutent « Activités ». | Préserver le 1P livré. Variante soumise séparément au pilote avec une grille de jeux et un seul Alif. |
| 2P, 9 instances sur 11 | [Mots du quotidien](captures/portrait-avant-atelier.png) puis [liste locale ouverte](captures/liste-locale.png). Deux déclencheurs de navigation et un bouton Options. | Transformer la famille en choix par cartes. Conserver Options pour le niveau de difficulté. |
| 4P, 5P, 7P, 8P, 5 instances sur 6 par niveau | [4P via Les ateliers](preuves/outil-4.png), [8P](preuves/outil-8.png). L’appartenance à un thème suffit pour injecter la liste locale, même depuis la salle. | Afficher les deux choix de mots ou les trois choix d’écriture avant d’entrer. Redonner la main à la véritable origine. |
| Annuel 2P–8P, collections comprises | [Arbre 3P](captures/portrait-avant-menu.png), [jonction avec la navigation globale](preuves/jonction.png), [depuis une notion 6P](preuves/global-notion.png). Un tiroir unique contient deux niveaux de décision. | Déplacer le choix détaillé sur les pages Programme et Unité. Garder les accès globaux dans Alif. |
| 3P–8P, Les ateliers | [Salle 3P](preuves/ateliers-3.png). Le libellé change, une commande Parcours thématiques apparaît et le cadre n’offre pas le même Retour. | Titre stable « Les ateliers ». Une grille et le même pied de page. |
| Réglages et barre | [Espace parents](preuves/reglages.png). Niveau, son, parcours, suivi, configuration et sortie ont plusieurs points d’accès. | Réglages reste une destination adulte. Référencer les mêmes actions et conserver une seule barre. |
| Accueil 1P | [Grille historique](preuves/accueil-1.png) avec carte Accueil sur l’accueil. | Suppression de l’auto-lien dans la variante seulement. |

## Comptage sans double addition

Sur 60 instances, 29 ont « Activités de ce parcours » en 2P, 4P, 5P, 7P et 8P. Sept jeux 1P ont « Activités ». Cela donne **36 instances** avec sélecteur local et menu global. Les quatre autres instances 1P ont aussi le dock, portant à **40** le nombre d’instances avec au moins deux moyens de changer de destination, si on inclut ce dock. Le décompte des panneaux annuels porte sur sept plans et ne s’ajoute pas à ces instances.

Le relevé initial couvre 46 instances accessibles via des thèmes. Les 14 autres ont été ouvertes via les salles 3P et 6P. Exemple [3P](preuves/atelier-3-0.png) et [6P](preuves/atelier-6-0.png). Les notions de ces niveaux ne déclenchent pas le sélecteur d’activités. La liste complète figure dans [la matrice](NAVIGATION-MAP-1P-8P.md).

## Titres, contexte et commandes à conserver

| Constat | Source et exemple | Traitement |
|---|---|---|
| Même nom d’unité dans le contexte et le titre | [Dans la classe](preuves/unite.png). Le contexte de `AnnualProgramPage` comprend déjà l’unité. | Contexte « 3P · Mon programme », titre de l’unité une fois. |
| Même nom de collection deux fois | [Je lis et je vérifie](preuves/collection.png). Même valeur de `collection.label` réutilisée. | Niveau puis titre puis consigne courte. [Filtre proposé](essais/pilote-19-retour.png). |
| Deux formulations du programme | [Index](preuves/index.png). Mon programme et Programme 3P. | Niveau en contexte, titre « Mon programme ». |
| Répétition partielle | Mots du quotidien puis Atelier des mots du quotidien, [avant](captures/portrait-avant-atelier.png). Le garde-fou d’ActivityStage compare les chaînes exactes. | Conserver la provenance dans la pile. Raccourcir le contexte quand le titre inclut déjà le nom du thème. |
| Attribution erronée à éviter | [Leçon 3P](captures/portrait-avant-lecon.png). La liste locale des leçons de FIX-02 a déjà disparu. Un titre de leçon et un titre d’étape distincts sont utiles. | Maintenir un h1, un sous-titre d’étape et les phases. |

Les sélecteurs de lettre, difficulté, couleur, chapitre, variante de clavier et thématique ne changent pas de destination applicative. Les phases, l’exemple précédent et le contrôle audio d’un mot ont également un rôle pédagogique propre. Les supprimer au titre du menu unique ferait perdre des fonctions.

[Comparer avant et après](demonstrations.html) · [Menu proposé](essais/pilote-16-menu.png) · [Parcours 1P à arbitrer](LEVELS-1P-8P-NAVIGATION-MAPPING.md)
