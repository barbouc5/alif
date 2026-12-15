# Livraison Redmi

| Donnée | Valeur |
|---|---|
| APK | [Alif-UX-ARCHITECTURE-01-Redmi.apk](D:/dev/IA/alif-curriculum-work/ux-architecture-01/deliverables/Alif-UX-ARCHITECTURE-01-Redmi.apk) |
| Chemin Windows | `D:\dev\IA\alif-curriculum-work\ux-architecture-01\deliverables\Alif-UX-ARCHITECTURE-01-Redmi.apk` |
| Source | `2d2e8dc7e2cd3ff7bf9c8e2ae6a86dc9acce0887` |
| Date du fichier et taille | 15 décembre 2026, 12:19:35 UTC, 13:19:35 à Zurich, 29 121 738 octets |
| SHA-256 de l’APK | `0CDEB6BC57E9B5EACDDEC0FFFA1365230E268DC7CF39DA4FB053AB561BABD6E5` |
| Signature | Android Debug, RSA 2048 et APK v2, même certificat que FIX-01 |
| SHA-256 du certificat | `1947f4a2d8debe732afd96791dd7828d33fb3b8c88ee671788530257e9838968` |

### Mettre à jour le Redmi

Vérifier le numéro de série et l’empreinte. En cas de refus de l’installation, conserver l’application en place et relever le message.

```powershell
$apk = 'D:\dev\IA\alif-curriculum-work\ux-architecture-01\deliverables\Alif-UX-ARCHITECTURE-01-Redmi.apk'
Get-FileHash -LiteralPath $apk -Algorithm SHA256
adb devices -l
adb -s '<SERIE_REDMI>' install -r "$apk"
```

L’APK standard est le fichier livré pour la recette. Le [build Fire OS 5](D:/dev/IA/alif-codex-fireos5/android-fireos5/build/outputs/apk/debug/alif-fireos5.apk) est le résultat de la qualification de compilation. [Plan de recette](REDMI-GLOBAL-UX-ACCEPTANCE-TEST-PLAN.md)
