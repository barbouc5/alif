# Compétences, persistance et qualification

La modale stockait uniquement une réussite de bilan par `annual-assessments`. Le rapport historique lisait les événements d’atelier et des critères de maîtrise. Les deux accès annualisés utilisent maintenant le même enregistrement par tâche et leur niveau courant. Les preuves annuelles sont agrégées avec les observations mesurées des ateliers dont les liens de compétence existent. [Réducteur et rapport](../../src/curriculum/progressionService.ts) · [Stockage](../../src/context/progressStorage.ts).

| Événement | Interprétation |
|---|---|
| Consultation, fin d’activité, pratique libre, brouillon enregistré | Pratique observée. La compétence reste non évaluée sans réponse ou observation admissible. |
| Réponse incorrecte, réponse juste après indice/réessai, réponse autonome | Une tentative distincte. Le rapport indique les résultats, l’aide et le besoin de consolidation. |
| Deux tâches différentes réussies sans aide dont un transfert explicite | Maîtrise annuelle confirmée. L’état reste en cours si un des éléments manque. |
| Incident technique, audio absent, question passée, reconnaissance incertaine | Aucun échec pédagogique attribué. |
| Réouverture, doublon d’une même soumission, nouvelle tentative volontaire | Pas de preuve à l’ouverture. Verrou d’interface et clé de soumission stable pour le doublon. Une nouvelle action de réponse reçoit une nouvelle clé. Le repère du bilan reste unique. |

Le v2 conserve les profils et repères existants. Aucune ancienne coche ne devient une preuve. Les nouvelles évaluations conservent des IDs distincts. Les tâches historiques non modifiées continueront d’utiliser leur propre ID. Les textes des réponses courtes et les enregistrements vocaux ne sont pas conservés dans les preuves. Le stockage de rédaction conserve séparément brouillon et révision, au plus 12 tâches par niveau et 1 800 caractères par version. Les deux versions sont retirées lors de la réinitialisation du profil. La reprise d’entraînement propose les tâches non terminées. Un bilan interrompu redémarre comme une nouvelle tentative, avec conservation des preuves déjà soumises. [Lecteur et reprise](../../src/components/AnnualProgramModal.tsx).

Le test historique vérifie les 72 compétences annuelles. Un ancien repère de parcours seul les laisse non évaluées. Les nouvelles réponses admissibles les font apparaître en cours. Un scénario supplémentaire couvre l’échec, l’aide, le doublon, la nouvelle tentative, le transfert et la recharge du v2. La 6P ajoute une compétence d’accord distincte. [Tests](../../scripts/test-annual-competency-evidence.ts) · [Recette Redmi](REDMI-GLOBAL-ACCEPTANCE-TEST-PLAN.md).
