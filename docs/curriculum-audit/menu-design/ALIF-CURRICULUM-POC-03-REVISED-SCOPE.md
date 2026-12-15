# POC-03 proposé · Expérimentation pédagogique 3P et 6P

Document de préparation à valider. Le futur POC doit montrer deux gestes différents dans les opérations effectuées par l’enfant. En 3P, fusionner, construire et encoder. En 6P, comprendre un passage, justifier puis transformer et réviser. Le code et les médias de production restent la référence `be1eadc`. Une sonde sur copies JSON en mémoire a validé le routage pour trois catégories en 3P et deux en 6P. La recette sur Redmi et l’observation par un enseignant sont à mener après autorisation.

## 3P

| Cible | Essai avec capacités actuelles | Exemple, moteur et preuve | Limites à observer |
|---|---|---|---|
| **Lire les syllabes** `3p-syllabes` | Entrée du dock vers instance de lecture syllabique `lire-syllabe` et tracé `syllabes`. Leçon `courtes-longues` pour discrimination, ordre annuel de jetons et transfert observé. | Lot `syl:ba:fatha`, variante longue, `syl:ba:kasra` et variante longue. `بَ` / `بَا`, puis `بَا + بْ`. L’enfant ordonne, lit et reprend une syllabe différente avec adulte. | Local ne valide pas phonétiquement le mot produit. La lecture du transfert `تَاجْ` se fait à pause avec adulte et après contrôle de pertinence linguistique et lexicale. |
| **Fabriquer des mots** `3p-mots` | Dock vers `construire`, `memoriser` et `lire` en relais. Depuis la leçon de liaison, proposer l’assemblage et une phase orale d’observation. | `بَيْت` et `بَاب` dans le lot. Identifier la liaison, reconstruire un mot par lettres et le lire à voix haute. L’ordre des tuiles et le décodage sont deux preuves. | L’assemblage actuel ne manipule que les lettres. L’atelier `lire` vise une phrase. Une éventuelle instance mot se configure et se revalide séparément. |
| **Écouter et écrire** `3p-dictee` | Dock vers `dictee`, `copier-mots` et `copier-phrases`. Leçon `ecriture` pour écouter et écrire avant modèle, puis grille de contrôle. | Clips Kore `ar_word_sl_sw_ba_4` et `ar_word_sl_sw_qaf_4` vérifiés sur disque. Faire transcrire `بَاب` puis utiliser `قِطّ` comme exemple distinct si son trait ciblé est annoncé. Corriger graphie après engagement. | L’atelier valide une réalisation. L’adulte contrôle exactitude et marques exigées. Le scénario ne dépend ni du cache dynamique ni d’un nouvel audio. |

Préparer deux courtes séquences, contrastes et construction, puis dictée et transfert. Garantir que l’un des mots ou stimuli de l’épreuve n’a pas été montré en entraînement. Le contrôle de fusion à voix haute et de graphie a sa propre entrée sur la fiche d’observation. Si une série doit contenir un troisième item, le sélectionner dans le lot statique, valider le clip exact et conserver son ID en fiche. En cas d’erreur sur la longueur, montrer le contraste puis rejouer un mot de structure comparable. Cibles de calibration indicatives : 3/4 fusions, 3/4 décodages et 2/3 dictées exactes selon formes exigées. Un item indisponible est tracé séparément.

## 6P

Deux entrées d’atelier immédiates, **Lire à voix haute** `lire-a-voix-haute` (instance `lire`) et **Préparer un écrit** `preparer-un-ecrit` (copie de phrase, dictée, copie de mot, assemblage et mémoire comme appuis). Elles servent à préparer des gestes élémentaires. Les trois espaces cibles se matérialisent dans la v1 par les leçons d’**Observer la nature** et d’unités pertinentes dans **Mon programme**. Leur affichage comme tuiles directes vers des leçons est une option future d’architecture. La recette comporte les parcours par leçon et la navigation vers les ateliers d’appui.

| Cible | Essai avec capacités actuelles | Exemple, moteur et preuve | Limites à observer |
|---|---|---|---|
| **Lire et vérifier** `6p-lire` | Mon programme → Observer la nature → passage, tâche de repérage, observation de justification, puis transfert. L’atelier phrase intervient en échauffement. | `حَدِيقَةُ المَدْرَسَةِ`, réponse `قُرْبَ البَابِ` et relation causale à partir du manque de lumière. Transfert `لَوْحَةُ النَّادِي`. V1 `textAr` et `choice` pour fait, `observation` pour justification. | Le support n’est pas référencé une fois pour tout le groupe. Répéter strictement le même texte sur les items qui le réclament. Aucun audio de passage exigé. |
| **Transformer une phrase** `6p-transformer` | Leçon temps ou agent/action, observation, ordre de jetons distincts, puis production inédite hors saisie. | Comparer `زَرَعَتْ` / `تَزْرَعُ`, transformer `عَلَّقَ` → `يُعَلِّقُ`. Autre essai sur le duel de `اللَّوْحَةُ صَغِيرَةٌ`. Évaluer temps, accord et maintien du sens séparément. | L’ordre exact est corrigeable. L’accord ou le temps libre relève de la grille adulte et de l’écrit papier. |
| **Rédiger et relire** `6p-reviser` | Leçon paragraphe → préparer une idée, écrire trois phrases, relire sur un critère et justifier une retouche. | Décrire pourquoi l’objet a été déplacé. Observer brouillon papier, modification et explication, puis deuxième situation. Grille v1 et auto-relecture guidée. | Le parcours n’enregistre pas les versions. La preuve reste dans la fiche. Une copie de phrase peut préparer l’écriture. |

Dans l’épreuve 6P, l’enfant donne un détail, cite un indice, justifie par un lien causal, transforme une phrase et améliore un écrit. Ces actions sont observées séparément. Le transfert emploie un texte et une phrase différents. Le [dossier de contenus](MENU-CONTENT-AND-LEARNING-PATHS.md#séquence-6p-originale-et-transfert) fournit les deux passages originaux et les réponses modèles.

## Périmètre et sortie

- **Inclus après décision.** Données 3P et 6P seules, paramétrage v1, maillons leçon–activité, variantes de tâches annuelles, exemples et observation accompagnée, qualification des traces réellement existantes sur Redmi.
- **Partiel.** Les corrections des productions et l’oral libre sont accompagnés. Une fiche d’observation reproduit l’expérience dans les deux modes. Les résultats annuels dans le rapport générique sont une limitation observable du POC.
- **Reporté.** Options B/C, remontée de preuves persistantes, saisie courte, supports partagés de premier rang, version de brouillon, automatisation de dialogue et accès direct du dock aux leçons annuelles. Qualification Studio autonome conditionnée à la fourniture d’une instance.
- **Critère d’acceptation.** Le pilote peut suivre les gestes 3P et 6P en utilisant des entrées réellement exécutables. Pour chaque geste, la preuve, le niveau d’aide et un transfert sont explicités. Le contrôle des modes, des médias et du niveau 1 couvre la conservation des acquis validés. Le pilote statue sur la pertinence pédagogique après retours de la recette.

[Recette Redmi](REDMI-ACCEPTANCE-TEST-PLAN-3P-6P.md) · [Prompt futur](ALIF-CURRICULUM-POC-03-PROMPT.md).
