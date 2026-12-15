# Médias et faisabilité Local / Live

**S** : texte, lot, guide ou audio statique embarqué autorisé. **S*** : autonomie seulement après vérification d’un média exact dans le manifeste et sur l’appareil. **H** : accompagnement humain, réalisable sans réseau. **V** : aide vocale facultative en Live sous protections. L’activité d’apprentissage et sa preuve peuvent avoir des disponibilités différentes. Une écoute absente ou un verdict incertain laisse l’activité à reprendre.

| Niveau / menu | Activités et ressources | Local et substitution | Live et couverture |
|---|---|---|---|
| 2P · 2p-sons | QCM formes/contrastes, images et clips existants | S formes, S* sons. H si clip absent. | Même lot, enrichissement lexical des modes permis seulement. |
| 2P · 2p-tracer | Modèle vectoriel et ardoise | S tracé comparé, H écriture libre. | Même correction de geste. Aucune génération nécessaire. |
| 2P · 2p-parler | Appariement, nombre et formule orale | S lexique connu, S* nombre entendu, H jeu de rôle. | V pour cible fixe compatible, H pour intention exprimée. |
| 3P · 3p-syllabes | Jetons et lot syllabique court/long | S ordre, S* discrimination exacte, H fusion inédite. | V facultatif sur la cible du lot, aucun verdict de fusion transférée. |
| 3P · 3p-mots | Lettres, lot mot et illustrations compatibles | S assemblage, H lecture exacte et transfert. | V cible connue si autorisé. Enrichissement hors POC et susceptible de brouiller la comparabilité. |
| 3P · 3p-dictee | Clips Kore existants, ardoise et grille | S* écouter puis comparer, H exactitude d’un écrit et variante sans audio. | Même clip dans l’expérience. La reconnaissance vocale ne corrige pas l’encre. |
| 4P · 4p-lire | Micro-récit embarqué et questions | S lecture/ordre, H justification et phrasé. | V pour une phrase qualifiée. Le récit lu à l’enfant exige un clip exact ou H. |
| 4P · 4p-phrases | Jetons de mots, consigne écrite | S ordre, H transformation ouverte. | Même support et mesure. |
| 4P · 4p-ecrire | Image autorisée ou scène textuelle, audio de dictée si disponible | S copie, S* dictée, H légende et fidélité. | Même support. Aucun son additionnel requis pour la légende. |
| 5P · 5p-echanger | Invitation et échange textuel, script | S lecture et choix, H oral sans clip et réponse ouverte. | Lecture de cible V facultative. Scénario à tours indisponible dans l’existant. |
| 5P · 5p-transformer | Jetons et texte, dictée ponctuelle | S ordre et modèle, S* dictée, H message rédigé. | L’enrichissement lexical éventuel ne sert que les ateliers compatibles. |
| 6P · 6p-lire | Passage et transfert embarqués, atelier de phrase | S compréhension écrite et réponses fermées, H preuve ouverte. | V pour la phrase. Les passages du POC restent du texte. |
| 6P · 6p-transformer | Phrases et jetons déclarés | S ordre exact, H production et variante. | Même correction. Une future réponse courte peut fonctionner hors réseau. |
| 6P · 6p-reviser | Texte, grille et papier | H rédaction/révision, S consigne et ordre de la notice. | Même preuve. Ni génération de brouillon ni appel de correction. |
| 7P · 7p-enqueter | Deux documents originaux embarqués | S lecture, H justification libre. | Aucun média dynamique nécessaire pour les textes témoins. |
| 7P · 7p-reviser | Texte, grille, versions éventuelles | H rédaction et révision sur papier. | Extension de brouillon requise pour conserver une version dans Alif, sans besoin intrinsèque de Live. |
| 8P · 8p-comparer | Dossier de deux sources autorisées et plan | S accès et choix, H synthèse libre. | Aucun média dynamique nécessaire pour la synthèse. |
| 8P · 8p-argumenter | Rôles, critères, avis écrits | H échange et révision, script disponible S. | V cible spécifique possible, dialogue multi-tours conditionnel à une extension et une décision. |

Les deux entrées du manifeste `ar_word_sl_sw_ba_4` pour `بَاب` et `ar_word_sl_sw_qaf_4` pour `قِطّ` ont une voix Kore et un fichier existant sur disque. Le lot v1 3P les référence via ses entrées lexicales. Contrôler la sélection exacte de ces stimuli dans l’activité du POC et entendre les clips sur Redmi avant de déclarer la dictée autonome. Le visuel historique lié à un mot peut différer de son sens attendu. Dans le témoin, utiliser audio/texte et contrôle de sens. Le mot inédit `تَاج` et les passages/documentaires originaux ne sont pas qualifiés comme médias audio. Prévoir lecture adulte. [Manifeste](../../../public/audio/manifest.json) · [Lot 3P](../../../src/curriculum/levels/3p/curriculum.json) · [Qualification précédente](../../curriculum-poc/ALIF-CURRICULUM-POC-01-QUALIFICATION.md).

## Architecture des modes et besoins futurs par ressource

| Ressource | Existant et limite | Condition d’extension |
|---|---|---|
| Mots et illustrations | Catalogue, socle et enrichissement lexical autorisé. Dépend des politiques de lot et de mode. | Réutiliser le sens, l’image et l’ID compatibles. Écarter l’objet incohérent, garder les corrections du socle dans une décision distincte. |
| Phrases et textes | Packs de phrases et texte annuel statiques. Un lot `text` ne fournit pas de vivier utile actuellement. | Besoin de support stable d’abord. Le contenu original écrit ne nécessite pas une génération d’audio. |
| Audios de passage/dialogue | Les IDs de catalogue embarqués sont consommés. Les scripts seuls demandent un lecteur. | Concevoir la résolution de clips de longueur exacte, avec variante de voix, validation linguistique et droits. Capacité de génération/cache par type à prouver. |
| Dialogue contextualisé | Live existant et retour vocal de cible connue. Le cache dispose d’entrées lexicales, SVG et audio. | Scénario à tours et service qualifié, consentement, délai, coût et alternative H. Aucune extension supposée par le seul champ `dynamicNeedFr`. |

En Local, le résolveur cible uniquement le socle et les contenus embarqués, en distinguant indisponibilité et résultat pédagogique. En Live, rechercher une ressource exacte et autorisée dans le socle, puis dans le cache persistant compatible, avant toute production autorisée. Qualifier clé (texte, voix, version, langue et type), cache manquant, timeouts, quotas, repli, arrêt et redémarrage. Après production autorisée, vérification humaine ou automatique pertinente, écriture contrôlée et réemploi sans promotion vers le statique. Les audios Kore et français existants, les manifestes et la bibliothèque ne changent pas. La prononciation Piper/ClArTTS relève d’ALIF-AUDIO-AR-02. Aucun appel Gemini payant ni génération n’est requis par POC-03. [Service lexical](../../../src/utils/dynamicEnrichmentService.ts#L1007) · [Cache IndexedDB](../../../src/utils/dynamicCacheService.ts#L19).
