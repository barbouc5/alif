# Non-régression audio · Fennec FIX-01

19 décembre 2026 · Commit applicatif `9135381` · Contrôles automatisés réussis. Écoute humaine en attente.

## Conservation

Les 467 fichiers historiques de l’audit et les 14 enregistrements d’IMPL-01 sont identiques par chemin et par SHA-256 dans le projet et dans chaque APK. Aucun enregistrement généré, remplacé ou supprimé. Les 481 MP3 ont été décodés par FFmpeg. Le relevé des empreintes et longueurs à 16 kHz mono est identique à celui de la livraison antérieure. Son SHA-256 est `bfe8a119419287845610d890d9186587859202bf7d4ffe33376fe8e0ef98b71c`.

Le catalogue actif contrôlé à la compilation compte 305 ressources, dont 285 Kore et 20 Yvette. Les fichiers historiques conservés, les ressources audio-poc et l’export composite entrent dans le total physique. Tests du catalogue audio 14/14, du catalogue lexical 36/36, des règles Fennec 4/4. Ni la politique linguistique ni les prononciations arabes n’ont changé.

## Contrôles sur les deux sorties Web extraites

- **680/680 références.** Pour chaque variante, 92 clés françaises et 78 anglaises en Local puis en préférence En ligne avec accès externe bloqué. Le superviseur monté reçoit chaque clé. Vérification de la légende du catalogue, du fichier réellement lu, du passage en parole, de la fin et du repos. Il s’agit de lectures HTML instrumentées, certaines accélérées. L’essai ne transcrit pas la voix.
- **Par variante**, 60/60 consignes et 60/60 indices des panneaux, avec une fin de lecture par demande et contrôle de la correspondance légende / fichier. 387 réponses annuelles de 2P à 8P dont 150 réussites, 61 réessais et 176 passages. Parmi ces passages, 35 sont silencieux après un passage rapproché, conformément au filtre anti-répétition. Les huit indices annuels supplémentaires ont été lus.
- **Jeux et résultats**, dix scénarios par variante, dont le Coffre, la comparaison de l’ardoise et les fins d’activité. Dix cas supplémentaires de résultats variables en français et en anglais par variante. Pour les nombres, 15 scénarios en Local et huit en repli par variante. Contrôle des séquences arabe puis français, sorties, réponses rapides, piste indisponible et fermeture du texte.
- **Hors ligne**, la PWA Redmi a conservé le niveau après rechargement sans réseau et a terminé les 14 lectures en cache. Sur Fire, les fichiers embarqués ont été servis localement avec les accès externes bloqués. Le mode En ligne testé utilise le repli local. Les indications App Check côté Redmi et Firebase AI Logic côté Fire ne permettent pas de conclure sur une session Gemini Live authentifiée.

## Synchronisation FIX-02

Mesures en millisecondes issues des événements du lecteur et du retrait de la notification. Voix longue, courte et ralentie mesurent le délai après la fin du média. Sans piste et voix coupée mesurent la durée d’affichage complète.

| Variante | Longue | Courte | Sans piste | Voix coupée | Ralentie |
|---|---:|---:|---:|---:|---:|
| Redmi Local | 1008 | 1002 | 3007 | 3000 | 1002 |
| Fire Local | 1006 | 1015 | 3000 | 3009 | 1002 |
| Redmi repli | 1003 | 1002 | 2999 | 3009 | Non testé |
| Fire repli | 1009 | 1001 | 2999 | 2999 | Non testé |

La fermeture du texte laisse finir la voix. Les essais de séquence, pause et reprise, coupure en cours de phrase, erreur et ralentissement n’ont pas laissé la bouche en parole au repos. Les captures de félicitation silencieuse et de piste manquante montrent la réaction existante en l’absence de voix.

Consulter `proofs/coverage.json`, `proofs/timing-ms.json` et les traces du dossier `visuels`. Les relevés complets et `decode.csv` se trouvent dans `D:\dev\IA\alif-curriculum-work\fennec-audio-impl-01-fix-01\proofs`. Les contrôles de couverture sont rejouables depuis le worktree avec `python docs/fennec-audio-impl-01/coverage.py <répertoire-des-preuves>`.
