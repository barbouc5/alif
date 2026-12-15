# Contrat et intégration Curriculum Studio

Le contrat garde sa version 1 et ajoute des champs facultatifs. Il sait toujours lire les anciens programmes. Un ancien lecteur qui rencontre une cible ou un type de tâche nouveau le rejette. Pour distribuer 3P/6P, livrer les données et le lecteur compatible ensemble.

| Évolution | Règle et contrôle |
|---|---|
| `themes[].target.kind: annual-lesson` | Un `lessonId` du même niveau, `activityIds: []`. La cible se résout en unité et leçon. Aucun lien récursif ni référence de niveau dans la cible. |
| `annualPlan.supports[]` et `supportRef` | Support local et identifiant unique, avec texte, liste, audio ou illustration embarquée. L’import rejette un support manquant. Le CLI valide les chemins et les fichiers du socle. |
| `practiceFollowUps[]`, ordre et `hintFr` | Les tâches se succèdent dans l’ordre d’auteur. Deux jetons de contenu identique peuvent être déplacés indépendamment. Un indice consulté marque l’aide fournie. |
| `listenToSupport` et `short-answer` | Écoute statique avant réponse. Masquer le support sonore qui sert de dictée. Variantes acceptées et diacritiques obligatoires ou ignorés par tâche. |
| `revision` et `criteriaFr` | Une consigne, des critères et deux versions locales. Une observation nécessite une confirmation explicite. |
| `evidenceRole: transfer` | Un item inédit peut contribuer à la confirmation de la maîtrise. Les tâches portent leur `competencyId`. La reprise est déclarée dans la leçon. |

Le flux local est qualifié par l’import, l’export JSON, la réimportation et les contrôles de références, de correction et de rendu. Les programmes témoins sont les deux JSON de production 3P/6P. Les cibles et médias sont vérifiés par `npm run verify:curriculum`. [Contrat de référence](../CURRICULUM_JSON_SCHEMA.md) · [Tests de conservation](../../scripts/test-annual-capabilities.ts).

**Studio externe à qualifier.** Aucune instance indépendante accessible. Exécuter le protocole d’audit avec le 1P historique et les deux programmes témoins. Modifier un thème, un support et une réponse de transfert, réexporter et comparer IDs, références, ordre et politiques de correction. Rejeter un ID d’un autre niveau et une illustration absente. Contrôler les mentions Local, l’observation et l’accessibilité, puis ouvrir l’export dans Alif. [Protocole existant](../curriculum-audit/menu-design/CURRICULUM-STUDIO-MENU-DESIGN.md).
