# Qualification technique FIX-01

Source de l’APK `b41bedeb4441839fa67e10f98142c649ea69a5ea`. Journal de qualification local `D:/dev/IA/alif-curriculum-work/impl-03-fix-01`.

| Contrôle | Résultat |
|---|---|
| Suites TypeScript | 35 suites historiques et 1 nouvelle, exécutées en séquentiel. 36 réussies, 0 échouée. |
| Lint, prebuild et contrats | Réussis. Huit programmes v1 et les catalogues validés. Les quatre familles d’anomalies lexicales historiques restent signalées par le validateur. |
| Build Web et Web Fire OS 5 | Réussis. Les fichiers d’entrée HTML, JS et CSS du Web standard sont identiques aux fichiers du nouvel APK. |
| Chromium, build Web à 390 × 844 | 11 scénarios réussis, incluant le rechargement de la PWA sans réseau. |
| Chromium, build Fire à 600 × 1024 | 10 scénarios réussis. |
| Android standard et Fire OS 5 | Compilations réussies. Lint Android Fire réussi. |
| Émulateur Android dédié, WebView 145 | Ancien APK IMPL-03 puis nouvel APK installés avec `adb install -r`, Wi-Fi et données mobiles coupés. Vérification du même horodatage de première installation, des données par niveau, d’une preuve de lecture, du brouillon, de la version révisée et de sa reprise modifiable au clavier intégré. |
| Signature | Vérification `apksigner` réussie, certificat identique à celui de l’APK IMPL-03 livré. |
| Intégrité | Comparaison Git avec `1aa57e6` des programmes 1P, 2P, 4P, 5P, 7P et 8P, des ressources embarquées, des médias, des services audio et cache et de la persistance. Les seuls ajouts aux données de 3P et de 6P sont des options d’interaction. |

Le scénario Chromium vérifie l’accès aux six menus depuis la carte et le dock, la présence du lecteur dans `main`, le retour du focus, les ateliers liés et les deux chemins vers la même évaluation. En dictée, `قِطّ` passe avec les signes demandés. Il couvre le déplacement du curseur, le passage explicite à l’IME, l’ardoise commune, son effacement, son annulation et la conservation de l’encre après redimensionnement. Une comparaison manuscrite sans observation est comptée comme participation. Les tentatives répétées, les repères uniques et les deux versions d’un texte sont vérifiés.

### Anomalie historique

Le scénario dédié au tracé guidé passe ses sept premiers contrôles puis dépasse son délai sur « Alif décalé, irrégulier et inversé, en deux gestes avec redimensionnement ». C’est le même échec que dans la qualification IMPL-03. Le redimensionnement du canevas réutilisé dans les dictées annuelles passe son propre test. [Qualification IMPL-03](../ALIF-CURRICULUM-IMPL-03-TECHNICAL-QUALIFICATION.md).

### Limites de vérification

Le test de mise à jour confirme d’abord par redémarrage que les données de l’ancien APK ont été écrites sur le disque. Un arrêt forcé immédiat de son WebView pendant l’enregistrement a perdu les dernières saisies lors d’un essai préparatoire. La recette utilise une sortie normale avant la mise à jour.

Le test Fire porte sur le bundle, Gradle, le lint et Chromium. Le Redmi et les deux tablettes Fire physiques restent à qualifier. Le mode Live et son cache ont été couverts par les suites locales existantes et restent à vérifier avec le service réel sur Redmi. La recette pédagogique humaine et celle de Curriculum Studio indépendant restent ouvertes. Aucun appel Gemini payant n’a été lancé.
