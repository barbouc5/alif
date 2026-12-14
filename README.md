# Alif

Jeux interactifs pour apprendre l’arabe.

## Build et installation Android

### Architecture

Les deux profils compilent les mêmes activités, la même logique métier et le même curriculum depuis `src/`. Ils embarquent les mêmes ressources statiques depuis `public/`, dont les audios et les illustrations. Ils partagent les réglages Vite de `vite.config.ts`, les dépendances de `package.json` et le verrou `package-lock.json`.

| Profil | Projet Android et chaîne Web | Package | Android minimum |
| --- | --- | --- | --- |
| STANDARD | `android/`, Capacitor, AndroidX et Cordova. Configuration Vite et PWA habituelle. | `com.alif.compagnie` | Android 7.0, API 24 |
| FIREOS5 | `android-fireos5/`, une activité Java et la WebView du système. Configuration Vite dans `android-fireos5/web/`. | `com.alif.compagnie.fireos5` | Android 5.1, API 22 |

Les deux profils ciblent l’API 36. FIREOS5 reprend le numéro et le nom de version de `android/app/build.gradle`. Les packages distincts permettent une installation côte à côte et conservent chacun leur progression.

### Prérequis

- **Node.js et npm.** Utiliser Node.js 24.12.0 ou supérieur dans la série 24 pour respecter les exigences des dépendances Firebase verrouillées. Versions qualifiées sur le poste du pilote, Node.js 24.23.0 et npm 11.21.3.
- **Java et Gradle.** Utiliser un JDK 21 et définir `JAVA_HOME`. Les deux projets utilisent leur wrapper Gradle 8.14.3 et Android Gradle Plugin 8.13.0. Le wrapper FIREOS5 vérifie le SHA-256 de la distribution Gradle. Une installation globale de Gradle est facultative.
- **SDK Android et ADB.** Installer la plateforme Android SDK 36, les Build-Tools 35.0.0 et les Platform-Tools. Les Build-Tools 36.0.0 ont également servi à inspecter les APK. Définir `ANDROID_HOME` et ajouter `platform-tools` au `PATH`. Si `ANDROID_SDK_ROOT` est déjà défini, lui donner la même valeur. [Compatibilité AGP](https://developer.android.com/build/releases/agp-8-13-0-release-notes) · [Documentation ADB](https://developer.android.com/tools/adb)
- **PowerShell sous Windows.** Exécuter les commandes à la racine du dépôt. Le lanceur `npm.cmd` permet d’utiliser npm depuis PowerShell. Installer les dépendances avec `npm.cmd ci`.

Adapter cet exemple aux chemins d’installation locaux. Sur le poste du pilote, le dépôt, le SDK, les caches et les répertoires temporaires utilisés pour les builds résident sur `D:`.

```powershell
$env:JAVA_HOME = 'C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot'
$env:ANDROID_HOME = 'D:\Tools\Android\Sdk'
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:ANDROID_USER_HOME = 'D:\Android\Config'
$env:GRADLE_USER_HOME = 'D:\cache\gradle'
$env:NPM_CONFIG_CACHE = 'D:\cache\npm'
$env:TEMP = 'D:\Temp'
$env:TMP = $env:TEMP
$env:JAVA_TOOL_OPTIONS = '-Djava.io.tmpdir=D:\Temp'
$env:Path = "D:\tools\node-v24.23.0-win-x64;$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:Path"

Set-Location 'D:\dev\IA\alif-codex-fireos5'
node --version
npm.cmd --version
java -version
adb.exe version
npm.cmd ci
```

Les deux commandes vérifient le curriculum, le catalogue audio, le lexique et la localisation avant de compiler le Web. STANDARD lit sa configuration Web locale à la racine, par exemple dans `.env.local`. Pour qualifier les services en ligne de FIREOS5, placer la configuration Firebase Web approuvée dans `android-fireos5/.env.local` et se référer à [`.env.example`](.env.example). Les variables `VITE_*` exportées dans PowerShell sont visibles par les deux commandes. Utiliser les fichiers locaux propres à chaque profil pour isoler leurs paramètres. FIREOS5 refuse `VITE_FIREBASE_APPCHECK_DEBUG=true` à la compilation. Les essais des services protégés requièrent un fournisseur App Check de production compatible avec l’origine et la WebView.

### Build STANDARD

```powershell
npm.cmd run android:apk
```

Vite génère `dist/`. Capacitor le synchronise dans `android/app/src/main/assets/public/`. La synchronisation des icônes Android et du pont `AlifExit` précède l’assemblage Gradle.

- **APK** — `android/app/build/outputs/apk/debug/app-debug.apk`. La copie d’audit s’appelle `alif-standard.apk`.
- **Appareils** — Redmi, Fire 7 Kids du pilote et appareils Android modernes compatibles, à partir d’Android 7.0, API 24. La recette physique de l’APK régénéré sur Redmi et Fire 7 Kids reste à réaliser.

### Build FIREOS5

```powershell
npm.cmd run android:apk:fireos5
```

Vite génère `android-fireos5/build/web/alif/`. Gradle embarque cette distribution, assemble et signe l’APK debug, puis exécute `lintDebug`. Le script expose l’artefact sous son nom stable à l’issue de ces étapes.

- **APK** — `android-fireos5/build/outputs/apk/debug/alif-fireos5.apk`.
- **Appareils** — Amazon Fire HD 8 de 2017, modèle KFDOWI (`douglas`), sous Android 5.1.1, API 22. L’APK ne contient aucune bibliothèque native par ABI, ce qui permet son installation sur les appareils ARM 32 bits visés.
- **WebView** — JavaScript et CSS ciblent Chromium 84. Le profil fournit deux polyfills conditionnels (`Array.prototype.at` et `Object.hasOwn`), aplatit les couches CSS de Tailwind et ajoute des replis de styles. Le cadre de dessin partagé calcule la taille du canevas lorsque les fonctionnalités CSS nécessaires manquent. FIREOS5 utilise les polices système. Certaines règles modernes, dont `color-mix` et les requêtes de conteneur, peuvent laisser des différences visuelles.
- **Hors ligne** — La WebView sert les ressources embarquées à l’origine locale `https://localhost/`, avec stockage DOM et IndexedDB. Le service worker est désactivé. Le conteneur limite le pont de fermeture et l’autorisation du micro à l’origine locale.
- **Qualification** — PASS AVEC RÉSERVES. L’installation du profil a été confirmée sur deux Fire HD 8 physiques. Firebase App Check de production, Firebase AI Logic, la génération dynamique Gemini, le cache des ressources ainsi générées et la reconnaissance vocale réelle restent à qualifier.

Les deux commandes peuvent se succéder dans le même dépôt. Chaque profil régénère ses fichiers Web depuis les sources communes et écrit son APK dans son propre projet Gradle. Les deux APK sont signés pour le développement et réservés à la qualification interne.

### Installation par ADB sous Windows

Activer le débogage USB dans les options développeur de l’appareil, le brancher et accepter l’autorisation de débogage à l’écran. La première colonne de `adb devices -l` donne le numéro de série. Sélectionner le numéro avec `-s` et confirmer que l’état est `device`.

```powershell
$adb = Join-Path $env:ANDROID_HOME 'platform-tools\adb.exe'
& $adb devices -l
$serial = 'G090MJ0774720J9A'
& $adb -s $serial get-state
& $adb -s $serial shell getprop ro.build.version.release
& $adb -s $serial shell getprop ro.build.version.sdk
& $adb -s $serial shell getprop ro.product.cpu.abi
```

Depuis la racine du dépôt, choisir l’APK et la commande qui correspondent à l’appareil branché.

```powershell
$standardApk = (Resolve-Path 'android/app/build/outputs/apk/debug/app-debug.apk').Path
$fireos5Apk = (Resolve-Path 'android-fireos5/build/outputs/apk/debug/alif-fireos5.apk').Path

& $adb -s '7f8d0684' install $standardApk          # Redmi
& $adb -s 'GCC0X808037307D6' install $standardApk   # Fire 7 Kids
& $adb -s 'G090MJ07747503J1' install $fireos5Apk    # Fire HD 8 n°1
& $adb -s 'G090MJ0774720J9A' install $fireos5Apk    # Fire HD 8 n°2
```

Pour conserver la progression lors d’une mise à jour, utiliser `install -r` avec le même package et la même clé de signature. Les commandes suivantes mettent à jour, lancent Alif et lisent son numéro et son nom de version.

```powershell
$serial = '7f8d0684' # ou GCC0X808037307D6
& $adb -s $serial install -r $standardApk
& $adb -s $serial shell am start -W -n 'com.alif.compagnie/.MainActivity'
& $adb -s $serial shell dumpsys package com.alif.compagnie |
    Select-String 'versionName=|versionCode='

$serial = 'G090MJ0774720J9A' # ou G090MJ07747503J1
& $adb -s $serial install -r $fireos5Apk
& $adb -s $serial shell am start -W -n 'com.alif.compagnie.fireos5/.MainActivity'
& $adb -s $serial shell dumpsys package com.alif.compagnie.fireos5 |
    Select-String 'versionName=|versionCode='
```

#### Alternative WSL2

Si ADB Windows ne voit pas l’appareil, utiliser ADB dans une distribution WSL2 après avoir attaché le périphérique USB via `usbipd-win`. Le périphérique est accessible à ADB dans WSL2 jusqu’au détachement. [Connexion USB à WSL2](https://learn.microsoft.com/fr-fr/windows/wsl/connect-usb)

```powershell
wsl.exe -d Ubuntu -- adb devices -l
$serial = 'G090MJ07747503J1'
$apkWsl = wsl.exe -d Ubuntu -- wslpath -a -u $fireos5Apk
wsl.exe -d Ubuntu -- adb -s $serial install $apkWsl
wsl.exe -d Ubuntu -- adb -s $serial shell am start -W -n 'com.alif.compagnie.fireos5/.MainActivity'
```

Les mêmes commandes ADB acceptent `install -r`, `getprop` et `dumpsys package` dans WSL2. Pour STANDARD, convertir `$standardApk` avec `wslpath` et sélectionner son appareil et son package.

### Dépannage

| Symptôme | Action |
| --- | --- |
| `INSTALL_FAILED_OLDER_SDK` | Lire `ro.build.version.sdk` et vérifier le profil de l’APK. Utiliser FIREOS5 sur les Fire HD 8 API 22. |
| `INSTALL_FAILED_UPDATE_INCOMPATIBLE` | Une installation du même package avec une autre signature peut empêcher la mise à jour. Recompiler avec la clé qui a signé l’installation existante. La désinstallation efface les données locales. |
| `device unauthorized` | Déverrouiller l’appareil, accepter la clé RSA proposée et relancer `adb devices -l`. |
| `device not found` | Vérifier le numéro de série, le câble de données, le pilote USB Windows et le débogage USB. Si le périphérique est attaché à WSL2, utiliser ADB dans cette distribution ou détacher le périphérique pour repasser sous Windows. |
| `INSTALL_FAILED_NO_MATCHING_ABIS` | Comparer `ro.product.cpu.abi` et les bibliothèques `lib/<abi>/` de l’APK. Pour les Fire HD 8 ARM 32 bits, prendre l’APK FIREOS5, qui ne contient aucune bibliothèque native. |

### Évolution du projet

Développer chaque fonctionnalité une seule fois dans le code commun. Les deux profils l’intègrent à la compilation. Placer les adaptations Android et Chromium 84 dans les points d’intégration prévus. Les limitations Fire OS 5 restent cantonnées à ce profil, afin que STANDARD puisse continuer d’utiliser les capacités modernes et faire évoluer sa chaîne de dépendances.
