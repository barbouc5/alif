# FIX-02 · Livraison Redmi

Les six menus ouvrent des collections de notions. Le 3P donne accès à **6 leçons distinctes sur 8** et le 6P à **9 sur 10**, contre trois leçons dans chaque niveau avant FIX-02. Les parcours libre et guidé utilisent les mêmes leçons, supports et résultats. Le filtre est activé dans **Lire et vérifier**. Le contexte « Jardin de l’école » relie lecture, transformation et rédaction. Les 12 compétences relevées dans l’audit disposent chacune d’un nouveau transfert, selon la règle de maîtrise déjà livrée.

| Livraison | Valeur |
|---|---|
| APK unique | `D:\dev\IA\alif-curriculum-work\impl-03-fix-02\deliverables\Alif-IMPL-03-FIX-02-Redmi.apk` |
| Commit source de la build | `411bbe163f22f11566d9c23f5a70a70977b3f4b4` |
| Taille | 29 080 836 octets |
| Date du fichier | 15 décembre 2026 à 09:04:42 UTC |
| SHA-256 de l’APK | `4A6305141E1BA85A8C4D247D760813E007605A769E4844863D6D84FA3315B86D` |
| Signature | Android Debug, RSA 2048, schéma APK v2. Même certificat que FIX-01. |
| SHA-256 du certificat | `1947F4A2D8DEBE732AFD96791DD7828D33FB3B8C88EE671788530257E9838968` |
| Package | `com.alif.compagnie`, version 1.0, code 1, min SDK 24, cible 36 |

## Installer en mise à jour

Fermer Alif normalement, brancher le Redmi et relever le numéro de série. Remplacer la valeur de `$redmi` ci-dessous. En cas de refus de signature, conserver l’installation existante et relever l’erreur.

```powershell
$adb = 'D:\Tools\Android\Sdk\platform-tools\adb.exe'
$apk = 'D:\dev\IA\alif-curriculum-work\impl-03-fix-02\deliverables\Alif-IMPL-03-FIX-02-Redmi.apk'
& $adb devices -l
$redmi = 'NUMERO_DE_SERIE'
& $adb -s $redmi install -r $apk
```

## Recette et suivi

La mise à jour depuis FIX-01 a conservé sur émulateur les données par niveau et les deux versions d’un texte. L’ardoise historique est accessible après écoute dans les tâches qui la proposent. Son accessibilité reste à vérifier sur le Redmi. Le scénario historique de redimensionnement du tracé guidé reproduit son échec. Les essais du canevas de dictée passent.

[Plan de recette Redmi V3](REDMI-GLOBAL-ACCEPTANCE-TEST-PLAN-V3.md) · [Qualification](ALIF-CURRICULUM-IMPL-03-FIX-02-QUALIFICATION.md) · [Contrat et Studio](MENU-COLLECTION-CONTRACT.md) · [Matrice des menus](MENU-CONTENT-COVERAGE-3P-6P.md) · [Couverture des transferts](COMPETENCY-TRANSFER-COVERAGE.md).
