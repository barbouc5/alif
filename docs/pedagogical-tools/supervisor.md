# Superviseur Alif

Le superviseur reste monté lors des changements de page et de niveau. Le fennec et sa bulle sont rendus dans un portail attaché au document. Ils occupent un espace libre calculé à partir des commandes visibles, des surfaces pédagogiques et des dimensions de l’écran. Le panneau ouvert à la demande réutilise `SlidingPanel`. Les dialogues, la saisie et les gestes de dessin ont la priorité. Quand aucune position sûre ne peut accueillir la bulle, le texte reste annoncé et peut être lu dans le panneau tant que le message est courant.

Une intervention contient un identifiant, le type, le contexte d’exercice, le texte exact et éventuellement un complément ou une référence française du catalogue. Le contexte comporte l’instance, le niveau, la langue, l’outil, le mode, la difficulté et la ressource lorsque ces valeurs existent. Les récompenses proviennent du mécanisme existant et rejoignent le retour courant lorsqu’elles arrivent ensemble. Le superviseur ne calcule ni verdict, ni compétence, ni récompense. Les corrections et notices techniques nécessaires restent dans l’activité.

Le gestionnaire présente un seul retour temporaire. `SUPERVISOR_MESSAGE_DURATION_MS` fixe son affichage à trois secondes par défaut. Avec le fennec, l’affichage dure au moins jusqu’à la fin de la lecture associée. Lorsque le personnage est désactivé, le même retour paraît en texte seul, même si le réglage de texte du fennec était décoché. Le retour peut être fermé manuellement et un changement de contexte l’efface. Les commandes telles que « Suivante », « Écouter » ou « Réessayer » et les indicateurs de réussite appartiennent à l’activité.

| Outil | Interventions reprises | Informations conservées dans l’activité |
|---|---|---|
| Abécédaire | Consigne existante et assistance à la demande | Son et formes de la lettre, exemples |
| Reconnaissance | Consigne, réussite, indice de lettre et fin de série | Tuiles, états de réponse et contenu arabe |
| Construction | Consigne, rappel du sens de lecture et félicitation finale | Mot construit, états des tuiles et boutons |
| Association | Consigne et fin du mémo, erreur et fin du coffre | Indicateurs de paires, score et mots à réécouter |
| Ordre | Consigne et réussite du classement | Ordre, couleurs et nombre d’échanges |
| Écriture | Résultats des tracés, encouragement à compléter, consigne et comparaison du modèle | Ardoise, correctifs, modèles et commandes |
| Dessin | Félicitations, consigne et aide | Dessin, modèle et commandes |
| Nombres | Retours d’écoute et de comptage | Nombre, correction, états de réponse et lecture du modèle |
| Prononciation | Retour évalué ou entraînement, audios historiques | Enregistrement, résultat technique, précisions et autorisations |

Les consignes et encouragements reprennent les références françaises du catalogue. Le retour « Presque ! Écoute bien et réessaie. » du jeu d’écoute des nombres utilise `retry_2`. Les textes dynamiques qui citent une lettre, un mot ou un nombre d’étoiles peuvent s’accompagner d’un MP3 statique de la même famille. Les détails techniques et les informations destinées aux parents restent dans leur vue.

Dans le Test Vocal, la reconnaissance reçoit le type d’exercice et l’audio, avec une réponse structurée sur ce qui est entendu. L’adaptateur arabe compare ensuite cette observation avec la cible conservée par l’activité. Une observation absente ou douteuse et une erreur technique ne produisent aucun résultat mesuré.

La lecture partage l’élément audio de soundEngine. Un modèle de l’exercice peut interrompre un retour du superviseur. Le superviseur laisse le modèle en cours se terminer et ne rejoue pas de message périmé. Les sons d’interface et les modèles arabes restent disponibles indépendamment des préférences du superviseur.

Les préférences facultatives `supervisor` passent par les mutations sérialisées de la progression V2. Les anciennes sauvegardes utilisent les réglages par défaut. La tête de fennec est un SVG local transparent et son animation CSS suit la lecture réelle. Elle respecte la préférence système de mouvement réduit.
