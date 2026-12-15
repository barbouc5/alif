# APK Android standard pour la recette unique

| Champ | Valeur |
|---|---|
| Fichier | `D:\dev\IA\alif-curriculum-work\impl-03\deliverables\Alif-IMPL-03-Redmi.apk` |
| Commit du binaire | `7974645d97a771d91bee924343b2367d1b5f7d19` |
| Taille | 29 071 347 octets |
| Dernière écriture du binaire, UTC | 2026-12-15 06:15:50 UTC |
| SHA-256 | `2E31F80959BE80F588E13E66E4CAF1E433F799B4A064DA913C803BA9A14FA86C` |
| Package | `com.alif.compagnie`, version 1.0, code 1, min SDK 24, cible 36 |
| Profil | Android standard, signé avec la clé de développement locale |

La signature a été vérifiée avec `apksigner`. Le certificat correspond à celui de l’APK Android standard archivé avant le build local. Le bundle du paquet correspond octet pour octet au bundle Web de recette. Le dossier de livraison contient un seul APK. Le certificat de l’application actuellement installée sur le Redmi n’a pas été lu.

### Installation PowerShell avec ADB

L’installation en mise à jour conserve les données si le package et la signature correspondent à l’application installée. Sélectionner explicitement le numéro de série du Redmi dans la liste ADB.

```powershell
$apk = 'D:\dev\IA\alif-curriculum-work\impl-03\deliverables\Alif-IMPL-03-Redmi.apk'
$expected = '2E31F80959BE80F588E13E66E4CAF1E433F799B4A064DA913C803BA9A14FA86C'
if ((Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash -ne $expected) {
    throw 'Empreinte APK inattendue.'
}

$adb = 'D:\Tools\Android\Sdk\platform-tools\adb.exe'
& $adb devices -l
$redmiSerial = Read-Host 'Numéro de série du Redmi'
if ([string]::IsNullOrWhiteSpace($redmiSerial)) { throw 'Numéro de série requis.' }
& $adb -s $redmiSerial install -r $apk
if ($LASTEXITCODE -ne 0) {
    throw 'Mise à jour refusée. Conserver l’application installée et relever le message ADB.'
}
```

Aucune commande de désinstallation, de réinitialisation ou d’installation automatique n’a été exécutée. Si ADB signale une incompatibilité, arrêter la recette d’installation et conserver le profil en place. [Recette Redmi](REDMI-GLOBAL-ACCEPTANCE-TEST-PLAN.md).
