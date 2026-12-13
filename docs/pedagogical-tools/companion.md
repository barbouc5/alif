# Compagnon pédagogique Alif

Dans une activité, toucher le lion près du titre affiche la consigne. **Écouter la consigne** lit le MP3 correspondant quand il existe et que le son est activé. **Un indice** donne un repère simple et peut orienter vers les commandes d’aide de l’activité. Le panneau se ferme avec la croix ou le lion. Il s’insère dans la page et laisse l’exercice en place. Le mode d’apprentissage libre reste accessible sans l’ouvrir.

## Contrat

`ActivityStage` héberge l’unique interface du compagnon. Elle lit `useActivePedagogicalContext()` et appelle `resolvePedagogicalCompanion` dans le service de consultation. Le service reste indépendant de React, du stockage et du réseau. Il utilise les liaisons normalisées du registre. La recherche privilégie `outil/mode/scénario`, puis `outil/mode` et `outil`. Le scénario vient de `interaction` ou de `exerciseType`. Une entrée absente utilise le repli textuel.

Les moteurs qui disposent d’une consigne courante peuvent déjà transmettre leurs faits d’exercice via `useReportPedagogicalExercise`. Le champ facultatif `instructionFr` ajoute la consigne réellement affichée, par exemple celle issue d’une difficulté en prononciation. Le compagnon privilégie ce texte. Il utilise un MP3 uniquement si la phrase statique correspond mot pour mot et si le catalogue chargé connaît son fichier. `instructionAudioBlocked` permet au moteur vocal de suspendre cette lecture pendant la capture ou l’analyse. Ces champs sont éphémères et les curricula existants restent valides.

Les profils d’aide, les consignes sans MP3 et les formulations par défaut de la pratique se trouvent dans [la ressource française](../../src/curriculum/resources/instructions/fr/companion.json). Les enregistrements et textes existants sont référencés par identifiant dans [les phrases audio](../../src/curriculum/resources/instructions/fr/audio-phrases.json). Pour ajouter une aide à un mode déjà supporté, ajouter un profil local avec `hintFr` et, au besoin, `instructionFr` ou `instructionAudio`. Les conseils ne contiennent ni réponse calculée ni choix d’un parcours.

Le compagnon affiche un encouragement uniquement à partir d’un résultat signalé par le moteur. Un résultat `correct` ou `incorrect` réutilise le texte d’une phrase existante. Un essai non évalué, incertain ou technique reçoit une formule neutre. L’encouragement reste textuel pour laisser au moteur l’exclusivité de son retour sonore. Le compagnon ne publie aucun événement pédagogique et n’attribue aucune étoile.

Un nouvel exercice ou profil réinitialise l’indice affiché. La fermeture et la navigation arrêtent la consigne du compagnon si elle joue encore. La lecture passe par l’unique lecteur audio de l’application. La fermeture d’une ancienne consigne n’interrompt pas le son d’un nouvel exercice.

## Qualification du POC

- `tsx scripts/test-tutor-companion.ts` vérifie les liaisons du registre, les consignes, les conseils, le repli et les références MP3. `tsx scripts/test-audio-catalog.ts` vérifie notamment l’interruption d’une consigne et la protection de la lecture suivante.
- Dans Chromium, la PWA a été chargée depuis le cache après passage hors ligne. Le tracé 1P à 320 px a conservé l’encre et la progression après ouverture et fermeture. Les essais ont couvert le MP3, les clics répétés, le changement de lettre, les changements de difficulté et de ressource dans les nombres, puis les retours après de vraies réponses incorrecte et correcte. Le QCM 2P et une instance numérique du 3P local ont également été exercés. Ouvrir le compagnon dans le studio vocal a laissé le micro au repos.
- La qualification physique sur Redmi et Amazon Fire 7 Kids reste confiée au pilote. Le POC propose des conseils locaux courts et conserve le comportement des commandes pédagogiques existantes.
