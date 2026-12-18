# Architecture mise en œuvre

## Une visite et quatre modèles

App.tsx assemble les destinations du curriculum actif et choisit le composant de la visite. Le résolveur navigationConfig sélectionne les instances disponibles, leurs paramètres et leur moteur. Les mêmes cartes sont utilisées depuis l’accueil, le programme, les unités et les collections. Un groupe réduit à une cible admissible peut ouvrir directement la cible. Le catalogue des moteurs existants demeure la frontière des activités disponibles.

| Modèle | Composants | Responsabilité |
|---|---|---|
| A | HomeView, AlifAbout, FennecSlot | Logo historique, rang, niveau, reprise, programme et familles activées. Le logo ouvre les crédits. |
| B | MenuPage, Card, ProgramChoices, ActivityChoices | Choix d’unité, diagnostic, bilan final, ateliers et jeux. |
| C | ProgramChoices, AnnualCollectionContents | Leçons ordonnées, état, bilan d’unité, notions et filtre thématique. |
| D | LearningPage, AnnualProgramPage, AnnualTaskPanel, ActivityStage | Structure et commandes communes autour des supports, des exercices et des moteurs historiques. |

Les sources communes sont dans src/components/learning. La feuille navigation.css reprend les dimensions, couleurs et seuils des maquettes. Les titres et les illustrations sont issus des données et des composants d’Alif. Des pictogrammes génériques assurent le repli. Une illustration choisie selon un libellé ne décide jamais du routage.

## Cycle de vie

useVisits possède la pile temporaire. Une ouverture conserve la visite, la position de défilement et la cible de focus. La visite peut porter le filtre, la sélection de lettre, l’état du lecteur, l’exemple et le volet des outils. Les changements d’étape mettent à jour la visite courante. La leçon suivante peut remplacer la précédente afin que Retour retrouve l’unité. Accueil vide uniquement la pile. En ouverture directe par Continuer, l’origine est l’accueil.

La garde history du navigateur, Échap, Retour et l’événement natif alif-back rejoignent le même traitement. Le panneau actif se ferme avant la page. À la racine le flux de sortie existant garde la confirmation. Android standard utilise le dispatcher de l’hôte. Le paquet Fire utilise le rappel de la plateforme à partir de l’API 33 et la surcharge historique sur les API antérieures. La dérogation lint vise uniquement ce dernier point d’entrée. Les animations de retour propres aux appareils restent à vérifier.

La barre offre les cinq commandes historiques. GlobalNavigation n’est monté qu’en dehors de A. Le tiroir expose les destinations globales disponibles et le suivi. Les anciens composants de dock encore référencés pour les icônes ou les tests ne sont plus montés par le parcours. Les menus de difficulté, de chapitre et de lettre restent dans les outils. Le Fennec est le superviseur historique, avec ses préférences, son animation et son assistance. Les annonces brèves sont superposées, la correction est consultable dans le lecteur.

## Lecture et preuves

learningPresentation associe discover à Découvre, explain et demonstrate à Comprends, guided et practice à Entraîne-toi. Le bilan s’appuie sur l’évaluation. Le lecteur respecte les étapes disponibles et les prérequis. Les fiches simples conservent leur modèle explicatif, leurs tâches et leur bilan. Les productions mobilisent ArabicInput, la révision et les gestes quand l’activité les prévoit. Une observation écrite peut recevoir un brouillon sans inventer de note.

- Avancement. La position réelle de l’étape ou de la tâche, la fin de lecture et les états de carte distinguent découverte, ouverture et parcours. Une position n’est pas un compte de toutes les étapes réussies.
- Réussite. Pour une unité, le pourcentage arrondi vaut 100 fois le nombre de bilans de leçon validés divisé par le nombre de leçons. Aucun pourcentage si le dénominateur est nul. La vue adulte détaille aussi les exercices avec réponse correcte. Une réussite sur trois donne [33 %](captures/progres.png). Le diagnostic, le bilan de niveau et les nouvelles tentatives ne gonflent pas ce ratio.
- Maîtrise. Les événements existants restent traités par progressionService. Les preuves d’aide, l’autonomie et le transfert requis restent distincts. Ouvrir la carte, pratiquer sans évaluation ou écouter n’accorde aucune compétence.

La [reprise](DATA-MIGRATION-QUALIFICATION.md) conserve une référence locale à la position, sans dupliquer les résultats. Les notions utilisent les mêmes tâches et évaluations. Aucun changement de contrat de Curriculum Studio. Un import conforme pour des moteurs déjà pris en charge utilise la même logique. Un nouveau type de moteur demanderait toujours une implémentation. Les textes de présentation ajoutés sont en français, avec une couverture multilingue à compléter pour ces nouveaux libellés.
