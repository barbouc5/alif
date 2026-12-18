# APK de recette du 18 décembre 2026

Les deux variantes debug sont issues de work/alif-ux-navigation-impl-01, source 46c9807b711e0d4d81f68c1862c7a0f41f2d3722. Les commits de preuves et de documentation viennent ensuite. Les métadonnées Android existantes sont conservées, versionCode 1 et versionName 1.0. Identifier cette livraison par son empreinte.

## Redmi

- Chemin complet `D:\dev\IA\alif-curriculum-work\ux-navigation-impl-01\deliverables\Alif-UX-NAVIGATION-IMPL-01-Redmi.apk`
- Génération 2026-12-18T07:41:48+01:00, 29,118,507 octets
- SHA-256 `3b7d06c21a0ff3fb045dc93de72e8cfcb47ce308ba648a48373ec6b2b4b18847`
- Package `com.alif.compagnie`, API minimale 24, cible 36
- Certificat C=US, O=Android, CN=Android Debug, RSA 2048, identique à FIX-02. SHA-256 `1947f4a2d8debe732afd96791dd7828d33fb3b8c88ee671788530257e9838968`
- [apksigner et aapt](proofs/Redmi.txt) vérification réussie, code 0, signature v2.
- [Manifeste SHA-256](proofs/Redmi-web.sha256) des 551 fichiers du build. Tous retrouvés à l’identique sous `assets/public/`. Capacitor ajoute cordova.js et cordova_plugins.js.

### Installation manuelle PowerShell avec ADB

```powershell
$apk = 'D:\dev\IA\alif-curriculum-work\ux-navigation-impl-01\deliverables\Alif-UX-NAVIGATION-IMPL-01-Redmi.apk'
if ((Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash -ne '3b7d06c21a0ff3fb045dc93de72e8cfcb47ce308ba648a48373ec6b2b4b18847') { throw 'APK inattendu' }
adb devices -l
$serial = Read-Host 'Numéro de série de la cible Redmi'
adb -s $serial shell pm path com.alif.compagnie
adb -s $serial install -r $apk
if ($LASTEXITCODE) { throw 'Arrêter la recette et conserver les données' }
adb -s $serial shell am start -W -n com.alif.compagnie/.MainActivity
```

## FireOS5

- Chemin complet `D:\dev\IA\alif-curriculum-work\ux-navigation-impl-01\deliverables\Alif-UX-NAVIGATION-IMPL-01-FireOS5.apk`
- Génération 2026-12-18T07:41:52+01:00, 24,684,719 octets
- SHA-256 `a6052b492ad25a7aea946cc4ab73d66b48702ea57bbc3c769ec2541304236f1b`
- Package `com.alif.compagnie.fireos5`, API minimale 22, cible 36
- Certificat C=US, O=Android, CN=Android Debug, RSA 2048, identique à FIX-02. SHA-256 `1947f4a2d8debe732afd96791dd7828d33fb3b8c88ee671788530257e9838968`
- [apksigner et aapt](proofs/FireOS5.txt) vérification réussie, code 0, signature v1 et v2.
- [Manifeste SHA-256](proofs/FireOS5-web.sha256) des 547 fichiers du build. Tous retrouvés à l’identique sous `assets/alif/`. Aucun fichier Web supplémentaire.

### Installation manuelle PowerShell avec ADB

```powershell
$apk = 'D:\dev\IA\alif-curriculum-work\ux-navigation-impl-01\deliverables\Alif-UX-NAVIGATION-IMPL-01-FireOS5.apk'
if ((Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash -ne 'a6052b492ad25a7aea946cc4ab73d66b48702ea57bbc3c769ec2541304236f1b') { throw 'APK inattendu' }
adb devices -l
$serial = Read-Host 'Numéro de série de la cible FireOS5'
adb -s $serial shell pm path com.alif.compagnie.fireos5
adb -s $serial install -r $apk
if ($LASTEXITCODE) { throw 'Arrêter la recette et conserver les données' }
adb -s $serial shell am start -W -n com.alif.compagnie.fireos5/.MainActivity
```


Pour une migration, contrôler la présence de FIX-02 et relever les données avant installation. En cas de signature incompatible, conserver l’installation et relever le message exact. Ne pas désinstaller ni vider le stockage. Ne jamais utiliser la variante de l’autre package pour tester la mise à jour.

La vérification [verify-apk.py](verify-apk.py) se lance à la racine après les deux builds avec les dossiers deliverables de cette mission et de FIX-02 comme arguments dans cet ordre. Elle contrôle les CRC, les certificats, les packages et chaque empreinte Web. [Mesures](proofs/packages.json). Aucun appareil physique installé.
