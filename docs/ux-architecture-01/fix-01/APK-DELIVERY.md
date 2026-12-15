# Livraison de l’APK Redmi

| Donnée | Valeur |
|---|---|
| Fichier | [Alif-UX-ARCHITECTURE-01-FIX-01-Redmi.apk](D:/dev/IA/alif-curriculum-work/ux-architecture-01-fix-01/deliverables/Alif-UX-ARCHITECTURE-01-FIX-01-Redmi.apk) |
| Chemin Windows | `D:\dev\IA\alif-curriculum-work\ux-architecture-01-fix-01\deliverables\Alif-UX-ARCHITECTURE-01-FIX-01-Redmi.apk` |
| Commit source | `06c493dc0f4165933c5183ebaecdf375f3957574` |
| Date du fichier | 2026-12-15 13:37:11Z |
| Taille | 29 122 797 octets |
| SHA-256 | `DA8E626A2EF2FC891EFD0FF922F58F72CF84B8D50C287CD120C6DDD7D19D2619` |
| Signature | Android Debug, RSA 2048, APK v2, même certificat que l’APK UX-ARCHITECTURE-01 |
| SHA-256 du certificat | `1947f4a2d8debe732afd96791dd7828d33fb3b8c88ee671788530257e9838968` |

```powershell
$apk = 'D:\dev\IA\alif-curriculum-work\ux-architecture-01-fix-01\deliverables\Alif-UX-ARCHITECTURE-01-FIX-01-Redmi.apk'
Get-FileHash -LiteralPath $apk -Algorithm SHA256
adb devices -l
adb -s '<SERIE_REDMI>' install -r "$apk"
```

Utiliser le numéro de série du Redmi. La mise à jour en place préserve les données. En cas de refus de signature, relever le message avant toute autre opération.

[Plan de recette](REDMI-GLOBAL-ACCEPTANCE-TEST-PLAN.md) · [APK Fire OS 5 de qualification](D:/dev/IA/alif-codex-fireos5/android-fireos5/build/outputs/apk/debug/alif-fireos5.apk)
