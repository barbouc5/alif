# Prompt prêt à soumettre · ALIF-CURRICULUM-POC-03

> Soumettre ce mandat après validation explicite de l’implémentation par le pilote.

## Mission et point de départ

Implémenter et qualifier un essai de différenciation pédagogique **3P et 6P** dans Alif. L’enfant de 3P doit fusionner, construire, lire et encoder des mots. L’enfant de 6P doit comprendre un passage, rechercher un indice, justifier, transformer et réviser. Montrer des réponses et des preuves distinctes.

Travailler dans `D:\dev\IA\alif-codex-fireos5`, branche `work/alif-curriculum-poc-2p-8p`, en tenant compte du commit fonctionnel `be1eadc` et des commits documentaires suivants. Vérifier l’état Git avant toute modification. Conserver les travaux existants. Tous les fichiers de travail, caches et journaux restent sur D:. Garder les acquis Redmi du pilote. Lire les [spécifications de POC-03](ALIF-CURRICULUM-POC-03-REVISED-SCOPE.md), les [exemples de parcours](MENU-CONTENT-AND-LEARNING-PATHS.md), la [projection](CAPABILITY-TO-MENU-MATRIX.md), les [modes](MENU-LOCAL-LIVE-MEDIA-MATRIX.md) et la [recette](REDMI-ACCEPTANCE-TEST-PLAN-3P-6P.md).

## Périmètre d’implémentation autorisé par le mandat futur

Exploiter l’option A exclusivement. Modifier les données de programme **3P et 6P seules** et leurs documents de recette. Utiliser le schéma v1, les moteurs existants, les paramètres consommés, l’ardoise, les tâches choix/ordre/observation et les liens de leçon existants. Préserver les IDs réutilisés quand l’activité conserve sa nature. Lorsque l’activité change d’opération ou de lot de façon substantielle, tracer le nouvel ID et vérifier les conséquences sur les acquis. Les autres niveaux, médias, moteur, contrat, progression, persistance, UI, Studio, Local, Live et cache restent hors périmètre. Aucune génération de média, dépense Gemini, fusion ou publication. Toute évolution d’architecture, de données enfant ou d’audio nécessite une nouvelle décision du pilote.

1. **3P.** Configurer `3p-syllabes`, `3p-mots`, `3p-dictee`. Lier les ateliers aux leçons pertinentes. Modéliser le contraste `بَ` / `بَا`, la fusion guidée, la lecture d’un mot nouveau, la forme liée et la dictée avec modèle masqué avant réponse. Vérifier les clips Kore existants pour `بَاب` et `قِطّ`. Indiquer sur la fiche les actions accompagnées et la preuve que le moteur ne recueille pas seul.
2. **6P.** Configurer les entrées d’appui `lire-a-voix-haute` et `preparer-un-ecrit`. Placer les expériences « Lire et vérifier », « Transformer une phrase », « Rédiger et relire » dans les leçons de Mon programme. Embarquer le passage original du jardin et un transfert au club. Utiliser choix ou ordre pour la réponse guidée et une grille adulte pour l’indice, la production et la retouche. Garder l’écrit long et ses versions sur papier pour l’essai.
3. **Calibrer.** Relire l’arabe avec une personne qualifiée si disponible, documenter seuil, aides et transfert. Retenir un exemple jamais montré en pratique pour chaque famille clé. Reporter séparément réussite, participation, preuve assistée, incident et résultat indisponible. Les ratios de réussite sont expérimentaux.
4. **Qualifier.** Vérifier les invariants Git, l’intégrité des ressources et du niveau 1. Exécuter les 33 suites en séquentiel, `npm run lint` et `npm run prebuild`. Rejouer la navigation et les formes de réponse dans l’environnement disponible. Préparer la fiche de recette Redmi avec les identifiants finaux, les résultats et limites. Une recette effectuée par le pilote ou sur appareil doit mentionner modèle et build. Les simulations, l’accès Studio externe et la validation humaine sont identifiés à part.
5. **Livrer pour décision.** Fournir la liste des changements, le diff de données, les tests, les preuves, les défauts observés et le commit de travail demandé. La recette Redmi doit montrer ce que l’enfant fait en 3P et 6P et ce que l’adulte vérifie. Proposer les options B/C seulement après analyse des écarts. Attendre la décision du pilote avant extension, généralisation ou fusion.

## Critères de sortie

Les deux programmes sont valides et différenciés dans l’application, les menus et liens lancent effectivement les activités et les preuves sont interprétées avec leurs limites. Le socle et les validations acquises sont préservés. Les fonctionnalités accompagnées et les capacités différées sont visibles dans le rapport et la recette. Les observations de l’essai orientent les prochains travaux sans attribuer une maîtrise à la simple réalisation d’un atelier.
