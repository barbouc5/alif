# APK Redmi

| Élément | Valeur |
|---|---|
| Fichier | [Alif-PEDAGOGICAL-IMPL-01-Redmi.apk](D:/dev/IA/alif-curriculum-work/pedagogical-impl-01/deliverables/Alif-PEDAGOGICAL-IMPL-01-Redmi.apk) |
| Chemin Windows | `D:\dev\IA\alif-curriculum-work\pedagogical-impl-01\deliverables\Alif-PEDAGOGICAL-IMPL-01-Redmi.apk` |
| Commit source | `585f32e2f053181acf7f49b43a6a0bbdab157bed` |
| Taille | 29 103 678 octets |
| Date du fichier | 15 décembre 2026 à 11:05:10 UTC, 12:05:10 à Zurich |
| Empreinte SHA-256 de l’APK | `C61BC8E9ABDB170996E4C5447254BEA08CD2ACF64188C94A5781AC90DCA63B8D` |
| Identité Android | `com.alif.compagnie`, version `1.0` et code `1`, SDK minimal 24 et cible 36 |
| Signature | Android Debug, RSA 2048, APK v2 vérifié |
| SHA-256 du certificat | `1947f4a2d8debe732afd96791dd7828d33fb3b8c88ee671788530257e9838968` |
| Mise à jour | Même application Android et même certificat que FIX-02, mise à jour et conservation des données vérifiées sur émulateur. |

### Mise à jour sur le Redmi

Vérifier le numéro de série puis le renseigner dans la commande. En cas de rejet de signature, garder l’application en place et relever l’erreur.

```powershell
$apk = 'D:\dev\IA\alif-curriculum-work\pedagogical-impl-01\deliverables\Alif-PEDAGOGICAL-IMPL-01-Redmi.apk'
Get-FileHash -LiteralPath $apk -Algorithm SHA256
adb devices -l
adb -s '<SERIE_REDMI>' install -r "$apk"
```

Le [plan unique de recette](REDMI-GLOBAL-PEDAGOGICAL-ACCEPTANCE-TEST-PLAN.md) couvre les nouveaux parcours et les acquis historiques. Le [build Fire OS 5](D:/dev/IA/alif-codex-fireos5/android-fireos5/build/outputs/apk/debug/alif-fireos5.apk) est un résultat de compilation technique disponible à son emplacement de build. Le répertoire de livraison contient un seul APK de recette.
