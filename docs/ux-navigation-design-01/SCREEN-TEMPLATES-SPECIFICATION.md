# Gabarits d’écran et fonctions pédagogiques

## Éléments communs

A, B et C partagent les mêmes cartes. Un bouton entier reçoit l’appui, une illustration ou un pictogramme exprime l’action, puis viennent un libellé court, un compte ou un état. Couleur et image restent secondaires au texte. La position ordinale concerne les leçons, la barre de progression concerne les unités. Aucun pourcentage sans dénominateur valable.

D garde la barre, un contexte réduit, un h1, un Fennec moins grand, une ligne de phases et un espace extensible pour l’activité. Le h2 décrit l’action courante. Les longues consignes restent dans le flux. Les commandes de l’exercice, les boutons d’étape et les destinations Retour/Accueil forment trois groupes distincts. Une leçon ou un atelier occupe une page. Les panneaux restent réservés au menu, aux choix utilitaires et à l’aide sollicitée.

## Affectation des phases

| Source | Repère enfant | Fonction |
|---|---|---|
| `discover` | Découvre | Observer, écouter ou situer avant la tâche. |
| `explain`, `demonstrate` | Comprends | Mettre un indice en évidence, lire une règle, faire défiler les cadres réels de l’exemple. |
| `guided`, `practice` | Entraîne-toi | Manipuler, produire ou répondre, avec le niveau d’assistance déclaré. |
| Évaluation ou récapitulatif réel | Bilan | Distinguer le récapitulatif de travail, l’évaluation et le nouvel exemple éventuel. |

Conserver l’ordre de `learningSteps[]` et la fonction `phaseForStep`. Plusieurs étapes ou cadres partagent une phase. Une phase absente ne laisse pas un bouton vide. Les 54 leçons sans étapes explicites utilisent la consigne et le modèle existants pour Comprends, leurs véritables tâches pour Entraîne-toi puis leur évaluation. Aucun enregistrement de phase synthétique dans le programme. Un atelier autonome sans ces fonctions garde seulement ses commandes.

Exemples contrastés en 3P, [découverte](essais/pilote-04-decouverte.png) avec quatre repères et [écriture](essais/pilote-11-ardoise.png) avec trois. Le compteur de l’unité se lit en haut, le numéro de l’étape près de Suivant et l’indication de cadre dans l’exemple.

## Variantes de D

| Besoin et ancrage réel | Contenu prioritaire et interaction | Preuve à conserver |
|---|---|---|
| Découverte d’un mot · 3P biblio-voyelles | Illustration du catalogue, arabe vocalisé, légende et écoute Kore, comparaison avec le modèle | Repère de lecture uniquement |
| Lecture · 3P biblio-etiquette | Étiquette, segments RTL, assemblage ou relecture | Ordre des unités et essai |
| Compréhension · 6P coin-indice | Texte arabe aéré, surlignage de la phrase, question de lieu ou de raison | Réponse courte et indice consulté |
| Écoute · 2P famille, 3P biblio-voyelles | Écoute sans réponse dévoilée, réécoute, tuiles, lecture adulte lorsque autorisée | Mode de lecture, assistance, passage éventuel |
| Dialogue · 3P biblio-demander | Situation, répliques successives, modèle, demande et réponse, réécoute si son lié | Tour de parole ou observation |
| Écriture · 3P biblio-ecrire | Modèle puis ardoise à doigt ou stylet, ou dictée et clavier, comparaison à la demande | Tracé de travail et critères adultes, aucune reconnaissance inventée |
| Grammaire · 6P agent | Exemple en contexte, repérage de l’agent et de l’objet, essai guidé puis autonome | Tâche et statut d’aide |
| Transformation · 6P coin-sujet | Phrase source conservée, blocs ou clavier, comparaison avec formes admises | Réponse normalisée selon la règle de la tâche |
| Production · 8P proposition | Consigne bilingue, champ multiligne, clavier arabe et critères | Brouillon puis observation, sans notation automatique du sens |
| Révision · 6P coin-note | Premier jet consultable, seconde version, critères et relecture | Deux versions distinctes et modification effective |
| Évaluation · 3P tanwin, bilans 2P–8P | Question, réponse, confirmation, seuil et résultat, nouvel essai ou transfert | Distinguer réussite, participation et révision. Diagnostic hors maîtrise. |

Ces variantes sont une composition du même lecteur. Les modèles dédiés au dialogue, au vocal, au dessin et aux jeux restent portés par leurs moteurs en production. Le prototype restitue les supports et des interactions représentatives, sans couvrir leurs variantes de difficulté, l’analyse du micro ou la progression adaptative.

## Aide et notifications

- Réussite, erreur ou indice bref dans une annonce de statut en surimpression pendant trois secondes. Un nouveau message remplace le précédent. Aucune interception tactile, aucun changement de hauteur, aucun focus forcé.
- Le Fennec ouvre une aide explicite et consultable. La consigne, les critères et la correction nécessaire restent accessibles indépendamment de l’annonce. Les réponses ne doivent pas être lues par-dessus une écoute de consigne.
- Utiliser le dessin, le clignement, le mouvement de bouche et les réactions du superviseur historique. Respecter les préférences de réduction d’animation, de son et d’assistance. La fiche ou l’exercice reste accessible si l’avatar est réduit.
- En arabe, isoler le sens des mots et des phrases, garder les diacritiques, les variantes de hamza et la ponctuation. L’action Vérifier d’une réponse courte réutilise `matchesAnnualAnswer`. L’éditeur de la maquette appelle `editArabicInput` pour l’insertion, l’effacement et les déplacements.
