# Qualification isolée des six menus 3P et 6P

Une archive de `be1eadc` a servi à construire un prototype à part sur D:. Les programmes historiques ont d’abord été validés avec le prototype. Deux programmes témoins ont ensuite été ajoutés uniquement dans cette copie. Les leçons 6P sont éditées à leur emplacement existant et partagent les textes, critères, activités et évaluations entre les deux accès. Les résultats de cette sonde ne sont pas des résultats d’élèves.

| Niveau et menu | Destination depuis la carte et le dock | Même définition depuis Mon programme | Expérience constatée |
|---|---|---|---|
| 3P · **Lire les syllabes** | Instance `lire-syllabe`, `pronunciation-studio / practice`, `pronounce-syllable` avec le lot `syllabes`. | `maison/courtes-longues` → `lire-syllabe`. | Lecture d’une syllabe et travail du contraste de durée. La fusion inédite relève toujours de l’atelier accompagné prévu. |
| 3P · **Fabriquer des mots** | Instance `construire`, tuiles de lettres, lot `mots`. | `marche/liaison` → `construire`. | L’atelier ouvre sur l’assemblage du mot, avec lecture observée séparément. |
| 3P · **Écouter et écrire** | Instance `dictee`, ardoise en mode dictée. | `quartier/ecriture` → `dictee`. | L’ardoise de dictée s’ouvre. La vérification physique de l’écoute exacte des clips et de la graphie est prévue dans la recette POC-03. |
| 6P · **Lire et vérifier** | `nature/documentaire`, tâche `documentaire-pratique`. | Même leçon et même bilan `documentaire-formatif`, compétence `comp-annual-documentaire`. | Passage du jardin avec repérage et justification accompagnée. Le transfert sur l’affiche est visible dans le bilan. |
| 6P · **Transformer une phrase** | `metiers/temps`, tâche `temps-pratique`. | Même leçon et même bilan `temps-formatif`, compétence `comp-annual-temps`. | Manipulation et correction d’un ordre de jetons en RTL. La transformation écrite du transfert reste accompagnée. |
| 6P · **Rédiger et relire** | `journal/paragraphe`, tâche `paragraphe-pratique`. | Même leçon et même bilan `paragraphe-formatif`, compétence `comp-annual-paragraphe`. | Consigne de rédaction sur papier, grille de révision et lien vers le même atelier `copier-phrases`. |

Les deux textes originaux du jardin et de l’affiche se trouvent chacun une seule fois dans les tâches témoins. Le changement d’entrée ne replie aucun contenu dans un thème et ne duplique aucune leçon. [Exemples de contenu](../menu-design/MENU-CONTENT-AND-LEARNING-PATHS.md#séquence-6p-originale-et-transfert).

## Résultats

| Contrôle | Observation |
|---|---|
| **A · v1** | Rejet des variantes directes `annual-lesson`, section annuelle, ID de leçon comme atelier et cible `category` dans un thème. La section `games` sans membre est rejetée et celle avec membres ouvre par défaut `construire`. |
| **B · Contrat** | Les huit programmes historiques sont valides. Le 1P garde uniquement ses cibles historiques. Les six menus se résolvent sur les deux surfaces. Treize configurations erronées sont rejetées, dont référence absente, référence d’un autre niveau, ID d’unité ou de bilan, ID invalide ou dupliqué, plan absent, données imbriquées, membres concurrents, lien de retour circulaire déguisé en atelier et plafond dépassé. La sonde confirme aussi l’invisibilité d’une catégorie désactivée ou d’une cible devenue introuvable. |
| **B · Compatibilité et build** | 33 suites TypeScript réussies en séquentiel avec les programmes historiques et le code du prototype. `npm run lint`, `npm run prebuild` et build Web avec les deux témoins réussis après alignement des références de menus 6P dans les catalogues FR/EN. Le build Web du profil Fire OS 5 réussit. Les avertissements Vite sur le poids du bundle et l’URL des catalogues sont non bloquants. |
| **B · Chromium** | Sept scénarios réussis sur le build Web à 390 × 844 et les sept sur le build Web Fire OS 5 à 600 × 1024, avec Chrome 158. Les six accès depuis cartes et dock, les six destinations guidées, le retour leçon/unité ou point d’entrée, le focus du déclencheur encore monté, la reprise après un atelier lié et la bascule 1P ont été exercés. |
| **B · Résultats** | Le bilan `documentaire-formatif` est soumis par les deux accès. Un seul repère est conservé dans `byPath.annual-assessments` de 6P. L’ouverture et l’entraînement ne créent aucun repère. Quitter volontairement l’atelier lié par le dock libère la session libre. Le retour guidé conserve sa position. Aucun patch de progression ou de persistance. |

Les requêtes extérieures et les routes API ont été bloquées. Le navigateur a tenté de charger la feuille de style des polices déjà déclarée, sans réponse externe. Les scénarios ont été joués en Local, sur des fichiers servis par boucle locale. La qualification ne couvre ni un APK, ni le retour matériel Android, ni le mode Live réel, ni une instance Studio. La présence de preuves pédagogiques reste à observer avec un enfant ou un enseignant. Les sondes, le patch de reproduction et les journaux sont dans `D:\dev\IA\alif-curriculum-work\menu-arch-01`.

`qualification.patch` contient uniquement le prototype et ses configurations témoins. Son application à une archive neuve de `be1eadc` a été vérifiée avec `git apply --check`. Les résultats sont consignés dans `contract-v1.log`, `contract-proposed.log`, `historical-final/results.tsv`, `build-with-fixtures.log`, `fireos5-web.log`, `chromium.log` et `chromium-fire.log`.

## Recette sur appareils

- **Redmi.** Pour chaque menu, ouvrir via la carte puis le dock depuis un autre écran. Refaire depuis « Mon programme ». En 3P, comparer le même atelier et son lot. En 6P, comparer le même passage, la même transformation ou la même grille. Terminer un seul bilan par les deux routes et observer le repère unique. Distinguer les tâches accompagnées et les résultats réellement recueillis.
- **Retour.** Exercer Retour et Fermer depuis la tâche et la leçon, ainsi que le bouton système Android. Depuis un écran d’atelier ou du hub, ouvrir une leçon, lancer son atelier lié et revenir à la leçon puis à l’origine. Essayer aussi d’abandonner via le dock, puis de reprendre le parcours guidé. Vérifier le focus de repli si l’écran original a été démonté et la bascule de niveau avec une session interrompue.
- **Local et Fire.** Vérifier les trois ateliers 3P et les trois leçons 6P en mode avion et le clavier ou les gestes requis sur Redmi, Fire 7 et Fire HD 8. Contrôler texte arabe, lecture RTL, diacritiques, largeur des libellés, défilement et retour. Utiliser les protections Live existantes pour toute recette Live ultérieure autorisée. Rejouer les entrées historiques du 1P. [Plan fonctionnel POC-03](../menu-design/REDMI-ACCEPTANCE-TEST-PLAN-3P-6P.md).
