# Qualification technique et non-régression

Le 19 décembre 2026, les contrôles automatisés ont porté sur le code `7fd9f74` et les fichiers Web extraits des deux APK. Chrome 159.0.8154.110 a utilisé des profils temporaires avec les accès externes bloqués. La préférence En ligne a exercé le repli local. Le lecteur HTML a produit les événements observés sans écoute humaine. L’inventaire, les panneaux et les parcours annuels utilisent aussi des lectures accélérées. Les mesures de synchronisation ci-dessous proviennent de scénarios distincts.

## Résultats automatisés

| Contrôle exécuté | Résultat |
|---|---|
| TypeScript et compilation | 43 scripts de test sur 43 avec code de sortie zéro, `npm run lint`, deux prebuilds, Web, Android Debug et Fire Debug avec lint Android réussis |
| Intégrité | 467 SHA-256 de l’audit retrouvés et 14 reçus conformes. FFmpeg a décodé les 481 fichiers avec signal non nul. Empreintes identiques dans chaque archive. |
| Catalogue | 305 ressources actives, dont 285 Kore et 20 Yvette. Le total physique inclut 466 fichiers sous audio, 14 sous audio-poc et un export composite. Catalogue lexical de 122 entrées vocalisées vérifié. |
| Références | 680/680 essais à travers le superviseur monté, avec légende, chemin, animation et fin contrôlés. 92 clés FR et 78 EN sur deux variantes et deux préférences de mode. |
| Interface | 60 consignes et 60 indices par variante sur les huit niveaux. Texte et piste contrôlés. 387 réponses annuelles et huit indices supplémentaires par variante. Bilans atteints, correction de Tanwin accessible. |
| Jeux et récompenses | Dix cas par variante dont les deux usages facultatifs. Les scénarios utilisent les boutons et tracés réels. Cinq cas de résultats variables injectés par langue et par variante, dont la récompense d’autocollant et les résultats vocaux. |
| Nombres | Huit combinaisons niveau, exercice et réponse par variante et par mode. Sept cas supplémentaires par variante en Local, dont erreur du média, réponse rapide et sortie. |
| Local | Service externe bloqué sur les deux sorties. PWA Redmi rechargée hors connexion, niveau 3P rétabli, 14/14 MP3 disponibles dans le cache et lus jusqu’à la fin. Fire utilise ses ressources embarquées. |
| Acquis | Migration 23/23, concurrence 3/3, changement de niveau 9/9. Retour 1P et progression 2P isolée, bilan persisté et écoute Kore locale sur profils de test. |
| Paquets | Contrôle ZIP, signatures, alignement, niveaux Android minimaux et égalité des sorties Web. Les certificats sont identiques à ceux de FIX-02. |

### Parcours en français par variante

| Niveau | Panneaux | Réponses | Réussites lues | Réessais lus | Passages lus / affichés | Indices annuels lus |
|---|---:|---:|---:|---:|---:|---:|
| 1P | 11 | — | — | — | — | — |
| 2P | 11 | 35 | 9 | 0 | 21/26 | 0 |
| 3P | 8 | 91 | 28 | 20 | 27/43 | 4 |
| 4P | 6 | 35 | 20 | 1 | 14/14 | 0 |
| 5P | 6 | 35 | 19 | 1 | 14/15 | 0 |
| 6P | 6 | 109 | 30 | 39 | 30/40 | 4 |
| 7P | 6 | 41 | 24 | 0 | 16/17 | 0 |
| 8P | 6 | 41 | 20 | 0 | 19/21 | 0 |

La première collecte Fire a laissé une réponse 2P sans événement enregistré. Le script cessait l’observation à 280 ms en l’absence de démarrage. Cette collecte est conservée sous `first-tasks-FireOS5.json`. Le second parcours complet, avec une fenêtre allant jusqu’à 2,5 s pour les lectures attendues, a enregistré les 150 réussites. Aucun changement applicatif entre les deux essais. Le premier écart ne permet pas d’établir sa cause avec certitude. Les 35 omissions silencieuses par variante suivent toutes un passage rapproché.

### Référence FIX-02

Mesures en millisecondes. Les deux premières colonnes sont l’intervalle entre la fin du média et le retrait. Les deux suivantes mesurent la durée totale d’affichage.

| Variante et préférence | Voix longue | Voix courte | Sans piste | Voix désactivée |
|---|---:|---:|---:|---:|
| Redmi Local | 1010 | 1006 | 3003 | 3012 |
| Fire Local | 1003 | 1000 | 3003 | 3004 |
| Redmi En ligne avec repli | 1009 | 1004 | 2999 | 3009 |
| Fire En ligne avec repli | 1009 | 1009 | 3007 | 3000 |

La fermeture visuelle conserve la lecture. Pause, reprise, deux prises successives, coupure volontaire, erreur de fichier et lecture ralentie ont aussi été exercées en Local. Le délai après lecture ralentie vaut 1002 ms sur Redmi et 1012 ms sur Fire. Le lecteur partagé, la file, l’expiration et l’animation sont identiques à FIX-02.

## Limites et éléments de preuve

Les écarts historiques de variantes lexicales, les avertissements Vite de taille et de résolution, ainsi que les avertissements Gradle et SDK n’ont pas empêché les builds. Les journaux de disponibilité du 18 mentionnent App Check refusé sur Redmi et Firebase AI Logic non configuré sur Fire. Aucun accès distant authentifié, usage du microphone, test des haut-parleurs, émulateur ou appareil physique lors de la reprise. La qualité phonétique et la conservation réelle du profil lors de la mise à jour restent à qualifier.

Les preuves brutes de reprise sont dans `D:\dev\IA\alif-curriculum-work\fennec-audio-impl-01\reprise-19\proofs` et les journaux TypeScript dans `reprise-19\tests`. Les fichiers JSONL regroupent les traces par variante et mode. Les fichiers panels et tasks sont vérifiables par `python docs/fennec-audio-impl-01/coverage.py <répertoire-des-preuves>` depuis le worktree. Le dossier Git `docs/fennec-audio-impl-01/proofs` conserve les synthèses, reçus et contrôles de signature.
