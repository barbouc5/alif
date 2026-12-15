# Inventaire du socle et des mécanismes de ressources

Base auditée `387a72d` sur `work/alif-curriculum-poc-2p-8p`. Elle comprend l’import de l’arabe Kore validé (`9efe0d6`) et les profils de build Android. Les banques et manifestes restent les index canoniques par identifiant. Les nombres ci-dessous portent sur les ressources indexées ou les fichiers versionnés selon la colonne.

| Fonds existant | Identifiants et emplacement | Qualité observée et réemploi |
| --- | --- | --- |
| Alphabet, allographes et tracés | 28 entrées `letters[].id`, valeurs `forms`, `vowels` et `tracePoints` dans [alphabet.json](../../src/curriculum/resources/ar/alphabet.json). | Lettres arabes isolées et liées, huit ensembles de manipulation dans le POC. Les guides servent à s’exercer à écrire. Les ressources contextuelles ne disposent pas toutes d’un modèle de trajectoire contextualisée. |
| Syllabes et nombres | 84 syllabes brèves `syl:<lettre>:<voyelle>` dérivées de l’alphabet. 101 entrées numériques de modèle dans [numbers.json](../../src/curriculum/resources/ar/numbers.json), 21 audios embarqués pour 0–20. | Bonne couverture des contrastes brefs et des petits nombres. Les voyelles longues, le soukoun et la chadda restent travaillés avec modèles et mots vocalisés. |
| Occurrences lexicales historiques | 28 mots d’alphabet, 75 entrées d’[animaux](../../src/curriculum/resources/ar/animal-drawing-bank.json), 120 entrées d’[ardoise](../../src/curriculum/resources/ar/word-slate-bank.json), 12 [défis](../../src/curriculum/resources/ar/word-challenges.json) et 8 [autocollants](../../src/curriculum/resources/ar/treasure-stickers.json). Les catalogues d’origine donnent le chemin et l’identifiant de chaque occurrence. | Le catalogue lexical ramène ces 243 occurrences à 122 entrées vocalisées et 121 formes sans signes. Les contrôles ont couvert présence d’un audio et d’un visuel par entrée historique. Réemploi prioritaire des mots connus. |
| Pack lexical P1 et compléments | [Lexique P1](../../src/curriculum/resources/ar/lexical-pack-p1.json), [ardoises P1](../../src/curriculum/resources/ar/word-slate-pack-p1.json), [pack visuel](../../src/curriculum/resources/shared/visual-pack-p1.json), [manifeste additionnel](../../public/audio/p1-manifest.json). | Au runtime 2P–8P, 163 entrées lexicales, 142 mots statiques complets et 128 entrées d’ardoise complètes. Quelques entrées sont disponibles comme texte ou modèle avant d’avoir un média complet. Le pack partage les mêmes références dans les sept niveaux. |
| Formes et illustrations | 44 modèles dans [animal-shapes.json](../../src/curriculum/resources/shared/animal-shapes.json), SVG partagés du pack sous [public/visuals/shared](../../public/visuals/shared). Visuels d’interface et illustrations historiques sous `public/assets` et `public/src/assets`. | Dessin, associations mot–image et contexte visuel. Les SVG de l’interface et les illustrations décoratives n’évaluent aucune compétence. Les références de lot sont vérifiées sur disque. |
| Audio arabe | [Manifeste commun](../../public/audio/manifest.json), [pack P1](../../public/audio/p1-manifest.json) et audios numériques dans le catalogue des nombres. Dans le catalogue unifié des nouveaux niveaux, 306 références arabes Kore, y compris les 21 audios numériques. | Modèles de sons, de mots et de nombres. Vérification machine des liens et lecture réelle du clip 2P dans Chromium. Validation linguistique des clips réutilisés héritée des lots pilotes, sans nouvelle écoute systématique. Les MP3 non référencés de Piper/ClArTTS ou d’autres essais restent archivés avec l’état de provenance disponible. |
| Audio français et anglais | Manifeste commun, 20 références FR Yvette historiques. [Locale française](../../src/curriculum/locales/fr/locale.json) et [locale anglaise](../../src/curriculum/locales/en/locale.json), 78 références chacune vers 73 fichiers d’instructions et du superviseur. [Crédits](../../public/audio/production-credits.json). | Appui d’interface et encouragements. Le français ne sert pas de modèle de prononciation arabe. Les voix françaises existantes sont réemployées par les moteurs historiques. |
| Phrases et récits | [Pack de 24 phrases candidates](../../src/curriculum/resources/ar/sentence-pack-primary-candidates.json), quatre par niveau 3P à 8P, [démo](../../src/curriculum/resources/ar/sentence-pack-demo.json), ancien composant [StoryIllustration](../../src/components/StoryIllustration.tsx). | Modèles statiques pour lire et copier, aucun audio de phrase dans le catalogue unifié. Le composant d’accueil présente un visuel. Les nouveaux micro-récits originaux sont du texte du programme. |
| Ateliers et exercices | [Registre](../../src/curriculum/toolRegistry.ts) et [catalogue](../pedagogical-tools/catalogue.md). Neuf outils et quatorze couples outil/mode. | Abécédaire, QCM, assemblage, paires, ordre alphabétique, ardoise, dessin, nombres et studio vocal avec configurations par instance. Les tests de moteurs restent pertinents pour les ateliers 2P–8P. |

L’audit lexical reconduit quatre catégories d’anomalies historiques : 16 variations de traduction, 45 variations de visuel, une paire de formes vocalisées et un rapprochement historique du lexique. Le vérificateur lexical les signale sans bloquer l’usage. Les anciens MP3 arabes et les essais Kore peuvent être documentés dans la mission audio dédiée. Le POC n’établit aucun nouveau diagnostic de prononciation Piper/ClArTTS et ne remplace aucun de ces fichiers.

## Ressources dynamiques

- [`dynamicCacheService.ts`](../../src/utils/dynamicCacheService.ts) gère IndexedDB `alif_dynamic_cache_v1` v2, magasins `words`, `svgs`, `audios` et `inventory`, plafond par défaut de 100 Mio, repli mémoire si IndexedDB est indisponible et consultation par les réglages. Les identifiants reposent sur la lettre et le mot normalisé pour les mots, et sur le mot normalisé pour l’audio et le dessin. Le contenu réel varie par origine, profil et appareil. Aucun inventaire d’installation Fire ou de cache personnel n’a été relevé.
- [`dynamicEnrichmentService.ts`](../../src/utils/dynamicEnrichmentService.ts) assure la déduplication avec le socle et le cache, le contrôle des mots et de leurs médias, la priorité aux entrées partielles existantes, la limitation de génération et la suspension. Les ateliers exploitent les entrées complètes du cache en Live selon leur configuration. Le POC laisse à zéro les rafraîchissements à l’ouverture du niveau et réemploie les ateliers de vocabulaire en Live selon les besoins.
- Les caches PWA servent l’application et les fichiers statiques et obéissent au profil Vite. Le stockage de progression v2 conserve les notes des ateliers et les réussites des bilans par niveau, indépendamment des médias. Le mode Local des activités annuelles lit le catalogue statique et accepte une lecture accompagnée. Les tests de modes existants surveillent l’isolation du cache dynamique et le retour vers les ressources hors ligne.

## Couverture d’apprentissage

| Niveau | Ressources existantes les plus utiles | Couverture conditionnelle |
| --- | --- | --- |
| 2P | Abécédaire, syllabes brèves, mots de famille, ferme, couleurs et nombres, modèles de tracé. | Prononciation et premières productions observées par un adulte. |
| 3P | Activités de syllabes, ardoise, dictée de mots Kore, assemblage et petites phrases. | Comparaison des durées et formes nouvelles par lecture adulte ou modèle écrit. |
| 4P | Ardoise de copie, phrases de lecture, mots d’école et d’animaux. | Écoute des consignes et des dialogues de la leçon accompagnée. |
| 5P | Mots alimentaires, séries d’ardoise et modèles de phrases partagés. | Dialogues de commande et de santé lus par l’adulte. |
| 6P | Ateliers d’écriture et lecture, modèle du vocabulaire de la nature, dictées qualifiées mot par mot. | Enregistrements des notices et lecture fluide observée. |
| 7P | Ateliers de vocabulaire et d’écriture, phrases à lire. | Écoute suivie, reformulation et argumentation avec un adulte. |
| 8P | Même socle d’ateliers pour consolider le décodage et la copie. | Comparaison de prises de parole et révision des productions personnelles avec un adulte. |

Le [registre des besoins](CURRICULUM-ASSET-GAP-ANALYSIS.md) donne les identifiants utilisés par chaque activité annuelle et les substitutions disponibles.

## Fichiers versionnés

Instantané Git de `public/` et `src/assets/`. 538 fichiers média ou archives : 1 .ico, 8 .jpg, 467 .mp3, 18 .png, 40 .svg, 3 .webp, 1 .zip. 4 groupes de fichiers sont identiques octet pour octet dans le dépôt de départ. Les références de lecture prioritaires figurent dans les manifestes. Une identité de fichier ne qualifie pas à elle seule le contenu linguistique.

<details>
<summary>Index par fichier, provenance et usage</summary>

| Fichier | Identifiant(s) | Langue | Usage / disponibilité | Contrôle |
| --- | --- | --- | --- | --- |
| `public/alif-mba-apple-touch-icon.png` | `alif-mba-apple-touch-icon` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/alif-mba-icon-144.png` | `alif-mba-icon-144` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/alif-mba-icon-192.png` | `alif-mba-icon-192` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/alif-mba-icon-512.png` | `alif-mba-icon-512` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/alif-mba-icon-maskable-512.png` | `alif-mba-icon-maskable-512` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/apple-touch-icon.png` | `apple-touch-icon` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/assets/aistudio/image_02df0fc8.png` | `image_02df0fc8` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/assets/aistudio/image_202fd32f.png` | `image_202fd32f` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/assets/aistudio/image_518c4ded.png` | `image_518c4ded` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/assets/aistudio/image_689b5b44.png` | `image_689b5b44` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/assets/aistudio/image_7deb6519.png` | `image_7deb6519` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/assets/aistudio/image_c4589548.png` | `image_c4589548` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/assets/branding/alif-logo.png` | `alif-logo` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/assets/home/bottom-dunes.webp` | `bottom-dunes` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/assets/home/hero-arabic-letters-and-numbers.jpg` | `hero-arabic-letters-and-numbers` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/assets/home/hero-backdrop.webp` | `hero-backdrop` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/assets/home/hero-lion.webp` | `hero-lion` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/audio-export/alif-ar-kore-complete.zip` | `alif-ar-kore-complete` | ar | Archive · aucun atelier annuel direct | Présent · contrôle éditorial non effectué |
| `public/audio-export/alif-ar-kore-lot-01.mp3` | `alif-ar-kore-lot-01` | ar | Archive · aucun atelier annuel direct | Présent · contrôle éditorial non effectué |
| `public/audio-poc/gemini-tts/alif.mp3` | `alif` | ar | Archive · aucun atelier annuel direct | Présent · contrôle éditorial non effectué |
| `public/audio-poc/gemini-tts/asad.mp3` | `asad` | ar | Archive · aucun atelier annuel direct | Présent · contrôle éditorial non effectué |
| `public/audio-poc/gemini-tts/ayn.mp3` | `ayn` | ar | Archive · aucun atelier annuel direct | Présent · contrôle éditorial non effectué |
| `public/audio-poc/gemini-tts/ba.mp3` | `ba` | ar | Archive · aucun atelier annuel direct | Présent · contrôle éditorial non effectué |
| `public/audio-poc/gemini-tts/ba_damma.mp3` | `ba_damma` | ar | Archive · aucun atelier annuel direct | Présent · contrôle éditorial non effectué |
| `public/audio-poc/gemini-tts/ba_fatha.mp3` | `ba_fatha` | ar | Archive · aucun atelier annuel direct | Présent · contrôle éditorial non effectué |
| `public/audio-poc/gemini-tts/ba_kasra.mp3` | `ba_kasra` | ar | Archive · aucun atelier annuel direct | Présent · contrôle éditorial non effectué |
| `public/audio-poc/gemini-tts/dad.mp3` | `dad` | ar | Archive · aucun atelier annuel direct | Présent · contrôle éditorial non effectué |
| `public/audio-poc/gemini-tts/kitab.mp3` | `kitab` | ar | Archive · aucun atelier annuel direct | Présent · contrôle éditorial non effectué |
| `public/audio-poc/gemini-tts/qaf.mp3` | `qaf` | ar | Archive · aucun atelier annuel direct | Présent · contrôle éditorial non effectué |
| `public/audio-poc/gemini-tts/qamar.mp3` | `qamar` | ar | Archive · aucun atelier annuel direct | Présent · contrôle éditorial non effectué |
| `public/audio-poc/gemini-tts/sent_alpha.mp3` | `sent_alpha` | ar | Archive · aucun atelier annuel direct | Présent · contrôle éditorial non effectué |
| `public/audio-poc/gemini-tts/sent_ba.mp3` | `sent_ba` | ar | Archive · aucun atelier annuel direct | Présent · contrôle éditorial non effectué |
| `public/audio-poc/gemini-tts/shams.mp3` | `shams` | ar | Archive · aucun atelier annuel direct | Présent · contrôle éditorial non effectué |
| `public/audio/ar/letters/ar_letter_01_alif_7f5a9aa5.mp3` | `ar_letter_01_alif` | ar | letter | Présent · Kore |
| `public/audio/ar/letters/ar_letter_02_ba_57a5ece9.mp3` | `ar_letter_02_ba` | ar | letter | Présent · Kore |
| `public/audio/ar/letters/ar_letter_03_ta_0d912c0d.mp3` | `ar_letter_03_ta` | ar | letter | Présent · Kore |
| `public/audio/ar/letters/ar_letter_04_tha_98792c0e.mp3` | `ar_letter_04_tha` | ar | letter | Présent · Kore |
| `public/audio/ar/letters/ar_letter_05_jim_fb0b1d8a.mp3` | `ar_letter_05_jim` | ar | letter | Présent · Kore |
| `public/audio/ar/letters/ar_letter_06_ha_4c1cc8bd.mp3` | `ar_letter_06_ha` | ar | letter | Présent · Kore |
| `public/audio/ar/letters/ar_letter_07_kha_fe7fa9ad.mp3` | `ar_letter_07_kha` | ar | letter | Présent · Kore |
| `public/audio/ar/letters/ar_letter_08_dal_9b310a8a.mp3` | `ar_letter_08_dal` | ar | letter | Présent · Kore |
| `public/audio/ar/letters/ar_letter_09_dhal_bd68cc5d.mp3` | `ar_letter_09_dhal` | ar | letter | Présent · Kore |
| `public/audio/ar/letters/ar_letter_10_ra_6940c250.mp3` | `ar_letter_10_ra` | ar | letter | Présent · Kore |
| `public/audio/ar/letters/ar_letter_11_zay_3ab4ea13.mp3` | `ar_letter_11_zay` | ar | letter | Présent · Kore |
| `public/audio/ar/production/tts_0227f006f343fddb690ec326ab9c4345b4c6e1620f3afe059c76dc1687b7740a.mp3` | `ar_letter_16_ta_emph` | ar | letter | Présent · Kore |
| `public/audio/ar/production/tts_04f1b384f9690b25c67e074bfd8c3fcd1b531688eabd4fd9cf0b1b6ef35caa7e.mp3` | `tts_20b8da08a3c6c5dc9f1d09c8c20c1cb35246d2c3679bd4b76386701883a21fc8` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_04f9e391f99a4a4065e1b09a4545711540b5652e99b765481f84ce1fae12bebb.mp3` | `ar_word_sl_sw_zay_2` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_052760b64ef2d282c9fd69350cb3ac9abaafa88d0d1bafaa4a7fa99320172287.mp3` | `ar_word_sl_sw_ha_r_4` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_056fb1029f86fd6bb65657c5e18b3e87120acae9e29ba00bb56d8b63a770b7fb.mp3` | `ar_word_12_poisson` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_06915853d869370fc85cf4ce74e6d6005dc05452831f56c400ee9cfa695510b8.mp3` | `ar_vowel_22_kaf_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_0868da07fdfe3963354988d43c49b9cf14ba65e9d871f15b2a9f006c655a31c7.mp3` | `num_17` | ar | nombre | Présent · Kore |
| `public/audio/ar/production/tts_08c44fd5d3c64f14329bc0e7334c1b6a2900e8c24299c4e70d43cda3f09fab8d.mp3` | `ar_word_sl_sw_ayn_4` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_09e598be5c5edbbcc655f4058224a87a7c2f0985149df754f3b8b07fc71a467a.mp3` | `ar_vowel_21_qaf_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_0b2e6017514e76010975cb8f299cfc588f43d986a643e5d47f163cb7915359ad.mp3` | `num_09` | ar | nombre | Présent · Kore |
| `public/audio/ar/production/tts_0ceee6bd000b772ee4835b6a4a72ed81cac4d18adbe526f8bebdd0c603454924.mp3` | `ar_word_an_an_dhal_2` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_0d6ff076d5e7fc841d678bbdd5c0f09c14aae167d11cdd6cb2ddae46c8a6e913.mp3` | `ar_word_sl_sw_alif_3` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_0ea35e3d77b46f66e91215b7ecdee6dec86cb7fff3ac2ba6f14355b83aef6cfb.mp3` | `ar_word_sl_sw_mim_4` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_1073843288eeacfdfe8f7640f9a5862a18dceebd56f512d4317900f25dc7d92f.mp3` | `ar_word_sl_sw_dha_e_2` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_10da8aff82460f0c8edf0913bef1c620004f56db93c8f3f23943dd86825111c4.mp3` | `ar_vowel_27_waw_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_11881988a06d17b201cb68271e493bdb33e4b4d09dc8a21b94d0a21f7ecf5ddb.mp3` | `ar_vowel_14_sad_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_11a4b5e57b2a3517d65d5f1c772529c2e4b92cff54ccb64223cebf86d303cd6b.mp3` | `ar_vowel_15_dad_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_135d333cf5ed424ec19253cfb1ff6e2c6e0ce680af892eb1081b83d4aebad01f.mp3` | `ar_word_sl_sw_qaf_3` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_1380f80dde3ea57a281efa45446cd888d79c2ce8345349260605edfd8b2b71ff.mp3` | `num_02` | ar | nombre | Présent · Kore |
| `public/audio/ar/production/tts_155b9c172f0e1832d3cf006daece37ebd6b44585b397c6154ad02d6e6a44d883.mp3` | `ar_word_an_an_shin_3` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_15e0bc9142c1ff77a8634aeb2b86d98a3764d638bc9d9dbf33917e1897447a19.mp3` | `ar_vowel_15_dad_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_16452476c35f31062d8030c957e44f7fdef1d3e1b0d75f7fdcc3f4f2d698342f.mp3` | `tts_6a88f95677fa4c655379b52cda011eb8d7117d98971f52314317ef9b6016bfb6` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_177efac0ca66b93d290eb7346766875f62ce516edecc0897a302947dfe6a717c.mp3` | `tts_4964da5f570fcab89f5c1abd2bed566acb610141477c768f1833e56e2d6822e3` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_18b521dde5a5641334b7b3a3e48584739494da1be3b4d8f0320e0105216164df.mp3` | `tts_a5cd0d6973c04e9dad47c4e046f671aec7c96f439f2fb9b61df7344a4c2eff21` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_199adb68f5d83c04249573e2508f582dcf85b4191c306831bede582f64b776e2.mp3` | `num_03` | ar | nombre | Présent · Kore |
| `public/audio/ar/production/tts_1a5167a61e8eaa45dd36e99323bd83f9723b811e79bfe8c9c30fe496f8c1fc9f.mp3` | `ar_word_11_fleur` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_1b540e2864add4463fc540dbdd5909aeb8d5c611c1351ab9f3bb74fcfc794728.mp3` | `tts_29f5dceaf4ef451da4b502cf30ea6c9780c95e6c58fb739eaacc73eb925cb386` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_2462c65731f8007a1307d113a2ee735a8e1c4fc06c84a422e11b055536380359.mp3` | `ar_word_sl_sw_alif_2` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_252d340d2e737a12d5affb114ecf7064c114320992559b09c4a426f125dc524a.mp3` | `ar_word_sl_sw_qaf_4` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_26b5cbc95e6a31f81734912f2639cc8e4585dbdddff2f45422a53e8558dfbaf3.mp3` | `ar_word_sl_sw_waw_4` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_2711f13acc08d4855b85560b03f2a5d2a4b3555fbcd795e5e6d1d8e38855f8c5.mp3` | `ar_word_an_an_ba_3` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_275bdfb86c719c59b3a9c9788fdc39cb15791441673352223297e1733ccd2a89.mp3` | `ar_word_sl_sw_ha_r_5` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_27d284cd459166cc7aea5044dbda67e89d5d34e7796ac0cd10092a2d16c51275.mp3` | `ar_word_sl_sw_sin_5` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_28d7bdcf6b7ed6d61a73667b548f587c37acc46aae2d7aa343067fee7b42575e.mp3` | `ar_word_sl_sw_ghayn_4` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_29e5c3208b0dea3566c58aaf09e643c1aa4b7323d9afa1cf583b3025a1793710.mp3` | `ar_word_sl_sw_tha_2` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_2b5100b9cb117276db0656680196411625b58df7babc823a29361d69a200c326.mp3` | `tts_616ef1df5295e33a3e51310e6a9b7590ccede37a6bf0064715907a1a500ae60a` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_2bb0427e8509048be11b04fc2c1fc459bbf9a3d732e09c3ba91f2e8b74e53629.mp3` | `ar_word_sl_sw_zay_3` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_2c599d02de5bcdde2fad95c6a74ac889c4281cf2dae024682d42e1d048d6ca2f.mp3` | `tts_552876550327aeb4144cc7d661372871682b8639fb7b48aaa6b3ef925eabd4d5` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_2c6cce6348e898915a711ad5745f49f8f180fcc2867441cafd01d03a5a679085.mp3` | `ar_word_16_oiseau` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_2deb6185d632f77b9e1de299b854e422c795abb5175bfb543d8c3030f73af229.mp3` | `ar_word_an_an_mim_1` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_2f98922f66140ddf9936b3fc6f8d38d54937968360c7db3e5a6ec447fd61b22b.mp3` | `ar_word_sl_sw_dal_5` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_3005594f9819b59797b0b42b1c5fc143a443e9e4d97a56615a5d8654957ce06d.mp3` | `ar_word_sl_sw_kaf_4` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_30bff6e28a464ca82811e96566501ff1e1d82c5b8c4b1523eced2cacd40c17d8.mp3` | `ar_word_an_an_sin_2` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_324bed91e0e11bd2a3bf529e669066cee4a44639a1aa2ca629d51ff7a9e9f798.mp3` | `ar_vowel_17_dha_emph_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_327f65b71604e5d8897982e66f745f1d694c59b4ff6ff70a167b3ef283cd32ca.mp3` | `ar_vowel_28_ya_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_32d1c45408e5406ef035b75d73537a6a351cf8650d7eb6558e915701be5e6387.mp3` | `ar_vowel_20_fa_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_3352bbbf8c0c65bfa1b2f1621e676970df78aebcf65ca2eda4b74738ea390694.mp3` | `ar_letter_12_sin` | ar | letter | Présent · Kore |
| `public/audio/ar/production/tts_33f2a60a942fe2edebef2feeda9b08fbd0405b0a93d7c7c7a017273168d26ef7.mp3` | `num_00` | ar | nombre | Présent · Kore |
| `public/audio/ar/production/tts_33fc06b15ed013d98617d683e91ff849077083a490c2bed0df0688329034ffef.mp3` | `ar_word_17_carnet` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_36624210009aef41bb8430d3716592cfc8dfd4c40d156c2bb0e7a08e2214b085.mp3` | `num_11` | ar | nombre | Présent · Kore |
| `public/audio/ar/production/tts_380a9735c8ba968d7bfa17eae976dee4c3020e479dc0056006b11645f5865a60.mp3` | `ar_word_sl_sw_ghayn_2` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_389adba01265721aeeb72462e150ccc2bd8b70a0bd8183280e19a609aee16b15.mp3` | `num_16` | ar | nombre | Présent · Kore |
| `public/audio/ar/production/tts_3992c22aa7a9a384a1d6e65179f8690cb5bcaf5636c6c6d9c89c54a40e071f01.mp3` | `tts_747b70d67cc704a7778c3d97e71e8ef534efc710316847385f754a9b25d4807a` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_3bff9bad59a071f7e2413be4a42af41ca48fdab4438e0037d9bbf72c514069d9.mp3` | `ar_word_an_an_ya_1` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_3cd7069e10af4c3de61b42da03503f4e015871cd1c3961ce8ec4a2b297de4f12.mp3` | `ar_word_an_an_ba_1` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_3cea1a4158609286db987c6f97859ae3def60aacc577ce68926429740341e027.mp3` | `ar_word_an_an_sin_3` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_3d6199056efb7d1e9f67f04f47c5a178d804ee1fd7c98e2d861f5175329b8470.mp3` | `ar_letter_24_mim` | ar | letter | Présent · Kore |
| `public/audio/ar/production/tts_3d756f6cd02723b21f37ac335ca280c11018c013a340b2a23bcb1e09d695a73f.mp3` | `tts_674001e2554c874d96e828491f4c2ea0c2446fbe2cc6351d7e306a888b6e65c0` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_3de025336a030da1dbd26b8002de04c3e9ee35a132b090bc228287c8399fca40.mp3` | `ar_word_25_etoile` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_3e136cdbea5ff37ec9c6c745bc14c1d6a9dc3aaa203bafd8b9158f9746995e50.mp3` | `ar_vowel_24_mim_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_3f610b7482258416b9ed31fe83d1d76aae21acc6bfb97911266aea8d06e92634.mp3` | `num_06` | ar | nombre | Présent · Kore |
| `public/audio/ar/production/tts_43f6bd88768305410e5f6b6acd68352bae56141dd841e15d1e240e5b135e04a9.mp3` | `ar_vowel_24_mim_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_449914ebe62dceca0254f001d01cd1d7b170542a1651a091fbe06e12dadfc616.mp3` | `ar_word_an_an_ha_r_1` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_450a46ea94042416d7027e5c207cc8d870945f84803cc03b7c3c0408514ae9a3.mp3` | `ar_word_an_an_dha_e_2` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_4bee75d5c621d33d28ded6651734685e928b61cc202ebc80d9465683b7919c1c.mp3` | `num_10` | ar | nombre | Présent · Kore |
| `public/audio/ar/production/tts_4cd0c003a2a492703d43250335bca0ae7c5d8c15c06bdf5210e017ea80ba6c2a.mp3` | `ar_word_sl_sw_ha_4` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_4d98de367d49f7a778f83971d44df073fed1ddd6fec3ad172dbf224dca2cfb02.mp3` | `ar_word_sl_sw_ta_e_3` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_4e7228d72c9c8df8c31eaecc971cc8f8221459452658b10d52f9d2a78030ba0e.mp3` | `ar_vowel_27_waw_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_50becedec6b9278a68a84dd5e7de3252639c8f98a6c404e1659e61d0a4967437.mp3` | `ar_word_sl_sw_kha_4` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_51534325fedd423633d60059485743ea415db4b15a5d164f01edb6d238e08882.mp3` | `ar_vowel_25_nun_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_52ab8316761ab7ecc9f86801315068c6dbb0828d4b3e95e8ee0d18356d6daa22.mp3` | `ar_letter_13_shin` | ar | letter | Présent · Kore |
| `public/audio/ar/production/tts_5486cdb8dfeb5de63ea7dd2c15f6f3cbb61edcbf2bb7b5f3d60ce0c1c157719e.mp3` | `num_14` | ar | nombre | Présent · Kore |
| `public/audio/ar/production/tts_54c1ead8cabaf5d31c96ff5be085ae3622c09940f2961b67ef305d2685f5f376.mp3` | `tts_fdad13393ad5dc71d51537d87a48980c666780b715045c8cbc42d619e4644987` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_55b948f7ba5dc04f4d59d812b04568a5f2d49b4bd0b0f3dbd8dfe7e4531fe601.mp3` | `ar_word_an_an_ba_2` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_564c583ba04c971668bfc7c024f836a05fe32774d2161f0cabcdf8d960eb4bc4.mp3` | `tts_fc9ecfc59d7ff22c322ce0edbb4e47c6498d86bcf9f9fac95dc65727b2649b47` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_56ff967210556db99fca3f470a6464f25113e6bd90324778d2073c0402a90119.mp3` | `ar_vowel_28_ya_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_57698f1836ac483fd864d3ff8c84342fee6df3de203327c85f3a5286db1e0072.mp3` | `tts_2db8e3e9c5b7b33129d3cadeb8310490c11771ae45ec74eca6bd96503f69c781` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_59af387f85d38749f299ee9a11ce68ddf2fe1750ed8890f583b9f8b10e8d9727.mp3` | `ar_word_an_an_ta_e_1` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_59bbb69aac0cec40143485f81ddbcc084f817c175ef7aafbe07e74fa28ca53a0.mp3` | `num_01` | ar | nombre | Présent · Kore |
| `public/audio/ar/production/tts_5bab07afbecfaa28fde8de45c5bc744fb85411cc2d953941302d3f2416da36b8.mp3` | `ar_vowel_26_ha_round_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_5dd18632ebf194907a044bfaf80fb6e7ee514cff74d624fa41aedbf71da4a5e1.mp3` | `ar_word_an_an_jim_2` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_5f3bcc96a49dfaa62c8bc2e58f3474e14f7078562661026b30e43651a62d687e.mp3` | `num_13` | ar | nombre | Présent · Kore |
| `public/audio/ar/production/tts_601a8b195b7d8eb2764c4206c5ab1569898600eea7cb521c2a91967576e5694c.mp3` | `ar_vowel_12_sin_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_6087ac21daa497ada9ae53e5c06e3b2313135aaf5ce2c6ec3be837a593c6c8f1.mp3` | `num_20` | ar | nombre | Présent · Kore |
| `public/audio/ar/production/tts_640007b1c09bcf61cf02e55fa0ce751be25830e3dce5d7d381fd8de4bf73ebcc.mp3` | `ar_word_20_lanterne` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_6526f8cee3051f7d3070c4ba43d7203a1f92e89dcb747ce377ab78ed4c99341e.mp3` | `tts_5bf512bf5caf76d028fc2ba4e237095509aae726ccf6a7f32e089add92876213` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_65952c89ff326646fd89f31e4367cd2bb2a197cfeea35a839959ffd5a8495e20.mp3` | `ar_vowel_16_ta_emph_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_65e289e90e1663cf9370023a0a726e3dfe1cf59e8a2252eaccfc2503797412ae.mp3` | `ar_word_sl_sw_dha_e_3` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_674f1400ba0e3ae9ed662b52385041f1acb736ac030a8d6f30874a7d2a9bbe62.mp3` | `ar_word_tr_stk_crown` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_68a0c694fbea4e21608c97eea22433d103328a1ce0e5a1220668016d8419367c.mp3` | `ar_letter_21_qaf` | ar | letter | Présent · Kore |
| `public/audio/ar/production/tts_6c64ab4afe34446d106d622b20a7a268a10a1e81e5f11576436fad8fda54196d.mp3` | `ar_word_sl_sw_tha_4` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_6dc65b2336c21752ba5fc90b2fa6a5c413cffa9bce6a4997d74f2c4edd17f19b.mp3` | `ar_letter_19_ghayn` | ar | letter | Présent · Kore |
| `public/audio/ar/production/tts_6fd6b1131fb3b8cdd0eae7cbf3819669c0ad8dfe2aa845f508479dbda7610b2d.mp3` | `ar_word_an_an_ra_3` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_7018a30b84d8d323b2ecff6849c9d521870aeb9ca8dc228744f44c1805e2cb1d.mp3` | `ar_vowel_22_kaf_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_701960fdf9a8ed517a39fa4067e76c49aecf466bc9de2897f8168d72f5846459.mp3` | `ar_vowel_25_nun_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_72a00ba1e6741ffc5626ae4c2464f4f33d8f398eb6b8b4d6268e7b754dc05d1d.mp3` | `ar_word_an_an_kha_2` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_72c3b86af96083c5361ef75bfa1b9ff0ccb8ceb0dc9a9128a686dcc16171aed9.mp3` | `ar_letter_28_ya` | ar | letter | Présent · Kore |
| `public/audio/ar/production/tts_7301795c0daec3ae4713c28888d3aecc823206871a6972e2f208b0e8c9875db8.mp3` | `ar_word_sl_sw_ra_4` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_7339748c4a6e8e075610c61a811a5eee8c24cb2f8bff31f87436447ffaac9d9c.mp3` | `tts_a409f36dfd8885c8d4faff9029b3160a2630f72c8bec9c5a0e9eb02753a19f9f` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_7350956cf168eb1fd628ccd9bd9e24b7297d16fb9f9d61613db3db0ab62adf66.mp3` | `ar_word_an_an_ra_1` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_74bd5a5469fd369b64f56010b0e076e3439aa390858530b7a7b1c1f0a8e5b31a.mp3` | `ar_vowel_18_ayn_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_7660d298ef38ee1eb5e22f29fa4843ab179d40ad9eb4a4819148847deb891a2b.mp3` | `tts_b0aea31d2412ced4da418d600bdf1725a535d2a7d9c6f8e0e9682de381224bca` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_7789d31344ab589da234f67626708a9f86574526c46082bc7482183af8d65b3c.mp3` | `ar_word_23_citron_fruit` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_7792cdc1946644b05e8b2d8ab4047b933ea1c57dbe0a9b623f5cde8713fbbc93.mp3` | `ar_word_sl_sw_zay_4` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_785c14b12c8dd3bb6dca43685cf3021897692c8e9bc23cb1c850688847e94463.mp3` | `ar_word_sl_sw_tha_3` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_78938cd4fd85adf51f75d0942607b8869f12e18ff4011fe8280bd0f7c3ebb4f2.mp3` | `ar_word_19_foret` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_789fc1487919f43f415b3c8975235e9a0bf4a88ae4f12628de9aaeb4cb99da11.mp3` | `ar_word_sl_sw_dad_2` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_78f587090b283c3371ace0ef1334447703212f897a7896eebafc4f3b60037e5f.mp3` | `ar_word_sl_sw_dal_4` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_79c6be1952f5107cb654dd033e4c0566dcb133411e208694ca3dd68efa727809.mp3` | `ar_word_28_jasmin` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_7aa5484bdcddf042ece97f3ee2d319bc7947c05599c7da6306713fd3614abd27.mp3` | `ar_vowel_20_fa_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_7d50ab6ef484016472fd55d8410832653929cb6d678a13f991b8f49513d24763.mp3` | `ar_word_sl_sw_alif_4` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_7dbdd77beb8255402b9327a9b0814598330928ea97fa541b288335ee6a140a23.mp3` | `ar_word_sl_sw_sad_3` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_7edb218d40e487af1c4c92b2f43c9b0e64de7a00111b77866c643530659e16ae.mp3` | `num_05` | ar | nombre | Présent · Kore |
| `public/audio/ar/production/tts_7f77760e99d7b20ca8e18922d79f90e1afc68f3e540bda52a9fa64d8f3569ddf.mp3` | `ar_word_an_an_lam_1` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_7f8494dba4dc37e70b1dcb3aa0dd0ee48ac00c6b1203e69700474cabf6446dd2.mp3` | `num_15` | ar | nombre | Présent · Kore |
| `public/audio/ar/production/tts_80640ab80add317ca57d50dc66ac7c786e9f7b9b460ba594d45386f79c1dc110.mp3` | `ar_word_sl_sw_ba_4` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_80ddac497eb14b993f6b422e53fcb6a33d002ceeb4c96e99d0c1590d6a852b9f.mp3` | `ar_letter_23_lam` | ar | letter | Présent · Kore |
| `public/audio/ar/production/tts_84e5fdea39842b980bc8caba85ecca9940b59341ab8b531adcf89e9e5045a948.mp3` | `ar_word_sl_sw_dhal_2` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_8568020cd94963f90963eb9d540b1c29426ef2267a2d02b32d996a4431ef2c3e.mp3` | `ar_vowel_15_dad_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_859357d623623cd56c1e65171e562adc4c5d6cc6289accd6f79b644e552ebf6f.mp3` | `tts_32e17bac6d39bfeba06600b10c4ac74fc550b8b0138d4da5f124cec49776f4ea` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_86c0dfaed1fccf3b7f2d8205ad43c4d72574fc5ad81be914950e813c0dd5e708.mp3` | `ar_vowel_12_sin_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_871c3c83ad584dc2f6986cd1d82a0a65585917b63d1eba6845b3852218e97e78.mp3` | `ar_word_sl_sw_ta_5` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_88f803a52dd4fd2a342c0db3aa9810b912f9b654cbb96f7cefcaa0476d0ead5d.mp3` | `ar_letter_26_ha_round` | ar | letter | Présent · Kore |
| `public/audio/ar/production/tts_89902c7647f826942d3f1e9f2105e22dbbda982a4b92693a828e91e6f1ffd1e0.mp3` | `ar_word_sl_sw_dhal_4` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_8aacb512ed8888df7a225db4ca4bf4b0a27de6a36c8ee21272ba783433ba1a9e.mp3` | `num_12` | ar | nombre | Présent · Kore |
| `public/audio/ar/production/tts_8b5d2a65b691d2493330ef31672e74359b66dbbb0ad505caee0de312206dd6f8.mp3` | `ar_word_tr_stk_star` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_8d7f2369a3d1c797866d49f1da49c6e2047d0fcd83e4be945d1bc9e1144975a7.mp3` | `tts_d0acd2d5e1cfda466f9fcd7711c1f298a3eeba63b9386a2d185b98f89df5fbde` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_9045f68461f7429a199ff128dc76c99c99c8b031ac465a2a13971d61d914eb60.mp3` | `ar_vowel_23_lam_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_90b125a189627ad7a1410d4d2e35fe72fdfbb775479a52c968e10971233b3462.mp3` | `ar_word_an_an_kha_1` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_91f0bb88f75765c2d2f70bbbb6aa1d94dec331c9aeabaa0d5ae4fdb781f2e2b1.mp3` | `ar_letter_14_sad` | ar | letter | Présent · Kore |
| `public/audio/ar/production/tts_9516d47ac1268dce5cceb7e5f64a61f66d47fb594cc8b6f8e2d041117d1804b5.mp3` | `ar_vowel_18_ayn_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_994bfad0c7044dab610ec507bb27751a4591cb666d1fdd2e4ed96a4ddc56cc9d.mp3` | `ar_word_21_lune` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_994eb97a42ac0d66bc688434a2af39c928ebbed4ea2093d544f035ecc3a056b5.mp3` | `ar_word_sl_sw_fa_3` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_9aec2c898d87adcdfda73c14643b0c86a691d364419167901cb0e5960cfab06b.mp3` | `tts_937f83e68a5d34fcaabd4f496d398ce088ccb4dfa6be3e9cae81973245deb0c1` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_9afef2c9e3b47457681ed56aeb6c984f58d7946c8bb3876d4dda0ac76f74f022.mp3` | `ar_word_an_an_dad_2` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_9bf9c7af88c29705d05f1348670b1d918579a609aafc5a0cd80671186131fd08.mp3` | `ar_vowel_16_ta_emph_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_9bfe84d42b8f59b67db307d2ff4e04eb67ec71b2c99bad443d283693998998ee.mp3` | `ar_word_an_an_alif_3` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_9ce4e585f8256b61c799c6efc2d526425d02bbca9118cb200554b9f3d5c52f8e.mp3` | `ar_vowel_19_ghayn_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_9d67dc07e26f300f1d55402ad805430cb34cc8d15ddb3ec35ff2cc2416074eac.mp3` | `ar_vowel_17_dha_emph_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_9e0239aa28d22928feff91ab53a8d526f80db1d723247384e833ebff808728d0.mp3` | `ar_vowel_26_ha_round_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_a472c6d47775b6d983de3ee05c41af1a98632f2cd275fa1c8ac880e332a3fc91.mp3` | `ar_word_an_an_zay_3` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_a527b9111861295c1042b07bc7c6798ef3974654236c93282ad35aa2d3d678dd.mp3` | `tts_8ab4d6154c133aaf85c35dabc5a426aa8b4fa79eed2d9f2966450622f5d8c1ce` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_a6d5c8bd8f8cbf74c7ea346d13cbb466f953c45702140af959317ca74b17e16f.mp3` | `ar_vowel_23_lam_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_a6efe022dbba652c57f8ca9e63a24b447c2769306170f2a312e122f6b176f02e.mp3` | `ar_word_sl_sw_dad_4` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_a81cebf20279fdea4c63bb0e93858743c14f724a9b73c4005037ab0bfa6027c2.mp3` | `ar_word_10_fruit_rouge` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_a95bd6ac1229dabd1a999ccc73df82832de32cdc5963a4fec0a4ef3b78c41a5e.mp3` | `ar_word_sl_sw_kha_3` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_abd729ed8d57f96ae47b9c1de9da929db6f57b2fb12e8759c0a931bb9bb8ee30.mp3` | `ar_word_sl_sw_dad_3` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_ac8686bb3764ae110a9397a6d12ed88a478248e657bb3d547acdb3f37dccf43f.mp3` | `tts_efe36336a532e219a48a738c311ce402f1bf80b7f4d0285bf4401f0411a9be95` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_b1cfe61c8e01d5b2a7c2ed542b02272c6712c59ac916b17780fa9590fad9a0da.mp3` | `ar_word_sl_sw_ta_e_4` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_b1e76ae2d23472a698b21ca5a62207ffce0c6b392a8831599104355d921da123.mp3` | `ar_word_an_an_ha_3` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_b25110637bf5d362de94c4d60e2ba2e63e3a3014ee9527ea865de566479d6003.mp3` | `ar_word_an_an_ra_2` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_b2778aef067bdb1cad0b2e098f38f1d2339541e6856f2392fed4a89bad8aa5f9.mp3` | `ar_letter_15_dad` | ar | letter | Présent · Kore |
| `public/audio/ar/production/tts_b301ce8cd608dc618caccdfea2ffce9f4f2b4f243eebacbd412245310010520f.mp3` | `ar_vowel_10_ra_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_b329ea1616aeaab828cf735243a06095bbf4ed5cbe294b7ada2d0acc7aa6b585.mp3` | `tts_46639b69b09df4c7e6ec7e4eeb882b386e760bde43531fdb07becd5db8a04cf8` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_b3fb4c8274ba47305e9a7f823db413217d7b0943e4bf643d35fda504bbf74730.mp3` | `ar_word_sl_sw_dhal_3` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_b4ca15451cdf96fe8533475cf20fcd6be9cb9b5bdd2d60338acfc1ea0eb160fb.mp3` | `ar_vowel_20_fa_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_b6084fd12f9ee8cc458258cd92f39bbc6c9d639925001a883931c4797cb98c8c.mp3` | `tts_eb0d02fba8deaebd9b6506bc8dfa14db3bf87bb2910b09c568cb1f99c33b509c` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_b60def1c2ab2745e3df005bf0c5c64575ab80381d67d845d565943fc1460fe72.mp3` | `ar_word_sl_sw_nun_4` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_b70f19d879af31d1fe483bf4ae828f922e34b233f3c6b97320244bfca35cd5f4.mp3` | `ar_word_an_an_ghayn_2` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_b728e0a1fcc96271876d531c2bedbc75f90e679ee73df99fbd75967d7f5a0327.mp3` | `ar_word_15_lumiere` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_b7aae098c1c7f4662cca0fdd418f9ed0cdba222a78968453fd2643fbacb548b9.mp3` | `ar_vowel_26_ha_round_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_b80d3f81d7b00e9cb0a71a4756996142667d61e4d36bd82d64c0055934224ac5.mp3` | `tts_0d299c59a5ffc21c87f07b5037bc40d81ec96a12eaa5d847f262aaf083dcf285` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_b89da52edcccd19ecbe700db1c505968c3d8c8e6f88f5cead5c8c8bc035a118b.mp3` | `ar_word_sl_sw_ghayn_3` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_b9a74951d10c135445696b168a8251efa7ee9b14ded09347b9bfabd51e227705.mp3` | `ar_word_26_croissant_de_lune` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_b9eb3fe6b3f7078fad20bfd19bd8b6d04f68bf4ef5e8615c19cab79dcf7c3c20.mp3` | `tts_79edd7d4a92a1ccf392b8ed9c6fad751e9b400439a13eaf2bc61389b5cbf4c27` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_bced505d4b11af8c80b22193a4444b622288c11c99b898a2f043b3b0edc768ff.mp3` | `ar_word_sl_sw_kha_2` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_bd56b7d6c2f2bd829cf74872493e136004aa649033a4cd7e9ebcd05a29bb7ed2.mp3` | `ar_word_sl_sw_jim_5` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_bf01401f89b15666ea6f583454a7dbc6cf79161edf5b7055be2fe119881e8ecc.mp3` | `ar_word_an_an_ta_3` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_c03df0bd30fce86983ea1b0bc0e006fe3a4187fac37381c07cbf14254d4c19bd.mp3` | `ar_vowel_24_mim_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_c1113780d4d7da3336e095cf75b0df2ccc8668598157254a66aa0042a5446b9f.mp3` | `tts_cf31eaecc08632709c74b14937b7a3c678228939cb606371c461dba55fd0b617` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_c167718304bfe22155d6e9f25de57ec9c354ce1af807f5a16c0824f95ceca602.mp3` | `ar_vowel_13_shin_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_c1c8c1860a71bf3c9f9bedcc1b3b927a5d98cfd5a8c685b0c26b5606b7ad3804.mp3` | `ar_word_sl_sw_ba_5` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_c2c4f1011644c204140cc8cf1a73443b6cef5c97c38e05d1deebcd06cd720f95.mp3` | `tts_273b2f4744436576fdc8c72248d1cf9ef3768690ed5ffe4c52c375a2c57de8fd` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_c4458a29a3211d4fd7dc371cfd5c77ad8f1b4db5c6ac6242606b8c954c435ab8.mp3` | `ar_vowel_12_sin_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_c45649cc17d2acbf55e920549821c42838cf2a31e216d7ab5fdc2107c193cad3.mp3` | `ar_vowel_13_shin_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_c6855dbdf67ad6a0cdfe0951dce7540cb544772abe18a1a93b7c29af42ac7566.mp3` | `ar_word_sl_sw_shin_2` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_c6949f39f3eafb639602aac5809aeaecb03a10344c0390276cd610ab966aae35.mp3` | `ar_letter_25_nun` | ar | letter | Présent · Kore |
| `public/audio/ar/production/tts_c742343c14473df000ba83ff3898249bfb66739497be8b1e80cba0b31970cd64.mp3` | `ar_vowel_25_nun_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_c9418dbcc948df0b013d2dc50f4b8dd1329685a58ff929bd13d39563f2dc2adc.mp3` | `num_07` | ar | nombre | Présent · Kore |
| `public/audio/ar/production/tts_c942403cfb61f9fea574f3c6a780521fba2f8067984a41656fcb3ff4d493506e.mp3` | `ar_word_sl_sw_lam_4` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_c97c6caf0d9a2a0eae9012435cc328a4477d5dd65a04092c8f095d1bf5eec6b3.mp3` | `ar_word_an_an_kaf_1` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_cc018f384a62f05458f38d6e4f1d45fe36427b670394c9dbea223320e3b915f4.mp3` | `ar_word_ch_w_jabal` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_cc07914c4e1daaa2060776a839cefb181905a275b0d236f99e9c768425132088.mp3` | `ar_vowel_27_waw_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_cc88bfe8d426e9198b69b5d921314459ba71ca122eb9e1a05c7100520ec5ac4f.mp3` | `ar_word_sl_sw_sad_2` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_ce693757661792df843057d331e0a0697fb746933787cc1c70cf29fcc90b500c.mp3` | `ar_vowel_18_ayn_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_cf9b4270792989f219b0764a83bb0d488c6f81b1e2d7f8cdbb3ea6591e23856e.mp3` | `ar_letter_18_ayn` | ar | letter | Présent · Kore |
| `public/audio/ar/production/tts_d2f99df927efb92cb6af83eea2ed2cc4ca5715ea51a0333d2ca54d93a557bc0a.mp3` | `ar_word_an_an_ha_r_2` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_d45a0e1e23d02c89c529564734544b9c6b4ae1864d9644a9968d3ed2a9cc5f63.mp3` | `ar_vowel_13_shin_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_d81e301158278e2487addbb3310defc4459539a54050f4dbea6246b28a9a26be.mp3` | `ar_word_an_an_ta_e_2` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_d9bc20edd8593b0624ef879529cdc759bdb62abd916f8b8e07933088651a1f28.mp3` | `ar_word_sl_sw_shin_4` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_d9da58e02eabc774fcd5c77b99cf84a5192304c9eba860306d2023fab3a572ec.mp3` | `num_08` | ar | nombre | Présent · Kore |
| `public/audio/ar/production/tts_dad414af6ab00ad4602e6c7b968d4bc145a1747ac1af0f768f0a23aef480e116.mp3` | `ar_vowel_14_sad_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_dc7facbdae9399302a0c0b2c0504cd29a5934f7177e98441f31d3c255925ceec.mp3` | `ar_letter_22_kaf` | ar | letter | Présent · Kore |
| `public/audio/ar/production/tts_dccd3dfcf3f2ad9e66706b3fce10ef3aff21afe71bed432328052dc3de6e0958.mp3` | `tts_578d0fc1599227f56ee83122343b6d536bb49b4296430a96fb735f83cee3afaf` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_dce630c32a2c75928f836b20c9020431014269bd8eee0aa448e5943df7fdf32c.mp3` | `ar_word_an_an_sin_1` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_dd07f3085299b68d808ea54153a72b57e78134a0bbc97bd936ce460318f15445.mp3` | `ar_word_sl_sw_ya_4` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_decea904da0d80ebc30cc1c5a8849e0a1bba4283a448fc7b739775c95ecd28ea.mp3` | `ar_vowel_14_sad_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_dff59af300d72af86bd67050722a2f5bb3ffcfe374b82a3219fae864a9e52d33.mp3` | `ar_letter_27_waw` | ar | letter | Présent · Kore |
| `public/audio/ar/production/tts_e004557bc456ec1079c957f879f4c46ffa05871c6908fe066c2aa8e204deea54.mp3` | `ar_word_an_an_dal_3` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_e03e7438b00bd420cfee8101505f2b3780ff6eea964a484611027a712c51f8d7.mp3` | `ar_vowel_28_ya_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_e0849692d6533b5fcb74ef530d82ccff29aa90048c2d996fc90bc26b173e071e.mp3` | `ar_word_18_miel_dore` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_e2987fb78cb6c9fd0012344373c5802546ef4e471eb3a4d54a963bea629d6e3a.mp3` | `ar_word_sl_sw_ha_5` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_e40fdc3825b9a1c9d09e6c1e40ac9c0c09384e0bda4eaece319976cefd57d07f.mp3` | `ar_word_sl_sw_sad_4` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_e5cd5235e5345cd533ab421aa5ce70d889b9bf138f790f236bc178aec226062b.mp3` | `ar_vowel_19_ghayn_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_e83eb670a7eb613ba9bf76bacb3ca3e4e841f8e7c801a134c11b7952209dc204.mp3` | `ar_word_an_an_ya_2` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_e9882e1030de52d8d5d8f31d460a1f87acf6bb931c9990f2cf8a42ed297e0627.mp3` | `ar_word_an_an_shin_1` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_ea24c9ce58bcaf21c35beb8fb125fc6ce87212414a3d1c668ce048336e1975b8.mp3` | `ar_word_an_an_qaf_2` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_eb2027994550f23e94131b7031f4043a95e811234c03d1eae787161c86356f7b.mp3` | `num_04` | ar | nombre | Présent · Kore |
| `public/audio/ar/production/tts_eb730358cabc7e625833f6968cb0c271450f62015ddf8df64cfb28034caa12eb.mp3` | `ar_word_sl_sw_sin_4` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_ecb03ae6a04f412585fd58a08013a0887752532c7cb0283169402b7144471c8f.mp3` | `ar_word_an_an_tha_2` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_eda21e1f564694a398afed5d1e3ab8bbb460c81de7b4b97d20f70d7c11a8cade.mp3` | `ar_vowel_17_dha_emph_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_eda40aed9e7ebb8d77a0d157efc6d716f26edea96fab9f2bce5744fe1e5c985a.mp3` | `ar_word_24_roi_couronne` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_edc463c085737264db00d5b8de21c78f3064b791de0d0412d61de4f5cce0f9d4.mp3` | `ar_vowel_16_ta_emph_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_ef37fa34cca3947b9865a9cda65aa583133914f31a4a0658a801f565e5df569c.mp3` | `ar_letter_20_fa` | ar | letter | Présent · Kore |
| `public/audio/ar/production/tts_f0251c043766f7345306bbcfc87633974e5a099ae4c0b862958fb20d89df245f.mp3` | `ar_vowel_21_qaf_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_f0f816e1155dfdaf36db4bb6bb9e6067f4d028bd25894efb2ea60c3a9b97eb23.mp3` | `ar_word_14_oiseau_du_desert` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_f0fed8c94afbcd4e3a0d2bfdf25eaece47264dbde4dc9042ec769105a858757b.mp3` | `ar_word_sl_sw_ayn_3` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_f11d821f176fa0b918c47a03380f4213fb072ec9827f08cd07185ab75a1ee8d8.mp3` | `tts_949ec0566c426c29f67cc1e7f2209ce3d004a992b8311f0964d92b964887d25a` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_f14e30a55aca56a344a938cf9d1fcf5fc90420c9ff76b504123256dcdeddaecd.mp3` | `ar_word_27_rose` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_f15a14bc5741745e6abc50cb6633718af393185a115094c7e56eed06fa91751b.mp3` | `tts_5160ccc777be7d0293cf7d271e64d1a822dc6e70fa1a96219382747c620ffc4a` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_f1dea5852e32083f14c770ad0210872c94a00c0af2ab5e63d6052a77bcde9b64.mp3` | `num_18` | ar | nombre | Présent · Kore |
| `public/audio/ar/production/tts_f335b1f2da5b0be2c03565bc98cd1244d21cce0d7d4e2fde647001bb5c139f1b.mp3` | `ar_word_22_livre` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_f3a4d180ab0fd410aab7231d97b910d671e7a9b81b1f9cc9722892285a866dec.mp3` | `tts_f51469c3065539046ad385b6cd6c1deeb33f6c0afef192e745f3e9496395f110` | ar | number | Présent · Kore |
| `public/audio/ar/production/tts_f3d7e8172e9f6b8b946391e8be932e35bd752c574d9b203e8928d03f82994a0a.mp3` | `ar_letter_17_dha_emph` | ar | letter | Présent · Kore |
| `public/audio/ar/production/tts_f55a854b45e06a02dfaa97cd4fccd659ad6ff00f8ead273edef839168a778b86.mp3` | `ar_word_sl_sw_dha_e_4` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_f55f0599e2fcf91ca105d4b84b32921341756cdf2513cff1c8cd36823492fb84.mp3` | `ar_word_13_soleil` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_f66d6a7453f4ff5d41f803f4a0e9b4accecf387f4583f2474efe373737c1c028.mp3` | `ar_word_an_an_ta_1` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_fa2e408944547f7192c9100ae5c3ea8f8d3fb5abd832b40e94bc7392ad1350f8.mp3` | `ar_vowel_19_ghayn_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_fb4bd596aaad32b61ee778d516640e0038f232b3ef8be5b8314218d93337b214.mp3` | `ar_vowel_21_qaf_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_fc8bb5838386e1d0a7ffadcb4b07356540d2bb546beb48912f17b19ae351364e.mp3` | `ar_word_sl_sw_ta_e_2` | ar | word | Présent · Kore |
| `public/audio/ar/production/tts_fe109b86a788edb50c6bc7266bd63d5d8935fb87e1124f1e7dc315bb55ceedd7.mp3` | `ar_vowel_23_lam_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_fe499da495e2bde1a61a5e0c344d18732a965d7c7d2a2cbab3300cbd6338fb44.mp3` | `num_19` | ar | nombre | Présent · Kore |
| `public/audio/ar/production/tts_fea2eac265d29096fd59b26c152701c627060af39314054e145e46e631042899.mp3` | `ar_vowel_11_zay_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/production/tts_ffa0298355ca5204fc72fc3099d0cb3888b08ca2c6b7f34f2e1cfaa66cf90015.mp3` | `ar_vowel_22_kaf_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_01_alif_damma_d92707e6.mp3` | `ar_vowel_01_alif_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_01_alif_fatha_de0b62bb.mp3` | `ar_vowel_01_alif_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_01_alif_kasra_801630a9.mp3` | `ar_vowel_01_alif_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_02_ba_damma_378132a2.mp3` | `ar_vowel_02_ba_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_02_ba_fatha_15f8022d.mp3` | `ar_vowel_02_ba_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_02_ba_kasra_1553c140.mp3` | `ar_vowel_02_ba_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_03_ta_damma_ee3107f1.mp3` | `ar_vowel_03_ta_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_03_ta_fatha_6ec6d0e3.mp3` | `ar_vowel_03_ta_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_03_ta_kasra_d55091e7.mp3` | `ar_vowel_03_ta_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_04_tha_damma_93d55091.mp3` | `ar_vowel_04_tha_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_04_tha_fatha_85dba94d.mp3` | `ar_vowel_04_tha_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_04_tha_kasra_4b5e587e.mp3` | `ar_vowel_04_tha_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_05_jim_damma_b27db719.mp3` | `ar_vowel_05_jim_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_05_jim_fatha_55c8616a.mp3` | `ar_vowel_05_jim_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_05_jim_kasra_f5cded18.mp3` | `ar_vowel_05_jim_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_06_ha_damma_7c028312.mp3` | `ar_vowel_06_ha_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_06_ha_fatha_ca9b6aaa.mp3` | `ar_vowel_06_ha_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_06_ha_kasra_5c5fa41d.mp3` | `ar_vowel_06_ha_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_07_kha_damma_30c7159f.mp3` | `ar_vowel_07_kha_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_07_kha_fatha_d837214a.mp3` | `ar_vowel_07_kha_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_07_kha_kasra_83280115.mp3` | `ar_vowel_07_kha_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_08_dal_damma_1f79d162.mp3` | `ar_vowel_08_dal_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_08_dal_fatha_efad985a.mp3` | `ar_vowel_08_dal_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_08_dal_kasra_a34f8de6.mp3` | `ar_vowel_08_dal_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_09_dhal_damma_1d42de7a.mp3` | `ar_vowel_09_dhal_damma` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_09_dhal_fatha_dee4d35e.mp3` | `ar_vowel_09_dhal_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_09_dhal_kasra_dbb5bd57.mp3` | `ar_vowel_09_dhal_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_10_ra_fatha_7fd3c42d.mp3` | `ar_vowel_10_ra_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_10_ra_kasra_bab4ea38.mp3` | `ar_vowel_10_ra_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_11_zay_fatha_2a15287f.mp3` | `ar_vowel_11_zay_fatha` | ar | vowel | Présent · Kore |
| `public/audio/ar/vowels/ar_vowel_11_zay_kasra_2a886698.mp3` | `ar_vowel_11_zay_kasra` | ar | vowel | Présent · Kore |
| `public/audio/ar/words/ar_word_01_lion_c2715e44.mp3` | `ar_word_01_lion` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_02_maison_e57d324d.mp3` | `ar_word_02_maison` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_03_pomme_a8afaeda.mp3` | `ar_word_03_pomme` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_04_renard_88930d4c.mp3` | `ar_word_04_renard` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_05_chameau_9f28d14c.mp3` | `ar_word_05_chameau` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_06_baleine_poisson_7e1d6495.mp3` | `ar_word_06_baleine_poisson` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_07_mouton_6e8efc55.mp3` | `ar_word_07_mouton` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_08_oiseau_coq_4d3af6fb.mp3` | `ar_word_08_oiseau_coq` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_09_couronne_d_or_8d1139e6.mp3` | `ar_word_09_couronne_d_or` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_p1_ab.mp3` | `ar_word_p1_ab` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_p1_abyad.mp3` | `ar_word_p1_abyad` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_p1_ahmar.mp3` | `ar_word_p1_ahmar` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_p1_akh.mp3` | `ar_word_p1_akh` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_p1_akhdar.mp3` | `ar_word_p1_akhdar` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_p1_anf.mp3` | `ar_word_p1_anf` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_p1_asfar.mp3` | `ar_word_p1_asfar` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_p1_aswad.mp3` | `ar_word_p1_aswad` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_p1_ayn_oeil.mp3` | `ar_word_p1_ayn_oeil` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_p1_azraq.mp3` | `ar_word_p1_azraq` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_p1_bint.mp3` | `ar_word_p1_bint` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_p1_burtuqali.mp3` | `ar_word_p1_burtuqali` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_p1_fam.mp3` | `ar_word_p1_fam` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_p1_jadd.mp3` | `ar_word_p1_jadd` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_p1_jadda.mp3` | `ar_word_p1_jadda` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_p1_qadam.mp3` | `ar_word_p1_qadam` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_p1_ras.mp3` | `ar_word_p1_ras` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_p1_tifl.mp3` | `ar_word_p1_tifl` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_p1_ukht.mp3` | `ar_word_p1_ukht` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_p1_umm.mp3` | `ar_word_p1_umm` | ar | word | Présent · Kore |
| `public/audio/ar/words/ar_word_p1_wardi.mp3` | `ar_word_p1_wardi` | ar | word | Présent · Kore |
| `public/audio/en/production/tts_0ef209b4db293289dac66fb5190f2a7029a107ea38ee0b4cb94ac1b15a40e71b.mp3` | `resources.companion.profiles.pair-matching/drag-and-drop.hintFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_0fe56e43f58f0e439761c1ee14878a72919752e7c0db7f0a3e7a8aa0a78917f7.mp3` | `feedback.spoken.success.vocal` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_11ba09d2d7cd3c8cb8bc60b75cd76f7536caef378ead3471f6892f4b40943180.mp3` | `resources.companion.profiles.tile-assembly.hintFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_15f676762cc21b48e9cc557e38a01cd47f9c9dc5cb15f706a2e45525f8514744.mp3` | `enc_bravo_3` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_173ea15729abb2c2980ea6502ba265349fdb4570b8cf026498dfbe5c891a047d.mp3` | `inst_alphabet_explorer` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_1ac087ef45943379e8629cd87e8329b40f2b37659e18b1daa8917483ff908db6.mp3` | `retry_rtl` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_24be071c41b591335716a7f6b1289765a96e04bdfb5cf53bfc654f2d246a4911.mp3` | `resources.companion.profiles.writing-slate/practice/complete.hintFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_2af186a0d3af3e69aad85f4e23a3db8b17084920b756a13f1e86df5d595ce7d2.mp3` | `resources.companion.profiles.number-explorer/default/recognize.hintFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_2b7d70a6af39b729cababa64376d2281e1e8386aaf47ec65ff9c4a2b0edd200a.mp3` | `retry_vocal_uncertain` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_2c712622d876569d56b7f39a42d168083f6221382a259f0e90b7f57ffeb784cf.mp3` | `resources.companion.profiles.number-explorer/default/count.hintFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_2df2ec5ebad3bccf4235652d87bdae99e3199f04da9d725fdcb7e8a860e5606e.mp3` | `resources.companion.profiles.qcm-recognition/syllables-and-forms.instructionFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_30f9d8d3a80b33489caab9a58a811c6cd0d7e2a1dea61052898c79b0d8f6689e.mp3` | `resources.companion.profiles.writing-slate/practice.hintFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_36e591645e8a758d662ae6d42646346181aa5b1596ffc04ab2a29c08d72ffdf6.mp3` | `feedback.spoken.success.stars` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_37742340487d0805194da836d78b0a6a6b7225106d98b34be6e9a7fd12c38820.mp3` | `enc_game_complete` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_37a1a60f1eb657a5914116deb515ffe66f51adea1b7c55062c2e67b96928a3fb.mp3` | `resources.companion.profiles.writing-slate/isolated-trace.hintFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_3a37c655bca35d177266809a30f9d0ced8528fe14f64176d6c3354d3ac35f7a7.mp3` | `feedback.spoken.success.memory` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_3b892a4a828c3bdbfba8c48174dc83d45d745f68ca87a3319cc2e4bb69e5d985.mp3` | `enc_bravo_1` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_3cc36feeee84914b8bb6367f06e4fae3520c6b1f09b48ea356e356f2e89417eb.mp3` | `feedback.spoken.encouragement.vocal` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_411fb457a8c58c818102c483f5fb567bd4d45a22f9a12c441a3ddc2c0af044f5.mp3` | `inst_memory` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_42c26784091f9c11dea1603949118e4a7f10a8d196149cd53642370fd3f421d4.mp3` | `feedback.numberCountWrong` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_43a2b8672a9200eac8efef0c782376edb13e56d9e23e4fadc9409cf9f0051cea.mp3` | `feedback.spoken.success.letterHunt` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_43eade0376355a3ce1d5cb944c1056193513aaf75d4e54f6a8d64421453f1e2b.mp3` | `resources.companion.profiles.number-explorer.hintFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_4424a46aeb405490e72295bf084d640a0baa5f27f12d35636dd5e1192074bbe7.mp3` | `resources.companion.profiles.lexical-explorer.hintFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_471f203b72c502b027132a178d883d161d0e9d45f0da4aec44ed121e6400e41f.mp3` | `resources.companion.profiles.pronunciation-studio/practice.hintFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_4cb023068a09bc67f20bdc2df54fe9bf4102663eb28c53eb284d6571bff9056a.mp3` | `feedback.spoken.encouragement.vocalRetry` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_50b3bd62369798e74e4d6a5241817fdccf9d4c3b9e3d57055be539ab0c40ccb3.mp3` | `resources.companion.practiceInstructions.vocal.word` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_51c440a4e924cbee9b73aedefbd05f92be37afab2d46b8f0a09513807cba0be4.mp3` | `resources.companion.practiceInstructions.vocal.syllable` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_5325dc6fb13119ee9d606b868e44a637dd11b4fa14efae5b9ceace77b3944143.mp3` | `feedback.spoken.failure.treasure` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_60f402fd9afc3fb224830bb1115e61269143789acad824efd06b979b8df23cc4.mp3` | `feedback.spoken.warning.vocalSilence` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_617e3c041a35693127a76c7065f52aaa94c95dd14b99e37164a345026432a459.mp3` | `enc_vocal_success` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_681f400893b3b84203cf3656ed5ff62dbcd55689712760a1077b981557bdeaf2.mp3` | `feedback.numberListenCorrect` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_77230d81acbac3e53a97b936ffac8ac41c218eca428eba4f3d5ace5fee08436d.mp3` | `inst_calligraphy` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_7868570384e62fe120889372f43cba6db6fa7bb2938613a57e53886150686aec.mp3` | `resources.companion.profiles.qcm-recognition/syllables-and-forms.hintFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_7de3bcaacbf4436474613957885b4a7b5f7c8a0594f8129c0e9a29ae3e773de2.mp3` | `resources.companion.practiceInstructions.writing.copy` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_7e12fac2078a2265f1b14d9f3ca3fbe1bdb3b4ef24ac94b8a13ac14e4be89b41.mp3` | `resources.companion.profiles.number-explorer/default/listen.instructionFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_7eea46eb796482592a01562a0cd8417e2a96df3575552720bc6ea4b5e96cce0c.mp3` | `inst_draw_word` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_8092dbd021335ff96904df293f8afe06d9759ea90a2e2eeee7b752d3a45626e6.mp3` | `resources.companion.practiceInstructions.writing.complete` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_80d7735c72aa8d4a8413a0e1faedaac80aa2b17e080a4840e7d08769d02a78d0.mp3` | `resources.companion.practiceInstructions.vocal.sentence` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_811c91143281ebcfee793f508b0d28c13d664ddf39d74ff507912d51e8f3be0c.mp3` | `feedback.spoken.success.wordBuilder` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_82fe7fb2901d5190a74265563a3a83976a0799298369f473e0dc8d0e4f79ae61.mp3` | `resources.companion.profiles.pair-matching/memory-flip.hintFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_84db177e816717ca006e5edccc013e6c692baabcdc64eb9a00ff540651991964.mp3` | `resources.companion.profiles.number-explorer/default/count.instructionFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_8520d4b809c23782c2f948506def7ce17d18c7bf958cf63def10f8ded49611d3.mp3` | `resources.companion.fallback.instructionFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_8b208f52bb481981a60b4b1381dad87b941461a76a0e737701e2d68f41ca1c5e.mp3` | `resources.companion.profiles.number-explorer.instructionFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_8b5e2c2cc9a8c7cf7df86a91e06299afc74bf2daaf1884588ab63dd704c3fd63.mp3` | `resources.companion.profiles.sequence-ordering.hintFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_8db63561e184d4d7722403876891261e0e0bc77b805b6d758e49edf90fc0b1e0.mp3` | `retry_1` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_903135a7bb5b24ae29dea4b4c858ef867311a3f450cede1276682cba6c95ef12.mp3` | `enc_draw_success` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_92c5a03d2b08d4f4c2a13471b113732b2a66c28c39bdc7810d8bdd50aa02ef58.mp3` | `enc_bravo_2` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_97a024d0407c821f2836a81e863f6ce1de072de4626d0a166186c5bd36e2d2b2.mp3` | `inst_letter_hunt` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_9b24162bcf34c3f39a08461ad42c8bfe8e5ac9389c79da08ed32ebdfcd68edd7.mp3` | `feedback.spoken.failure.vocal` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_9d7267167600f1ba77d909206447723bd6b1f400c9dd1cb6ea647fe8403644e6.mp3` | `resources.companion.profiles.writing-slate/word-gap-trace.hintFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_aa32e3652bce2557241aa258b6b349748d7d62b7bccdf3c1afe6453eb73f3eb8.mp3` | `resources.companion.profiles.pair-matching/drag-and-drop.instructionFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_aca3fd8d0c0ef26b6a131b063e6ade9d1608fcd65a162d6bb0905ddbab132d02.mp3` | `resources.companion.profiles.pronunciation-studio/letter.hintFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_b31efcde7f5e43d42293214e5708ce1a98623d5139392d628ab7928985a6a98d.mp3` | `resources.companion.practiceInstructions.vocal.letter` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_b326872e10a1691bf14ffd894d9bcbf9aa9f417c070176362f4a49f105ca60c7.mp3` | `resources.companion.practiceInstructions.writing.dictation` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_b70a84c039766da35fa99a4d7b27eb20be82b662e9ebe507d7e8bf84757e48e8.mp3` | `legacy.shared.wholeSentence` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_b91606be5987e6abc5d6ca7467d1a95012b7118c5af06e689e0083c78e7a6810.mp3` | `inst_vocal_test` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_bc275724ec8e6c018d3e43534066244e33f0a60282bc630b31252424cd4e7eb4.mp3` | `legacy.shared.takeTime` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_bce9e624254e9f9d9711e5ab125123a990b21bf6b2d2994e887054c7d5754881.mp3` | `resources.companion.profiles.qcm-recognition.hintFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_c2690547525194865b492ac402bd3660563297c0a4ec3e2a333c9b6bd95a16c8.mp3` | `retry_2` · `feedback.numberListenWrong` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_c5897ca607dbba9499b1f1201c461111024c2a3128418c6f3bf5334cc62ec324.mp3` | `inst_draw_animals` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_cac91c989085864db905ec960bb0352c81731b1efb9f84d741330c49ad16298d.mp3` | `resources.companion.profiles.number-explorer/default/listen.hintFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_ceec7c50c18e27b2894dbafdce4c3ff3e049af9536f99d5066bc0409455ce198.mp3` | `resources.companion.profiles.number-explorer/default/recognize.instructionFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_d626d1599859d00cf44733204c7c9f8d5b82f3c4854dcc853039eb7b5c6857eb.mp3` | `resources.companion.practiceInstructions.writing.guided-trace` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_d6bcb48a234d7c24c9223242799047f0690e904770f71e9fb2cbb45b5f7d2dde.mp3` | `curricula.4P.activities.lire.params.instructionFr` · `curricula.5P.activities.lire.params.instructionFr` · `curricula.6P.activities.lire.params.instructionFr` · `curricula.7P.activities.lire.params.instructionFr` · `curricula.8P.activities.lire.params.instructionFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_d7fda649ec125647ca64be3d810894b4bc55792cbbb360a0194b38019db7e4a0.mp3` | `feedback.numberCountCorrect` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_e2737afdf5fcd74a55f0cf684ad2eef04121ed048ee773376ff997e67cb36913.mp3` | `retry_draw_first` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_e5d8924e37ae5b8fd2333bf0e233c99a2e2223d5690b9494748565a777baa519.mp3` | `legacy.shared.wholeWord` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_e896bb470cf4f0c403a5d4cd4d6a4a228af31ba7d86346a04236b11fa8953287.mp3` | `legacy.shared.syllableInstruction` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_e9464fdaf9a2b068bf6b3f2d9c8accbf274a36834991dc78fc020924a2a212da.mp3` | `resources.companion.fallback.hintFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_ed423448b33d9426f39c44c398bfbb3939716e7f991aba3b4795c90fb2ee1ba0.mp3` | `inst_alphabet_order` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_ef18e6a4dcc948e46758ca0c67e37e5b315aaefa87ef3f8fcfd4de4e34953929.mp3` | `resources.companion.profiles.writing-slate/practice/dictation.hintFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_f33283d9e72bc101b89014e05c3b3a5e7658912b4f500b4c42f40abd5d0d25dd.mp3` | `inst_word_builder` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/en/production/tts_fd5549be8d0116a950d70332d2882fedd74954ef62ff628b31afe7ed0681787f.mp3` | `resources.companion.profiles.creative-canvas.hintFr` | en | consigne/retour | Présent · en_US-ljspeech-medium |
| `public/audio/fr/encouragements/fr_enc_bravo_1_3cdf4c85.mp3` | `fr_enc_bravo_1` · `enc_bravo_1` | fr | consigne/retour, encouragement | Présent · fr-FR-YvetteNeural, voix non déclarée |
| `public/audio/fr/encouragements/fr_enc_bravo_2_e8db68dc.mp3` | `fr_enc_bravo_2` · `enc_bravo_2` | fr | consigne/retour, encouragement | Présent · fr-FR-YvetteNeural, voix non déclarée |
| `public/audio/fr/encouragements/fr_enc_bravo_3_c7f6b2a1.mp3` | `fr_enc_bravo_3` · `enc_bravo_3` | fr | consigne/retour, encouragement | Présent · fr-FR-YvetteNeural, voix non déclarée |
| `public/audio/fr/encouragements/fr_enc_draw_success_832e9f7e.mp3` | `fr_enc_draw_success` · `enc_draw_success` | fr | consigne/retour, encouragement | Présent · fr-FR-YvetteNeural, voix non déclarée |
| `public/audio/fr/encouragements/fr_enc_game_complete_f885d1e5.mp3` | `fr_enc_game_complete` · `enc_game_complete` | fr | consigne/retour, encouragement | Présent · fr-FR-YvetteNeural, voix non déclarée |
| `public/audio/fr/encouragements/fr_enc_vocal_success_7ec43a18.mp3` | `fr_enc_vocal_success` · `enc_vocal_success` | fr | consigne/retour, encouragement | Présent · fr-FR-YvetteNeural, voix non déclarée |
| `public/audio/fr/encouragements/fr_retry_1_fc6a69ec.mp3` | `fr_retry_1` · `retry_1` | fr | consigne/retour, encouragement | Présent · fr-FR-YvetteNeural, voix non déclarée |
| `public/audio/fr/encouragements/fr_retry_2_b7c62363.mp3` | `fr_retry_2` · `retry_2` · `feedback.numberListenWrong` | fr | consigne/retour, encouragement | Présent · fr-FR-YvetteNeural, voix non déclarée |
| `public/audio/fr/encouragements/fr_retry_draw_first_530861ce.mp3` | `fr_retry_draw_first` · `retry_draw_first` | fr | consigne/retour, encouragement | Présent · fr-FR-YvetteNeural, voix non déclarée |
| `public/audio/fr/encouragements/fr_retry_rtl_0aad85ac.mp3` | `fr_retry_rtl` · `retry_rtl` | fr | consigne/retour, encouragement | Présent · fr-FR-YvetteNeural, voix non déclarée |
| `public/audio/fr/encouragements/fr_retry_vocal_uncertain_ac0171a4.mp3` | `fr_retry_vocal_uncertain` · `retry_vocal_uncertain` | fr | consigne/retour, encouragement | Présent · fr-FR-YvetteNeural, voix non déclarée |
| `public/audio/fr/instructions/fr_inst_alphabet_explorer_196f01ee.mp3` | `fr_inst_alphabet_explorer` · `inst_alphabet_explorer` | fr | consigne/retour, instruction | Présent · fr-FR-YvetteNeural, voix non déclarée |
| `public/audio/fr/instructions/fr_inst_alphabet_order_34836cbd.mp3` | `fr_inst_alphabet_order` · `inst_alphabet_order` | fr | consigne/retour, instruction | Présent · fr-FR-YvetteNeural, voix non déclarée |
| `public/audio/fr/instructions/fr_inst_calligraphy_652bcc07.mp3` | `fr_inst_calligraphy` · `inst_calligraphy` | fr | consigne/retour, instruction | Présent · fr-FR-YvetteNeural, voix non déclarée |
| `public/audio/fr/instructions/fr_inst_draw_animals_e06abea6.mp3` | `fr_inst_draw_animals` · `inst_draw_animals` | fr | consigne/retour, instruction | Présent · fr-FR-YvetteNeural, voix non déclarée |
| `public/audio/fr/instructions/fr_inst_draw_word_5f54b55c.mp3` | `fr_inst_draw_word` · `inst_draw_word` | fr | consigne/retour, instruction | Présent · fr-FR-YvetteNeural, voix non déclarée |
| `public/audio/fr/instructions/fr_inst_letter_hunt_c9d1364a.mp3` | `fr_inst_letter_hunt` · `inst_letter_hunt` | fr | consigne/retour, instruction | Présent · fr-FR-YvetteNeural, voix non déclarée |
| `public/audio/fr/instructions/fr_inst_memory_b1d08aff.mp3` | `fr_inst_memory` · `inst_memory` | fr | consigne/retour, instruction | Présent · fr-FR-YvetteNeural, voix non déclarée |
| `public/audio/fr/instructions/fr_inst_vocal_test_c650eda0.mp3` | `fr_inst_vocal_test` · `inst_vocal_test` | fr | consigne/retour, instruction | Présent · fr-FR-YvetteNeural, voix non déclarée |
| `public/audio/fr/instructions/fr_inst_word_builder_6ac8d527.mp3` | `fr_inst_word_builder` · `inst_word_builder` | fr | consigne/retour, instruction | Présent · fr-FR-YvetteNeural, voix non déclarée |
| `public/audio/fr/production/tts_00583405f5dc418f1be7be3b8c4f1a1f42100e8d5b176696070f18ef2649caa2.mp3` | `feedback.spoken.encouragement.vocal` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_0150041d9a0815292e0299446964a44e73f1c1fbb0999c162af7fbe098f207a8.mp3` | `resources.companion.practiceInstructions.vocal.syllable` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_026e92966b694288ba5815be9ababe5b831f2ab828e5005062e2900c09e75b62.mp3` | `resources.companion.profiles.sequence-ordering.hintFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_1708a258dc9cb63c4e05aa71c99e810a4b0701a3f333ac9e2171cc0f41454d6c.mp3` | `resources.companion.practiceInstructions.writing.guided-trace` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_1a2ec2da9ba09d1d381293fd45d1723c48b7f390c9c4a7e40b7a1d47c815fd89.mp3` | `feedback.spoken.success.stars` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_1a7aea0f32ce5d7b2727f4504800ea2ebfd5bfaabec178cc940bd4a0b27c604c.mp3` | `feedback.numberCountCorrect` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_1c71c528d6e40d901388389507bc709ae3b2153d1d425245b43ac016ed4d7923.mp3` | `resources.companion.practiceInstructions.vocal.word` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_1e567fbad1ef779ef0c311d735a20b1849a8b2889454b27e4fef97837cbea64a.mp3` | `resources.companion.practiceInstructions.writing.dictation` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_21ec6b05460cb9b7721e8fe6717ffa08be89f6cffed7fd601624dcf3f0db691f.mp3` | `resources.companion.fallback.hintFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_27be995be1a19b4ef686a6a0445964cc1bf9520533e67760d57ac5a4d1e3a6aa.mp3` | `feedback.spoken.success.vocal` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_2bfef1bbc4655cf281a0f474c05aeeceb7fe8cd0e3b6f01363a7de8a1453ac35.mp3` | `resources.companion.practiceInstructions.writing.complete` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_2c9d23c2af3961719861359959eeb4a38dfc08803331c9453f6d650d6085da37.mp3` | `resources.companion.practiceInstructions.vocal.letter` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_3469b4e9e350b2c13c3d18c1441ed4bf16745a06658fa815dbcbadc52e2e966e.mp3` | `resources.companion.profiles.number-explorer/default/listen.hintFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_423c64006ac8152b880a786a0baeb001430fa3b6b65f815638205ddce56aaa1a.mp3` | `resources.companion.practiceInstructions.writing.copy` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_5db7606c96f314b78aacb956602961295d2c768dfcb3a21198a0c4087c9837bb.mp3` | `resources.companion.profiles.qcm-recognition/syllables-and-forms.instructionFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_626b9c81f4175f619226f164872ec882612b05b5f09c4681c91821c3ce505497.mp3` | `resources.companion.profiles.pronunciation-studio/practice.hintFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_64ce9ffc8e018a010575fbe4120e72a6dcd5fea751f6c9970b5a611d67387600.mp3` | `resources.companion.profiles.writing-slate/word-gap-trace.hintFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_6759b54db15a0704a20d14f0341b4398c49c7fb0c1ff19ab0d1541a098d44227.mp3` | `resources.companion.profiles.pair-matching/memory-flip.hintFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_695a68da158acfafaf2cd5194a12267f9c142fbdbe94ef390a973eb909f3e7a8.mp3` | `resources.companion.profiles.pair-matching/drag-and-drop.instructionFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_6ba30a04a7715ab516766913869c7e8d805f7113f9ad64de7ba906eb593f975d.mp3` | `resources.companion.profiles.number-explorer/default/count.instructionFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_79cbaf984429114ee1733b5d4fe3645a5c0750bc3fe85e80dd5c55504d4a974a.mp3` | `feedback.spoken.success.letterHunt` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_7f446552abb5829f1e524e6e92b831d87ed3071ddd5ecda6c5fde658f9aaa998.mp3` | `resources.companion.profiles.lexical-explorer.hintFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_800aaddbe018e769982f58a1e49fb5ef3c96418cee3a0cdf8d4be6a4d28188c7.mp3` | `resources.companion.profiles.pronunciation-studio/letter.hintFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_80196c8068087a94269dbcf6be3dc26b3031d31d3560121f09a1cdb500922d96.mp3` | `legacy.shared.wholeSentence` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_86d914bd7837721127cd0b8db42946d5eb149a0a456c97703170a10c46617273.mp3` | `legacy.shared.wholeWord` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_9029be3700e49ee1e5310c8859a7eb0ca39d1caa6b2c3f9706804980e29a9180.mp3` | `feedback.numberListenCorrect` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_915d278af75682f522773daeaca052a21013b65bd8952857f065a47106de4f3c.mp3` | `feedback.spoken.success.memory` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_998401fa4ea3d6b554725409216e5be0d3f9ce4330125b3ca86e189e3596e0f8.mp3` | `resources.companion.profiles.creative-canvas.hintFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_a07b7c4363092f123cd0abbc7651359a7a3f5243e9723ca40c2fa05b8dc44635.mp3` | `curricula.4P.activities.lire.params.instructionFr` · `curricula.5P.activities.lire.params.instructionFr` · `curricula.6P.activities.lire.params.instructionFr` · `curricula.7P.activities.lire.params.instructionFr` · `curricula.8P.activities.lire.params.instructionFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_a78011722abacc6b0d0a773f748c2b71c794667420581fdbf8eed23b9960563d.mp3` | `resources.companion.profiles.number-explorer/default/recognize.instructionFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_a97fadd6671e0f535779a2afcf3f41df9d81b65e4611bc831a0360692b5945d1.mp3` | `resources.companion.profiles.number-explorer/default/listen.instructionFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_ac6a793c1a7eb606b439d38139e69c4370bd35368f0da4c5332c465836f26279.mp3` | `resources.companion.profiles.qcm-recognition/syllables-and-forms.hintFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_acbcb46b7d6dcca82788e4c09dca6d5cf9284578d1d8e77d45eb9bff0d42b454.mp3` | `resources.companion.profiles.tile-assembly.hintFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_b8622dcb957d591555b918d2552e19c418cd5efbf01ffd5ca446d0b2dcf39440.mp3` | `resources.companion.profiles.writing-slate/practice/dictation.hintFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_bb84b445f6bc43ef53dbc3a5c482b2e076b6722da5f9116bf03ee1722a3a95dd.mp3` | `feedback.spoken.warning.vocalSilence` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_bc137d4173d28aceb537cfac656674d750629b9f852ac1d634ef490d0d6f9f5d.mp3` | `resources.companion.profiles.pair-matching/drag-and-drop.hintFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_bc63317ebd443faba63beb7e8d4f1658ec69a4a261a6bb131cb5cee87e3200e1.mp3` | `resources.companion.profiles.qcm-recognition.hintFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_bf2d6a15fcabc3d33c89688ac12cae54457200f221d4a603b48b7cccb92251dd.mp3` | `resources.companion.profiles.number-explorer.hintFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_bf9ecfa090de01b9d7615e7f5b1d6babfcabaff63266181709fbc31d436b1a09.mp3` | `resources.companion.profiles.writing-slate/isolated-trace.hintFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_bff4ec581a244a16534b9cba41f056a17c9275d2055590b75692983624adafd4.mp3` | `resources.companion.profiles.writing-slate/practice.hintFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_c36e8027971616332864e288d24639707cb83696ba837a2dd34bda9d41d11599.mp3` | `feedback.spoken.failure.vocal` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_c9cba4554d9d2f9c8afa3e02643e86e6a5336575542102d6a0a5fff97a428e4b.mp3` | `feedback.spoken.encouragement.vocalRetry` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_ca3af4ea1d2decfc7d473c0e515dbd15613a22aade21c4c1fa7963f575c9698c.mp3` | `resources.companion.profiles.number-explorer/default/count.hintFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_cf887904099b1522499ac5af83c45d930b6cfeabbea51949c411783800069d90.mp3` | `legacy.shared.syllableInstruction` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_d0a5bf5239c7a7ef2d7c7372a4a588b9a210fdd638164647cbc27a9298620aa2.mp3` | `feedback.spoken.failure.treasure` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_d177cbd19c7c07f7879718be85ea1c75626a5e3be5daef8dcfbf48788e0d1fe0.mp3` | `resources.companion.fallback.instructionFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_db57cb6b160ecd577d3435216d62987606df626faff5a8e730cd2b046bce1636.mp3` | `resources.companion.practiceInstructions.vocal.sentence` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_db9c9a84bb61c540949d4b279e23451773183677a75ab6724351103a34a5ac0c.mp3` | `resources.companion.profiles.writing-slate/practice/complete.hintFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_ebff25b8f4bd73d387a50c1a9827aa4023a7967a3a33a231cafc2df64e59501b.mp3` | `resources.companion.profiles.number-explorer/default/recognize.hintFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_f0ad399faad7ab561e406ad5fb3b1aad641d3fb51737283208758be1972b0182.mp3` | `feedback.numberCountWrong` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_f173bf83264dc74ec700b8f20b148ff351695c4a626d2cafe37fe93f8d21f045.mp3` | `legacy.shared.takeTime` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_f25dfb163e9c85318dac6681545f1b7d36c32ae44e5667d2fb92124509777391.mp3` | `resources.companion.profiles.number-explorer.instructionFr` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/audio/fr/production/tts_f5b271040dc011bdbb4e2dc6923ec349f045a607794b86fbac7fd957b1ff6750.mp3` | `feedback.spoken.success.wordBuilder` | fr | consigne/retour | Présent · fr_FR-siwis-medium |
| `public/favicon-32x32.png` | `favicon-32x32` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/favicon-48x48.png` | `favicon-48x48` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/favicon.ico` | `favicon` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/pwa-192x192.png` | `pwa-192x192` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/pwa-512x512.png` | `pwa-512x512` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/pwa-maskable-512x512.png` | `pwa-maskable-512x512` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/src/assets/images/game_arabic_challenge_1796500468925.jpg` | `game_arabic_challenge_1796500468925` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/src/assets/images/game_calligraphy_trace_1796453063879.jpg` | `game_calligraphy_trace_1796453063879` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/src/assets/images/game_letter_hunt_1796453062443.jpg` | `game_letter_hunt_1796453062443` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/src/assets/images/game_word_builder_1796453063457.jpg` | `game_word_builder_1796453063457` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/src/assets/images/hero_arabic_mascot_1796453063479.jpg` | `hero_arabic_mascot_1796453063479` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/src/assets/images/mba_software_logo_1796778122987.jpg` | `mba_software_logo_1796778122987` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/src/assets/images/reward_treasure_chest_1796453063653.jpg` | `reward_treasure_chest_1796453063653` | — | Graphisme embarqué | Présent · contrôle éditorial non effectué |
| `public/visuals/shared/vis_p1_ab.svg` | `vis_p1_ab` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_abyad.svg` | `vis_p1_abyad` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_ahmar.svg` | `vis_p1_ahmar` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_akh.svg` | `vis_p1_akh` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_akhdar.svg` | `vis_p1_akhdar` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_anf.svg` | `vis_p1_anf` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_asfar.svg` | `vis_p1_asfar` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_aswad.svg` | `vis_p1_aswad` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_ayn_oeil.svg` | `vis_p1_ayn_oeil` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_azraq.svg` | `vis_p1_azraq` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_bint.svg` | `vis_p1_bint` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_burtuqali.svg` | `vis_p1_burtuqali` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_dalw.svg` | `vis_p1_dalw` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_fam.svg` | `vis_p1_fam` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_haqiba.svg` | `vis_p1_haqiba` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_jadd.svg` | `vis_p1_jadd` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_jadda.svg` | `vis_p1_jadda` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_layl.svg` | `vis_p1_layl` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_madrasa.svg` | `vis_p1_madrasa` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_matbakh.svg` | `vis_p1_matbakh` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_midhalla.svg` | `vis_p1_midhalla` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_miqass.svg` | `vis_p1_miqass` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_miqlama.svg` | `vis_p1_miqlama` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_muallim.svg` | `vis_p1_muallim` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_muthallath.svg` | `vis_p1_muthallath` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_nafidha.svg` | `vis_p1_nafidha` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_qadam.svg` | `vis_p1_qadam` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_ras.svg` | `vis_p1_ras` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_sabah.svg` | `vis_p1_sabah` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_sabbura.svg` | `vis_p1_sabbura` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_saghir.svg` | `vis_p1_saghir` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_sarir.svg` | `vis_p1_sarir` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_shar.svg` | `vis_p1_shar` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_sinn.svg` | `vis_p1_sinn` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_tawila.svg` | `vis_p1_tawila` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_tifl.svg` | `vis_p1_tifl` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_ukht.svg` | `vis_p1_ukht` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_umm.svg` | `vis_p1_umm` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_wajh.svg` | `vis_p1_wajh` | — | illustration | Présent · partagé |
| `public/visuals/shared/vis_p1_wardi.svg` | `vis_p1_wardi` | — | illustration | Présent · partagé |

</details>
