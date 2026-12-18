# Mesures d’affichage et portée Fire

Chaque sortie Web et Fire a été servie à Chrome 158 avec le réseau externe bloqué. Les 16 scènes de screens.mjs passent par 11 dimensions, soit 176 mesures sur chaque sortie. Les axes portrait et paysage sont modifiés à chaud. Les données brutes [Web](screens-web.json) et [Fire](screens-fire.json) incluent les contrôles hors champ et le Fennec.

## Espace de la leçon 3P « J’entends la voyelle qui dure »

Hauteurs en pixels CSS à l’ouverture. Zone désigne la hauteur intérieure disponible entre barre et pied. Panneau mesure l’intersection verticale de la région pédagogique avec cette zone, titre, phases et commandes exclus. La part est rapportée à l’écran complet. Le défilement mesure le contenu au-delà de la zone. L’espace mesuré inclut les marges internes du panneau.

| Profil | Fenêtre | Zone | Panneau Web | Part | Panneau Fire | Défilement Web |
|---|---:|---:|---:|---:|---:|---:|
| pilote | 430 × 932 | 801 | 560 | 60% | 560 | 0 |
| petit | 320 × 568 | 455 | 312 | 55% | 312 | 93 |
| redmi | 393 × 873 | 742 | 472 | 54% | 472 | 0 |
| rotation | 873 × 393 | 292 | 178 | 45% | 178 | 159 |
| fire7p | 600 × 1024 | 893 | 637 | 62% | 637 | 0 |
| fire7l | 1024 × 600 | 487 | 323 | 54% | 323 | 29 |
| hd8p | 800 × 1280 | 1149 | 893 | 70% | 893 | 0 |
| hd8l | 1280 × 800 | 669 | 428 | 54% | 428 | 15 |
| tablette | 768 × 1024 | 893 | 637 | 62% | 637 | 0 |
| compact | 360 × 640 | 527 | 343 | 54% | 343 | 1 |
| court | 640 × 360 | 259 | 145 | 40% | 145 | 192 |

Les profils petit et compact couvrent les téléphones étroits. Pilote désigne le format des références. Redmi et rotation sont les deux orientations du téléphone. Fire7 et hd8 correspondent aux gabarits demandés, p en portrait et l en paysage.

## Observations

- Aucun débordement horizontal au-delà de la tolérance de 1 px ni commande détectée hors largeur, hauteur minimale mesurée de 44 px pour les boutons et sélecteurs visibles contrôlés. Le contrôle exhaustif des routes à 320 px complète cette matrice. La largeur de toutes les cibles et la précision d’une touche physique ne sont pas déduites de la hauteur.
- En format court, le défilement reste nécessaire. Le titre et les phases défilent avec la leçon. Les commandes Retour et Accueil restent disponibles. Les cartes passent de deux à trois colonnes selon l’espace. À 360 px, le libellé Ponctuation du clavier peut se répartir sur deux lignes.
- La rotation avec encre conserve des pixels tracés après redimensionnements. Les tests de gestes contrôlent aussi les points et interruptions. La rotation ne doit pas faire apparaître de panneau fermé, y compris celui du mode audio rendu dans le document.
- L’avatar est présent en tête. Le placement protège les zones tactiles et peut masquer le compagnon en travaillant plus bas sur le clavier, l’ardoise ou la rédaction. Sur Web, dix mesures concernent ce retrait. Le test de notification vérifie la stabilité du rectangle des commandes avant et après disparition.
- La taille CSS ne reproduit ni le moteur Silk/WebView d’Amazon, ni sa mémoire, ni le rendu des diacritiques de chaque police embarquée. APK Fire compilé avec minimum API 22, essai d’installation Android 37. Les Fire OS 5 et 7 réels, microphone, son, veille, gestes et performances restent à qualifier selon le [plan Amazon](AMAZON-FIRE-ACCEPTANCE-TEST-PLAN.md).
