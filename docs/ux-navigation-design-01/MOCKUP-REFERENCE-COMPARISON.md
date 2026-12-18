# Comparaison avec la référence du pilote

## Référence réellement consultée

Lecture de `ALIF-UX-NAVIGATION-REFERENCE.md` et de `ALIF-UX-NAVIGATION-MOCKUP.html`, inspection des PNG 01-Accueil, 02-Programme, 03-Unite et 04-Lecon dans le dossier du pilote. Les PNG de 860 × 1864 représentent une fenêtre de 430 × 932. Leur notice indique des rendus préparés, avec des différences possibles de typographie et de mesures. [Empreintes des originaux](comparaison/references-inventaire.json).

**Anomalie reproductible.** Ouvert depuis le disque dans Chrome 158, le HTML fourni reste [vide](comparaison/original.png). L’erreur est `Identifier 'top' has already been declared`. La fonction globale `top()` entre en conflit avec `window.top`. Pour exercer la référence, `reference.mjs` a placé le texte du script dans une fonction anonyme exécutée dans la page. Aucun fichier du pilote n’a changé. La présentation, les données et les actions restent celles du script. [Journal de parcours](comparaison/parcours-pilote.json) avec quatre pages, phases, réponse, vérification, retour, reprise, menu, ateliers, lecture, écriture et niveau après rechargement. Les quatre captures « pilote » ci-dessous proviennent de cette exécution isolée.

## Comparaison à taille égale dans Chrome

| Page | Référence parcourue | Prototype autonome | Décision |
|---|---|---|---|
| A · Accueil | [Pilote](comparaison/pilote-1.png) | [Alif](essais/pilote-01-accueil.png) | Même hiérarchie, profil à gauche, niveau voisin, bandeau bleu, cartes pastel. Logo réel, Fennec historique, Apprenti des Sables et six étoiles du profil initial. La cinquième carte est la vraie collection d’écoute 3P. |
| B · Programme | [Pilote](comparaison/pilote-2.png) | [Alif](essais/pilote-02-programme.png) | Cinq unités réelles en 3P. Dans la classe précède Notre bibliothèque. Diagnostic et bilan sous les unités pour conserver les deux accès. [33 %](essais/pilote-23-progres.png) après un bilan de leçon réussi sur trois. |
| C · Unité | [Pilote](comparaison/pilote-3.png) | [Alif](essais/pilote-03-unite.png) | Quatre vraies leçons numérotées, titre unique, statut issu des essais. Une carte de bilan séparée remplace le faux quatrième bilan du modèle. Les séquences structurent l’ordre sans tiroirs. |
| D · Leçon | [Pilote](comparaison/pilote-4.png) | [Alif](essais/pilote-04-decouverte.png) | La première leçon de cette unité s’intitule « J’entends la voyelle qui dure ». Le support montre la porte, le son Kore et le texte vocalisé du catalogue. Huit étapes partagent quatre repères. Le livre apparaît dans [l’exercice](essais/pilote-08-bravo.png). |

## Écarts et motivations

- **Images**. Les substituts emoji sont remplacés par les SVG historiques, les visuels partagés et les pictogrammes Lucide déjà utilisés dans le projet. Les symboles des cartes sont des associations de présentation, par exemple un cartable pour la classe. Les supports pédagogiques suivent leurs références. Le visuel lexical de بَاب représente la maison avec sa porte, comme [dans l’existant](captures/portrait-avant-lecon.png). Aucune image ni piste sonore nouvelle n’a été générée.
- **Barre**. Les commandes restent uniques. Le compteur ouvre le détail des essais. Le mode local ouvre le choix du mode, comme Alif. Le mode en ligne est une simulation explicite. L’icône d’accueil conserve À propos. La préférence de niveau est aussi accessible dans Réglages.
- **Indication de prototype**. Le guide et À propos expliquent le bac d’essai au lieu d’ajouter une ligne permanente aux leçons. Le 1P signale directement la variante. Aucun profil réel n’a été importé. Les chiffres du modèle du pilote ne sont pas repris.
- **Retour**. Le script du pilote reconstruit une pile programme et unité lors de la reprise. Ici Retour retrouve l’accueil qui vient d’être utilisé. « Voir les leçons » reste disponible depuis le bilan. Les origines libres conservent filtre, focus et défilement. Cette décision suit la règle universelle de provenance.
- **Phases**. Les étapes explicites existent seulement en 3P et 6P. Une [leçon sans découverte](essais/pilote-11-ardoise.png) n’affiche pas cette phase. Les fiches 2P, 4P, 5P, 7P et 8P réemploient modèle, pratique et bilan. La maquette permet d’explorer les phases sans verrou pédagogique. Une intégration devra conserver les conditions d’accès d’Alif.
- **Vérification**. Les exercices présentent les vrais distracteurs, blocs ou critères. La notification dure trois secondes en haut du contenu. Le message ne prend pas le focus. Le Fennec restitue une [aide consultable](essais/pilote-09-aide.png). Les critères adultes et le modèle restent accessibles.
- **Formats**. Les cartes restent sur deux colonnes en portrait étroit. La grille passe à trois ou quatre colonnes lorsque la largeur le permet. Les commandes de la barre atteignent au moins 44 px dans les profils mesurés. Les deux raccourcis bas restent visibles en paysage, le corps peut défiler. [Mesures](RESPONSIVE-AND-FIREOS5-DESIGN.md).
- **Étendue**. Le pilote proposait des ateliers illustratifs. Ici la maquette utilise les huit curricula, les instances et les évaluations réelles. Elle montre une sélection de ressources par moteur et simplifie les manches, l’ardoise et les options. Aucun service natif ni action parentale sensible n’est reproduit.

[Ouvrir le comparateur](index.html) · [Voir les parcours de l’ancien et du nouveau système](demonstrations.html)
