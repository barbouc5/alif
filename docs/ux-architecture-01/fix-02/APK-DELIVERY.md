# Livraison APK — FIX-02

## Source

- Commit applicatif : `715c8f39bf8686571637bc52c5db9494c49a73c3` (`work/alif-ux-architecture-01`).
- APK Redmi : `D:\dev\IA\alif-curriculum-work\ux-architecture-01-fix-02\deliverables\Alif-UX-ARCHITECTURE-01-FIX-02-Redmi.apk`.
- APK Fire OS 5 : `D:\dev\IA\alif-curriculum-work\ux-architecture-01-fix-02\deliverables\Alif-UX-ARCHITECTURE-01-FIX-02-FireOS5.apk`.

Les deux applications ont été reconstruites après le commit applicatif. Elles sont signées avec le même certificat Debug Android que les APK FIX-01, ce qui permet une mise à jour signée compatible. Package Redmi : `com.alif.compagnie`. Package Fire OS 5 : `com.alif.compagnie.fireos5`.

## Empreintes et signatures

À compléter depuis les artefacts finaux copiés après le build du commit applicatif.

| Fichier | Taille | Date locale | SHA-256 APK | SHA-256 certificat |
|---|---:|---|---|---|
| Redmi | 29,123,863 octets | 2026-12-15 15:55:25 +01:00 | `9A0F5EFABF5B4EE7A019D84B9A225160994CFABF6A866AD52587BB0D24A80D41` | `1947f4a2d8debe732afd96791dd7828d33fb3b8c88ee671788530257e9838968` |
| Fire OS 5 | 24,777,113 octets | 2026-12-15 15:55:35 +01:00 | `CEED8711576ED6F1978368DEB52C7D4FAC546BAFF36E0BDD51BA566D1BD00760` | `1947f4a2d8debe732afd96791dd7828d33fb3b8c88ee671788530257e9838968` |

## Mise à jour manuelle

Depuis PowerShell, avec l'appareil correspondant connecté et ADB autorisé :

```powershell
adb devices
adb install -r "D:\dev\IA\alif-curriculum-work\ux-architecture-01-fix-02\deliverables\Alif-UX-ARCHITECTURE-01-FIX-02-Redmi.apk"
```

Pour la tablette Amazon :

```powershell
adb devices
adb install -r "D:\dev\IA\alif-curriculum-work\ux-architecture-01-fix-02\deliverables\Alif-UX-ARCHITECTURE-01-FIX-02-FireOS5.apk"
```

`-r` conserve les données de l'application. Aucun APK n'a été installé automatiquement.
