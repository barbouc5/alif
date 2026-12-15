# Livraison Redmi

| Élément | Valeur |
|---|---|
| APK | [Alif-PEDAGOGICAL-IMPL-01-FIX-01-Redmi.apk](D:/dev/IA/alif-curriculum-work/pedagogical-impl-01-fix-01/deliverables/Alif-PEDAGOGICAL-IMPL-01-FIX-01-Redmi.apk) |
| Chemin Windows | `D:\dev\IA\alif-curriculum-work\pedagogical-impl-01-fix-01\deliverables\Alif-PEDAGOGICAL-IMPL-01-FIX-01-Redmi.apk` |
| Commit source | `8c92653ebad50761bea8f4b536c65d875f6e7608` |
| Taille et date | 29 115 935 octets, 15 décembre 2026 à 11:33:48 UTC, 12:33:48 à Zurich |
| SHA-256 | `E1D8E50015A4AE639968103285E611656BA2DB2EE9F2835E70E2A641875070D3` |
| Application Android | `com.alif.compagnie`, version 1.0, code 1, SDK minimal 24 et cible 36 |
| Signature | Android Debug, RSA 2048 et APK v2 vérifié. Même certificat que la livraison `585f32e`. |
| SHA-256 du certificat | `1947f4a2d8debe732afd96791dd7828d33fb3b8c88ee671788530257e9838968` |

### Installer en mise à jour

Choisir le numéro de série du Redmi affiché par ADB. En cas de rejet, garder l’application en place et relever le message.

```powershell
$apk = 'D:\dev\IA\alif-curriculum-work\pedagogical-impl-01-fix-01\deliverables\Alif-PEDAGOGICAL-IMPL-01-FIX-01-Redmi.apk'
Get-FileHash -LiteralPath $apk -Algorithm SHA256
adb devices -l
adb -s '<SERIE_REDMI>' install -r "$apk"
```

Le fichier unique de recette a été installé en mise à jour sur un émulateur dédié. Le [build Fire OS 5](D:/dev/IA/alif-codex-fireos5/android-fireos5/build/outputs/apk/debug/alif-fireos5.apk) reste à son emplacement de qualification. [Suivre la recette Redmi](REDMI-GLOBAL-ACCEPTANCE-TEST-PLAN.md).
