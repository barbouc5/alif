# Conception des menus dans Curriculum Studio

Le flux exécutable observé est JSON v1 → découverte → validation → navigation/rendu Alif. Aucun Studio autonome ni export d’instance n’a été fourni. Les fonctions d’édition décrites ci-dessous sont des capacités à vérifier ou à prévoir. La validation d’un JSON dans Alif ne couvre pas un aller-retour d’éditeur. [Constat de l’audit](../CURRICULUM-STUDIO-CAPABILITY-MATRIX.md) · [Schéma v1](../../CURRICULUM_JSON_SCHEMA.md).

| Besoin d’auteur | Disponible dans le flux actuel | Extension ciblée et responsable de la limite |
|---|---|---|
| Niveau, objectifs, sources, compétences | `metadata`, `competencies`, références du plan et objectifs. | Rendre visible le lien page → tâche dans l’éditeur proposé. La pertinence de la source relève de la revue éditoriale. |
| Menu et ordre des ateliers | `themes` et cible, `activities`, lots, icônes et ordre. Six catégories pédagogiques visibles au maximum. Une seule appartenance visible par instance. | Pour ouvrir une leçon depuis un menu, ajouter éventuellement un variant facultatif de cible et son rendu. La limite est celle du contrat et de l’App. |
| Séquence, leçon, diagnostic et évaluation | `annualPlan`, activités liées, trois formats de tâche et `minCorrect`. | Option B : regrouper des tâches avec une référence de support commune. Générer des previews avec un cas valide et rendre les références brisées explicites. |
| Réponse, grilles et remédiation | Choix, ordre exact, observation, feedback et conseil de révision, lien par compétence dans le lecteur. | B : réponse courte avec règles et alternatives d’aide ou remédiation explicites sur un item. Distinguer saisie, preuve persistée et décision de maîtrise. |
| Médias et modes | `resourceSets`, références packs, politiques d’atelier et `listening` avec audio statique, script ou besoin dynamique documentaire. | Afficher en prévisualisation Local autonome / accompagné / indisponible et workflow Live. Ajouter une métadonnée facultative uniquement si la capacité ne peut pas être déduite de sources valides. |
| Preuve commune | L’item indique déjà `competencyId`. Les repères annuels sont stockés à part. | La convergence peut d’abord exploiter les identifiants existants. Règle de maîtrise explicite facultative si l’édition doit l’ajuster. Moteur de progression et persistance à qualifier. |

### Proposition de saisie et contrôle d’export

L’auteur choisit le niveau, la compétence, l’activité et le type de preuve. La fiche du menu montre l’ordre et les membres résolus. Une fiche de support liste l’actif ou son texte, ses questions et la disponibilité par mode. L’aperçu avertit sur média absent, moteur/instrument de preuve incompatible, tâche sans lien et diffusion d’un texte protégé. La source et le statut de la licence sont révisés en dehors de la seule validation structurelle. Les ID restent stables si le libellé, la langue d’accompagnement ou l’icône évoluent. Une révision qui change l’exercice doit protéger l’interprétation des preuves antérieures.

### Protocole Studio–Alif à exécuter quand une instance sera autorisée

| Étape | Vérification de sortie |
|---|---|
| 1. Identifier instance, version, autorisation et bac à sable. Importer une 1P historique et le témoin 3P/6P de POC-03 le moment venu. | Jeux d’entrée archivés sur D:, versions visibles, erreur d’import interprétable. |
| 2. Modifier l’ordre ou la cible d’un menu. Changer un contenu, configurer une activité et réexporter. | Modification attendue localisée et lisible. |
| 3. Comparer avant/après en ignorant seulement la sérialisation neutre. | Contrôler IDs, références de compétence, unité/leçon, paramètres, lots, sources, texte arabe et politique Local/Live. L’ordre des items et des menus reste significatif. |
| 4. Tester un cas invalide et un ancien programme. | Un doublon, une référence manquante et un contenu/mode incompatible reçoivent des diagnostics. L’ancien programme garde ses données et ses routes. |
| 5. Valider en CLI puis utiliser l’export dans une copie de qualification Alif. | JSON v1 validé, médias résolus et routes de l’accueil, dock et leçon cohérentes. |
| 6. Rejouer les parcours libre/guidé, Local et Live autorisé, retour et acquis. | Concordance d’exécution et de rendu. Rapport des champs perdus, non pris en charge ou rendus différemment. |

Le protocole reste préparé. Les clones d’analyse n’établissent que la capacité du contrat et du routeur, et ne font appel à aucun éditeur. [Périmètre de POC-03](ALIF-CURRICULUM-POC-03-REVISED-SCOPE.md).
