# Qualification technique globale

Le binaire correspond à `7974645d97a771d91bee924343b2367d1b5f7d19`. Les journaux de travail sont conservés sur `D:\dev\IA\alif-curriculum-work\impl-03`. Les essais utilisent des profils isolés.

| Contrôle | Résultat |
|---|---|
| TypeScript | 33 suites historiques et 2 nouvelles suites en séquentiel, 35 réussies. Les nouvelles suites couvrent huit scénarios de contrat, écriture, persistance et preuves. Les assertions historiques de navigation contrôlent désormais le chemin des ateliers via les leçons 3P, tout en maintenant les contrôles de routage des autres niveaux. |
| Lint, prebuild et contrats | `npm run lint` et `npm run prebuild` réussis. Huit programmes découverts, import et réexport JSON qualifiés, médias et catalogues vérifiés. |
| Web et profil Fire OS 5 | Builds Vite réussis pour les deux profils. Les avertissements de taille du bundle et de résolution du dossier des locales sont non bloquants. |
| Chromium 158 | 10 scénarios intégrés réussis sur le Web à 390 × 844 et 9 sur les assets Fire OS 5 à 600 × 1024. Ouverture des six menus, navigation libre et guidée, lecture des sons Kore, RTL, réponse stricte, transformation, brouillon, révision, bilan unique, maîtrise visible et retour au 1P. Sur le build Web, rechargement PWA sans réseau et ordre corrigé hors réseau. |
| Standard Android | `assembleDebug` réussi. Signature et package vérifiés. Le bundle Web incorporé est identique au build qualifié. |
| Android Fire OS 5 | `assembleDebug` et `lintDebug` réussis. Sortie interne de compilation réservée à la qualification technique. |
| Local, Live et cache | Contrôles Local dans Chromium avec réseau externe bloqué, et tests des services vocaux, de l’enrichissement et du cache avec simulations. Les fichiers des services et la bibliothèque statique restent identiques à `be1eadc`. |
| Intégrité | Diff nul avec `be1eadc` sur les programmes 1P, 2P, 4P, 5P, 7P et 8P, `public`, `resources`, les données statiques et les services Local/Live/cache contrôlés. Les audios Kore et français sont préservés. |

La première recette intégrée a révélé que l’écriture d’un repère historique pouvait remplacer les preuves annuelles. La correction préserve les réponses et a été vérifiée par un test dédié et par la double soumission du bilan dans Chromium.

**Anomalies préexistantes.** Les variations historiques des traductions, des visuels et de la vocalisation du catalogue restent signalées par le validateur lexical. Le scénario Chromium de tracé historique expire toujours sur l’alif en deux gestes avec redimensionnement. Le même échec est consigné sur le POC précédent et sa base. Les sept contrôles initiaux du scénario passent. Aucun test de tracé n’a été retiré ou affaibli. [Qualification du POC précédent](../curriculum-poc/ALIF-CURRICULUM-POC-01-QUALIFICATION.md).

**À qualifier sur le terrain.** Redmi et tablettes physiques, retour Android et clavier selon le système, qualité pédagogique par une personne qualifiée, Gemini Live réel sous protections et aller-retour d’un Studio indépendant. Les tests navigateur simulent les tailles d’écran et ne remplacent pas ces contrôles. [Plan de recette](REDMI-GLOBAL-ACCEPTANCE-TEST-PLAN.md) · [APK](APK-DELIVERY.md).
