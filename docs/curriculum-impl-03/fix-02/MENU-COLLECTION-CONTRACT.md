# Contrat des collections de leçons

FIX-02 conserve le contrat de curriculum v1 et ajoute une destination de menu. L’identifiant stable, le titre, la description, l’icône, l’ordre et la visibilité restent sur la catégorie `themes[]`. Une collection possède le même ID que cette catégorie. Une notion conserve l’ID de la leçon référencée dans cette collection. Le titre de carte peut différer du titre de leçon. Pour une collection, `descriptionFr` peut être omis. L’export normalisé conserve alors une chaîne vide.

```json
{
  "kind": "annual-collection",
  "entries": [
    {
      "lessonId": "documentaire",
      "titleFr": "Trouver un indice",
      "objectiveFr": "Relire le passage pour expliquer la décision.",
      "contextIds": ["contexte-jardin-ecole"]
    },
    {
      "lessonId": "idee",
      "contextIds": ["contexte-vie-classe"]
    }
  ],
  "showContextFilter": true
}
```

| Champ | Règle d’édition et d’import |
|---|---|
| `entries[].lessonId` | Obligatoire et unique dans la collection. Référence une leçon du même niveau. Une leçon peut figurer dans plusieurs collections. L’ordre du tableau est l’ordre des cartes. |
| `titleFr`, `objectiveFr` | Textes facultatifs de la carte. Le titre de leçon sert de valeur par défaut. Les compétences et opérations évaluées viennent des tâches canoniques de la leçon. |
| `annualPlan.contexts[]` | Registre facultatif `{ id, labelFr }`. Un ID peut être réutilisé par plusieurs cartes ou menus. Les références sont locales. |
| `entries[].contextIds` | Liste facultative d’IDs de contexte distincts. Un même contexte peut regrouper plusieurs cartes sans ajouter d’écran intermédiaire. |
| `showContextFilter` | Booléen facultatif. Le filtre n’apparaît que sur demande avec au moins deux contextes. Il filtre les cartes et préserve le déroulé de la leçon ouverte. |
| `activityIds` du thème | Tableau vide pour les cibles annuelles. Les ateliers restent liés à la leçon. |
| `lesson.transfer` | Évaluation facultative utilisant les champs historiques `id`, `tasks` et `minCorrect`. Les tâches doivent porter `evidenceRole: "transfer"` et viser une compétence de la leçon. |
| `listening.allowNeutralReading` | Option booléenne avec script. L’adulte déclare avoir lu le stimulus sans indice ou avec aide. Le comportement des anciens scripts est conservé. |

La validation rejette les listes vides, doublons, champs inconnus, références d’un autre niveau, références absentes et filtres sans deux contextes. Les leçons résolues viennent du programme actif. Les cibles historiques, dont `annual-lesson`, continuent de fonctionner. Une version ancienne d’Alif doit recevoir un export compatible avec son propre interpréteur.

Les cartes et le dock consomment la même résolution. Le lecteur conserve la collection et son filtre durant une leçon et après son atelier. Mon programme conserve son propre chemin de retour. Les repères et brouillons sont lus avec les IDs déjà stockés. Les collections n’introduisent aucun type d’événement de progression et n’enregistrent rien lorsqu’une carte est ouverte.

## Curriculum Studio

Les tests locaux valident les JSON, leur sérialisation et leur réimportation avec ordre, IDs et contextes. Pour la qualification externe, importer le 1P historique, un programme avec `annual-lesson` et le 6P FIX-02 dans une instance indépendante. Modifier l’ordre des notions, partager un contexte, puis exporter. Vérifier les références avec le validateur Alif et rejouer une leçon depuis les deux parcours. Les états d’acquis sont calculés par Alif, jamais exportés comme des états à écrire par l’éditeur.

[Types et vérificateur](../../../src/curriculum/annualCollections.ts) · [Tests du contrat](../../../scripts/test-annual-collections.ts).
