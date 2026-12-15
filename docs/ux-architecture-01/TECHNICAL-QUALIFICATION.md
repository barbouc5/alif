# Qualification technique

Source de l’APK `2d2e8dc7e2cd3ff7bf9c8e2ae6a86dc9acce0887`. Les outils, caches, captures et journaux sont restés sur D:.

| Contrôle | Résultat |
|---|---|
| Contrats et suites | Lint et prébuild exécutés. Huit programmes validés. 40 suites TypeScript historiques et une nouvelle suite, 41/41 en séquentiel. |
| Web et Android | Compilation Web, Android standard et Web/Android Fire OS 5 réussies. Vérification des contenus Web d’entrée embarqués dans les deux APK. |
| Scénarios historiques | 16 standard, 15 du bundle Fire, 29 de tracé et parcours historiques, soit 60 réussites. Navigation rebranchée sur les entrées actuelles. Les vérifications des acquis et des réponses demeurent. |
| Nouveaux scénarios UX | Les sept niveaux ont été rejoués avec leurs menus libres sur les deux bundles Chromium. Les contrôles vérifient le changement de leçon, les phases, les sept modèles et la géométrie pendant les notifications, avec fermeture automatique et manuelle. |
| Mise à jour depuis FIX-01 | Installation de mise à jour sur émulateur dédié, hors réseau. Conservation des preuves, des niveaux, des versions de brouillon et du curseur d’une leçon. Ouverture de la nouvelle liste locale au point de reprise. |
| Non-régression 1P | Captures accueil et tracé comparées. Variations de lissage inférieures ou égales à deux niveaux RVB sur 255. Tests de tracé, récompense, changement de niveau et retour à l’accueil réussis. |
| Contenus et médias | Diff Git vide sur les huit programmes, le socle public et les deux projets Android natifs. Les identifiants et la politique Local/Live n’ont pas été modifiés. |

Les avertissements historiques Vite, Gradle et du catalogue lexical restent présents. La compatibilité de compilation et les simulations de taille n’établissent pas le rendu de la WebView réelle sous Fire OS 5. Le Redmi physique, Gemini Live réel et Curriculum Studio indépendant restent à exercer. Aucun appel payant n’a été lancé.

[Journal de qualification](D:/dev/IA/alif-curriculum-work/ux-architecture-01/logs/chromium-standard-release.log) · [Matrice des niveaux](LEVELS-2P-8P-QUALIFICATION-MATRIX.md) · [APK](APK-DELIVERY.md)
