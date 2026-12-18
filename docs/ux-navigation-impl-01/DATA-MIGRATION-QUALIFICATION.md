# Persistance et qualification de mise à jour

## Décisions de stockage

Le schéma alif_compagnie_progress_v2 reste en version 2. Les données de niveau, préférences, points et acquis gardent leurs clés. La capacité annualWriting passe de 12 à 128 entrées pour accueillir les réponses brèves dans le stockage existant et limiter l’éviction des productions longues. Cette capacité reste bornée. Le programme ne fabrique ni résultat par défaut ni copie des médias.

La clé de navigation additive alif.navigation.v1 est suffixée par niveau, identifiant, version de curriculum et resetId. Elle ne contient que des identifiants et la position éventuelle d’exemple. La liste est bornée aux 64 leçons les plus récentes, dédoublonnées. La phase est dérivée. Un menu libre, un atelier, un bilan en cours et une relecture ne remplacent pas la position scolaire. Les résultats restent partagés.

La reprise valide les leçons, tâches et étapes, recalcule le parent et borne l’exemple. Elle écarte les leçons terminées ou dont le bilan est déjà réussi. En l’absence de repère valide, elle examine les positions V2 dans l’ordre du programme, puis les tâches restantes des fiches et enfin la première leçon. FIX-02 ne permet pas de reconstituer un ordre chronologique certain. Une configuration retirée ou un stockage de navigation indisponible ne déclenche pas de purge V2. La pile, les panneaux ouverts, l’encre temporaire et les réponses transitoires d’un bilan ne sont pas sérialisés dans ce repère.

## Essai des deux APK livrés

Un AVD isolé alif_navigation_impl_01_release, Android API 37 x86_64, port 5584, a reçu successivement les deux paires de packages, Wi-Fi et données coupés. [update.mjs](update.mjs) refuse une cible physique et contrôle le nom de l’AVD. Les données de test sont synthétiques. Après installation de chaque FIX-02, l’interface choisit 6P et coupe le son. Le script prépare dans la WebView 29 étoiles, total 42, série 3, deux lettres acquises en 1P, l’étape indice de coin-indice et deux versions arabes de jardin-revision-texte. Il force l’arrêt et relit le stockage avant de lancer la mise à jour.

| Variante | Première installation, heure système AVD | Résultat |
|---|---|---|
| Redmi | 2026-12-18 07:42:10 | [Avant](proofs/Redmi-before.log) · [Après](proofs/Redmi-after.log) · conforme |
| Fire OS 5 | 2026-12-18 07:42:44 | [Avant](proofs/FireOS5-before.log) · [Après](proofs/FireOS5-after.log) · conforme |

Les deux installations adb install -r ont renvoyé Success, sans désinstallation ni effacement. Même firstInstallTime et égalité profonde de la totalité de V2, seule clé présente dans le profil de test avant mise à jour. Les deux versions ont repris indice. Retour Android a refermé le menu puis rejoint l’unité, le programme et l’accueil. La confirmation de sortie a été annulée. Après arrêt forcé, 6P et le nouveau point passage ont été restaurés.

Les contrôles navigateur vérifient aussi la reprise de dictée 3P, la rédaction 8P, le brouillon et sa révision 6P, le changement de niveau et le détour libre. La migration V2 et la concurrence sont testées séparément. Le cache dynamique alimenté en ligne, les autorisations microphone d’un appareil existant et un redémarrage complet d’une tablette restent hors de cette preuve.
