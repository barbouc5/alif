# Notifications éphémères

Le mécanisme reprend les événements et la déduplication du superviseur. Une notification occupe une couche fixe sous l’en-tête. Elle annonce une information courte via `role="status"`. Seul le bouton de fermeture prend les événements de pointeur. La zone centrale conserve la même géométrie avant, pendant et après. La couche est masquée pendant le dessin, une modale ou la prise de voix, selon les règles existantes du superviseur.

Une réussite s’affiche environ 2,7 secondes, une erreur environ 4,1 secondes et une aide 4,5 à 6 secondes selon sa longueur. Une nouvelle intervention peut remplacer la précédente. La fermeture manuelle et l’expiration utilisent le même état. Le 1P garde son rendu et sa durée historiques. Les préférences de messages et d’audio du superviseur sont respectées.

L’action « Revoir la correction » conserve l’explication et la réponse attendue. L’indice court passe par la notification, tandis que l’indice long reste consultable dans un volet. Les blocages d’écoute gardent leur indication et leur solution. Les bilans, textes et versions des brouillons restent affichables après la disparition du message.

[Implémentation](../../src/components/learning/LearningNotification.tsx) · [Corrections des tâches](../../src/components/AnnualTaskPanel.tsx)
