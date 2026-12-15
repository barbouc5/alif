# Contrat learningSteps

Le schéma reste v1. Une leçon peut ajouter un tableau ordonné `learningSteps`. Les identifiants d’étape sont stables dans leur leçon. Les références de support restent propres au programme. Les cartes d’un menu peuvent ajouter `stepId` à une référence `lessonId`.

| Type | Fonction dans le lecteur | Champs spécifiques |
|---|---|---|
| `discover` | Installer la situation et le but | Texte, support et élément à mettre en évidence selon le besoin |
| `explain` | Expliquer une règle ou une méthode | `bodyFr`, `textAr`, `supportRef` et `focusAr` facultatifs selon le contenu |
| `demonstrate` | Faire avancer un exemple au rythme de l’enfant | Deux à six `frames` textuels, éventuellement accompagnés d’un support et d’un élément surligné |
| `guided` | Exécuter une tâche canonique avec le statut aidé | `taskId`, `reviewStepId` facultatif |
| `practice` | Exécuter une tâche canonique et enregistrer sa preuve admissible | `taskId`, `reviewStepId` facultatif |

Le support peut apporter un audio ou une illustration du catalogue. `taskId` référence l’entraînement de la même leçon. Les évaluations et transferts restent dans leurs emplacements canoniques. `reviewStepId` référence une étape de présentation antérieure de la même leçon, ce qui exclut une boucle déclarative. Une observation peut déclarer `manuscript: true` pour ouvrir l’ardoise. L’encre seule peut produire une trace de participation. Une observation renseignée est requise pour une appréciation.

```json
{
  "id": "autonome",
  "kind": "practice",
  "titleFr": "Trouve la voyelle longue",
  "taskId": "biblio-voyelles-essai",
  "reviewStepId": "contraste"
}
```

Le curseur `annualLearning` est facultatif dans les données V2. Il mémorise le dernier point de reprise guidé, par niveau et leçon. Il ne crée aucun événement d’évaluation. Le lecteur existant garde son comportement pour une leçon sans étapes. Le contrat garde également les cibles `annual-lesson` et les collections sans `stepId`.

[Contrat TypeScript](../../src/curriculum/annualPlan.ts) · [Références des collections](../../src/curriculum/annualCollections.ts) · [Lecteur](../../src/components/AnnualProgramPage.tsx) · [Persistance](../../src/context/progressStorage.ts)
