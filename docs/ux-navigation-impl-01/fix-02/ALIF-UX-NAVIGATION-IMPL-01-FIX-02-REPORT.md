# ALIF-UX-NAVIGATION-IMPL-01-FIX-02

Correctif du 18 décembre 2026 sur la branche work/alif-ux-navigation-impl-01-fix-02. Base FIX-01 à 70ddad1. Source des deux APK à 4f7619a0d57b5952a7b5f48f7cd4551d215326a0.

## Diagnostic

La [reproduction sur FIX-01](proofs/FIX-01.log) utilise la félicitation enc_game_complete du catalogue français. La notification apparaît à 250 ms. La lecture démarre à 339 ms. La notification disparaît à 2 957 ms, le lecteur revient à zéro à 2 958 ms, sans événement ended. Le fichier dure 5 568 ms.

Le superviseur calculait la disparition avec noticeExpiry(notice, null, …), même pendant une prise de parole. La suppression de la notification déclenchait ensuite cancelSpeech et le signal d’annulation du lecteur. La croix de fermeture annulait aussi la voix. Une limite de 12 secondes pouvait interrompre une lecture longue indépendamment de ces deux mécanismes. Les anciens délais sans audio variaient de 2,7 à 6 secondes selon la catégorie et la longueur du texte.

## Correction commune

- Le superviseur prend en charge la durée des interventions sur toutes les pages. Un nouveau rendu du composant de feedback ne retire plus la notification. Le changement de contexte pédagogique invalide les anciennes interventions.
- Le texte est présent dès le lancement. La lecture suspend l’expiration dès la demande. Seul onEnd, relié à ended, fixe la disparition à la fin réelle plus 1 000 ms. Aucune estimation par longueur ou durée du média. Les notifications sans voix restent 3 000 ms.
- La fermeture manuelle masque uniquement le texte. Les interventions en attente suivent la prise de parole et son délai de lecture. Les rappels tardifs d’une ancienne lecture ne peuvent pas arrêter la suivante.
- Le lecteur commun signale au Fennec le démarrage, la pause, l’attente et la reprise. Les animations de parole cessent à la fin, à l’erreur ou lors d’une interruption volontaire. La perte du son, un fichier indisponible ou la priorité d’une leçon libèrent la notification selon son délai initial.
- Aucun changement de présentation, contenu, règle d’apprentissage, fichier média, service Firebase, choix du mode ou cache. Le lecteur partagé reste réutilisé. Les voix du superviseur proviennent des fichiers de langue déjà disponibles, également lorsque le mode En ligne est sélectionné.

## Mesures

Les essais pilotent le fournisseur React de l’application avec des messages contrôlés. Ils observent le lecteur HTML réel et l’état du Fennec. Les temps du tableau mesurent l’écart entre ended et la disparition du texte en millisecondes. Dans les journaux, les temps sont relatifs à chaque page.

| Environnement | Félicitation longue | Correction courte |
|---|---:|---:|
| [Chrome, sortie Redmi, Local](proofs/web-local.log) | 1 008 | 1 013 |
| [Chrome, sortie Fire, Local](proofs/fire-local.log) | 1 002 | 1 003 |
| [Chrome, sortie Redmi, préférence En ligne et repli](proofs/web-live.log) | 1 001 | 1 006 |
| [Chrome, sortie Fire, préférence En ligne et repli](proofs/fire-live.log) | 1 005 | 1 009 |
| [APK Redmi sur émulateur Android 37](proofs/Redmi.log) | 1 001 | 1 002 |
| [APK Fire OS 5 sur émulateur Android 37](proofs/FireOS5.log) | 1 001 | 1 002 |

[Scénarios de lecture](voice.mjs) avec interruption volontaire du son, fermeture visuelle pendant la parole, pause et reprise, succession de deux messages, texte sans média, son désactivé, erreur de fichier provoquée et lecture ralentie. La lecture ralentie a atteint ended après plus de 13,8 secondes sur les deux sorties. Les confirmations silencieuses ont duré environ trois secondes.

Le [parcours 1P](one-p.mjs) déclenche une mauvaise réponse réelle dans Les chiffres, puis publie une aide du catalogue. Les deux lectures vont au bout sur les sorties [Web](proofs/one-p-web.log) et [Fire](proofs/one-p-fire.log).

**Limite Gemini Live.** L’[essai avec réseau autorisé](proofs/live-network.log) signale un refus d’autorisation Firebase / App Check sur la sortie standard. La sortie Fire indique que Firebase AI Logic est non configuré. Les tests avec la préférence En ligne ont donc exercé le repli local. Le [test du lecteur dynamique](dynamic.mjs) utilise deux fichiers existants servis comme objets Blob au lecteur playAudioMediaUrl, sans écrire dans le cache. La lecture longue a continué pendant 2 599 ms après disparition du message silencieux et atteint sa [fin naturelle](proofs/dynamic.log). Une réponse distante Gemini Live authentifiée reste à vérifier.

## Non-régression et installation

[42 suites TypeScript sur 42](proofs/tests.txt), lint, prebuild, huit programmes, deux builds Android et signatures validés. [Superviseur](proofs/test-supervisor.log) · [Audio](proofs/test-audio-catalog.log) · [Délais](proofs/test-learning-presentation.log) · [PWA hors ligne](proofs/annual.log) · [Tracé 1P et Fire](proofs/trace-fire.log).

Le [test Android](android.mjs) est limité à l’AVD alif_voice_fix02. Chaque installation de FIX-01 a été mise à jour avec adb install -r, sans désinstallation. La date de première installation et le stockage V2 du profil d’essai sont restés identiques. Les événements du lecteur ont été observés sans sortie haut-parleur. Aucune installation sur un appareil physique. La recette auditive sur Redmi et Fire reste à réaliser.

## APK de recette

[Chemins, tailles, heures et empreintes](proofs/packages.json). Les certificats correspondent à ceux de FIX-01. SHA-256 du certificat Android Debug commun `1947f4a2d8debe732afd96791dd7828d33fb3b8c88ee671788530257e9838968`. Les empreintes des fichiers Web ont été vérifiées dans les APK.

| Variante | Package | Octets | Signature | Fichiers Web |
|---|---|---:|---|---:|
| Redmi | com.alif.compagnie | 29 118 735 | [v2](proofs/Redmi.txt) | [551](proofs/Redmi-web.sha256) |
| Fire OS 5 | com.alif.compagnie.fireos5 | 24 684 963 | [v1 et v2](proofs/FireOS5.txt) | [547](proofs/FireOS5-web.sha256) |

- Redmi SHA-256 `d14903f93541aa4748c3f28fec8aa318549766ef16403fe486fc9ba6e2b84321`
- Fire OS 5 SHA-256 `197436ae8e487d6af3589f1803482e2722208a6f05198a54796a4e1a2e5d56d5`

Pour installer manuellement, remplacer le numéro de série de la tablette ou du téléphone et exécuter uniquement la ligne correspondante.

```powershell
$dir = 'D:\dev\IA\alif-curriculum-work\ux-navigation-impl-01-fix-02\deliverables'
adb devices -l
adb -s SERIAL_REDMI install -r "$dir\Alif-UX-NAVIGATION-IMPL-01-FIX-02-Redmi.apk"
adb -s SERIAL_FIRE install -r "$dir\Alif-UX-NAVIGATION-IMPL-01-FIX-02-FireOS5.apk"
```
