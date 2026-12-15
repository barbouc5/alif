# Articulation des menus, ateliers et parcours annuel

Un niveau sélectionne un jeu de compétences, des lots et des activités. Le menu en fournit une entrée libre. Une leçon du parcours annuel en fournit l’entrée dirigée. Un même lieu d’apprentissage peut utiliser le même atelier et la même ressource depuis les deux entrées. La situation ou le scénario de transfert reste identifiable pour évaluer correctement la preuve.

```mermaid
flowchart LR
  A[Accueil du niveau] --> M[Menu pédagogique]
  A --> P[Mon programme]
  M --> L[Activité ou tâche]
  P --> U[Unité puis leçon]
  U --> L
  L --> R[Réponse et niveau d'aide]
  R --> C[Preuves par compétence]
  C --> S[Acquis et révision ciblée]
  S --> U
```

| Sujet | v1 constaté et usage POC-03 | Cible progressive |
|---|---|---|
| Lancement libre | `themes` et `activities`, catégorie visible vers une instance admissible. Sous-menu à partir des autres membres. | Une collection ordonnée peut ouvrir un atelier, un support et sa tâche ou une leçon. Introduire ce dernier type de cible seulement si le POC montre que le détour freine l’usage. |
| Lancement guidé | `annualPlan.units[].sequences[].lessons[]`, tâche via `practice` / `assessment`, atelier via `activityIds`. Le retour à la leçon existe pour l’atelier ouvert par cette voie. | Référence commune vers la même activité et le même lot. Les preuves savent dans quel contexte elles ont été produites. |
| Réemploi | Une activité partagée entre plusieurs leçons conserve son ID. Le validateur limite l’appartenance d’une instance à une catégorie visible. Deux instances peuvent réutiliser moteur et lot. | Consommer une seule définition de support et de grille. La sélection du niveau borne la compétence et la preuve. Identité composée niveau/activité ou niveau/tâche. |
| Reprise | Repères réussis annuels persistés par étape et résultats d’atelier par niveau. La tâche orale ou manuscrite interrompue n’a pas de brouillon repris. | Restaurer le point logique de reprise via des IDs et une révision de contenu compatibles. Si la tentative n’est pas soumise, reprendre la tâche sans ajouter de preuve. |
| Suivi | `byPath.annual-assessments` et `byActivity` sont deux sources différentes. | Lire les résultats annuels et ateliers via un modèle commun de preuves. Conserver les historiques tels qu’ils ont été mesurés. |

## Scénarios de bout en bout

1. **Libre 3P.** Accueil → Fabriquer des mots → atelier d’assemblage `construire` → réponse et retour → autre mot. Un adulte peut observer séparément la lecture d’un mot non montré. Si l’enfant sort avant validation, le parcours reprend à une activité disponible et la maîtrise reste à confirmer.
2. **Dirigé 3P.** Accueil → Mon programme → Au marché → leçon de liaison → atelier lié ou exercice d’ordre → retour à la leçon → preuve de transfert dans le bilan. L’activité garde son ID quelle que soit l’entrée. Le recueil distingue copie, assemblage et lecture du mot.
3. **Dirigé 6P.** Accueil → Mon programme → Observer la nature → lecture du passage → choix d’un fait et grille d’indice → retour vers la leçon à reprendre → nouvelle situation → révision sur papier avec grille. L’objet de la justification et le fragment du texte sont explicités. La trace d’atelier facultative de phrase est une preuve distincte.
4. **Libre 6P cible.** Accueil → Lire et vérifier → set de lecture → même support et mêmes critères que l’unité. En v1, retenir « Lire à voix haute » pour l’atelier phrase. L’accès au passage se fait via « Mon programme ». Mesurer le détour avant d’étendre la navigation.
5. **Interruption ou changement de niveau.** Enregistrer uniquement un résultat soumis. Recharger le niveau actif, vérifier que les acquis 3P et 6P sont isolés et rouvrir la leçon correcte. Si le document n’est plus compatible après une mise à jour, reproposer l’unité et conserver les preuves historiques comme telles.

[App, lancement et navigation](../../../src/App.tsx#L147) · [Lecteur annuel](../../../src/components/AnnualProgramModal.tsx#L160) · [Contrat actuel](../../CURRICULUM_JSON_SCHEMA.md) · [Convergence des preuves](ANNUAL-COMPETENCY-PROGRESSION-DESIGN.md).
