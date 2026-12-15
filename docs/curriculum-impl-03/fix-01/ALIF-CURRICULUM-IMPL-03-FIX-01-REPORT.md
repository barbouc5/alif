# FIX-01 · Livraison Redmi

Les six menus 3P et 6P ouvrent désormais les activités dans la page principale d’Alif, avec le même cadre et le même dock que les ateliers. Les réponses courtes et les productions longues se saisissent en arabe avec le clavier intégré. Deux entraînements de dictée 3P et une pratique 6P proposent aussi l’ardoise historique et la comparaison au modèle. La recette reprend les mêmes contenus et les mêmes identifiants que sur l’APK du pilote.

| Élément | Livraison |
|---|---|
| APK unique | `D:\dev\IA\alif-curriculum-work\impl-03-fix-01\deliverables\Alif-IMPL-03-FIX-01-Redmi.apk` |
| Commit source | `b41bedeb4441839fa67e10f98142c649ea69a5ea` |
| Taille | 29 073 761 octets |
| Date du fichier | 15 décembre 2026 à 06:50:03 UTC |
| SHA-256 | `3A817D6AB4BDA9088F2E9B21E843245406A710DB9E755F46BDC9565B7DBA3F40` |
| Package et version | `com.alif.compagnie`, version 1.0, code 1, min SDK 24, cible 36 |
| Certificat de développement | Android Debug, RSA 2048, schéma APK v2 |
| SHA-256 du certificat | `1947F4A2D8DEBE732AFD96791DD7828D33FB3B8C88EE671788530257E9838968`, identique à l’APK IMPL-03 livré |

## Mise à jour

Brancher le Redmi et relever son numéro de série avec la première commande. Remplacer la valeur de `$redmi` par ce numéro. L’option `-r` conserve les données de l’application lorsque la signature du package installé correspond. En cas de refus de signature, arrêter l’installation et relever l’erreur avant toute action sur l’application existante.

```powershell
$adb = 'D:\Tools\Android\Sdk\platform-tools\adb.exe'
$apk = 'D:/dev/IA/alif-curriculum-work/impl-03-fix-01/deliverables/Alif-IMPL-03-FIX-01-Redmi.apk'
& $adb devices -l
(Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash
$redmi = 'NUMERO_DE_SERIE'
& $adb -s $redmi install -r $apk
```

Les 36 suites TypeScript, les compilations Web et Android, les scénarios Chromium et la mise à jour sur émulateur sont passés. Le scénario historique de tracé guidé avec redimensionnement échoue toujours. La recette physique Redmi et le Live réel restent à effectuer. [Qualification](ALIF-CURRICULUM-IMPL-03-FIX-01-QUALIFICATION.md) · [Plan de recette Redmi](REDMI-GLOBAL-ACCEPTANCE-TEST-PLAN-V2.md).

| Commit | Contenu |
|---|---|
| `634df80` | Lecteur annuel dans la page principale |
| `e8e7518` | Clavier, mutualisation des tuiles et ardoise |
| `b41bede` | Qualification intégrée et source de l’APK |

[Catalogue et composants](PEDAGOGICAL-TOOLS-INTEGRATION.md) · [Saisie et contrat](ARABIC-INPUT-AND-WHITEBOARD-DESIGN.md).
