# Intégration des outils pédagogiques

L’accueil, le dock et Mon programme pointent vers les mêmes définitions `annual-lesson`. Le programme, l’unité, la leçon et ses tâches occupent la section principale d’Alif. La fonction `handleStartActivity` continue de lancer les ateliers déclarés dans une leçon. Le retour de l’atelier reprend cette leçon et le retour de l’entrée directe redonne le focus à son point d’origine.

## Catalogue

Les neuf outils d’atelier restent **Explorateur lexical**, **Reconnaissance QCM**, **Assemblage de tuiles**, **Association de paires**, **Ordre séquentiel**, **Ardoise d’écriture**, **Dessin créatif**, **Nombres** et **Studio de prononciation**. Le registre expose aussi les interactions intégrées aux tâches du programme annuel. La correction ordonnée des tuiles est commune à l’assemblage historique et aux tâches annuelles. Une tâche intégrée conserve la preuve et le cycle de vie de la leçon.

| Composant | Fonction | Outil associé | Réutilisation et décision |
|---|---|---|---|
| `ActivityStage` et `AnnualProgramPage` | Cadre, titre, retour et parcours unité–leçon | Cadre historique des ateliers | Le lecteur annuel utilise le cadre principal et le dock. Le programme reste un parcours. |
| `AnnualTaskPanel` et catalogue de tâches | Présentation et validation d’une tâche déclarée | Reconnaissance QCM et assemblage pour les opérations correspondantes | Les choix et les tuiles restent sur la même page. Le comparateur de tuiles est partagé. Les banques et récompenses propres aux jeux conservent leur fonctionnement. |
| `SupportPanel` et lecture du catalogue audio | Texte, illustration, écoute et réponse sur le même support | Catalogue de ressources, moteur audio commun | Les dictées conservent le modèle masqué avant réponse. Les 6P conservent leur support partagé. |
| `ArabicInput` | Modifier un texte et le renvoyer au moteur qui l’évalue ou le conserve | Réponse courte, dictée, rédaction et révision | Contrôle générique intégré. Le catalogue de l’enfant garde ses menus pédagogiques. |
| `SlateCanvas`, `DrawingFrame`, `DrawingSurface` | Écriture manuscrite et gestion des traits | Ardoise d’écriture | Réutilisation du canevas avec gomme, annulation et effacement. Le retour au modèle et la preuve restent gérés par la tâche. |
| `Observation` et révision | Critères, confirmation par l’adulte, brouillon et version révisée | Tâche annuelle | Le même contrôle d’observation convient à la lecture orale, à la justification, à la rédaction et à l’écriture manuscrite. |
| `ProgressContext` et progression | Preuves et persistance | Progression commune | Conservation des identifiants, des modalités historiques de correction et du format v2 de persistance. |

Le tracé guidé, la copie historique, la dictée d’atelier et la prononciation utilisent toujours leur propre configuration déclarée. Les leçons peuvent proposer ces ateliers en complément de leurs tâches contextualisées.

| Niveau | Entrée | Interaction et restitution |
|---|---|---|
| 3P | Lire les syllabes | Écoute, discrimination et fusion. Les segments assemblés forment un mot lisible d’un seul tenant. |
| 3P | Fabriquer des mots | Tuiles RTL, liaisons visibles, lecture et atelier d’assemblage associé. |
| 3P | Écouter et écrire | Dictée statique avec correction textuelle, ou ardoise suivie d’une comparaison au modèle. La dictée de transfert conserve sa réponse corrigée. |
| 6P | Lire et vérifier | Texte partagé, indice, réponses arabes et observation explicite d’une justification ouverte. |
| 6P | Transformer une phrase | Tuiles à l’échelle de la phrase, temps, accord, réponse textuelle et ardoise complémentaire sur une pratique. |
| 6P | Rédiger et relire | Brouillon et version révisée modifiables au clavier intégré, avec atelier historique de copie accessible depuis la leçon. |
