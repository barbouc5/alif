# Qualification technique FIX-02

| Contrôle | Résultat |
|---|---|
| TypeScript | 38 suites réussies, dont les 36 suites historiques et 2 nouvelles. Exécution en séquentiel. Les contrôles historiques de cibles directes utilisent une configuration témoin. Les contrôles des programmes livrés vérifient les collections et les nombres exacts de bilans. |
| Lint et prebuild | Contrôle TypeScript et validation des huit programmes v1, des catalogues audio et lexical et de la localisation. |
| Builds | Web standard, Web Fire OS 5, Android standard, Android Fire OS 5 et lint Android Fire exécutés. Les entrées HTML, JS et CSS embarquées dans l’APK sont identiques à la build Web qualifiée. |
| Chromium Web | 13 scénarios réussis. Vérification des six menus, du retour de navigation, du filtre, du partage des résultats, de la dictée et des diacritiques, de l’ardoise, des brouillons, du transfert et de la PWA hors réseau. |
| Chromium Fire | 12 scénarios réussis sur le bundle Fire à 600 × 1024. Le scénario PWA est réservé au bundle Web standard. |
| Mise à jour Android | Émulateur dédié avec WebView 145. Installation de FIX-01, création d’une preuve et de deux versions d’un texte, redémarrage de l’ancien APK, puis mise à jour par `adb install -r`. Les données par niveau, la preuve, le brouillon et la révision sont retrouvés. Reprise et édition du texte depuis la collection en mode hors réseau. |
| Ressources et état historique | Comparaison Git pour le niveau 1, les cinq autres programmes, les médias et catalogues, le clavier, l’ardoise, la progression et les services audio et cache. |
| Signature | APK vérifié, même certificat que FIX-01. Un seul APK dans le dossier de livraison. |

## Anomalies et limites

Le scénario historique du tracé guidé passe ses sept premiers contrôles puis reproduit le délai sur l’Alif décalé et redimensionné. Le test du canevas réutilisé dans la dictée passe avec redimensionnement, conservation des traits, annulation et effacement. Les familles d’anomalies lexicales déjà signalées par prebuild restent visibles. Le build signale également la taille de certains bundles.

Le scénario Android vérifie la conservation après une fermeture normale laissant au WebView le temps de persister les dernières saisies. Aucune recette physique n’a été exécutée pour FIX-02. L’accessibilité de l’ardoise sur Redmi, le Live réel, le rendu des tablettes Fire physiques, la relecture pédagogique humaine et l’instance indépendante de Studio restent à qualifier. La qualification automatisée n’emploie aucun appel Gemini payant.

Journaux sur `D:/dev/IA/alif-curriculum-work/impl-03-fix-02/release`. [Référence de l’anomalie historique FIX-01](../fix-01/ALIF-CURRICULUM-IMPL-03-FIX-01-QUALIFICATION.md).
