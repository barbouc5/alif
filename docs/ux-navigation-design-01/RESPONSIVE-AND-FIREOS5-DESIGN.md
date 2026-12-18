# Tailles, tactile et Fire OS 5

## Vérifications réalisées

Le protocole `recette.mjs ALIF-NAVIGATION.html` charge le fichier autonome depuis le disque, hors réseau, en Chrome 158.0.8127.108. Il active l’émulation tactile et contrôle 225 états sur 11 fenêtres. Ce sont des **pixels CSS simulés**, sans mesure de la dalle, des barres système ou du moteur réellement installé. Le nom de chaque appareil indique le profil visé.

La colonne centrale donne la hauteur de défilement disponible entre barre et pied, puis la part visible du panneau blanc à l’ouverture de la découverte 3P. Les trois dernières valeurs indiquent la hauteur supplémentaire à parcourir pour voir toute la page. Un zéro indique que la totalité tient dans cette fenêtre.

| Profil et lien PNG | Fenêtre | Zone / panneau | Découverte | Clavier | Lecture 6P |
|---|---:|---:|---:|---:|---:|
| [Référence pilote](essais/pilote-04-decouverte.png) | 430 × 932 | 801 / 560 | 0 | 127 | 0 |
| [Petit téléphone](essais/petit-12-clavier.png) | 320 × 568 | 455 / 312 | 69 | 461 | 239 |
| [Redmi portrait](essais/redmi-04-decouverte.png) | 393 × 873 | 742 / 472 | 0 | 260 | 0 |
| [Redmi paysage](essais/rotation-12-clavier.png) | 873 × 393 | 292 / 178 | 114 | 372 | 163 |
| [Fire 7 portrait](essais/fire7p-11-ardoise.png) | 600 × 1024 | 893 / 637 | 0 | 6 | 0 |
| [Fire 7 paysage](essais/fire7l-18-lecture.png) | 1024 × 600 | 487 / 346 | 64 | 310 | 6 |
| [Fire HD 8 portrait](essais/hd8p-17-redaction.png) | 800 × 1280 | 1149 / 893 | 0 | 0 | 0 |
| [Fire HD 8 paysage](essais/hd8l-12-clavier.png) | 1280 × 800 | 669 / 429 | 16 | 230 | 0 |
| [Tablette](essais/tablette-01-accueil.png) | 768 × 1024 | 893 / 637 | 0 | 6 | 0 |
| [Portrait compact](essais/compact-04-decouverte.png) | 360 × 640 | 527 / 347 | 0 | 320 | 102 |
| [Paysage court](essais/court-12-clavier.png) | 640 × 360 | 259 / 145 | 147 | 452 | 242 |

[Mesures détaillées](essais/qualification.json) · [Parcours A à E sur cinq tailles](metrics.json) · [Contrôle de 994 états à 320 px](coverage.json)

## Décisions de présentation

- Un seul défilement principal entre barre et pied. Le titre et les phases peuvent sortir du champ pour laisser de la place au texte. Les deux raccourcis restent disponibles. À 360 × 640, la découverte et Suivant tiennent désormais dans la vue. À 320 × 568, un défilement vertical est nécessaire. La nouvelle zone inclut titre, phases et commandes, elle ne se compare pas directement à la seule région interne de FIX-02.
- Cartes entières à deux colonnes, trois en paysage court, trois dès 710 px, quatre possibles dès 1 000 px. Libellés sur plusieurs lignes. Minimum observé de 44 px sur les boutons et sélecteurs mesurés. Aucun débordement horizontal supérieur à la tolérance de 1 px. La géométrie ne garantit pas le confort de lecture.
- Texte arabe en RTL, ligne haute, retours à la ligne et contraste de la phrase cible vérifiés visuellement sur [le texte vocalisé](essais/pilote-18-lecture.png). Faire contrôler la police et les signes empilés sur Fire et avec agrandissement système. Les touches Signes isolent la marque sur un cercle de repérage.
- En portrait court, le champ de réponse reste ancré dans le clavier. En paysage court dès 560 px, texte à gauche et touches à droite. La dernière rangée d’édition peut nécessiter un glissement. Le dessin capte le pointeur sur la toile uniquement. Un tracé tactile, une dictée au clavier et le maintien des deux après reprise ont été exercés.

## Exigences pour le profil Fire

La configuration locale `android-fireos5/web/vite.config.ts` cible Chrome 84 pour JavaScript et CSS, retire les imports de polices distantes, prévoit des replis sur les unités de fenêtre et traite les styles. Le dossier `android-fireos5/web` possède aussi son bootstrap et ses polyfills. Ce sont des hypothèses de compilation du projet. Elles ne renseignent pas la version effective de chaque tablette.

Le prototype utilise des ressources locales, `100vh`, une cible esbuild chrome84 et les polices disponibles. Le dialogue natif, l’espacement Flex, le focus, la sélection, `position:sticky`, les gestes et l’historique doivent être contrôlés sur le WebView ciblé. Préférer les panneaux accessibles existants, des marges de repli, le conteneur de hauteur mesurée du projet et les utilitaires Fire. Une WebView plus ancienne peut ignorer des sélecteurs récents. Ne pas charger le HTML autonome dans l’application.

## Recette physique ultérieure après autorisation

Dans chaque orientation, mesurer la fenêtre utile, le défilement maximal et le dernier bouton atteignable. Essayer une rotation avec tracé, un passage en veille, Retour Android avec clavier puis aide, un texte arabe long, un son local et une reprise après fermeture. Tester contraste, zones système, latence du doigt, police de remplacement, mémoire et micro. Aucun résultat de ces essais ne peut être déduit des dimensions simulées.
