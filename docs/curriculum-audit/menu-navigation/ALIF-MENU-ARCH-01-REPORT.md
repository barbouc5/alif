# ALIF-MENU-ARCH-01 · Rapport au pilote

**Retenir une cible facultative de leçon annuelle.** Le contrat actuel couvre les trois ateliers de 3P. Pour les trois menus 6P, le validateur, le résolveur et le dispatch exigent aujourd’hui un passage par une instance d’atelier. Un prototype isolé a démontré que `{ "kind": "annual-lesson", "lessonId": "documentaire" }` suffit à ouvrir le lecteur existant au bon endroit. « Mon programme » ouvre la même définition de leçon, avec sa propre position de navigation. [Analyse A/B/C](PEDAGOGICAL-MENU-NAVIGATION-ANALYSIS.md) · [Proposition de contrat](MENU-TARGET-CONTRACT-PROPOSAL.md).

| Niveau | Depuis le menu | Depuis Mon programme |
|---|---|---|
| **3P** | Lire les syllabes, Fabriquer des mots et Écouter et écrire ouvrent les instances syllabique, d’assemblage et de dictée. | Les trois leçons de référence réutilisent les mêmes instances et lots. |
| **6P** | Lire et vérifier → `documentaire`. Transformer une phrase → `temps`. Rédiger et relire → `paragraphe`. | Les mêmes leçons, tâches, compétences et bilans restent accessibles par leurs unités. |

**Qualification.** Huit programmes historiques valides, dont le 1P. Treize cas erronés rejetés pour le contrat proposé. Les 33 suites TypeScript, le lint, le prebuild et les builds Web et Web Fire OS 5 réussissent dans les copies isolées. Les sept scénarios Chromium passent sur chacun des deux builds. La double soumission du même bilan 6P conserve un repère unique. Le renommage des menus requiert une mise à jour des références FR/EN, détectée par le prebuild. Les données d’exercice ouvert restent accompagnées. [Matrice des résultats et recette](MENU-NAVIGATION-QUALIFICATION-3P-6P.md).

**Périmètre à décider.** Autoriser séparément le petit raccordement de navigation, puis l’expérimentation de données 3P/6P. L’effort technique est estimé à 3–4 jours-personne, hors relecture pédagogique, recette physique et qualification d’un Studio externe. Le premier lot doit préserver le comportement des programmes historiques et le retour depuis un atelier lié. Le second doit montrer les six menus cibles et la convergence des deux parcours. [Périmètre révisé](../menu-design/ALIF-CURRICULUM-POC-03-REVISED-SCOPE.md) · [Prompt actualisé](../menu-design/ALIF-CURRICULUM-POC-03-PROMPT.md).

Le worktree de production ne contient que les changements documentaires de cette mission. Le code, les programmes, le niveau 1, la progression, la persistance, les médias et les modes restent ceux de `be1eadc`. L’essai Chromium sur les assets Fire OS 5 n’est pas une recette sur tablette. Les retours Android, l’écoute réelle, Live, l’aller-retour Studio et l’observation pédagogique restent à qualifier. POC-03 attend l’autorisation explicite du pilote.
