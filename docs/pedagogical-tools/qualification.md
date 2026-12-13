# Qualification de la clôture architecturale

## Comparaison du tracé

Le même geste Chromium a été joué sur les builds `9eb64dc` et `5088ea8`. Sur Alif, le geste descend de `y=22` à `y=58` sur une échelle de 0 à 100, avec dernier repère à `y=84`. Les deux builds affichaient « Bravo » alors que le doigt était encore posé. Le seuil historique vérifiait la proximité d’une fraction des repères. Il pouvait ainsi valider un trait avant son dernier segment et compter un point complémentaire au passage du corps. Le complément de mot comportait de plus un raccourci fondé sur la quantité d’encre lors de la validation manuelle.

La mutualisation de `DrawingSurface` conservait les coordonnées normalisées et n’a pas introduit le seuil testé. Après une première correction séquentielle, le lot de tolérance compare désormais le tracé terminé au guide dans les deux sens. Les tests couvrent les 28 guides dans un ordre inversé avec décalage et déformation, ainsi que les neuf familles proches dont les points constitutifs diffèrent. Les modes qui utilisent une comparaison visuelle sans guide qualifié conservent le suivi de la pratique sans mesure manuscrite.

La perte de progression après navigation avait une cause indépendante. Les compteurs locaux repartaient de leur valeur initiale lors du remontage, réutilisant une clé déjà persistée. Le couple identifiant de session et clé de réalisation distingue désormais deux accomplissements, tandis que le même événement rejoué reste dédupliqué. Les étoiles associées sont attribuées avec l’enregistrement accepté.

## Rejouer les contrôles

- `tsx scripts/test-guided-trace.ts` éprouve les 28 guides historiques en plusieurs gestes, des gestes négatifs, des points manquants et les récompenses de deux sessions avec rejeu.
- `node scripts/test-guided-trace-chromium.mjs <dist>` utilise Chrome ou Chromium installé. La variable `ALIF_CHROMIUM` peut indiquer le binaire. La sonde lance un serveur de boucle locale et bloque les requêtes externes. Le build utilisé en qualification désactivait la lecture de fichiers d’environnement et les hooks Android. Chrome dispose d’un profil isolé sous `node_modules/.cache/alif-trace-chromium/`.
- `tsx scripts/test-tools-architecture-audit-fix.ts` résout les 23 instances et les 14 modes du 4P, vérifie les identités historiques du contexte et du bilan, les cibles de l’Abécédaire, le lot filtré des nombres et l’isolation des tirages. Le test démontre la découverte et le routage de clones 5P à 8P.
- Pour une vérification CLI du lot numérique et des packs du 4P, copier la fixture `scripts/fixtures/pedagogical-tools-4p/curriculum.json` en `4p/curriculum.json` dans un dossier isolé qui contient un `1p/curriculum.json` actif. Passer ce dossier à `tsx scripts/verify-curriculum.ts --levels-dir <dossier>`.

## Observations Chromium

| Scénario | Observation |
|---|---|
| Tracé isolé 1P | Contact, début, trait partiel, geste hors guide et annulation tactile ne donnent aucune réussite ni étoile. Un Alif complet en deux gestes reste reconnu après redimensionnement. La souris valide aussi le guide complet. |
| Éléments complémentaires | Le Bāʾ reste incomplet sans son point. Le Tāʾ reste incomplet avec zéro ou un seul point. Les deux lettres sont acceptées après les gestes complémentaires attendus. |
| Changement de cible | Aucun trait ancien ne termine la nouvelle lettre ou la nouvelle activité. Après deux réalisations complètes séparées par navigation, deux réalisations et exactement deux gains sont persistés. |
| Complément de mot 2P | Le bouton de validation ne confirme pas un tracé partiel. L’effacement retire les repères déjà suivis. Le tracé complet est reconnu dans l’activité de positions médiane et finale. |
| 3P expérimental | Les catégories s’ouvrent directement après sélection du niveau. Son fichier local reste exclu du dépôt. |
| 4P compilé séparément | Deux profils numériques dont les valeurs sont filtrées par le lot, deux instances numériques isolées, copie au profil d’un seul exercice, QCM à deux questions, lecture avec audio indisponible en Local, raccourcis génériques, choix de difficulté persistant dans Options et parcours persistant entre deux outils. |

La qualification matérielle ciblée reste à réaliser sur Redmi et Amazon Fire 7 Kids, en particulier pour la tolérance du geste, les points complémentaires et la reprise après changement d’orientation. Les observations ci-dessus proviennent de Chromium. Les contrôles du studio Live utilisent des mocks.
