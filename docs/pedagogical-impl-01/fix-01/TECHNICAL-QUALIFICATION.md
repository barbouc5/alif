# Qualification technique

| Contrôle | Résultat |
|---|---|
| Lint et prébuild | Réussis. Huit programmes, contrats v1, fichiers audio, catalogue lexical, localisation et nouvelles références validés. |
| TypeScript | 39 suites historiques et 1 nouvelle suite, 40/40 en séquentiel. La nouvelle suite couvre les comparaisons des 29 leçons, l’aller-retour, le catalogue et le rejet des sources mal formées. |
| Web, Android standard, Web Fire et Android Fire OS 5 | Builds réussis. Les index et ressources JS/CSS vérifiés correspondent aux versions embarquées dans les APK. |
| Chromium | 16 scénarios sur le bundle Web standard et 15 sur le bundle Fire. Conservation des chemins historiques, écoute statique sur une carte, ouverture et fermeture du dock, limite de navigation et clavier hors réseau. |
| Tracé et ardoise | 29 scénarios historiques du tracé réussis. Le scénario de redimensionnement d’ardoise en cours de dictée et les contrôles de preuves ont également été rejoués sur les deux bundles. |
| Mise à jour depuis 585f32e | Vérifiée sur l’AVD `alif_pedagogical_fix01_update`, Android API 37 hors réseau. Appairage de signature, date de première installation, données par niveau, preuve, historique de rédaction et curseur de leçon conservés. L’ouverture du dock après reprise et la saisie au clavier intégré sont exercées. |
| Socle et niveaux historiques | Diff vide pour `public`, les projets Android et les six programmes hors 3P et 6P. Les identifiants et définitions des tâches antérieures de 3P/6P sont repris. Aucun appel externe payant. |

Le contrat réutilise `annualPlan.supports`. Une entrée peut contenir des `cards` avec un exemple, une mise en évidence, une illustration du catalogue et un clip statique facultatifs. La référence existante `supportRef` pointe vers le support. `visualToken` choisit explicitement une illustration connue et `path` référence un fichier existant sous `visuals/`. Les deux formes sont exclusives dans une illustration. Les clips présentés dans les cartes restent réservés à la présentation et ne se déclenchent pas au milieu d’une réponse évaluée. La validation locale et l’aller-retour JSON sont qualifiés. L’éditeur Curriculum Studio indépendant reste à qualifier.

Les avertissements de taille Vite, les dépréciations Gradle et les variantes historiques du catalogue lexical restent visibles. Chromium simule les dimensions Fire. La WebView physique Fire OS 5, les usages Live réels et l’observation pédagogique sur le Redmi restent à vérifier. Les journaux et captures sont conservés sur D:.

[Contrat](../../../src/curriculum/annualPlan.ts) · [Tests de contrat et médias](../../../scripts/test-lesson-enrichment.ts) · [APK](APK-DELIVERY.md)
