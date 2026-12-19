# Qualification technique · Fennec FIX-01

19 décembre 2026 · Application `9135381` · Tests `06236a0` · **PASS** pour la correction visuelle et interactive.

## Validation fonctionnelle du pilote

Le pilote confirme que la disparition de l’avatar est résolue et juge le comportement observé satisfaisant. Sa validation porte sur FIX-01. Les résultats automatisés ci-dessous restent distincts de cette décision. Le pilote n’a pas fourni de relevé par appareil ni par scénario.

## Résultats exécutés

| Contrôle | Observation |
|---|---|
| Compilation et tests | `npm run lint` (tsc), 43/43 scripts TypeScript, builds Web et Android Debug des deux variantes, lint Fire réussis |
| Données | Migration 23/23, concurrence 3/3, changement de niveau 9/9. Profils de test uniquement. Bilan après rechargement, retour en 1P et progression 2P isolée contrôlés |
| Navigateurs | 31/31 exécutions terminées avec code zéro, puis vérification indépendante des traces vocales avec `coverage.py` |
| Comparaison visuelle | 56 captures avant correction et 72 après. Zéro cadre vide parmi les 72 captures finales. Les 128 images ont été ouvertes par le navigateur depuis la galerie locale |
| Continuité | 123 changements d’état enregistrés sur Redmi, 121 sur Fire. Aucun SVG recréé, masqué ou hors du cadre attendu dans les échantillons du scénario final |
| Défilement et taille | 126/126 mesures conformes par variante sur sept situations, neuf formats et deux positions. Aucun recouvrement détecté des commandes contrôlées |
| Panneau | Visage rendu et accessible à son emplacement à l’entrée de 60 activités par variante en 320 × 568, puis ouverture et lecture. De 1P à 8P, répartition de 11, 11, 8, 6, 6, 6, 6 et 6 activités |
| PWA Redmi sans réseau | Après rechargement, 194 pixels orange dans le cadre avant, pendant et après le dessin. Le bouton se désactive pendant le trait puis redevient utilisable |
| Audio | 481/481 MP3 conservés et décodés. Voir NON-REGRESSION-AUDIO.md pour les 680 essais, les parcours et les mesures FIX-02 |
| Livraison | Signatures, API minimales, alignement, CRC ZIP, empreintes et identité entre sorties Web et APK vérifiés. Voir APK-DELIVERY.md |

## Méthode et portée des preuves

Chrome 159.0.8154.110 sur ordinateur, profils temporaires, ressources Web extraites des APK servies sur boucle locale, accès externes bloqués. Les noms Redmi et FireOS5 désignent les variantes. Les deux formats principaux sont 393 × 873 et 600 × 1024. L’essai de géométrie utilise aussi 393 × 873 pour Fire. Le balayage couvre 320 × 568, 360 × 640, 393 × 873, 430 × 932, 600 × 1024, 800 × 1280, 1024 × 600, 873 × 393 et 640 × 360. Il porte sur l’accueil, le programme avec compteur normal puis à cinq chiffres, l’unité, la leçon, les ateliers et l’ardoise.

Le script `avatar.mjs` échantillonne la position, les dimensions, l’identité, la visibilité et les animations à chaque rappel de rendu et conserve les changements dans `trace.json`. Il vérifie aussi le rendu des pixels orange du visage dans une zone de 44 × 44 px centrée sur la cellule. Seuil de 100 pixels, minimum de 170 après correction, zéro dans les cadres vides reproduits. Les captures ponctuelles complètent les traces. Elles ne certifient pas chaque image produite sur appareil.

Les actions incluent trait maintenu, annulation du tracé, effacement, comparaison, écoute et mot suivant en 3P à 8P. En 2P, le script sélectionne les cartes tirées en utilisant leurs clés, provoque une erreur puis un gain, change le nombre de trésors rapidement, réinitialise et navigue. Les interventions silencieuses, l’encouragement, la voix fermée ou interrompue et l’erreur réseau volontaire utilisent aussi des événements contrôlés envoyés au superviseur monté. Les traces enregistrent les événements média, les classes de mouvement et le retour au repos. Les PNG et les traces se trouvent sous `visuels/<version>-<variante>` dans la livraison.

## Incidents de qualification

- Une première exécution groupée est restée bloquée au lancement de Chrome. Les six lancements de test ont été arrêtés et la campagne intégrale relancée avec des flux de processus isolés.
- Le contrôle hors ligne ajouté exigeait initialement un bouton cliquable pendant le dessin. Le bouton désactivé ignore volontairement les pointeurs. Le test corrigé contrôle les pixels pendant toute la séquence et la cible du clic avant et après. Nouvel essai réussi. Les deux parcours visuels et les deux reproductions géométriques ont aussi été rejoués après consolidation des assertions.
- Les essais de développement ont mis en évidence le manque de place à 320 px. Le compteur a été ajusté et les mesures attendent la mise à jour du rendu après défilement. Les avertissements Vite, SDK et Gradle n’ont pas empêché les builds.

## Rejouer les tests

Depuis le worktree, configurer `ALIF_BROWSER_WORK_DIR` avec le répertoire Playwright existant, `ALIF_DIST` avec les ressources extraites de la variante, `ALIF_PROOFS` avec un dossier de preuves distinct et `ALIF_VISUALS` avec le dossier de captures terminé par une barre oblique. Conserver les caches et profils temporaires sur D:. Pour chaque variante, remplacer Redmi par FireOS5 au second passage.

```powershell
node docs/fennec-audio-impl-01-fix-01/avatar.mjs FIX-01 Redmi
node docs/fennec-audio-impl-01-fix-01/geometry.mjs FIX-01 Redmi
node docs/fennec-audio-impl-01-fix-01/scroll.mjs FIX-01 Redmi
node docs/fennec-audio-impl-01/panels.mjs Redmi
```

Les codes de sortie et relevés sont dans `proofs`. Les journaux détaillés se trouvent sous `D:\dev\IA\alif-curriculum-work\fennec-audio-impl-01-fix-01`, dans `proofs` et `final\tests`.

La mission principale conserve les contrôles non explicitement validés, notamment l’écoute, les vérifications détaillées par appareil, les interruptions système et la conservation du profil lors de la mise à jour. La campagne automatisée n’a comporté ni installation sur appareil, ni écoute humaine, ni session Gemini Live authentifiée, ni utilisation du microphone physique.
