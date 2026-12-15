# ALIF-CURRICULUM-AUDIT-02-EXT · Rapport de décision

**Décision proposée au pilote.** Valider les 18 espaces d’apprentissage cibles et autoriser séparément un essai v1 limité aux niveaux 3P et 6P. En 3P, trois menus d’atelier permettent d’écouter, fusionner, construire et écrire des mots. En 6P, deux entrées d’atelier servent d’appui. L’enfant travaille le passage, la transformation et la révision depuis **Mon programme**, avec observation adulte pour les réponses ouvertes. Sur Redmi, la réussite de l’essai dépendra des gestes réalisés, de l’aide et du transfert sur une autre situation. [Périmètre expérimental](ALIF-CURRICULUM-POC-03-REVISED-SCOPE.md) · [Recette Redmi](REDMI-ACCEPTANCE-TEST-PLAN-3P-6P.md).

**Qualification actuelle.** Les 33 suites TypeScript réussissent en séquentiel, ainsi que `npm run lint` et `npm run prebuild`. La sonde sur copies en mémoire valide les cinq catégories expérimentales proposées sur les deux surfaces, avec huit instances 3P et six instances 6P routables. Deux fichiers Kore témoins sont présents. Il s’agit d’une qualification du flux JSON et de navigation, sans session enfant ni nouvelle recette sur appareil. Une instance Curriculum Studio externe demeure non qualifiée. La prochaine autorisation attend la décision du pilote.

## Tableau 1 · Menus cibles, contenus et évolution

| Niveau | Objectif et compétences principales | Menus, contenus et activités |
|---|---|---|
| 2P | Relier mots, sons, lettres et premiers gestes. | **Sons et lettres** (écouter et choisir), **Je trace** (formes et points), **Mes premiers mots** (apparier puis répondre). |
| 3P | Fusionner, décoder, écrire sans modèle initial. | **Lire les syllabes** (contrastes et fusion), **Fabriquer des mots** (tuiles et liaisons), **Écouter et écrire** (dictée et comparaison). |
| 4P | Construire la phrase et en tirer un sens explicite. | **Lire une histoire** (ordre et indice), **Construire des phrases** (jetons et variation), **Écrire une légende** (description d’une scène). |
| 5P | Transformer une phrase en fonction de l’intention et du destinataire. | **Comprendre et répondre** (invitation, précision), **Changer et écrire** (question, négation et message). |
| 6P | Vérifier une interprétation et réviser une production. | **Lire et vérifier** (passage, fait, indice), **Transformer une phrase** (temps et accord), **Rédiger et relire** (plan et retouche). |
| 7P | Comparer des preuves et améliorer une explication. | **Trouver des preuves** (deux textes et indices), **Expliquer et réviser** (raisonnement, cohésion et écriture). |
| 8P | Synthétiser, argumenter et réviser avec autonomie. | **Comparer et résumer** (dossier et reformulation), **Défendre une idée** (avis, objection, réponse et révision). |

Les appuis principaux sont le programme marocain pour la conscience phonologique, la lecture et l’écriture processuelle, et les activités jordaniennes pour la fusion, la manipulation de la langue, l’indice et le résumé. Le PER éclaire les genres, les destinataires et la révision. Les études de guides et cahiers restent échantillonnées. L’entrée par compétence prime sur l’âge ou une équivalence nationale. [Sources et limites](PEDAGOGICAL-SOURCES-CONSOLIDATION.md) · [Progression](PEDAGOGICAL-PROGRESSION-2P-8P.md) · [Contenu de chaque écran](MENU-CONTENT-AND-LEARNING-PATHS.md) · [Maquettes](MENU-UX-WIREFRAMES-2P-8P.md).

## Tableau 2 · Capacités, réemploi et extension

| ID | Capacité | Niveaux | Menus concernés | Moteur ou moyen | Limite ou extension |
|---|---|---|---|---|---|
| C01 | Reconnaître une forme | 2P–3P | 2p-sons et 2p-tracer | Explorateur et QCM | Réponse de reconnaissance |
| C02 | Discriminer un son | 2P–3P | 2p-sons et 3p-syllabes | QCM | Clip exact ou lecture adulte |
| C03 | Fusionner des syllabes | 3P–4P | 3p-syllabes et 3p-mots | Ordre annuel et grille | Lire le résultat en observation |
| C04 | Construire un mot | 3P–4P | 3p-mots | Assemblage | Séparer assemblage de lecture |
| C05 | Lire à voix haute | 3P–8P | 3p-syllabes, 3p-mots, 4p-lire, 6p-lire | Vocal et grille | Mesure de phrasé de passage accompagnée |
| C06 | Tracer et copier | 2P–4P | 2p-tracer, 3p-dictee, 4p-ecrire | Ardoise | Trajectoire comparée selon mode |
| C07 | Écrire sous dictée | 3P–6P | 3p-dictee, 4p-ecrire, 5p-transformer, 6p-reviser | Ardoise | Saisie ou grille pour exactitude |
| C08 | Mobiliser vocabulaire et nombre | 2P–5P | 2p-parler, 5p-echanger | Appariement et nombres | Transfert en situation accompagné |
| C09 | Comprendre l’oral | 2P–8P | 2p-parler et 5p-echanger comme entrées, reprise en leçons avancées | Choix et observation | Audio exact ou lecture humaine |
| C10 | Comprendre un texte | 4P–8P | 4p-lire, 5p-echanger, 6p-lire, 7p-enqueter, 8p-comparer | Lecteur annuel | Support partagé et questions regroupées |
| C11 | Justifier par un indice | 4P–8P | 4p-lire, 6p-lire, 7p-enqueter, 8p-comparer | Choix et observation | Réponse écrite et sélection d’indice à étudier |
| C12 | Construire une phrase | 4P–6P | 4p-phrases, 5p-transformer, 6p-transformer | Ordre annuel | Ordre unique en v1 |
| C13 | Transformer accord ou temps | 4P–8P | 4p-phrases, 5p-transformer, 6p-transformer, 6p-reviser, 7p-reviser | Ordre et observation | Saisie courte et variantes validées |
| C14 | Répondre à l’écrit | 5P–8P, amorce 4P | 4p-ecrire, 5p-transformer, 6p-transformer, 7p-reviser, 8p-argumenter | Observation | Saisie RTL et correction explicable |
| C15 | Rédiger en contexte | 5P–8P | 5p-transformer, 6p-reviser, 7p-reviser, 8p-comparer, 8p-argumenter | Grille et papier | Brouillon autonome éventuel |
| C16 | Réviser une production | 6P–8P | 6p-reviser, 7p-reviser, 8p-argumenter | Grille | Deux versions et raison de la retouche |
| C17 | Dialoguer et argumenter | 2P et 5P–8P | 2p-parler, 5p-echanger, 7p-reviser et 8p-argumenter | Rôle avec adulte | Dialogue à tours conditionnel |
| C18 | Évaluer et remédier | 2P–8P | Tous les menus | Lecteur annuel et ateliers | Preuves convergentes et aide indiquée |
| C19 | Synthétiser et comparer | 6P–8P | 6p-lire, 7p-enqueter, 8p-comparer | Lecteur et observation | Support commun, grille de fidélité |

Les modes QCM syllabique, lecture de syllabe/mot et ordre annuel sont sous-exploités. Une même composition de tâches peut entraîner plusieurs notions de langue. L’analyse avance d’abord par réemploi des neuf moteurs et du lecteur annuel, puis support partagé et réponse courte si l’essai en confirme le besoin. Le dialogue à tours est le seul nouveau moteur éventuel envisagé à ce stade. [Catalogue](PEDAGOGICAL-CAPABILITY-CATALOG.md) · [Projection](CAPABILITY-TO-MENU-MATRIX.md) · [Analyse des moteurs](MENU-IMPLEMENTATION-GAP-ANALYSIS.md).

## Tableau 3 · Faisabilité par menu

| Menu | Faisabilité | Autonomie, accompagnement et extension |
|---|---|---|
| 2P · Sons et lettres | Configuration | Son exact ou texte visible. Adulte si clip absent. |
| 2P · Je trace | Configuration | Tracé comparé statique. Écriture libre avec adulte. |
| 2P · Mes premiers mots | Partiel + adulte | Reconnaître en Local. Tour de parole accompagné. |
| 3P · Lire les syllabes | Partiel + adulte | Ordre statique. Fusion inédite observée par l’adulte. |
| 3P · Fabriquer des mots | Configuration + adulte | Assemblage statique. Exactitude de lecture observée. |
| 3P · Écouter et écrire | Partiel + adulte | Autocomparaison statique si audio exact. Contrôle adulte. |
| 4P · Lire une histoire | Partiel + support commun | Lecture visuelle statique, justification ouverte accompagnée. |
| 4P · Construire des phrases | Partiel + contrat | Ordre canonique statique. Transformation ouverte accompagnée. |
| 4P · Écrire une légende | Partiel + adulte | Copie statique. Légende revue avec un adulte. |
| 5P · Comprendre et répondre | Partiel + adulte | Réception autonome si texte/clip. Réponse dialoguée accompagnée. |
| 5P · Changer et écrire | Partiel + contrat | Contraste statique, écrit libre hors application accompagné. |
| 6P · Lire et vérifier | Partiel + support commun | Lecture visuelle statique, preuve verbale accompagnée. |
| 6P · Transformer une phrase | Partiel + réponse courte | Ordre statique, phrase originale vérifiée avec adulte. |
| 6P · Rédiger et relire | Accompagné + extension | Consigne statique, révision sur papier avec adulte. |
| 7P · Trouver des preuves | Partiel + contrat | Accès texte statique, preuve libre accompagnée. |
| 7P · Expliquer et réviser | Accompagné + extension | Papier et grille accompagnés. |
| 8P · Comparer et résumer | Partiel + contrat | Sources visuelles statiques. Synthèse vérifiée par adulte. |
| 8P · Défendre une idée | Accompagné + extension | Débat avec adulte hors réseau, Live dialogué à étudier. |

Local utilise le texte et les ressources statiques éligibles. En l’absence de stimulus audio exact, un adulte peut lire le script. Une réponse vocale Live est indicative, sous protections et selon disponibilité. Toute croissance de média suit réemploi du statique, cache persistant compatible, puis production autorisée et contrôlée. La bibliothèque et les audios Kore et français restent préservés. [Matrice média](MENU-LOCAL-LIVE-MEDIA-MATRIX.md) · [Traçabilité par activité](PEDAGOGICAL-TRACEABILITY-MATRIX.md).

## Tableau 4 · Expérience et critères de POC-03

| Niveau | Expérience expérimentale | Contenu et moteurs | Preuves, limites et réussite sur Redmi |
|---|---|---|---|
| 3P | Trois menus de dock reliés aux leçons adéquates. | Contraste `بَ` / `بَا`, fusion, assemblage et dictée `بَاب`, ordre annuel et atelier syllabique, tuiles et ardoise. | L’enfant fusionne et lit un exemple inédit, reconstruit puis écrit un mot. L’adulte relève le décodage et la graphie avant modèle. Vérifier RTL, audio embarqué et retour à la leçon. |
| 6P | Deux menus d’appui et trois expériences guidées dans Mon programme. | Passage du jardin et transfert du club, recherche d’indice, temps/accord, petit texte révisé. Choix/ordre/observation, vocal phrase et ardoise en appui. | L’enfant cite un indice, explique, produit une transformation nouvelle et améliore une version. Réponse ouverte et versions accompagnées. Vérifier passage lisible, navigation, transfert et retour. |

## Tableau 5 · Décisions attendues

| Domaine | Décision du pilote |
|---|---|
| Pédagogie | Confirmer les objectifs et les critères de retour. Prévoir une revue de l’arabe et des niveaux d’aide avant l’essai avec enfants. |
| Ergonomie | Valider les espaces cibles et le chemin via Mon programme pour la 6P dans le POC. Décider après recette si un accès direct vaut une évolution. |
| Architecture | Autoriser l’option A pour l’expérimentation. Soumettre B et C seulement selon la preuve du besoin recueillie. |
| Contrats / Studio | Garder v1 pour l’essai. Mettre à disposition une instance approuvée si un aller-retour éditeur doit être qualifié. |
| Médias | Retenir les clips vérifiés et les replis accompagnés, réserver les décisions de consolidation, coût et service futur. |
| Suivi | Approuver la distinction des preuves et la future mission sur `not_evaluated`, avec conservation minimale et héritage v2. |
| Périmètre et recette | Autoriser explicitement 3P/6P, choisir le profil Redmi, l’accompagnement prévu et le point d’arrêt avant généralisation. |

## Articulation et suite

Le menu lance l’activité en apprentissage libre. « Mon programme » donne le contexte, le modèle, l’entraînement, le contrôle et la remédiation. En v1, l’activité liée par `activityIds` peut partager moteur et lot avec le menu. Dans la cible, les deux entrées portent le même identifiant d’activité ou de tâche et enregistrent une tentative une seule fois. Studio doit configurer niveau, compétence, menus, ressources, activités, leçons et critères, puis conserver ces champs lors du réexport. Le protocole prévoit import, modification, diff et validation dans Alif. [Intégration](ANNUAL-PROGRAM-AND-MENU-INTEGRATION.md) · [Studio et contrat](CURRICULUM-STUDIO-MENU-DESIGN.md).

Les **72 compétences `not_evaluated`** proviennent de la séparation entre les étapes annuelles réussies et les preuves d’atelier utilisées par le rapport. La mission future raccorderait les résultats unitaires fiables, l’aide et le transfert à la compétence. Les anciennes coches demeurent des repères de parcours. Cette correction peut être préparée sans attendre la conception d’un support partagé. [Suivi des preuves](ANNUAL-COMPETENCY-PROGRESSION-DESIGN.md) · [Architecture](PEDAGOGICAL-ENGINE-TARGET-ARCHITECTURE.md) · [Feuille de route V2](CURRICULUM-EVOLUTION-ROADMAP-V2.md).

## Qualification et livraison

- Worktree `D:\dev\IA\alif-codex-fireos5`, branche `work/alif-curriculum-poc-2p-8p`, base fonctionnelle `be1eadc`. Les huit documents précédents sont conservés dans `191bd5b`. Les 19 documents de conception font l’objet d’un commit séparé, dont l’identifiant accompagne la livraison.
- **33/33 suites TypeScript**, lint et quatre vérifications prebuild réussis. Le catalogue lexical signale des anomalies historiques non bloquantes déjà connues : 16 variations de traduction, 45 de visuel, une paire de vocalisation et un regroupement historique. Le contrôle documentaire et la comparaison Git couvrent les programmes, le 1P, le frontend, la progression, les modes, les médias et les audios. Aucun changement fonctionnel introduit.
- Les compilations Android, le Chromium hors réseau et les essais déjà validés sur Redmi relèvent du POC précédent. Cette mission n’a pas exécuté de nouvelle compilation APK ni de recette physique, n’a pas obtenu de validation humaine de l’arabe et n’a pas effectué d’appel Gemini payant. Le protocole Studio est préparé, sans instance externe exercée.
- [Prompt POC-03 prêt à soumettre après autorisation](ALIF-CURRICULUM-POC-03-PROMPT.md). La mise en œuvre et la recette attendent une décision explicite du pilote.
