# Qualification technique

Source `585f32e2f053181acf7f49b43a6a0bbdab157bed`, branche `work/alif-pedagogical-impl-01`. Les vérifications ci-dessous ont été exécutées avec les fichiers temporaires et les résultats sur D:.

| Contrôle | Résultat constaté |
|---|---|
| TypeScript | 38 suites historiques et 1 nouvelle, 39/39 en séquentiel, aucun échec. La nouvelle suite contrôle les contrats, les clés stables, les cibles et la reprise sans preuve. |
| Lint, prébuild, JSON | Réussis. Huit programmes, catalogue audio et lexical, ressources et localisation validés. Les trois véritables JSON de FIX-02 pour 1P, 3P et 6P ont aussi passé la validation et l’aller-retour. |
| Web et bundle Web Fire OS 5 | Builds réussis. Vérification octet par octet de l’index et des fichiers JS/CSS d’entrée dans les deux APK et dans leurs builds Web. |
| Chromium | 16 scénarios sur le bundle standard et 15 sur le bundle Fire, avec volumes représentatifs, accès aux six menus, reprise, correction aidée, mode hors réseau sur la PWA et clavier RTL. |
| Tracé sur Chromium | 29 scénarios verts. Le test historique du redimensionnement surveillait le message éphémère du superviseur. Le diagnostic a constaté l’achèvement réel et la récompense en dépit d’un délai dépassé sur ce sélecteur. Le test vérifie désormais l’état visuel persistant « Tracé réussi » et conserve les contrôles indépendants sur les récompenses et la persistance. Le moteur historique de tracé est intact. |
| Android standard et Fire OS 5 | Compilations réussies. Gradle a signalé des dépréciations existantes et Vite la taille du bundle. |
| Mise à jour FIX-02 | Réussie avec l’APK signé final sur l’AVD dédié hors réseau, Android API 37 et WebView 145. `adb install -r` a conservé la date de première installation, le niveau, les données par niveau et les deux versions du brouillon. La saisie intégrée reprend sur le nouvel APK. |
| Intégrité | Aucun changement dans le socle public, les modules natifs et les six autres programmes, dont 1P. Toutes les tâches et les anciens transferts de 3P/6P ont été comparés par identifiant à FIX-02. Les services Local/Live et de cache ne font pas partie du diff. |

Les avertissements historiques du catalogue lexical restent visibles. Le build Fire OS 5 et les tests Chromium ne remplacent pas un essai sous Fire OS 5. Le Live réel, une instance indépendante de Studio, l’ergonomie observée avec des enfants et la recette physique Redmi sont à qualifier. Aucun appel Gemini payant n’a été effectué.

Les journaux détaillés se trouvent dans le répertoire `logs` de la livraison sur D:. [Binaire et signature](APK-DELIVERY.md) · [Recette Redmi](REDMI-GLOBAL-PEDAGOGICAL-ACCEPTANCE-TEST-PLAN.md)
