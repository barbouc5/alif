# Proposition de contrat · Cible de leçon annuelle

Ajouter un variant au seul type de cible des thèmes. `CurriculumHomePresentation` et les variantes historiques gardent leur forme. Le JSON ci-dessous remplace une entrée du tableau `themes` d’un programme 6P. Il référence une leçon déjà définie dans `annualPlan`.

```json
{
  "id": "6p-lire",
  "titleFr": "Lire et vérifier",
  "descriptionFr": "Lire un passage et justifier avec un indice.",
  "icon": "book-open",
  "tone": "indigo",
  "order": 1,
  "activityIds": [],
  "enabled": true,
  "showOnHome": true,
  "showInNav": true,
  "target": { "kind": "annual-lesson", "lessonId": "documentaire" }
}
```

| Règle | Effet |
|---|---|
| Discriminant et forme | `kind: annual-lesson` et `lessonId` canonique suffisent. Rejeter les variantes imbriquées, le champ `levelId` et `unitId` dans la cible. Le validateur annuel garantit l’unicité des identifiants dans le plan. |
| Portée | Chercher dans le `annualPlan` du programme courant après validation du plan. Rejeter le plan absent, la référence inconnue et les IDs d’unité, de séquence ou de bilan. Un ID textuellement présent dans deux niveaux reste local à chacun. |
| Ateliers | Garder le champ `activityIds` obligatoire et vide pour ce variant. Les ateliers d’appui sont les `activityIds` de la leçon. Les conditions historiques de catégorie et de membre s’appliquent aux cibles historiques. Le plafond de six inclut les catégories de leçon. |
| Références circulaires | Une cible annuelle est terminale côté navigation et ne contient qu’un ID de leçon. Une leçon ne peut référencer un thème comme destination. Ses liens d’atelier sont validés contre les instances activées. Plusieurs thèmes peuvent viser une même leçon si le besoin d’entrée le justifie. |
| Rendu | Le résolveur calcule `{unitId, lessonId}` et rend la catégorie visible sans atelier membre. Si la cible ne peut plus être résolue, masquer l’entrée. Le dispatch ouvre le lecteur à l’emplacement exact, sans lancer automatiquement le bilan. L’enfant choisit « S’entraîner » ou l’évaluation existante. Le CTA de type `category` peut désigner ce thème par son ID. |
| Compatibilité | Un lecteur enrichi valide les anciens JSON v1. Le validateur v1 actuel rejette explicitement un JSON qui utilise la nouvelle cible. Déployer ensemble l’App compatible et les données 6P, et limiter l’export des nouvelles cibles aux versions capables de les lire. |

Le résolveur et le validateur partagent la même recherche dans le plan. Les identifiants d’unité, de leçon, de tâche, de compétence et de bilan proviennent de cette définition. Le menu ne porte aucune copie du support, du texte ou des paramètres. [Unicité dans le validateur annuel](../../../src/curriculum/annualPlan.ts#L145) · [Relations de la leçon](../../../src/curriculum/annualPlan.ts#L218).

## Contexte de retour et résultats

- **Entrée libre.** L’App garde, en mémoire, le niveau, la position de la leçon et l’écran d’origine. « Retour » quitte l’exercice vers la leçon. Au seuil de la leçon initiale, « Retour » ferme la modale vers l’origine. « Fermer » et Échap ferment la modale selon le comportement existant. Le focus revient sur le déclencheur s’il est encore monté. Prévoir le focus de repli à la recette quand un atelier lié a remplacé l’écran.
- **Entrée guidée.** La sélection dans « Mon programme » garde son emplacement et sa hiérarchie. La position de navigation libre est distincte. Depuis l’un ou l’autre accès, un atelier lié rend la main à la leçon. Après fermeture d’une entrée libre, restaurer l’écran d’origine. Si cet écran a été démonté, la route est restaurée et une tentative d’atelier interrompue peut devoir recommencer. Purger le contexte libre au changement de niveau.
- **Progression.** Utiliser le même lecteur, la même évaluation et la même clé `niveau / annual-assessments / assessment.id` sur les deux accès. Ouvrir, fermer ou entraîner ne soumet aucun résultat de bilan. L’App ne doit pas ajouter d’écriture ou transformer l’ouverture en étape de parcours. Les événements propres aux ateliers restent distincts. Le dédoublonnage du repère existant n’établit pas une maîtrise ou un dédoublonnage universel de toutes les tentatives. [Écriture du lecteur](../../../src/components/AnnualProgramModal.tsx#L161) · [Clé existante](../../../src/context/progressStorage.ts#L1139) · [Unicité des repères](../../../src/curriculum/progressionService.ts#L536).

## Conséquences pour Curriculum Studio

L’éditeur cible expose un choix « Atelier » ou « Leçon annuelle », liste les leçons du niveau courant et exporte l’ID. Il signale une suppression ou un ID devenu introuvable. L’aperçu montre le lecteur et les ressources de la leçon. L’export rétrocompatible pour une application ancienne conserve les cibles historiques et exige une décision de l’auteur si la nouvelle cible ne peut pas être rendue. Les références de localisation des catégories renommées sont mises à jour. La validation CLI et l’aller-retour réel dans l’éditeur restent des contrôles distincts. Aucune instance indépendante n’a été exercée. [Protocole Studio](../menu-design/CURRICULUM-STUDIO-MENU-DESIGN.md#protocole-studioalif-à-exécuter-quand-une-instance-sera-autorisée).
