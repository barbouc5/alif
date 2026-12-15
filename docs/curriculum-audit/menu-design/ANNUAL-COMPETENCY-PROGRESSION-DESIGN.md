# Preuves d’apprentissage et convergence de la progression

Après réussite annuelle simulée, les 72 compétences annuelles restent `not_evaluated` dans le rapport générique. L’item connaît `competencyId` et son résultat, mais seul le repère réussi est persisté via `completePathStep` dans `byPath.annual-assessments`. Les preuves unitaires et niveaux d’aide ne remontent pas. Le rapport historique agrège les événements d’atelier sous `byActivity` selon les activités et `masteryCriteria` des compétences. Les 72 compétences annuelles n’ont pas ces seuils. Une coche annuelle seule mêle potentiellement plusieurs compétences et ne permet aucun rattrapage fiable de la preuve. [Rendu et persistance](../../../src/components/AnnualProgramModal.tsx#L160) · [Rapport générique](../../../src/curriculum/progressionService.ts#L603) · [Stockage v2](../../../src/context/progressStorage.ts#L22).

| Signal | Fait attesté | Effet proposé |
|---|---|---|
| Consultation | Écran ou modèle visité. | Aucun résultat de compétence. |
| Participation | Tracé libre, émission présente, activité terminée sans correction de réponse. | Indicateur de pratique, maîtrise inchangée. |
| Réponse fournie | Réponse identifiable, évaluation possible ou ouverte à observer. | Consigner provenance, mode et critères effectivement observés. |
| Réussite ponctuelle | Une réponse atteint le critère sur cet item. | Indice d’acquisition, sans confirmation automatique. |
| Réussite aidée / autonome | Critère satisfait après aide déclarée / sans aide pédagogique enregistrée. | Distinguer niveau d’aide connu, inconnu ou nul. L’accessibilité et une simple consigne relue ne sont pas des indices de contenu. |
| En cours d’acquisition | Résultats partiels ou succès sur le seul exemple connu. | L’activité de suite cible le même critère sur une situation différente. |
| Maîtrise confirmée | Preuves admissibles sur des items distincts, dont transfert avec aide compatible avec la règle. | Condition publiée par compétence et ajustable après calibration. |
| À reprendre | Erreur ou faiblesse réelle, répétée selon règle. | Proposer la leçon et un seul sous-objectif. |
| Non évalué / indisponible | Aucune preuve admissible. Une panne, un saut ou un verdict vocal incertain sont non concluants. | Conserver cette distinction dans le retour et proposer l’alternative. |

## Données minimales et chemins de lecture

La proposition enregistre `levelId`, `competencyId`, `activityId` ou `taskId`, catégorie d’activité, provenance annuelle/atelier/observation déclarée, résultat, critères observés, aide, contexte d’entraînement/transfert, révision de contenu et identifiant de tentative. Le timestamp ou l’ordre sert à distinguer les essais et terminer une reprise. Les réponses brutes, audio, transcriptions et versions intégrales d’écrits sont exclus de la preuve commune. Une production papier peut être observée via quelques critères. Le stockage doit être borné et isolé par niveau, avec une politique de conservation explicitée avant sa mise en œuvre.

Le premier raccordement peut capter une preuve seulement au moment de la soumission d’une réponse actuelle. Lire les faits historiques par un adaptateur d’atelier lorsqu’un résultat mesuré et un lien compétence fiables existent. Ne pas créer rétroactivement une preuve à partir d’étoiles, de compteurs de réalisation ou de bilans complétés. La route libre et dirigée vers une même tentative doit partager son identité pour qu’un retour ou une double validation ne double pas le résultat. Une preuve de transfert exige un exemple distinct, une relation avec la compétence et une aide acceptable, quelle que soit la route. La persistance actuelle continue de lire le v2 historique. Étudier un stockage de preuve facultatif ou un sous-champ versionné selon l’audit de compatibilité.

| Type de preuve | Critère et confirmation | Reprise si le critère n’est pas assuré |
|---|---|---|
| Son, syllabe, mot | Ordre correct, mot réellement lu, aide indiquée. Deux stimuli distincts et un transfert vérifié. | Réduire le contraste, retirer l’exemple appris, puis autre mot. |
| Texte | Fait, indice, inférence et justification évalués séparément. Confirmer sur un autre passage. | Montrer la phrase pertinente puis faire justifier un autre fait. |
| Accord / dictée | Graphies exactes selon règle ciblée, détection de l’aide et variante admissible. | Réponse nouvelle sur la difficulté, distinguer omission et accord. |
| Rédaction / oral | Grille par critères et observation identifiée. Deux situations si la maîtrise le demande. | Reprendre le critère faible, par exemple réponse à l’objection ou clarté d’une cause. |

## Mission future de correction

Entrée minimale : une compétence annuelle et un item corrigé existants, plus une activité mesurée de même compétence et le profil v2 historique. Sortie : une soumission annuelle apparaît comme preuve ponctuelle admissible et fait évoluer le rapport selon une règle démontrée, y compris après rechargement. La règle ne transforme pas les 72 anciennes coches en maîtrise. Ajouter les cas suivants à la recette future : réponse avec aide, correct autonome, nouveau transfert, même item répété, interruption avant soumission, activité consultée, erreur audio, observation adulte, tentative idempotente, deux onglets, bascule de niveau, conservation du 1P, données anciennes et caractères RTL. Rejouer les suites de migration et de concurrence. L’équipe peut préparer cette mission avant les supports partagés dès que l’événement et les règles sont validés. [Feuille de route](CURRICULUM-EVOLUTION-ROADMAP-V2.md).
