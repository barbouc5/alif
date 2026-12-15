# Maquettes conceptuelles 2P–8P

Les cadres représentent l’ordre visuel et les actions de l’enfant. Chaque cellule suivie d’une flèche ouvre un écran ou conduit à l’activité indiquée. Le premier bouton utile tient sur un petit écran. « Mes acquis » lit les preuves disponibles. Pendant POC-03, les repères annuels existants restent de simples résultats réussis et l’observateur utilise la fiche Redmi. [Articulation avec le programme](ANNUAL-PROGRAM-AND-MENU-INTEGRATION.md).

| Accueil | Menus ouverts et contenu du premier écran | Mon programme et acquis |
|---|---|---|
| **2P** · Reprendre · Sons et lettres · Je trace · Mes premiers mots | Sons → écouter, comparer, reconnaître. Tracé → modèle agrandi, « À toi ». Mots → image ou quantité, dire le mot à l’adulte. | Famille et premiers signes → leçon illustrée → atelier. Acquis en termes concrets, son reconnu et lettre tracée. |
| **3P** · Reprendre · Lire les syllabes · Fabriquer des mots · Écouter et écrire | Trois cartes, noms courts. Syllabes → écouter, ordonner, lire. Mots → assembler puis lire. Dictée → écouter avant d’afficher la graphie. | Maison / école → leçon → atelier partageant l’ID d’activité. Retour à la leçon. Différencier segment lu, mot lu et mot écrit. |
| **4P** · Reprendre · Lire une histoire · Construire des phrases · Écrire une légende | Histoire → titre, lire puis retrouver. Phrases → zone de jetons RTL et lecture. Légende → scène et courte consigne, exemple repliable. | Récit d’un lieu familier → phrase preuve ou correction. Repères « trouve le détail », « construit une phrase ». |
| **5P** · Reprendre · Comprendre et répondre · Changer et écrire | Répondre → dialogue ou invitation, rôle clairement indiqué. Écrire → deux formes à comparer, modèle puis message. | Inviter quelqu’un → lire, transformer, s’essayer puis grille. Indiquer si le message peut être utilisé par son destinataire. |
| **6P** · Reprendre · Lire et vérifier · Transformer une phrase · Rédiger et relire | Lecture → titre et passage gardé accessible. Transformation → cible encadrée et une consigne. Révision → plan et critères puis avant/après. | Jardin → lire → indice → transformation → paragraphe. Distinguer comprendre, justifier, produire et réviser. |
| **7P** · Reprendre · Trouver des preuves · Expliquer et réviser | Preuves → deux onglets de documents et un espace de comparaison. Réviser → plan et critères avant la version. | Dossier sur l’eau → recherche d’indices → explication → reprise d’une faiblesse observée. |
| **8P** · Reprendre · Comparer et résumer · Défendre une idée | Résumer → deux sources et deux idées à retenir. Défendre → rôle, avis, objection puis révision. | Projet de classe → argumentation → dossier synthèse/révision. Acquis détaillés par critère, avec indication de l’aide reçue. |

## Autres niveaux · Organisation sur écran étroit

Les cartes sont empilées du haut vers le bas dans chaque accueil. Les flèches présentent le premier écran de chaque menu et l’action qu’il propose.

```text
2P [Reprendre : les sons]            [Mon programme : Famille] [Mes acquis : sons et gestes]
   [Sons et lettres]             →   Son et deux formes   [Écouter] [Montrer]
   [Je trace]                    →   Grand modèle         [Tracer] [Comparer]
   [Mes premiers mots]           →   Une image            [Écouter] [Dire]

4P [Reprendre : le jardin]          [Mon programme : Récit] [Mes acquis : faits et phrases]
   [Lire une histoire]           →   Titre et récit       [Lire] [Retrouver]
   [Construire des phrases]      →   Qui fait quoi ?      [Ordonner] [Changer]
   [Écrire une légende]          →   Scène et modèle      [Écrire] [Relire]

5P [Reprendre : l’invitation]       [Mon programme : Inviter] [Mes acquis : réponse et message]
   [Comprendre et répondre]      →   Rôle et message      [Lire] [Demander une précision]
   [Changer et écrire]           →   Deux formes          [Transformer] [Écrire un message]

7P [Reprendre : l’eau]              [Mon programme : Dossier de l’eau] [Mes acquis : indices et révision]
   [Trouver des preuves]         →   [Document A] [Document B]  [Relever un indice]
   [Expliquer et réviser]        →   Plan et critères            [Écrire] [Comparer les versions]

8P [Reprendre : projet de classe]   [Mon programme : Projet] [Mes acquis : synthèse et argument]
   [Comparer et résumer]         →   [Source 1] [Source 2]  [Retenir les idées]
   [Défendre une idée]           →   Avis et objection     [Répondre] [Réviser mon choix]
```

## 3P · Du son au mot puis à l’écriture

```text
Accueil 3P                      Lire les syllabes
[Reprendre : voyelles]          [Écouter]  بَ  /  بَا
[Lire les syllabes]       →     [Ordonner] بَا ... بْ
[Fabriquer des mots]            [Lire avec un adulte]
[Écouter et écrire]             [Autre mot] [Revoir le contraste]
[Mon programme] [Mes acquis]    [Retour à la leçon]
```

```text
Fabriquer des mots               Écouter et écrire
Cible familière : [écoute]       [Écouter] [Réécouter]
[Zone de lettres RTL]           [Zone d'écriture]
[Comparer] [Lire le mot]        [Valider et comparer]
[Un autre mot]                  [Reprendre un son] [Essai différent]
```

Dans la dictée, séparer écoute, réponse et apparition du modèle. Dans le suivi, une activité assemblée est visible comme telle, et un mot lu avec aide reçoit une indication distincte. Le chemin expérimental emploie les composants v1 existants et les items d’ordre depuis la leçon. [Périmètre 3P](ALIF-CURRICULUM-POC-03-REVISED-SCOPE.md#3p).

## 6P · Lire, transformer, réviser

```text
Accueil 6P                      Lire et vérifier
[Reprendre : le jardin]         Le jardin de l'école
[Lire et vérifier]        →     [Lire le passage] [Revenir au passage]
[Transformer une phrase]        Quelle est l'idée principale ?
[Rédiger et relire]             Quel indice soutient ta réponse ?
[Mon programme] [Mes acquis]    [Répondre] [Revoir un indice]
```

```text
Transformer une phrase          Rédiger et relire
[Phrase source, RTL]            [Préparer : idée / cause / action]
[Consigne : change le temps]    [Écrire la version]
[Écrire / ordonner]             [Relire : préciser la cause]
[Retour concret]                [Comparer avant / après]
[Appliquer ailleurs]            [Expliquer le changement]
```

Le chemin v1 de POC-03 passe par « Mon programme » pour les trois expériences ci-dessus. Il affiche une tâche à la fois. La carte de passage réutilisable, la saisie libre et le brouillon concernent l’architecture cible. Sur Redmi, observer la lecture, le retour à la leçon et le geste de révision sur une grille accompagnée. [Périmètre 6P](ALIF-CURRICULUM-POC-03-REVISED-SCOPE.md#6p).

## Conditions ergonomiques à contrôler

Sur Redmi et Fire, proposer des cibles tactiles d’environ 48 dp comme objectif de conception, des libellés courts visibles et une zone principale de défilement. Deux colonnes seulement si texte et gestes restent lisibles. Reporter l’action « Reprendre » sur le premier écran. Maintenir le contexte au retour depuis un atelier et annoncer le passage suivant. Employer un conteneur RTL pour l’arabe avec hauteur suffisante pour les diacritiques, et isoler numéros, icônes et libellés français. Vérifier contraste du focus et résultats par texte en plus de la couleur, clavier arabe, orientation, taille de police et rendu sur les WebView visées. Si un média est indisponible, proposer « Lire avec un adulte » ou « Reprendre plus tard » avec résultat distinct. [Recette](REDMI-ACCEPTANCE-TEST-PLAN-3P-6P.md).
