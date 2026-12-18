# Du texte à la voix · diagnostic par chemin

## Ce que le superviseur reçoit

Dans src/components/ui/PedagogicalSupervisor.tsx:67–144, une publication automatique passe par la traduction de la clé ou par legacy(texte). Ensuite localAudioForCaption cherche la légende exacte de la clé préférée, puis parcourt toutes les clés de la langue. Voir src/curriculum/localization.ts. La normalisation NFC et les espaces ne suppriment ni mots, ni ponctuation, ni scores. Une clé fournie avec un texte différent ne suffit pas. Une écoute manuelle, elle, résout une clé explicite.

Une notification ne lance aucune synthèse de texte Gemini. Les réglages audio, les préférences par catégorie, le microphone, une fenêtre ouverte, un contexte périmé, une page masquée et un lecteur occupé peuvent empêcher la parole. Le superviseur filtre aussi les identifiants déjà vus. Le texte peut rester visible quand le son est coupé ou le superviseur désactivé. Voir SupervisorContext.tsx:35–52 et soundEngine.ts:465–474,586–594. Ces filtres ne sont pas des preuves de fichiers manquants.

## Classes de diagnostic

| Classe | Lignes | Interprétation principale |
| --- | --- | --- |
| A | 650 | Association exploitable par son lecteur. Le champ preuve distingue test et déduction. |
| B | 73 | Aucun fichier correspondant au texte ou au gabarit. |
| C | 20 | Fichier disponible sans utilisation active repérée dans les configurations. |
| D | 0 | Référence perdue dans un paquet. Aucun cas mesuré. |
| E | 1 | Écart texte / métadonnée de piste à écouter. |
| F | 1126 | Aucun déclencheur pour ce libellé. Inclut les textes rendus directement. |
| G | 4 | Prise de priorité ou lecture empêchée. |
| H | 26 | Besoin dynamique déclaré, sans service appelé ici. |
| I | 1524 | Silence voulu ou recommandé. Comprend aussi les données de contexte. |
| J | 3 | Autre limite de configuration ou traduction. |

Chaque ligne reçoit une classe principale. Une classe F peut aussi manquer de fichier. Une classe C peut réussir le test du lecteur. Une classe I indique la politique proposée lorsqu’aucune intention explicite du produit n’est démontrée.

## Programme annuel de 2P à 8P

1. AnnualTaskPanel.tsx:236–239,366–375 publie directement « Bravo ! », « Tu peux t’entraîner encore. » ou « Tu pourras y revenir. ». Les 387 réponses testées par cible arrivent dans l’affichage sans piste. enc_bravo_1 dit « Bravo ! C’est exactement ça. ». Ce n’est pas la même phrase. Les trois messages restent en français avec la locale anglaise dans la résolution testée.
2. AnnualTaskPanel.tsx:292–306 publie les indices de 100 unités UTF-16 ou moins sur action. Les huit indices actuels ont tous été affichés sans fichier. Les indices du panneau commun suivent un autre circuit et sont audibles.
3. Le même composant rend promptFr et feedbackFr dans la page. Les éléments marqués essential quittent aussi la voie de publication dans SupervisorContext.tsx:84–101. AnnualLearningPresentation.tsx:28–40 affiche les explications et les exemples. La seule alerte de ce composant est « Son indisponible. Tu peux encore regarder l’exemple. ». AnnualProgramPage.tsx:306–369 affiche les résultats, les explications et les remédiations. Une simple association de fichiers ne suffirait pas pour ces textes.
4. Les 73 références explicites audioId aboutissent à 30 identifiants distincts résolus dans le catalogue avec le complément P1 et les nombres. Sept renvois listenToSupport réutilisent un support. Ces pistes lisent le modèle arabe, pas le commentaire. Neuf cartes demandent volontairement un extrait délimité par audioLabelFr. Les permutations Unicode équivalentes de تُفَّاح sont compatibles après NFC.
5. **À écouter en 2P** dans /jouets/jouets-appliquer/couleurs/couleurs-pratique. Le script contient « أَحْمَرُ » et ar_word_p1_ahmar annonce « أَحْمَر ». La dernière ḍamma manque dans la métadonnée. Vérifier si la forme de pause convient. Aucune altération phonétique prouvée et aucune réaffectation automatique.

## Panneau des 60 activités

Le profil de tutorConsultationService.ts:104–117 est choisi selon outil, mode puis interaction. Une instruction de configuration est prioritaire. PedagogicalSupervisor.tsx:265–330 résout la clé par le texte de référence français et offre les boutons si la ressource est disponible. En 3P, lire retrouve la même phrase que curricula.4P.activities.lire.params.instructionFr par égalité stricte. En revanche lire-syllabe impose une phrase absente des deux locales. legacy.shared.syllableInstruction dit « Prononce la syllabe en respectant la voyelle courte ou longue. ». Sa substitution silencieuse modifierait le message. La traduction 3P est également absente. **Aucune paire orpheline rigoureusement identique à reconnecter parmi les textes prioritaires.**

Les clés suivantes sont disponibles dans les deux langues, sans emploi actif identifié pour cette version des huit programmes. Elles restent des ressources de la bibliothèque. Il ne faut rien supprimer.

| Clé de réserve | Texte FR |
| --- | --- |
| resources.companion.profiles.writing-slate/practice/complete.hintFr | Observe les lettres de chaque côté de la place vide. |
| legacy.shared.syllableInstruction | Prononce la syllabe en respectant la voyelle courte ou longue. |
| legacy.shared.takeTime | Prononce la lettre en prenant ton temps. |
| legacy.shared.wholeSentence | Lis toute la phrase à voix haute. |
| legacy.shared.wholeWord | Prononce le mot entier. |
| resources.companion.practiceInstructions.vocal.letter | Prononce la lettre. |
| resources.companion.practiceInstructions.vocal.sentence | Lis la phrase à voix haute. |
| resources.companion.practiceInstructions.vocal.syllable | Prononce la syllabe. |
| resources.companion.practiceInstructions.vocal.word | Prononce le mot. |
| resources.companion.practiceInstructions.writing.complete | Écris la lettre manquante sur l’ardoise. |

## Jeux, ateliers et récompenses

- **Déclenchement perdu après le modèle**. CalligraphyTraceGame.tsx:197 et DrawMissingLetterGame.tsx:431 utilisent deferredFrenchBravo. SupervisorContext.tsx:110–145 publie l’une des clés enc_bravo_1, enc_bravo_2, enc_bravo_3 avec caption=false, sans texte ni messageKey. PedagogicalSupervisor.tsx:125–131 ne crée alors aucune entrée et la voix automatique dépend de cette entrée. Les quatre injections de contrôle de la première clé sont restées vides. Sans le drapeau, les quatre témoins ont abouti à ended. Cela n’établit pas que la fonction de fin est appelée après chaque dessin. Le retour visuel de réussite est publié séparément.
- **Résultats variables**. TestVocalView:1612–1625, LetterHuntGame:1245, CalligraphyTraceGame:476, DrawMissingLetterGame:895, AlphabetOrderGame:433, TreasureChestView:831 et DrawAnimalsView:797 intègrent des valeurs dans la légende. L’affichage n’hérite pas de la piste d’un autre événement. La correction ou le résumé vocal du service reste un détail. PronunciationStudio:20–35,204–207 publie les réponses correctes, incorrectes ou incertaines et affiche les états techniques directement. vocalPractice.ts:40–56 distingue silence du micro et détection de voix. Une voix détectée en Local sans évaluation donne un statut textuel. Les résultats évalués exigent un accès en ligne autorisé. Dans TestVocalView:370–425, la réussite sollicite enc_vocal_success, l’échec un retry aléatoire et le silence détecté retry_vocal_uncertain. Ces événements et le texte du résultat sont distincts.
- **Agrégation**. ProgressContext:226–268,325–338 envoie un motif de récompense quand il y a gain. supervisorNotice.ts:14–46 peut incorporer les points à la réussite, remplacer une proposition audio avant lecture ou écarter un doublon. Le suffixe de points ajouté par le rendu est indépendant de la légende. Les scores déjà inclus dans le texte changent la recherche. Vérifier l’ordre des événements dans LetterHuntGame:911–913, MemoryPairsGame:396–400, WordBuilderGame:702–704, AlphabetOrderGame:248–277 et DrawAnimalsView:570–582. Ce sont des risques conditionnels, pas cinq échecs observés. Les formules finales fixes du mémo, des mots et de la chasse disposent de pistes.
- **Aide spécifique et consigne séparée**. Les 28 astuces de lettres et « Essaie de droite à gauche ! » sont affichées directement. retry_rtl et retry_draw_first sont des aides voisines déclenchées indépendamment. Le coffre lance un mot puis un bravo différé de 650 ms à la victoire (TreasureChestView:534–553). Si le mot joue encore, le lecteur peut refuser le bravo. Vérifier sur une fin de partie, sans supprimer la priorité donnée au modèle.
- **Traductions et configuration**. La réponse d’étoiles par défaut en anglais se résout effectivement vers « Well done! You earned new stars! » avec MP3, malgré un ancien libellé différent. « New controlled letter! » et « Year ended » nécessitent une relecture avant toute décision de voix. Le motif « Exercice terminé » de PracticeActivity:111 est conditionné au gain, configuré à zéro dans ces exercices de pratique.

## Nombres en 1P et 2P

Les réponses incorrectes passent, y compris l’alias exact feedback.numberListenWrong → retry_2. En cas de réussite, NumbersView.tsx:657–658,750–751 programme la relecture arabe à 320 ms. speakNumberItem appelle stopSpeech à la ligne 281. Sur les huit observations 1P, la piste française a démarré sans atteindre ended, puis la piste arabe est arrivée à son terme. Le Fennec est revenu au repos alors que le texte était encore affiché. Le même composant est utilisé en 2P. Les durées ci-dessous sont des mesures, jamais une règle pour piloter la voix.

| Lot / mode | Cas direct | playing FR → repos (ms) | Affichage (ms) |
| --- | --- | --- | --- |
| Redmi-local | 1P-compter-true | 299 | 2995 |
| Redmi-local | 1P-listen-true | 294 | 2997 |
| Redmi-live | 1P-compter-true | 297 | 2989 |
| Redmi-live | 1P-listen-true | 294 | 3006 |
| FireOS5-local | 1P-compter-true | 283 | 2990 |
| FireOS5-local | 1P-listen-true | 297 | 2996 |
| FireOS5-live | 1P-compter-true | 297 | 3000 |
| FireOS5-live | 1P-listen-true | 292 | 3004 |

Ce constat concerne le déclenchement d’un second son pédagogique. La disparition de la notification n’est pas en cause. Le mécanisme FIX-02 reste validé.
