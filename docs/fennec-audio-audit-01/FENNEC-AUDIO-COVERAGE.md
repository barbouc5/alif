# Couverture audio du Fennec · FIX-02

## Ce qu’entendrait un enfant dans les parcours testés

Les deux lots donnent les mêmes résultats. Le tableau compte **une seule fois** le parcours français en Local. La consigne et l’indice du panneau sont lus à la demande. Les quatre dernières colonnes dénombrent au contraire des messages affichés **sans déclenchement vocal**. Les choix du scénario déterminent leurs fréquences. Ce ne sont pas des statistiques d’utilisation.

| Niveau | Activités | Consignes lues | Indices lus | Étapes | Tâches | Bravo | Réessai | Passer | Indices annuels |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1P | 11 | 11 | 11 | 0 | 0 | 0 | 0 | 0 | 0 |
| 2P | 11 | 11 | 11 | 0 | 35 | 9 | 0 | 26 | 0 |
| 3P | 8 | 7 | 8 | 95 | 91 | 28 | 20 | 43 | 4 |
| 4P | 6 | 6 | 6 | 0 | 35 | 20 | 1 | 14 | 0 |
| 5P | 6 | 6 | 6 | 0 | 35 | 19 | 1 | 15 | 0 |
| 6P | 6 | 6 | 6 | 109 | 109 | 30 | 39 | 40 | 4 |
| 7P | 6 | 6 | 6 | 0 | 41 | 24 | 0 | 17 | 0 |
| 8P | 6 | 6 | 6 | 0 | 41 | 20 | 0 | 21 | 0 |
| Total | 60 | 59 | 60 | 204 | 387 | 150 | 61 | 176 | 8 |

- Les 60 configurations activées ont été ouvertes. Les 119 boutons trouvés sur 120 textes de panneau par plateforme ont produit un événement de fin pour le bon fichier. L’absence se situe dans 3P / lire-syllabe. Les variantes de sous-mode ne sont pas toutes ouvertes. [Mesures par activité](preuves/panneaux.csv).
- Le script parcourt les 37 unités et projets, les 83 leçons et les évaluations, y compris les 204 étapes explicites. Une action par tâche, plus les huit indices disponibles. Il passe quand cette action est proposée, sélectionne la bonne réponse des choix restants et tente un ordre ou une réponse courte. Les 176 passages ne sont donc pas des échecs d’élève. Chaque texte est contrôlé après 105 ms puis fermé pour poursuivre. Il n’y a eu aucun événement média à cette observation. Le code écarte ces légendes dès la résolution. Les deux réponses de Tanwin ont aussi été suivies jusqu’à extinction naturelle. [Trace des 790 observations](preuves/parcours.csv). Le 1P n’a pas de plan annuel.
- Les valeurs chiffrées sont celles du scénario de contrôle. Les 387 tâches ne représentent pas toutes les branches de réponse. Les confirmations de révision et d’ardoise, le mode désactivé et les erreurs techniques sont recensés par le code. Le déroulé n’établit pas la prononciation ni la qualité de diction des MP3.

## Local et préférence En ligne

| Lot | Mode choisi | FR | EN | 1P erreurs lues | 1P succès préemptés | 3P sans voix | Différé muet |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Redmi | Local | 78/78 | 78/78 | 2/2 | 2/2 | 2/2 | 1/1 |
| Redmi | En ligne, réseau bloqué | 78/78 | 78/78 | 2/2 | 2/2 | 2/2 | 1/1 |
| FireOS5 | Local | 78/78 | 78/78 | 2/2 | 2/2 | 2/2 | 1/1 |
| FireOS5 | En ligne, réseau bloqué | 78/78 | 78/78 | 2/2 | 2/2 | 2/2 | 1/1 |

Chaque colonne FR ou EN porte sur 78 publications contrôlées, une par clé dans la langue active. Les 624 essais ont vérifié le texte, le chemin du MP3, l’événement playing, l’état speaking et ended. Publication via le fournisseur React monté, catégorie succès, texte et clé explicites, sans inventer de MP3. Vitesse augmentée après démarrage pour le balayage des clés, fermeture après fin. Ce contrôle ne prouve pas que le jeu publie chaque clé. Les exercices 1P et 3P sont des interactions directes à vitesse normale. Le cas différé est une injection reproduisant la forme de l’événement, comparée à un témoin avec légende. Les traces [Redmi Local](preuves/Redmi-local.jsonl), [Redmi En ligne](preuves/Redmi-live.jsonl), [Fire Local](preuves/FireOS5-local.jsonl), [Fire En ligne](preuves/FireOS5-live.jsonl) et les quatre fichiers préfixés par « listen- » donnent les temps en millisecondes depuis le chargement.

Chrome 159.0.8154.110 en mode automatisé, sortie système muette, événements des vrais lecteurs HTML, serveur local pointant sur les fichiers Web extraits de chaque APK. Profils isolés, service worker désactivé et requêtes externes bloquées. **Aucune inférence Gemini ni consultation du cache personnel.** La préférence En ligne est vérifiée dans le DOM. Le superviseur résout les mêmes fichiers locaux dans les deux modes. Les textes dynamiques ou les résultats de reconnaissance ne bénéficient d’aucune synthèse générale des notifications. Les demandes réseau d’autres fonctionnalités restent hors de ces mesures.

## Vérification physique des fichiers

| Lot | Préfixe | Octets APK | SHA-256 vérifié |
| --- | --- | --- | --- |
| Redmi | assets/public/ | 29118735 | d14903f93541aa4748c3f28fec8aa318549766ef16403fe486fc9ba6e2b84321 |
| FireOS5 | assets/alif/ | 24684963 | 197436ae8e487d6af3589f1803482e2722208a6f05198a54796a4e1a2e5d56d5 |

Contrôle CRC des archives, comparaison SHA-256 de chaque entrée avec public/ et décodage complet FFmpeg vers la sortie nulle. **467/467 identiques et décodables** sur chaque cible, aucun MP3 supplémentaire sous le préfixe Web. [Registre des fichiers](preuves/MP3.csv).

| Ensemble | Fichiers | Voix déclarée |
| --- | ---: | --- |
| Français historique | 20 | Edge TTS fr-FR-YvetteNeural |
| Français de production | 53 | Piper fr_FR-siwis-medium |
| Anglais | 73 | Piper en_US-ljspeech-medium |
| Arabe du catalogue et des nombres | 285 | Kore |
| Mots arabes additionnels p1-manifest | 21 | Kore |
| Essais arabes et export composite, hors catalogue | 14 + 1 | Kore |

Le socle sous audio/ contient 452 fichiers. Les 15 fichiers d’étude ou d’export ne sont pas des pistes de remplacement. Sources contrôlées dans public/audio/manifest.json, p1-manifest.json, production-credits.json, les ressources des nombres, les locales et les manifestes POC/export. Pour FR et EN, concordance des intitulés historiques ou de l’identifiant de production recalculé avec le texte et la voix. La provenance est documentaire. Le décodage et l’identifiant ne remplacent pas une écoute linguistique.

Le collecteur existant donne 457 groupes de production dont 73 FR, 73 EN et 311 AR. Les 26 sans fichier y sont tous arabes. La sélection aux lignes 208–211 de scripts/audioProductionInventory.ts part des clés de langue prévues et de certains champs d’héritage. Elle ignore les nouvelles chaînes directes et les paramètres variables. Ses 146 groupes d’interface couverts ne suffisent donc pas pour mesurer les messages réellement affichés.

## Lecture de l’inventaire

Les 3427 lignes correspondent à des clés, des points d’usage, des champs de données, des modèles et des contextes testés. Une même phrase peut figurer dans plusieurs groupes. Les totaux n’estiment ni un taux de couverture des enfants ni un nombre de fichiers à produire. Le champ « Avec MP3 » signale une association identifiée, même si elle ne joue pas. Le groupe Catalogue couvre les clés indépendamment de leurs usages. Panneau testé décrit leur exposition effective en français. L’origine qualifie le libellé, même quand son choix dépend d’un résultat distant. Les noms de fichiers sont relatifs à public/. Le groupe Annuel couvre les champs pédagogiques et Contexte les métadonnées, titres, critères et supports. Interface complète les publications avec des libellés des activités, parfois fragmentaires. Une ligne de forme variable ne compte pas chacune de ses valeurs. Les références de niveaux sont inclusives et les catalogues non mobilisés sont indiqués par un tiret.

### Par groupe

| Groupe | Lignes | Avec MP3 | A | B | C | D | E | F | G | H | I | J |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Annuel | 1062 | 0 | 0 | 8 | 0 | 0 | 0 | 1054 | 0 | 0 | 0 | 0 |
| Catalogue | 156 | 156 | 132 | 0 | 20 | 0 | 0 | 0 | 4 | 0 | 0 | 0 |
| Configuration | 13 | 12 | 12 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Contexte | 1201 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1201 | 0 |
| Détails | 66 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 66 | 0 |
| Interface | 210 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 210 | 0 |
| Interventions | 78 | 12 | 2 | 37 | 0 | 0 | 0 | 12 | 0 | 0 | 24 | 3 |
| Modèles AR | 449 | 386 | 385 | 26 | 0 | 0 | 1 | 0 | 0 | 26 | 11 | 0 |
| Page | 72 | 0 | 0 | 0 | 0 | 0 | 0 | 60 | 0 | 0 | 12 | 0 |
| Panneau testé | 120 | 119 | 119 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Ensemble | 3427 | 685 | 650 | 73 | 20 | 0 | 1 | 1126 | 4 | 26 | 1524 | 3 |

### Par niveau

| Niveau | Lignes | Avec MP3 | A | B | C | D | E | F | G | H | I | J |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1P | 757 | 391 | 377 | 34 | 0 | 0 | 0 | 67 | 4 | 0 | 274 | 1 |
| 2P | 981 | 461 | 446 | 37 | 0 | 0 | 1 | 149 | 4 | 1 | 342 | 1 |
| 3P | 1020 | 341 | 337 | 21 | 0 | 0 | 0 | 264 | 0 | 0 | 396 | 2 |
| 4P | 526 | 282 | 278 | 13 | 0 | 0 | 0 | 84 | 0 | 7 | 142 | 2 |
| 5P | 517 | 282 | 278 | 13 | 0 | 0 | 0 | 83 | 0 | 6 | 135 | 2 |
| 6P | 1173 | 289 | 285 | 17 | 0 | 0 | 0 | 336 | 0 | 4 | 529 | 2 |
| 7P | 583 | 282 | 278 | 13 | 0 | 0 | 0 | 115 | 0 | 4 | 171 | 2 |
| 8P | 588 | 282 | 278 | 13 | 0 | 0 | 0 | 109 | 0 | 4 | 182 | 2 |
| — | 20 | 20 | 0 | 0 | 20 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

### Par langue du texte

| Langue | Lignes | Avec MP3 | A | B | C | D | E | F | G | H | I | J |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ar | 835 | 386 | 385 | 26 | 0 | 0 | 1 | 111 | 0 | 26 | 286 | 0 |
| en | 278 | 90 | 73 | 14 | 10 | 0 | 0 | 33 | 2 | 0 | 144 | 2 |
| fr | 1901 | 209 | 192 | 26 | 10 | 0 | 0 | 621 | 2 | 0 | 1049 | 1 |
| fr+ar | 413 | 0 | 0 | 7 | 0 | 0 | 0 | 361 | 0 | 0 | 45 | 0 |
| Ensemble | 3427 | 685 | 650 | 73 | 20 | 0 | 1 | 1126 | 4 | 26 | 1524 | 3 |

Les mentions fr+ar désignent notamment les indices et exemples mixtes. La colonne interface distingue la langue choisie de celle du texte. Un littéral français inchangé en anglais est enregistré une fois. Les colonnes Local et Gemini_Live indiquent le chemin déduit pour ce message sous réserve des préférences, du contexte et de la disponibilité du lecteur. Les essais par mode figurent séparément ci-dessus.

### Par catégorie

| Categorie | Lignes | Avec MP3 | A | B | C | D | E | F | G | H | I | J |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| adulte | 12 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 12 | 0 |
| aide | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 5 | 0 | 0 | 0 | 0 |
| approche | 7 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 7 | 0 |
| avertissement | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 0 |
| besoin déclaré | 26 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 26 | 0 |
| bilan | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 5 | 0 |
| compteur | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2 | 0 |
| confirmation | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2 | 0 |
| consigne | 227 | 137 | 119 | 2 | 18 | 0 | 0 | 88 | 0 | 0 | 0 | 0 |
| consigne arabe | 69 | 0 | 0 | 0 | 0 | 0 | 0 | 69 | 0 | 0 | 0 | 0 |
| consigne tâche | 387 | 0 | 0 | 0 | 0 | 0 | 0 | 387 | 0 | 0 | 0 | 0 |
| correction | 290 | 18 | 18 | 2 | 0 | 0 | 0 | 270 | 0 | 0 | 0 | 0 |
| critère | 257 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 257 | 0 |
| description | 40 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 40 | 0 |
| détail vocal | 66 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 66 | 0 |
| encouragement | 14 | 10 | 6 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 6 | 0 |
| exemple guidé | 81 | 0 | 0 | 0 | 0 | 0 | 0 | 81 | 0 | 0 | 0 | 0 |
| exemple sonore | 45 | 45 | 45 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| explication | 81 | 0 | 0 | 0 | 0 | 0 | 0 | 81 | 0 | 0 | 0 | 0 |
| fin | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2 | 0 |
| félicitation | 6 | 6 | 0 | 0 | 0 | 0 | 0 | 6 | 0 | 0 | 0 | 0 |
| indice | 164 | 100 | 98 | 8 | 2 | 0 | 0 | 56 | 0 | 0 | 0 | 0 |
| libellé audio | 9 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 9 | 0 |
| légende | 90 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 90 | 0 |
| modèle | 83 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 83 | 0 |
| modèle letter | 28 | 28 | 28 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| modèle number | 51 | 51 | 51 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| modèle sentence | 24 | 0 | 0 | 24 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| modèle syllable | 86 | 84 | 84 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| modèle word | 122 | 122 | 122 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| mot | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 4 | 0 |
| mot P1 additionnel | 21 | 21 | 21 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| objectif | 37 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 37 | 0 |
| prérequis | 14 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 14 | 0 |
| remédiation | 83 | 0 | 0 | 0 | 0 | 0 | 0 | 83 | 0 | 0 | 0 | 0 |
| renvoi écoute | 7 | 7 | 7 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| récompense | 32 | 2 | 2 | 23 | 0 | 0 | 0 | 0 | 0 | 0 | 4 | 3 |
| réussite | 36 | 26 | 22 | 10 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 0 |
| support | 188 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 188 | 0 |
| technique | 10 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 10 | 0 |
| texte d’activité | 210 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 210 | 0 |
| titre | 438 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 438 | 0 |
| écoute | 65 | 28 | 27 | 0 | 0 | 0 | 1 | 0 | 0 | 26 | 11 | 0 |
| Ensemble | 3427 | 685 | 650 | 73 | 20 | 0 | 1 | 1126 | 4 | 26 | 1524 | 3 |

### Comportements attendus par mode, par ligne

| Comportement | Local | En ligne |
| --- | --- | --- |
| MP3 conditionnel | 40 | 40 |
| MP3 différent | 1 | 1 |
| MP3 en concurrence | 4 | 4 |
| MP3 sur action | 217 | 217 |
| aucun appel effectif | 6 | 6 |
| hors contexte Local | 0 | 1 |
| modèle statique selon outil | 385 | 385 |
| pas d’appel dynamique | 26 | 26 |
| pratique sans MP3, pas de synthèse automatique | 0 | 26 |
| résultat évalué non émis | 14 | 0 |
| sans appel identifié | 20 | 20 |
| sans modèle statique | 37 | 11 |
| si évaluation reçue · MP3 conditionnel | 0 | 8 |
| si évaluation reçue · silence | 0 | 6 |
| silence | 2677 | 2676 |

Les modèles arabes de pratique utilisent resolveStaticResourceAudio. Pour les activités historiques, d’autres voies peuvent compléter le modèle arabe selon l’outil et le mode. Ainsi NumbersView:250–319 prévoit aussi une voix système locale en secours si la lecture du nombre échoue. Ce secours ne lit pas les messages du Fennec.
