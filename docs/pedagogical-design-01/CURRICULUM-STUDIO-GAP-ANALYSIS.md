# Curriculum Studio et capacités à compléter

Le contrat v1 du FIX-02 reste le point de départ. Le registre et le lecteur annuel couvrent la plupart des exercices des prototypes. L’écart prioritaire concerne l’édition et le rendu de la démarche qui précède l’exercice.

| Besoin | Déjà disponible | Minimum à envisager après validation |
|---|---|---|
| Programme, progression et bilans | Plan annuel, unités, compétences, leçons, bilans, transfert et remédiation. | Reprise d’une étape à l’intérieur de la leçon. Garder les clés historiques. |
| Menus, notions, contextes | Collections ordonnées de leçons, titres, objectifs, domaines et contextes. | Entrée libre facultative vers un bloc de la leçon. Garder la notion dans sa définition canonique. |
| Supports | Texte, liste de mots, image, audio et référence partagée pour les tâches. | Référence depuis un bloc de cours. Mise en évidence d’une partie du support quand la démonstration l’exige. |
| Explication et exemple travaillé | Consigne, modèle, indice, retour et remédiation courte. | Blocs ordonnés d’explication et de démonstration. Rendre visible le geste avant la soumission. |
| Pratique et autonomie | Entraînements, réponses courtes, assemblage, choix et observation. | Bloc de pratique référençant une tâche existante. Marquer les aides dans la même chaîne de preuves. |
| Correction et remédiation | Rétroaction de tâche et possibilité de rejouer. | Lien d’une difficulté vers un bloc précis, puis un essai comparable distinct. Commencer par les erreurs probables documentées. |
| Rédaction et oral | Brouillon, version révisée, grille de lecture et observation. Studio vocal pour des cibles paramétrées. | Montrer l’exemple oral, le plan et les critères. Garder le dialogue libre dans l’observation pour la première tranche. |
| Édition et recette | Validation et sérialisation des programmes locaux. | Prévisualisation enfant et adulte dans Studio, export, réimport et conservation des références. L’instance indépendante reste à qualifier. |

### Outils à réemployer

| Moyens actuels | Usage dans une leçon |
|---|---|
| Explorateur lexical, reconnaissance, paires, nombres | Préparer le sens, comparer des formes, sélectionner le mot entendu ou situer une quantité. |
| Tuiles, assemblage de mots, ordre séquentiel | Montrer et construire une liaison. Reconstruire le mot ou la phrase, puis lire l’ensemble. |
| Ardoise, tracé et canevas créatif | Démontrer un geste, copier, écrire sur dictée, comparer ou dessiner un repère. L’encre seule reste une participation. |
| Clavier arabe, réponse courte, dictée, transformation | Produire l’orthographe attendue et transformer la phrase. Conserver les diacritiques si le critère le demande. |
| Audio du catalogue, lecture et studio de prononciation | Écouter la consigne ou la cible, lire, réécouter et comparer. La reconnaissance Live peut guider une reprise lorsqu’elle est disponible. |
| Support de lecture, choix, observation, brouillon et révision | Chercher une information, formuler une justification et retoucher un message. Apprécier la qualité des productions ouvertes avec une grille. |

[Registre des neuf outils](../../src/curriculum/toolRegistry.ts) · [Capacités en production](../curriculum-impl-03/PEDAGOGICAL-ENGINES-IMPLEMENTATION.md).

### Extension déclarative à étudier

Un champ optionnel de leçon, par exemple `learningSteps[]`, associerait un ID stable et un type de geste à un texte, à un support ou à une tâche existante. Une leçon peut proposer **Écouter les deux sons**, puis **Voir comment l’alif prolonge**, **Construire le mot** et **Essayer sur un nouvel exemple**. L’éditeur réutilise `supportRef` et les IDs des tâches. La consultation d’un bloc indique un point de reprise et ne produit pas une note. Sans blocs, la leçon retrouve son chemin historique. Les besoins de cette tranche sont exprimables par des blocs de cours et les outils actuels.

L’aller-retour Studio doit couvrir un export 1P historique, un programme FIX-02 et les deux nouvelles unités. Vérifier ordre, références de tâches et fixité du média local, masquage des réponses et reprise dans les deux parcours. Refuser un renvoi absent ou circulaire, un ID hors du niveau et un média absent qu’une définition annonce comme autonome en Local. Une ancienne version doit recevoir un export compatible avec son lecteur. [Contrat actuel](../curriculum-impl-03/fix-02/MENU-COLLECTION-CONTRACT.md).

### Ressources

Les situations, textes, consignes, exemples et critères sont des définitions pédagogiques. Audios et illustrations sont référencés. En Local, privilégier le socle existant, une présentation textuelle ou un script lu par un adulte quand le protocole l’autorise. Le Live peut enrichir les usages déjà autorisés avec cache persistant et sans promotion automatique au statique. Un exemple généré non relu reste hors d’une évaluation de référence. Préserver les audios Kore et français, les modes, les acquis et le niveau 1.
