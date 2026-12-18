# ALIF-UX-NAVIGATION-IMPL-01-FIX-01

## Validation du pilote

Le pilote valide totalement l’architecture de navigation universelle ALIF-UX-NAVIGATION-IMPL-01 et son ergonomie adaptée aux enfants. La référence validée est le commit applicatif 46c9807, documenté dans b7dc1c7. Le présent correctif consolidé du 18 décembre 2026 couvre les deux ajustements demandés. Cette validation concerne IMPL-01. La recette physique de FIX-01 reste ouverte.

## Périmètre

- Le déclencheur de GlobalNavigation conserve l’icône, le nom accessible « Menu global », les destinations et l’état ouvert ou fermé. Seul le mot visible « Alif » est retiré. Le logo des accueils est inchangé.
- Dans la barre commune, le choix gemini-live commande le Wi-Fi vert et le choix mp3 le Wi-Fi barré gris. La barre ne reproduit plus les libellés du mode ou de l’enrichissement. Les descriptions accessibles et le panneau de sélection restent disponibles. L’état réseau ne pilote pas l’icône.
- Une confirmation localisée en français et en anglais apparaît pendant trois secondes à chaque changement effectif. Elle n’intercepte aucun geste. Une sélection rapide remplace la précédente et relance le délai. Le démarrage, la perte de réseau et la sélection répétée du même mode ne déclenchent pas cette confirmation.

Les seules sources modifiées sont App.tsx, GlobalNavigation.tsx, navigation.css et une clé dans chacun des catalogues d’interface français et anglais. Aucun changement dans le routeur, les programmes, le logo, le Fennec, les services Gemini, le mode Local, le stockage, le cache ou les moteurs audio.

## Captures navigateur

| Situation | Local | En ligne |
|---|---|---|
| Accueil 3P | [Logo et Wi-Fi barré](captures/web-accueil-local.png) | [Logo et Wi-Fi vert](captures/web-accueil-live.png) |
| Leçon 360 px | [Menu sans texte](captures/web-lecon-local-360.png) | [Menu sans texte](captures/web-lecon-live-360.png) |
| Leçon 800 px, build Fire | [Page complète](captures/fire-lecon-local-800.png) | [Page complète](captures/fire-lecon-live-800.png) |
| Changement | [Confirmation Local](captures/web-confirmation-local.png) | [Confirmation En ligne](captures/web-confirmation-live.png) |

## Qualification

- [42 suites TypeScript sur 42](proofs/typescript.txt), lint, prebuild, huit curricula et deux assemblages Android réussis. [PWA rechargée hors réseau](proofs/pwa.log).
- Le [test des commandes](controls.mjs) vérifie 52 états sur chaque sortie, les huit niveaux, l’absence de texte visible, les icônes, les couleurs, les noms accessibles et des cibles d’au moins 44 × 44 px CSS. Il couvre une perte de réseau simulée, le rechargement, les sélections rapides et la disparition de la confirmation. [Web](proofs/controls-web.log) et [Fire](proofs/controls-fire.log).
- [433 états Web](proofs/routes-web.log) et [433 états Fire](proofs/routes-fire.log) dont 84 ouvertures d’activité par sortie. Les identifiants, types de page, compteurs de menus, barre et pied correspondent aux relevés IMPL-01. [176 mesures Web](proofs/screens-web.log) et [176 mesures Fire](proofs/screens-fire.log) sur onze formats. Aucun débordement détecté et aucune variation des hauteurs de zone et de panneau par rapport à IMPL-01.
- Sur les deux sorties, logo et Fennec, défilement, filtre et retour ont été rejoués sur cinq formats. Les scénarios de reprise, de brouillon et de révision passent également. [Scénarios Web](proofs/scenarios-web.log) · [Fire](proofs/scenarios-fire.log) · [Interactions Web](proofs/interaction-web.log) · [Fire](proofs/interaction-fire.log).
- Les tests d’interface utilisent Chrome 159, avec réseau externe bloqué, sur les deux sorties Web. Aucun test de service Gemini Live authentifié, aucune installation sur émulateur ou appareil physique pour ce correctif. Les quatre scénarios Chromium obsolètes décrits dans la [qualification initiale](../TECHNICAL-QUALIFICATION.md) n’ont pas été rejoués.

## Livraison

Branche `work/alif-ux-navigation-impl-01-fix-01`. Commit applicatif `717aac41eed9fa4d0f2e976d1e151c6249b38e5d`. Aucune fusion. [Métadonnées complètes des deux APK](proofs/packages.json).

| Cible | Package | Taille en octets | Génération, UTC+1 | Signature |
|---|---|---:|---|---|
| Redmi | com.alif.compagnie | 29 118 417 | 18.12.2026 14 h 15 min 13 s | [v2 vérifiée](proofs/Redmi.txt) |
| Fire OS 5 | com.alif.compagnie.fireos5 | 24 684 633 | 18.12.2026 14 h 15 min 39 s | [v1 et v2 vérifiées](proofs/FireOS5.txt) |

Certificat Android Debug RSA 2048 identique à IMPL-01 pour les deux variantes. SHA-256 du certificat `1947f4a2d8debe732afd96791dd7828d33fb3b8c88ee671788530257e9838968`. Les fichiers des builds sont tous identiques dans les APK, [551 pour Redmi](proofs/Redmi-web.sha256) et [547 pour Fire](proofs/FireOS5-web.sha256). Les métadonnées Android versionCode 1 et versionName 1.0 restent inchangées.

### Redmi

`D:\dev\IA\alif-curriculum-work\ux-navigation-impl-01-fix-01\deliverables\Alif-UX-NAVIGATION-IMPL-01-FIX-01-Redmi.apk`

SHA-256 `345292e8a74ba9ca70dbbc0052fab0dc5f144fe5494c620ef92cff5024feeeb3`

### Fire OS 5

`D:\dev\IA\alif-curriculum-work\ux-navigation-impl-01-fix-01\deliverables\Alif-UX-NAVIGATION-IMPL-01-FIX-01-FireOS5.apk`

SHA-256 `b7c04823d942875646e7536653e0814ebcf4148c1a3d6290fd9cfd9e304050d8`

### Mise à jour manuelle avec PowerShell

Choisir la ligne du package déjà installé. En cas de refus de signature, conserver les données et relever l’erreur sans désinstaller.

```powershell
$apkDir = 'D:\dev\IA\alif-curriculum-work\ux-navigation-impl-01-fix-01\deliverables'
adb devices -l
adb -s SERIAL_REDMI install -r "$apkDir\Alif-UX-NAVIGATION-IMPL-01-FIX-01-Redmi.apk"
adb -s SERIAL_FIRE install -r "$apkDir\Alif-UX-NAVIGATION-IMPL-01-FIX-01-FireOS5.apk"
```

Remplacer SERIAL_REDMI ou SERIAL_FIRE par le numéro de série affiché. Après installation, contrôler le logo à l’accueil, le bouton de menu dans une leçon, les deux changements de mode et le maintien de l’icône verte en mode En ligne lors d’une coupure réseau.
