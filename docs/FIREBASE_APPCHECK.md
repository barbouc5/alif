# Firebase App Check & Qualification (Alif — `alif-bde5f`)

Ce document décrit l'intégration de **Firebase App Check** dans `src/utils/firebaseAiService.ts`, la procédure d'enregistrement des jetons de débogage pour les tests privés (PC, Redmi, Amazon Fire 7 Kids) et les limites connues en production sur Capacitor / Fire OS.

## 1. Ordre d'initialisation garanti

Dans `src/utils/firebaseAiService.ts`, le démarrage suit strictement l'ordre imposé par Firebase :

1. `initializeApp(config)` (configuration publique Web `VITE_FIREBASE_*`, forfait Spark gratuit).
2. `initializeAppCheck(app, { provider, isTokenAutoRefreshEnabled: true })`.
3. `getAI(app, { backend: new GoogleAIBackend() })`.

Un contrôle `getToken(appCheck)` est exécuté lors de la vérification de disponibilité (`checkLiveAvailability`) et avant les appels Firebase AI Logic, sans jamais afficher le jeton ni les clés dans les logs applicatifs.

## 2. Variables d'environnement App Check

Toutes les variables sont optionnelles dans `.env` (jamais de secrets ni de jetons versionnés) :

| Variable | Rôle | Production | Tests privés (PC / Redmi / Fire 7 Kids) |
| --- | --- | --- | --- |
| `VITE_FIREBASE_APPCHECK_RECAPTCHA_SITE_KEY` | Clé publique de site reCAPTCHA v3 | Recommandée (Web HTTPS) | Optionnelle |
| `VITE_FIREBASE_APPCHECK_RECAPTCHA_ENTERPRISE_SITE_KEY` | Clé publique reCAPTCHA Enterprise (prioritaire sur v3 si définie) | Optionnelle (Web HTTPS) | Optionnelle |
| `VITE_FIREBASE_APPCHECK_DEBUG` | Active le mode débogage App Check (`globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN = true`) | **Toujours `"false"` ou vide** | `"true"` uniquement sur build de test privé |

**Règle de sécurité absolue :**
- Ne jamais coder en dur un jeton de débogage dans le code source, `.env`, `.env.example` ou un APK de production.
- Avec `VITE_FIREBASE_APPCHECK_DEBUG="true"`, le SDK Firebase génère automatiquement un UUID unique **local à chaque appareil** (stocké dans l'IndexedDB de l'appareil uniquement).

## 3. Enregistrement des jetons de débogage dans Firebase (`alif-bde5f`)

### Étape A — Enregistrer l'application Web dans App Check (une seule fois)
1. Ouvrir la **Console Firebase** → projet **`alif-bde5f`** → **App Check** → onglet **Applications**.
2. Sélectionner l'application Web **Alif**.
3. Cliquer sur **Enregistrer** → choisir **reCAPTCHA v3** (ou **reCAPTCHA Enterprise**).
4. Renseigner la clé secrète reCAPTCHA v3 correspondante (et copier la clé publique de site dans `VITE_FIREBASE_APPCHECK_RECAPTCHA_SITE_KEY` pour le Web).

### Étape B — Enregistrer chaque appareil de test privé (PC, Redmi, Amazon Fire 7 Kids)
1. Compiler un build de test privé localement avec `VITE_FIREBASE_APPCHECK_DEBUG="true"` dans `.env.local` (non versionné).
2. Installer et lancer l'application sur l'appareil (PC navigateur, Redmi, ou Amazon Fire 7 Kids), puis activer le mode **Voix en ligne (Live)** dans les réglages audio.
3. Récupérer l'UUID affiché par le SDK Firebase :
   - **PC (Chrome/Edge)** : F12 → Console → chercher la ligne `Firebase App Check debug token: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`.
   - **Redmi / Amazon Fire 7 Kids (USB + débogage ADB)** :
     - Via Chrome sur PC : ouvrir `chrome://inspect/#devices` → cliquer sur **inspect** sur la WebView `com.alif.compagnie` → onglet Console.
     - Ou via terminal :
       ```bash
       adb logcat | grep -iE "AlifFirebase|Firebase App Check debug token|appCheck"
       ```
4. Dans **Firebase Console** → **App Check** → **Applications** → cliquer sur le menu `⋮` de l'application Web **Alif** → **Gérer les jetons de débogage** (*Manage debug tokens*).
5. Cliquer sur **Ajouter un jeton de débogage**, donner un libellé explicite (ex. `Test-PC`, `Test-Redmi`, `Test-Fire7-Kids`), coller l'UUID affiché par l'appareil et enregistrer.
6. Relancer l'application sur l'appareil et vérifier les logs `[AlifFirebase]`.

## 4. Lecture des logs de diagnostic `[AlifFirebase]`

Les logs applicatifs distinguent chaque étape sans jamais exposer de clé ou de jeton :

- `[AlifFirebase][firebase-init]` : initialisation Firebase (`projectId`, origine, modèle texte par défaut `gemini-3.5-flash-lite`).
- `[AlifFirebase][appcheck-init]` : initialisation App Check (mode : `debug-only`, `recaptcha-v3`, `recaptcha-enterprise`, `unconfigured`).
- `[AlifFirebase][appcheck-token]` : obtention du jeton App Check (`tokenPresent: true/false`, `durationMs`).
- `[AlifFirebase][request-start]` / `[AlifFirebase][request-ok]` : début et succès de chaque requête (`model`, `source`, `durationMs`, taille audio/chemins SVG).
- `[AlifFirebase][content-source]` : source effective du mot, du visuel et de l'audio (`static`, `cache`, `gemini-text`, `gemini-live`, `gemini-tts-https`).
- `[AlifFirebase][gemini-live-connect]` : connexion Gemini Live WebSocket (`Kore`) ou ouverture du coupe-circuit de session en cas d'incompatibilité handshake/App Check (`setupComplete`).
- `[AlifFirebase][error-auth]` : erreur d'autorisation / App Check / handshake (`statusCode`, `errorCode`, `cause`, `durationMs`).
- `[AlifFirebase][error-quota]` : limite de débit temporaire (`quota-rate`) ou quota journalier Spark épuisé (`quota-daily`).
- `[AlifFirebase][error-model]` : modèle indisponible (`404`, `NOT_FOUND`).
- `[AlifFirebase][error-network]` : erreur réseau / WebSocket / timeout.
- `[AlifFirebase][offline-fallback]` : repli local avec raison exacte et condition/heure de reprise automatique (`recoveryCondition`, `retryAt`).
- `[AlifFirebase][recovery]` : reprise automatique du mode en ligne après temporisation, retour réseau ou réinitialisation du quota journalier.

## 5. Limites connues en production (Capacitor + Amazon Fire OS + SDK Web)

1. **WebView Capacitor (`https://localhost`) et Amazon Fire OS (sans Google Play Services)** :
   - **Play Integrity** nécessite Google Play Services : **indisponible sur Amazon Fire 7 Kids (Fire OS)**.
   - **reCAPTCHA v3 / Enterprise** repose sur un domaine HTTPS public enregistré : ne peut pas attester de manière fiable `https://localhost` dans un APK Capacitor hors ligne (et Google déconseille d'autoriser `localhost` en production reCAPTCHA).
   - **CustomProvider** permettrait une attestation personnalisée sans Google Play Services, mais **nécessite un backend** muni du SDK Firebase Admin pour signer les jetons (hors contrainte « sans backend supplémentaire »).
2. **Limite du SDK `@firebase/ai@3.1.0` (`firebase@13.4.0`) sur les WebSockets navigateur** :
   - Les appels HTTPS (`generateContent` : sélection de mot, contour SVG et synthèse audio Kore via `gemini-2.5-flash-preview-tts`) joignent automatiquement l'en-tête `X-Firebase-AppCheck`.
   - En revanche, dans `@firebase/ai@3.1.0`, la classe `WebSocketUrl` utilisée par `getLiveGenerativeModel().connect()` n'ajoute que `?key=...` (l'API `WebSocket` du navigateur ne permettant pas d'en-têtes HTTP personnalisés). Lorsque App Check est en mode **Appliquée** (*Enforced*), le handshake WebSocket Gemini Live peut être rejeté même avec un jeton App Check valide ; l'application bascule alors automatiquement sur le chemin HTTPS `gemini-2.5-flash-preview-tts` (voix `Kore`, avec en-tête `X-Firebase-AppCheck`), puis sur les MP3 statiques hors ligne en cas d'échec ou de quota épuisé.
