# Production des MP3 statiques

## Trois bibliothèques indépendantes

1. **Socle pédagogique arabe**. Les curricula et manifestes référencent des modèles de prononciation mutualisés. Le mode Local utilise les ressources embarquées uniquement. Une nouvelle voix arabe s’évalue séparément avec des échantillons de lettres, syllabes, mots, nombres et phrases.
2. **Enrichissement arabe Live**. Gemini et Kore continuent à créer de nouvelles ressources en arrière-plan. Le cache persistant conserve les ressources générées, les sert hors ligne en mode Live et laisse le socle statique disponible en permanence. La publication d’une nouvelle ressource ne remplace pas l’exercice en cours.
3. **Parole de l’interface et du Fennec**. La voix suit la langue de l’interface. Les MP3 français et anglais sont fabriqués avant le build avec Piper. La lecture suit le texte exact. Les résultats à paramètres libres restent textuels sauf lorsqu’une formulation fixe correspond exactement au résultat communiqué. Les crédits sont distribués dans `public/audio/production-credits.json`.

Après qualification, le socle statique devient permanent. Alif Curriculum Studio réutilise d’abord cette bibliothèque et configure les besoins d’enrichissement Live. L’ajout d’un curriculum JSON ne déclenche aucune génération statique. Les scripts ci-dessous servent à l’audit et à la maintenance exceptionnelle autorisée par le pilote. Les contenus Live restent dans le cache dynamique, sans publication automatique dans la bibliothèque.

Le socle arabe approuvé de 1P et 2P compte 285 enregistrements Kore. Les nombres de 0 à 20 déclarent leur fichier et leur voix dans le catalogue embarqué `src/curriculum/resources/ar/numbers.json`, utilisé également avant le chargement du manifeste. Le manifeste commun référence les autres enregistrements du socle.

L’outil lit les curricula découverts, leurs ensembles de ressources, le catalogue arabe et les messages réellement proposés par le superviseur. Les voix de l’interface sont résolues dans le `locale.json` actif. La langue de l’interface ne change ni le texte arabe, ni l’identité de son audio. Le cache dynamique continue de servir le mode Live.

## Inventorier

```powershell
npm run audio:production -- plan --output D:/alif-audio/inventaire.json
npm run audio:production -- plan --missing-only --output D:/alif-audio/manquants.json
npm run audio:production -- generate --locale ar --type number --level 2P --limit 5 --dry-run
```

`--locale`, `--type`, `--level` et `--key` peuvent être combinés. Répéter `--key` pour sélectionner plusieurs entrées. L’inventaire indique les usages, leur niveau, la voix, le texte, les fichiers et la priorité. Les niveaux utilisables sont prioritaires devant les programmes expérimentaux et candidats. Le mode à blanc ne contacte aucun fournisseur.

Une identité est le SHA-256 de la langue, du texte normalisé NFC avec ses diacritiques, de la voix et de la variante de prononciation. Les variantes comprennent le nom de lettre, la syllabe, le nombre cardinal et la phrase en parole continue. Les alias utilisent la même identité et peuvent pointer vers le même MP3. Les ressources historiques conservent leur chemin et leur référence.

## Préparer et contrôler un lot

Installer Piper et les fichiers `.onnx` et `.onnx.json` de la voix dans un espace de production isolé. FFmpeg et FFprobe sont requis dans le PATH. Consigner la version du moteur, la provenance de la voix, les droits de redistribution et les obligations d’attribution. Le moteur et les modèles restent des outils de production sur le poste.

```powershell
npm run audio:production -- generate --locale en --provider piper --voice en_US-ljspeech-medium --model D:/alif-audio/models/en_US-ljspeech-medium.onnx --stage D:/alif-audio/en --limit 4 --key enc_bravo_1 --key inst_memory
npm run audio:production -- verify --locale en --voice en_US-ljspeech-medium --stage D:/alif-audio/en --key enc_bravo_1 --key inst_memory
```

Lancer de nouveau la même commande pour reprendre. Une entrée terminée contient un MP3 décodé et un reçu avec son identité, son empreinte SHA-256, sa taille et sa durée. Les entrées déjà disponibles ou vérifiées ne déclenchent pas d’appel. Le verrou du dossier protège une génération concurrente. Après un arrêt forcé, vérifier que le PID indiqué par `.production.lock` a réellement disparu avant de retirer ce verrou. Les répertoires temporaires commençant par un point sont ignorés à la reprise.

Pour une correction du socle arabe approuvée, sélectionner les clés explicitement. Réutiliser les enregistrements Kore ou Piper dont le texte vocalisé et la variante correspondent. La voix qualifiée est `ar_JO-clartts-medium`, avec `--piper-preserve-diacritics` au moment de la génération pour désactiver la vocalisation automatique. `--replace-reference` permet de traiter une référence arabe à voix non Kore documentée. Après écoute et sauvegarde externe, publier avec les mêmes clés, la même voix, `--replace-reference` et `--listening-approved`. Retirer de `public/audio` uniquement les fichiers déjà archivés dont aucune référence ne dépend encore.

Pour Kore uniquement, le script réutilise le service TTS Gemini historique. Après confirmation du tarif applicable au projet et autorisation correspondante, fournir `GEMINI_API_KEY` dans l’environnement protégé du poste, avec `GEMINI_TTS_MODEL` si nécessaire.

```powershell
npm run audio:production -- generate --locale ar --provider gemini --authorize-gemini --stage D:/alif-audio/ar --limit 3 --type number --level 2P
```

Le premier 429 interrompt le lot. La sortie indique un quota journalier, temporaire ou indéterminé et relaie le délai que le fournisseur fournit. Reprendre après le délai ou la réouverture effective du quota. La génération est séquentielle et une erreur ne consomme pas plusieurs appels pour une même entrée pendant le lot.

## Publier après écoute

```powershell
npm run audio:production -- publish --locale en --voice en_US-ljspeech-medium --stage D:/alif-audio/en --key enc_bravo_1 --key inst_memory --listening-approved
npm run verify:audio-catalog
npm run verify:localization
npm run verify:curriculum
npm run android:apk
```

Écouter le texte dans la voix prévue avant de confirmer l’écoute. FFmpeg vérifie le décodage, jamais la prononciation. La publication relit le catalogue courant et le reçu, copie les fichiers complets sans écraser un fichier et met à jour le JSON en dernier. Les candidats sont publiés uniquement sur demande explicite. Si un fichier est déjà partagé dans cette langue par un autre identifiant validé, le nouveau lien réutilise le même MP3.

Modifier d’abord le texte dans son JSON source. Un changement sur une référence déjà produite reçoit un nouvel identifiant et apparaît comme `changed` au prochain plan. Un mot arabe dont la clé canonique change apparaît comme une nouvelle demande. L’ancienne ressource reste disponible. Employer `--replace-reference` avec la sélection explicite lors de la mise à jour du lien après écoute.

Pour ajouter une langue, créer son catalogue de localisation et fournir une voix compatible via `--voice`. Les clés historiques ont leur légende dans `messages["audio.<clé>"]`. Les autres clés réutilisent leurs légendes existantes dans `messages` ou `heritage`. Les références sont conservées dans `audio`, la provenance des nouvelles voix dans `audioVoices`. Un média absent laisse le texte visible dans la langue choisie. Les phrases à variables restent affichées en texte.

Pour ajouter un curriculum, déclarer ses activités et ensembles de ressources selon le contrat habituel puis relancer le plan avec `--level`. Les numéros arabes utilisent `ar:number:<valeur>`, les phrases `ar:phrase:<texte NFC>`. Le service worker précache les MP3 distribués et Capacitor embarque le même dossier public.
