# ALIF-UX-NAVIGATION-DESIGN-01 · Rapport au pilote

**17 décembre 2026 · Conception soumise à validation.** Aucune implémentation dans Alif. Aucune génération d’APK, installation, fusion ni publication.

[Essayer la maquette autonome](ALIF-NAVIGATION.html) · [Comparer les captures](index.html) · [Voir les parcours avant et après](demonstrations.html)

Ouvrir **ALIF-NAVIGATION.html** directement dans Chrome pour l’essai hors ligne. Ce fichier contient la présentation, les interactions et les médias. Pour consulter les comparaisons et les documents, extraire toute l’archive puis ouvrir **index.html**. Le dossier [prototype](prototype/index.html) est la version en plusieurs fichiers de la même maquette. Une version peut avoir son propre stockage local selon le navigateur. Rester sur le même fichier pour vérifier la reprise.

## Conclusion de l’audit

Le problème le plus fréquent est le choix du parcours après être déjà entré dans une activité. En 2P, choisir Mots du quotidien lance le premier outil. Pour en trouver un autre, l’enfant doit distinguer le menu global, la liste locale et les options de l’exercice. [Écran actuel](captures/portrait-avant-atelier.png) · [Liste actuelle](captures/liste-locale.png) · [Grille proposée](captures/portrait-C2.png).

**36 des 60 instances** présentent un sélecteur local en plus d’Alif. Si on inclut les quatre autres instances 1P qui cumulent Alif et dock, le total atteint 40. Dans l’annuel, un seul tiroir superpose le choix détaillé du programme et la navigation globale. [La jonction des deux listes](preuves/jonction.png) rend ce conflit visible. Le nom de l’unité ou de la collection est parfois répété. Les chiffres portent sur les instances et les autres constats sur les types de pages. Ils ne s’additionnent pas.

| Couverture | Résultat |
|---|---|
| Niveaux | 8 curricula validés, dont 1P historique et 7 plans annuels |
| Choix pédagogiques | 29 rubriques hors Accueil, 60 instances d’activité, 34 entrées de notion vers des contenus partagés |
| Programme | 37 unités et projets, 83 leçons, 204 étapes explicites en 3P et 6P |
| Pratique et évaluation | 387 tâches, 155 évaluations au sens du modèle annuel, transferts compris |
| Ressources de la maquette | 54 supports annuels, logo et Fennec historiques, SVG et pictogrammes d’Alif, 109 MP3 arabes et 20 français existants |

## Choix proposés

1. **Accueil** avec niveau persistant, profil, rang, barre historique, bandeau Continuer et cartes.
2. **Menu** pour choisir unité, projet, atelier ou jeu. Un seul choix sans autre action peut être lancé directement.
3. **Unité ou collection** pour choisir une leçon ou une notion. Le filtre et la carte de départ sont mémorisés.
4. **Page pédagogique** pour la leçon, l’activité ou le bilan. Le cadre s’adapte à l’écoute, la lecture, la saisie et l’ardoise. Les phases sont déduites du contenu.

Mon programme mène aux unités. Continuer reprend directement la dernière position annuelle admissible. Retour retrouve la page d’origine. Accueil conserve le niveau, les brouillons et le repère annuel. Les idées libres réutilisent les mêmes tâches. Un seul menu de destinations globales reste disponible hors accueil. Les actions de tâche et les raccourcis Retour/Accueil gardent leurs fonctions propres.

## Parcours à essayer

| Niveau | Essai | Ce qu’il faut observer |
|---|---|---|
| [3P](ALIF-NAVIGATION.html?niveau=3P) | Mon programme → Notre bibliothèque → J’entends la voyelle qui dure. Écouter puis Comprends. Dans Entraîne-toi, assembler بَا puis بْ et vérifier. Suivant, choisir une réponse puis « Dans تَا ». | [Découverte](essais/pilote-04-decouverte.png), [compréhension](essais/pilote-05-comprends.png), [erreur](essais/pilote-07-erreur.png), [réussite](essais/pilote-08-bravo.png), [bilan](essais/pilote-10-bilan.png). Le Fennec rappelle l’aide. |
| [3P](ALIF-NAVIGATION.html?niveau=3P) | Notre bibliothèque → J’écris une étiquette → Entraîne-toi. Tracer, toucher Suivant, écouter jusqu’au bout, saisir قلم. Accueil, recharger puis Continuer. | Le [clavier](essais/pilote-12-clavier.png) restitue la réponse. Précédent retrouve [l’ardoise](essais/pilote-11-ardoise.png). |
| [3P](ALIF-NAVIGATION.html?niveau=3P) | Dans la classe → Lire les trois marques du tanwin → Bilan → Évaluation. Sélectionner قَلَمٌ, vérifier puis voir le résultat. | [Le taux de l’unité passe à 33 %](essais/pilote-23-progres.png) pour un profil initial et une réussite. |
| [2P](ALIF-NAVIGATION.html?niveau=2P) | Mots du quotidien → Atelier des mots du quotidien. Écouter, poser les lettres ب، ي، ت puis vérifier et revenir. | [Atelier](captures/portrait-C3.png) opérable. Retour retrouve les deux choix. |
| [6P](ALIF-NAVIGATION.html?niveau=6P) | Je lis et je vérifie → Le coin lecture → Voir comment on trouve un indice. Lire, toucher Retour. | [Phrase repérée](essais/pilote-18-lecture.png) et [filtre restauré](essais/pilote-19-retour.png). Le même support existe sous Mon programme. |
| [8P](ALIF-NAVIGATION.html?niveau=8P) | Mon programme → Un texte pour un vrai lecteur → Rédiger puis réviser une proposition → Entraîne-toi. Utiliser Variantes et Signes. | [Champ long en arabe](essais/pilote-17-redaction.png), brouillon et critères adultes. |
| [1P · variante](ALIF-NAVIGATION.html?niveau=1P) | Mini-jeux → Chasse aux Lettres → Retour. Essayer aussi Jouer maintenant. | [Sept choix](essais/pilote-20-jeux.png) et [jeu](essais/pilote-21-chasse.png). Cette adaptation reste à décider séparément. |
| 3P–8P | Les ateliers, choisir un outil, ouvrir Alif puis Mon programme. Essayer Retour, Accueil, les réglages et le mode. | [Ateliers](essais/pilote-14-ateliers.png), [menu unique](essais/pilote-16-menu.png), [mode simulé](essais/pilote-25-mode.png). |

## Reprise de la mission

- Worktree vérifié sous `D:\dev\IA\alif-codex-fireos5`, branche `work/alif-ux-architecture-01`, HEAD `f831a769238dfaf07a23dfccddb545294a9731d4`. Le parent `715c8f3` est bien le dernier commit applicatif. Le commit suivant documente ALIF-UX-ARCHITECTURE-01-FIX-02.
- À la reprise, aucun changement suivi ou indexé. Seul `docs/ux-navigation-design-01/` était non suivi. Les 193 fichiers, dont 167 captures, ont été conservés à l’identique dans `D:\dev\IA\alif-curriculum-work\ux-navigation-design-01\reprise-etat-initial`. [Inventaire avec SHA-256](reprise-inventaire.json).
- Les scripts, relevés, matrices, extraits de médias, historique de navigation et diaporama ont servi de base. Les vues d’atelier figées, évaluations sans contenu, chemins extérieurs, reprise en mémoire seule et barre incomplète ont été remplacés dans la maquette de travail. Les captures de proposition ont été refaites. Les captures antérieures utiles ont été conservées.
- Dernier fichier initial daté de 19 h 27, référence HTML datée de 19 h 38. Aucune trace d’erreur décisive dans les artefacts de mission ou les événements applicatifs disponibles. **Cause de l’interruption non établie.** Le conflit JavaScript du HTML fourni a été reproduit séparément et contourné en mémoire. [Analyse comparative](MOCKUP-REFERENCE-COMPARISON.md).

## Qualification et restrictions

Deux séries complémentaires ont vérifié la navigation en Chrome. La version en dossier a parcouru toutes les unités, leçons, étapes explicites, notions, activités et évaluations. Un balayage de 994 états à 320 × 568 a affiché les 387 tâches. Le fichier autonome a fait l’objet de 225 contrôles sur 11 dimensions avec chargement local des 129 MP3. Les résultats attestent les routes, les dimensions et les interactions testées. L’intuitivité pour un enfant, le rendu physique et le comportement natif restent à valider.

Les données du profil proviennent des valeurs initiales et des essais locaux de la maquette. Aucune donnée d’élève n’a été copiée. Les aides et résultats ne sont pas le service de suivi officiel. Les phases sont explorables. Les jeux et ateliers utilisent des séries réduites, certaines options et variantes sont simplifiées. Les sons absents ne sont pas synthétisés. Les activités avec lecture adulte restent des démonstrations. Micro, Gemini Live, cache distant, permissions, installation, sortie effective et fonctions parentales sensibles ne sont pas activés. Les boutons du prototype illustrent le parcours sans connexion externe.

Contrôles complémentaires sur le code de référence, [huit programmes](preuves/tests-curriculum.txt), [sept tests de hiérarchie](preuves/tests-hierarchy.txt), [cinq groupes historiques de navigation](preuves/tests-unification.txt) et TypeScript sans émission. Ces tests protègent les comportements existants. Leurs critères historiques de dock diffèrent de la proposition à valider.

## Décisions attendues et suite

Le pilote est invité à confirmer le parcours à cartes, le maintien du 1P historique pendant la première évolution, la règle de récence par niveau et le calcul d’avancement par bilans de leçon. Un repère de navigation optionnel séparé est proposé pour garantir la récence que le modèle V2 ne prouve pas. Aucun contrat n’a été modifié. L’espace disponible en paysage court devra faire partie de la recette physique autorisée ultérieurement.

La [feuille de route](FUTURE-IMPLEMENTATION-ROADMAP.md) regroupe les étapes futures, du contrat et des tests de référence jusqu’à la recette physique et la décision de diffusion. **Arrêt au stade de la conception. La mise en œuvre attend la validation explicite du pilote.**

## Dossier de décision

| Sujet | Documents |
|---|---|
| Existant | [Audit](CURRENT-NAVIGATION-AUDIT.md) · [Concurrences et titres](DUPLICATE-MENUS-INVENTORY.md) · [Carte](CURRENT-NAVIGATION-MAP.md) |
| Détail | [Niveaux, rubriques et leçons](NAVIGATION-MAP-1P-8P.md) · [Tâches et évaluations](TASKS-MAP.md) |
| Cible | [Architecture](TARGET-NAVIGATION-ARCHITECTURE.md) · [Contrat](UNIVERSAL-NAVIGATION-CONTRACT.md) · [Modèles d’écran](SCREEN-TEMPLATES-SPECIFICATION.md) · [Correspondance 1P–8P](LEVELS-1P-8P-NAVIGATION-MAPPING.md) |
| Vérification | [Comparaison pilote](MOCKUP-REFERENCE-COMPARISON.md) · [Formats et Fire OS 5](RESPONSIVE-AND-FIREOS5-DESIGN.md) · [Non-régression](NON-REGRESSION-STRATEGY.md) · [Reproduction des contrôles](REPRODUCTION.md) |
