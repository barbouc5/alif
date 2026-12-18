# Stratégie de non-régression

## Ce qui est démontré à ce stade

Le dossier de conception est autonome sous `docs/ux-navigation-design-01`. Les scripts lisent les JSON, sources et médias existants. L’extraction vers le prototype ne publie rien dans le catalogue média. La copie autonome incorpore les fichiers existants. Les scénarios utilisent un profil Chrome jetable, sans ouvrir le profil de l’enfant, avec les accès réseau externes bloqués. Les tests ne lisent jamais les acquis du téléphone.

Les deux versions HTML partagent la même logique. Les clés du prototype restent dans `alif.maquette.navigation.01`. Étoiles de départ et rang proviennent de `DEFAULT_GLOBAL_STARS` et `getExplorerRank`. Les points d’exercice reflètent les tâches distinctes réussies dans le navigateur. La barre de progression divise les bilans de leçon réussis par les leçons de l’unité. Cela permet de voir des changements réels dans la maquette sans attribuer de récompense dans l’application.

| Vérification reproductible | Résultat et preuve |
|---|---|
| Huit curricula validés, lien des titres et identifiants de leçon avec les sept panneaux | [Extraction](generate.mjs), [totaux et chemins sources](ressources.json), [relevé des menus](preuves/inventaire.json) |
| Programme, unité, toutes les étapes explicites, notions, outils, bilans, retours et filtre | [145 rendus mesurés et parcours par identifiants](metrics.json) sur le prototype en dossier |
| Toutes les tâches projetées dans un écran à 320 × 568 | [994 états](coverage.json) dont 196 choix, 110 observations, 28 ordres, 46 réponses courtes et 7 révisions. Contrôle de présence et de géométrie. Les réponses du test automatique ne sont pas des résultats d’élève. |
| Réponse fausse, correction, ordre, écoute du crayon, saisie قلم, toucher de l’ardoise, brouillon et reprise | [Protocole autonome](recette.mjs) et [225 mesures](essais/qualification.json). Métadonnées des 129 MP3 chargées avec durée positive, lecture complète de la dictée observée. |
| Plusieurs leçons commencées, origine libre, identifiant périmé, assemblage 2P, 8P avec signe vocalique après réouverture | [Scénario de contrôle](controle-livraison.mjs) et [résultat](controle.json) |
| Notification | Erreur puis succès, disparition après trois secondes et rectangle de l’article inchangé. L’aide reste ouvrable. |
| Évaluation et progrès | Réponse réelle à `tanwin-item-formatif`, [résultat](essais/pilote-22-evaluation.png), puis [1 sur 3 dans la classe](essais/pilote-23-progres.png). |

Le typage du dépôt a été contrôlé en lecture avec TypeScript sans émission. Les comparaisons Git des fichiers suivis et de l’index sont vides. Aucun changement applicatif, contrat Studio, nouvelle piste ou illustration de production, build, APK, déploiement ou fusion.

## Garde-fous pour une future réalisation

| Périmètre | Invariant | Essai bloquant avant diffusion |
|---|---|---|
| Programmes et Studio | Huit niveaux résolus, mêmes identifiants, mêmes paramètres et ressources. Aucun champ de navigation obligatoire ajouté à Studio. | Comparer le graphe avant/après pour chaque entrée, y compris filtres, liens d’activités et seuils. Valider aussi les exports historiques. |
| 1P | Parcours et moteurs historiques inchangés tant que la variante reste en attente | Captures des onze instances, accès de lettre, plages numériques, voix, dessins, chapitres, récompenses et dock sur appareils. |
| Niveau et persistance | Conserver `alif_compagnie_progress_v2`, sa version, ses données historiques et la partition par niveau | Sur copie de test, changer de niveau, tourner, fermer, relancer, simuler stockage indisponible, vérifier sauvegarde et reprise. |
| Reprise | La navigation libre ne remplace pas le repère annuel. Une étape clôturée ne devient pas une nouvelle interruption. | Commencer B après A, ouvrir C librement, reprendre B. Retirer une étape dans une fixture et vérifier le repli. |
| Acquis partagés | Même `byAnnualTask`, même chemin `annual-assessments`, même dédoublonnage par événement | Réussir depuis un accès libre, relire depuis l’unité. Aucun doublon de maîtrise ni de gain après Retour, nouvelle tentative ou rechargement. |
| Brouillons et clavier | `annualWriting` garde le premier jet et la révision. Pas d’écrasement silencieux | Test arabe avec hamza, chadda, voyelle, ponctuation et curseur. Tester effacement, longueur, rotation, intervention du clavier système puis relance. |
| Ardoise et dessin | Conservation conforme aux capacités de chaque moteur. Toute extension de persistance des traits nécessite une décision séparée. | Revenir d’une aide ou d’un outil, comparer, annuler et réorienter sans valider le dessin. Ne jamais conclure à la maîtrise à partir de l’encre. |
| Récompenses et Fennec | Solde, total gagné, série, compagnon, autocollants, préférences et jury adulte restent les références | Vérifier rang, animation, réduction de mouvement, respect du son, priorité des voix et absence de double attribution. |
| Médias statiques | Manifestes, chemins, credits, voix Kore et françaises, pictogrammes et SVG existants inchangés | Comparer les empreintes et lire un échantillon sur appareil déconnecté. Aucun préchargement génératif. |
| Local, Live et cache | Préférence distincte de l’état réel, pack fixe distinct du cache dynamique, consentement micro explicite | Essayer réseau absent, retour réseau, suspension, quota, erreur audio, refus micro, interruption et annulation. Navigation toujours possible. Une purge de test ne concerne que les données dynamiques de la fixture. |
| Android et Fire | Un appui ne dépile qu’une couche. Sortie confirmée et sauvegardée. | Vérifier clavier, tiroir, aide, page, racine, annulation, échec de sauvegarde, veille et relance sur les deux hôtes. |

### Limites

Ces résultats qualifient une proposition Web hors ligne. Le navigateur ne certifie ni l’ergonomie auprès d’enfants, ni un lecteur d’écran réel, ni les versions Android ou Fire. Le suivi officiel, les budgets, le cache, les appels Gemini, le microphone et la sortie native ne sont pas exécutés. Aucun APK n’est nécessaire pour consulter cette livraison.
