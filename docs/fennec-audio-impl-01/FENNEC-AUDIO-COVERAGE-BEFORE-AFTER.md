# Couverture et inventaire des anomalies

Comparaison avec l’audit `099e48c` de FIX-02. Les résultats par variante sont identiques sur les scénarios retenus. Les nombres de lectures se rapportent à un parcours donné. La mesure compte les fins de lecture du média attendu.

| Indicateur | Audit | Livraison |
|---|---:|---:|
| MP3 décodables et présents dans chaque APK | 467/467 | 481/481 |
| Fichiers historiques identiques | 467 | 467 |
| Essais de référence FR et EN, deux variantes et deux modes | 624/624 | 624/624 |
| Essais supplémentaires sur 14 clés FR | 0 | 56/56 |
| Consignes du panneau en français par variante | 59/60 | 60/60 |
| Indices du panneau par variante | 60/60 | 60/60 |
| Réussites annuelles par variante | 0/150 | 150/150 |
| Invitations à réessayer par variante | 0/61 | 61/61 |
| Tâches passées par variante | 0/176 | 141 lues, 35 silences rapprochés |
| Indices annuels demandés par variante | 0/8 | 8/8 |

## Traitement par chemin

| Anomalie ou risque | Intervention retenue | Vérification |
|---|---|---|
| Tracé et mot incomplet sans voix après le modèle | Le résultat attend la fin ou l’erreur du modèle. Une seule des trois félicitations existantes est choisie. La publication sans légende qui perdait la voix est supprimée. | Jeux réels, erreur provoquée sur le tracé, passage immédiat à une autre lettre et son coupé. |
| Nombres, succès interrompu après 283 à 299 ms | Suppression du rappel à 320 ms. La fin de la demande du Fennec libère la relecture du nombre si la question reste active. Le silence et l’erreur libèrent aussi le modèle. | Compter et écouter en 1P et 2P, réponses justes et fausses, réponse rapide, changement d’exercice, fermeture visuelle et préférences. |
| Compétition du mot, du mérite et de la conclusion | Coffre, dessin, alphabet, mémo et mots coordonnent le résultat avec le dernier modèle. La chasse réserve sa conclusion au dernier tour. L’effet sonore et les points restent distincts. | Une prise de parole observée par conclusion. Les jeux à tirage aléatoire ont été exercés sur des parties témoins. |
| Messages variables, score, lettre, autocollant et retour vocal | La phrase indépendante réutilise une légende localisée. Quand elle diffère du début du résultat, le texte exact accompagne la prise de parole. Le résultat et les valeurs restent visibles. | Jeux réels et cinq publications contrôlées par langue et par variante, avec contrôle du texte et du chemin audio. |
| Trois retours annuels sans légende identique | Trois prises exactes. Une omission consécutive à moins de cinq secondes reste visuelle. Un autre type de réponse réarme la voix. | 387 réponses par variante. Le seuil de cinq secondes est un choix d’implémentation repris, à apprécier en recette. |
| Huit aides de 3P et 6P | Lecture de l’indice demandé, sans annonce générique préalable. | Quatre textes par niveau avec piste exacte. Sept prises mixtes attendent la validation linguistique. |
| 3P, lecture de syllabe | La consigne configurée conserve ses mots et sa propre piste. | Contrôle de la clé et des deux commandes dans les 60 panneaux. |
| Deux usages facultatifs | La nouvelle maîtrise émet la phrase enregistrée. L’ardoise maintient la comparaison lisible et propose une écoute volontaire. | Validation d’une lettre et comparaison en 3P. Aucune lecture automatique constatée à la comparaison. |

## Limites de l’audit traitées par la politique

Les dix clés de réserve dans chaque langue restent disponibles. Le contrôle des références les inclut. Leur présence ne justifie aucune réaffectation à une consigne différente. Les associations des 78 clés historiques de chaque langue sont inchangées. Le français conserve 92 références vers 87 fichiers et l’anglais 78 vers 73.

Les tâches pratiquées sans évaluation, la technique, le réseau, les brouillons, les compteurs de bilan et les corrections longues restent visuels. Les bilans annuels conservent le retour déjà émis sur la réponse et ne déclenchent aucune nouvelle annonce de maîtrise. Les conclusions fixes des jeux réutilisent les pistes existantes. La locale anglaise n’emprunte aucune des 14 nouvelles pistes françaises. Les textes restés en français sans traduction approuvée ne reçoivent aucune voix anglaise par approximation.

Les 24 phrases et deux syllabes pédagogiques hors socle, les besoins dynamiques et les variantes de traduction non validées demeurent hors périmètre. L’écart de métadonnées entre أَحْمَرُ et أَحْمَر en 2P reste à écouter séparément. Aucun fichier arabe, programme, modèle de prononciation ou acquis pédagogique n’a été modifié pour cette question.
