# Qualification technique du commit 46c9807

## Résultats et preuves

| Domaine | Méthode | Résultat |
|---|---|---|
| TypeScript | Chaque scripts/test-*.ts avec node --import tsx | [42 suites sur 42](proofs/typescript.txt), dont [inventaire et reprise](proofs/test-program-navigation.log), [import](proofs/test-curriculum-import.log), [migration](proofs/test-progress-migration.log), [transfert](proofs/test-annual-transfer.log), [preuves de compétence](proofs/test-annual-competency-evidence.log) |
| Lint | npm run lint, tsc --noEmit | [Succès](proofs/lint.log) |
| Web et Android | npm run android:apk inclut build, prebuild, synchronisation Capacitor et Gradle | [Succès](proofs/android-final.log), huit programmes, PWA générée et 560 entrées de précache |
| Fire | npm run android:apk:fireos5 inclut prebuild, Vite dédié, lint Android et assemblage | [Succès](proofs/fire-final.log) |
| Routage | routes.mjs, Chrome, réseau externe bloqué | 433 états par sortie dont 84 ouvertures d’activité, 83 leçons, 34 notions, 155 contrôles. [Web](proofs/routes-web.log) · [Fire](proofs/routes-fire.log) |
| Intégralité des tâches | tasks.mjs, Chrome, 320 × 568 | 387 tâches, 204 étapes, 155 contrôles par sortie, sans débordement détecté. [Web](proofs/tasks-web.log) · [Fire](proofs/tasks-fire.log) |
| Visuel et gestes | screens.mjs, entrées tactiles CDP | 176 états par sortie, rotation, tracé conservé, clavier, filtre, notification et réussite à 33 %. [Web](proofs/screens-web.log) · [Fire](proofs/screens-fire.log) |
| Formats de conception | scenarios.mjs, cinq fenêtres et huit niveaux | Rang, logo, Fennec, défilement, retour par Alif et Échap. [Web](proofs/scenarios-web.log) · [Fire avec navigator.locks absent simulé](proofs/scenarios-fire.log) |
| Persistance | interaction.mjs | Préférence En ligne puis Local, origine après outil, 167 px restaurés, reprise indépendante du libre, rédaction et révision arabes. [Web](proofs/interaction-web.log) · [Fire](proofs/interaction-fire.log) |
| Erreur et aide | corrections.mjs | Disparition, stabilité, correction et nouvel essai. [Web et galerie](proofs/corrections-web.log) · [Fire](proofs/corrections-fire.log) |
| Moteurs historiques | test-guided-trace-chromium.mjs | [Web](proofs/trace.log), [Fire](proofs/trace-fire.log), [PWA sans réseau après rechargement](proofs/pwa.log). Tracé, points, audio Kore local, ordre RTL et accès annuels |
| Android | Deux installations de FIX-02 suivies de deux mises à jour signées, sur AVD Android API 37 sans réseau | [Conservation et Retour système](DATA-MIGRATION-QUALIFICATION.md) |
| Paquets | aapt, apksigner, SHA-256 et CRC | [Conformes](APK-DELIVERY.md) |

Les parcours de masse utilisent les événements du DOM et les données du programme. Pour traverser les tâches, le test sélectionne des réponses, manipule les tuiles, saisit un caractère et utilise le passage autorisé des observations ou écoutes. Il mesure l’accès et la possibilité de poursuivre. Les assertions de notation relèvent de tests séparés. Le test de PWA active le service worker. Les campagnes de disposition le bloquent pour isoler chaque build.

## Échecs conservés et portée

Sur la base initiale, [39 suites sur 41](proofs/typescript-before.txt) réussissaient. Deux assertions de CTA secondaire dans test-curriculum-2p-and-menus et le CTA d’activité de test-tools-multi-instance-routing échouaient. Les tests de menus, de configuration linguistique, d’unification, de changement de niveau et de tracé ont été adaptés aux responsabilités et sélecteurs actuels. Le scénario multi-instance passe sans changement de son script.

Le script historique test-curriculum-impl-03-chromium.mjs est conservé. Ses quatre invocations échouent sur la nouvelle interface. [Extraits avant et après](proofs/historical.txt).

| Invocation | FIX-02 | Arrêt sur IMPL-01 et contrôle actuel |
|---|---|---|
| Par défaut, --all | Échec Les ateliers | Ancien parent annual-program-title attendu autour de la notion contraste. Les notions sont sur C et contrôlées dans routes et interaction. |
| --fix-02 | Réussi | Recherche de deux anciens nœuds de profil. scenarios mesure désormais la position du texte de rang et du sélecteur. |
| --global-fix | Réussi | Taille exacte 36 px imposée à l’icône historique. Le format suit la maquette. scenarios vérifie la source PNG et le chargement, le menu est absent de l’accueil. |
| --ux | Réussi | Recherche de biblio-voyelles dans le tiroir global. La leçon est sur la page de l’unité. |

Ces arrêts empêchent de conclure que toutes les assertions ultérieures de ce script ont été rejouées. L’ancien script Android réservé à d’autres noms d’AVD et au paquet standard a été adapté dans update.mjs pour la mission, sans neutraliser son garde-fou physique. La première compilation Fire a signalé le retour legacy. Le traitement API 33 a été séparé et le lint relancé avec succès.

Avertissements conservés sur la taille du JavaScript, la résolution différée de locales, la dépréciation Gradle et Java 8 côté Fire. L’outil de création AVD a signalé des fichiers devices.xml indisponibles, puis le système a démarré. Les alertes lexicales sont consignées au [rapport d’intégrité](PEDAGOGICAL-CONTENT-INTEGRITY.md).

## Reproduction

Depuis la racine, Node 22.23.5, Chrome 158.0.8127.108, SDK sur D, build-tools 36.0.0. Les scripts navigateur du dossier utilisent playwright-core depuis D:/Temp/alif-nav01. Conserver les profils sur D. Les scripts écrivent leurs preuves dans leur dossier. Pour reproduire les captures avant, utiliser uniquement before.mjs avec ALIF_DIST pointant sur les assets/public extraits de FIX-02.

```powershell
$r = 'docs/ux-navigation-impl-01'
npm run lint
Get-ChildItem scripts/test-*.ts | ForEach-Object {
  node --import tsx $_.FullName
  if ($LASTEXITCODE) { throw $_.Name }
}
npm run android:apk
npm run android:apk:fireos5
foreach ($bundle in 'web','fire') {
  $env:ALIF_DIST = if ($bundle -eq 'fire') { (Resolve-Path 'android-fireos5/build/web/alif').Path } else { $null }
  foreach ($suite in 'routes','tasks','screens','interaction','scenarios','corrections') {
    node "$r/$suite.mjs"
    if ($LASTEXITCODE) { throw $suite }
  }
}
$env:ALIF_DIST = $null
$env:ALIF_BROWSER_WORK_DIR = 'D:/dev/IA/alif-curriculum-work/ux-navigation-impl-01'
node scripts/test-guided-trace-chromium.mjs dist
node scripts/test-guided-trace-chromium.mjs dist --annual
node scripts/test-guided-trace-chromium.mjs android-fireos5/build/web/alif
```

Les préférences et replis sans réseau ont été exercés. Aucune conversation Gemini Live authentifiée, analyse vocale réelle, qualification sur appareil Amazon ou Redmi, ni qualification autonome du Studio. Les détails de recette figurent dans les plans physiques.
