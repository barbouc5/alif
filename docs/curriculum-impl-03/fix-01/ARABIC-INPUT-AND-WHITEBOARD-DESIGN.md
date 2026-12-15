# Saisie arabe et ardoise

## Saisie textuelle

Le champ de réponse courte ou de rédaction reste sélectionnable. En mode Alif, `readOnly` et `inputMode="none"` empêchent son activation comme entrée IME. Les touches intégrées insèrent les 28 lettres, les variantes orthographiques, les diacritiques, les espaces et la ponctuation. La rédaction accepte les retours à la ligne. Les commandes de curseur suivent l’ordre logique du texte et affichent sa position. La suppression retire le caractère précédent ou la sélection. Les touches de signes affichent un repère circulaire, puis insèrent uniquement le signe.

Le bouton **Clavier système** active volontairement la saisie standard. **Revenir au clavier Alif** restaure la saisie intégrée. Le champ et les tuiles héritent de la direction et de la typographie de la langue active. Le moteur de réponse conserve les variantes explicites et la politique de diacritiques de chaque tâche. Ainsi, `قط` ne réussit pas une dictée qui exige `قِطّ`.

## Ardoise et preuve

Après écoute, l’enfant peut sélectionner **Ardoise** dans les exercices qui la proposent. Une fois son mot écrit, **Comparer au modèle** montre le texte et l’explication. L’enfant peut terminer en enregistrant une participation. Un adulte peut confirmer une observation. Après révélation du modèle, cette observation compte comme aidée. L’encre seule n’établit aucun résultat linguistique. Les traits appartiennent à l’exercice en cours et les brouillons textuels continuent à être conservés.

Les exercices de copie et de tracé gardent leurs outils historiques. La révision d’un texte long conserve le clavier pour modifier et comparer ses versions.

## Contrat v1 et Curriculum Studio

- `short-answer.allowHandwriting` propose facultativement l’ardoise en plus du clavier. À défaut, la correction textuelle utilise le clavier arabe intégré.
- `ordering.joinTokens` affiche facultativement le mot formé par la concaténation des tuiles. À défaut, le rendu historique par éléments séparés est utilisé. La correction garde les mêmes éléments et le même ordre.
- Les deux paramètres sont des booléens. Le validateur rejette leur usage avec un autre type de tâche. Les essais locaux vérifient leur conservation lors de la validation, de la sérialisation et de la réimportation. Un éditeur externe doit préserver ces champs et les exposer sur les types correspondants.

Les données 3P activent l’ardoise sur deux entraînements de dictée et affichent le mot construit dans cinq tâches. Les données 6P l’activent sur une pratique de conjugaison. Les bilans textuels gardent leurs critères et identifiants. La recette de Curriculum Studio indépendant reste à réaliser.
