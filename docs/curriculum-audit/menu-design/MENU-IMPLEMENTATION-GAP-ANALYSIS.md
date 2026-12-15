# Écarts de mise en œuvre et réemploi des moteurs

La source de vérité pour le comportement est le couple outil/mode résolu, avec son lot et ses paramètres. La présence dans un JSON ou dans le catalogue atteste la déclaration. La correction doit être observée au point d’exécution et reliée à ce que l’enfant fait. [Registre](../../../src/curriculum/toolRegistry.ts#L15) · [Catalogue et paramètres](../../pedagogical-tools/catalogue.md) · [Modes et preuves déjà audités](../ACTIVITY-ENGINES-GAP-ANALYSIS.md).

| Moteur ou surface | Paramètres et activité attestée | Vers quels menus et quelle preuve | Écart et traitement |
|---|---|---|---|
| Explorateur lexical | Lettres et variantes, progression de découverte et filtres. | 2p-sons, 2p-parler. Consultation de formes et mots. | Disponible. Ajouter une tâche de reconnaissance séparée si elle sert de preuve. |
| QCM reconnaissance | Lettre, syllabe et forme contextuelle, distracteurs, mode et lot. | 2p-sons et 3p-syllabes. Contraste sonore et choix. | Sous-exploité en 3P. Distinguer disponibilité audio exacte, reconnaissance et fusion produite. |
| Assemblage de tuiles | Mots, filtres, difficultés et correspondance de lettres. | 3p-mots et 4p-phrases en appui lexical. Mot attendu reconstruit. | Réemploi direct au mot. Pour la phrase, utiliser l’ordre annuel avec jetons de mots. |
| Appariement | Nombre de paires, mot/objet, mémoire ou déplacement. | 2p-parler, 3p-mots, éventuellement 5p-echanger comme aide lexicale. | Disponible et parfois sous-exploité dans son mode déplacement. Les preuves texte–indice demandent des relations déclarées par l’auteur. |
| Ordre alphabétique | Liste ou plage de lettres, aide, placements. | 2p-sons, 3p-syllabes en révision du code. Ordre canonique. | Pertinence limitée comme exercice de fusion. Le contrôle d’ordre annuel accepte des segments de syllabe ou de phrase. |
| Ardoise | Tracé, trou, copie, dictée, modèle, guide, audio et lot. | 2p-tracer, 3p-dictee, 4p-ecrire, 6p-reviser en préparation de l’écrit. | Distinguer trajectoire comparée et autocorrection visuelle. Relever la réponse originale avec une grille adulte ou un futur contrôle court. |
| Dessin | Scène, animal, lettre et modèle. | 2p-parler, possibilité d’amorce de narration. | Disponible pour illustrer et engager. Son résultat atteste le geste réalisé. |
| Nombres | Plage, distracteurs, dénombrement et audio. | 2p-parler pour demander/donner une quantité, appui 5p-echanger selon l’unité. | Disponible en reconnaissance et quantité. Le réemploi communicatif s’observe en contexte. |
| Atelier vocal | Lettre, syllabe, mot, phrase, audio optionnel, temps maximal et critère par cible. | 2p-parler, 3p-syllabes, 3p-mots, 4p-lire, 6p-lire. | Syllabe/mot sous-exploités. Émission locale et retour Live indicatif. Fluence sur paragraphe et dialogue relèvent d’autres preuves. |
| Lecteur annuel | `choice`, `ordering`, `observation`, texte et audio référencé, contrôle et retour. | 3p-syllabes à 8p-argumenter. Le choix et l’ordre exact sont corrigés, la grille porte sur une observation adulte. | Ordre utilisé trois fois dans le POC. Les supports partagés, réponses ouvertes en propre, justification et révision autonome manquent. Proposer des extensions ciblées. |

La même interface d’ordre à jetons distincts peut traiter fusion guidée, consigne à ordonner et phrase à reconstruire. Pour une transformation grammaticale, l’ordre canonique teste une construction précise. La production de deux formes correctes alternatives demande un contrôle différent. Le retour après dictée peut déjà montrer un modèle dans l’ardoise. Il faut une grille ou une réponse saisie pour isoler un accord, une lettre manquante ou la présence d’une voyelle ciblée.

| Écart transversal | Preuve de la limite | Solution minimale et porte |
|---|---|---|
| Menus ouverts sur des espaces de leçon | Les catégories v1 ciblent une instance/vue. Les leçons annuelles sont une autre route. | Option A via Mon programme pendant l’essai. Option B ajouter une cible facultative avec validation de référence si le détour gêne. |
| Passage et plusieurs questions | `textAr` par item. Vivier d’atelier `text` vide. | Copier provisoirement le texte embarqué dans les items nécessaires en A, un support et un groupe de tâches en B. |
| Production courte, ordres équivalents, réponse à une objection | Correction par index, ordre exact 2–8 distincts, ou observation adulte. | B pour saisie et variantes bornées. C seulement si un dialogue à tours avec états apporte une preuve autrement indisponible. |
| Révision d’une production et suivi annuel | Une pratique par leçon, traces de réussite par chemin. | A utilise deux moments sur papier avec grille. B relie les preuves au suivi, C examine un brouillon sauvegardable. |
| Média absent ou incorrect | Un `dynamicNeedFr` ne déclenche pas la production. Le service lexical a un domaine de ressource spécifique. | Déclarer la disponibilité, offrir l’équivalent accompagné. Soumettre tout élargissement du domaine à une décision explicite. |

[Contrat des tâches](../../../src/curriculum/annualPlan.ts#L26) · [Routes](../../../src/curriculum/navigationConfig.ts#L98) · [Architecture et options](PEDAGOGICAL-ENGINE-TARGET-ARCHITECTURE.md).
