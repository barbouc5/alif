# Inventaire des 14 enregistrements du Fennec

Les 14 pistes ont été produites avant l’interruption avec Piper et la voix française `fr_FR-siwis-medium`. Les 7 passages mixtes ont reçu des indications phonétiques à la synthèse. Aucun modèle Kore n’a été concaténé. Les légendes restent celles du mandat. Les reçus, les identifiants, les empreintes, le décodage et le conditionnement sont vérifiés. L’écoute humaine reste ouverte.

Dans la livraison, ouvrir `ECOUTE-14.html` sur le poste D pour entendre chaque prise. Les fichiers sont identiques à ceux des deux APK. Les lignes 1 à 12 correspondent au lot prioritaire et les deux suivantes au lot facultatif.

| N° | Usage et niveaux | Langue | Texte exact | Clé | Durée (s) |
|---:|---|---|---|---|---:|
| 1 | Réussite · 2P,3P,4P,5P,6P,7P,8P | fr | Bravo ! | `annual.correct.fr` | 0.607 |
| 2 | Nouvelle tentative · 2P,3P,4P,5P,6P,7P,8P | fr | Tu peux t’entraîner encore. | `annual.review.fr` | 1.298 |
| 3 | Passage · 2P,3P,4P,5P,6P,7P,8P | fr | Tu pourras y revenir. | `annual.skipped.fr` | 1.103 |
| 4 | Consigne lire-syllabe · 3P | fr | Lis la syllabe et respecte la durée de la voyelle. | `config.3P.lire-syllabe.fr` | 2.768 |
| 5 | Indice sur demande · 3P | fr | On attend deux lettres et le signe qui marque la consonne doublée. | `fennec.shadda.hintFr` | 3.313 |
| 6 | Indice sur demande · 3P | fr+ar | Cherche le bloc qui contient ا. | `fennec.alif.hintFr` | 2.454 |
| 7 | Indice sur demande · 3P | fr+ar | Commence à droite par قَ. | `fennec.qa.hintFr` | 1.276 |
| 8 | Indice sur demande · 3P | fr+ar | بَا donne la première partie. | `fennec.baa.hintFr` | 1.608 |
| 9 | Indice sur demande · 6P | fr+ar | La forme commence par ي. | `fennec.ya.hintFr` | 2.044 |
| 10 | Indice sur demande · 6P | fr+ar | Le modèle joint وَ et اشترى. | `fennec.ishtara.hintFr` | 1.762 |
| 11 | Indice sur demande · 6P | fr+ar | Relis la phrase qui commence par فِي البِدَايَةِ. | `fennec.bidaya.hintFr` | 2.479 |
| 12 | Indice sur demande · 6P | fr+ar | تَ est au début du verbe. | `fennec.ta.hintFr` | 1.592 |
| 13 | Maîtrise inédite · 1P,2P | fr | Nouvelle lettre maîtrisée ! | `legacy.progressContext.message.2` | 1.213 |
| 14 | Ardoise sur demande · 3P,4P,5P,6P,7P,8P | fr | Compare avec le modèle. | `essential.compare.fr` | 1.306 |

La piste 13 emploie la clé existante du message de progression. La piste 14 ne part que sur le bouton d’écoute après comparaison. Aucun équivalent anglais inventé. Les autres réserves sans contexte actif restent disponibles.

## Fichiers vérifiés dans les deux paquets

Les chemins sont relatifs à `public/`, à `assets/public/` pour Redmi et à `assets/alif/` pour Fire. Le nom sans extension est l’identifiant de production.

| N° | Fichier | Octets | SHA-256 |
|---:|---|---:|---|
| 1 | `audio/fr/production/tts_bcef6edc1515924b5f3e590b5e891ee730add001f0fd7b94916f519730cb9483.mp3` | 10797 | `fdff8cc239dba47b5234b416c4ca2dd5f76e7cfa602da9451f6de98d3f308f63` |
| 2 | `audio/fr/production/tts_023f7d8d7aa7318b2989caa965ec793ab6ebf6f015285bb113d6dead278937cb.mp3` | 21933 | `bf72accfc9129aa696d7e3441173f8fbfed73e2fd6f995232f4376106e786ef2` |
| 3 | `audio/fr/production/tts_51674d8ffa381802d31e08eadfdcc18f8182dc12c7f86fbb96c90cca1e34f08e.mp3` | 18861 | `3b6d03a123630c5efacb922a4d1f099adf39e70d639c2061d0482bcb650107b7` |
| 4 | `audio/fr/production/tts_b34f771a967058be7e21f20985780c23ca0935ed362cfa6a75df0959d5fb7100.mp3` | 45357 | `ae09dcc1f62d814c096a46e5a01ebf125951442717cea33da7d876ba01673c42` |
| 5 | `audio/fr/production/tts_e1766b16fe7fe05cfbfc5e31618fcb66de91e4db405756311a2ebdfe439259d5.mp3` | 54189 | `5713f4ef21690df646a065fefcad7c886b118378571ffa7a26d4244cabd61278` |
| 6 | `audio/fr/production/tts_35e997c1b357f8172525ddc7174eb0e4ace123ede67955144f97e6f7aa53c566.mp3` | 40365 | `add61b1564685e6d48eb07559a32839ced89f182eec75a01aabe1484dcaa6f91` |
| 7 | `audio/fr/production/tts_e90b5a385a046d6b5c20b8d3055b40bdf8f55fbefda7375cd874b71287be850c.mp3` | 21549 | `09e008ba10d93008637901b94313195dd1b5dde34b316d55ac5acc71f1f92393` |
| 8 | `audio/fr/production/tts_0c03df011728961ab1981890a413fa1283372a4b17d4b80b2451e74f74e0663a.mp3` | 26925 | `66db5b06ddb82ad5a7f0bddc7f3b8ad2c5c4c4f44990571a51a0b7dce748ed53` |
| 9 | `audio/fr/production/tts_27b1d2859e5ab76f888dd00cc998e708e8ce1a0f639db947d78057de5c22c2d3.mp3` | 33837 | `098ea1e169bf8539045d718c91b4f03c9a598164e65389d87609d126c5f89d1a` |
| 10 | `audio/fr/production/tts_16d85ea8c5a28922bfde4972330c2befa4692231e96cd3d0517732e4ce25eb5b.mp3` | 29229 | `2acc05ea0e9477984b683214701c7b73fdc13afc87bd6c3672972e7cfcbc7fbb` |
| 11 | `audio/fr/production/tts_51e0955ddb3f42a12066a4c83bbecadd642bda66e41102aac4e3f493778babdc.mp3` | 40749 | `10e6c95b593a59a0526d1c2813e868876c0697fe65b775acb85edf9839f78aa7` |
| 12 | `audio/fr/production/tts_b3d0bf739d6c7296087c795a5b3e9ac13e4fb98d489b3804cad4f7f85d98a93e.mp3` | 26541 | `098975d8191ad64bb5a5059f1cb87516bc5d482659a1984c0c801bca8ed0fd8c` |
| 13 | `audio/fr/production/tts_97f4745afbfabefc0118247ce23f3064663a0c9a27da0e110b0b320008685a52.mp3` | 20397 | `39f71f071e52b51f0c954a72507cc711c0171ba9facad9410b9523cedd4d601c` |
| 14 | `audio/fr/production/tts_17c60cca8da2b2338fb270a64505a742a782e875cbb640161ae80938912ed631.mp3` | 21933 | `5eb8a7308d4c846cb35d4abad3fe20d8921865c160339def86e61421005da20a` |
