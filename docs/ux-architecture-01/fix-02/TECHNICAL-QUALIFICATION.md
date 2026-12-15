# Qualification technique FIX-02

## Résultats

| Vérification | Résultat |
|---|---|
| `npm run lint` | Réussi (`tsc --noEmit`) |
| `npm run prebuild` | Réussi : huit programmes, catalogues audio/lexicaux et localisation validés |
| `npm run build` | Réussi |
| `npm run android:apk` | Réussi, APK Android standard |
| `npm run android:apk:fireos5` | Réussi, APK Fire OS 5 |
| Chromium `--global-fix` | Réussi : barre/navigation et ateliers sur 1P–8P |
| Chromium `--fix-02` Web | Réussi : huit accueils, reprise, entrée directe et menu annuel 3P/6P, quatre dimensions |
| Chromium `--fix-02` Fire OS 5 | Réussi sur les mêmes scénarios |
| Chromium `--ux` Web | Réussi : parcours 1P et menus/programmes 2P–8P |
| Chromium `--ux` Fire OS 5 | Réussi : parcours 1P et menus/programmes 2P–8P |
| Recette physique | Non exécutée dans cette mission |

Les dimensions ciblées incluent 360×640 (Redmi), 600×1024 (Fire 7), 800×1280 (Fire HD 8) et 1280×800 (Web). La vérification inclut l'absence de débordement horizontal. Les captures après sont dans `captures/`.

## Scénarios ajoutés ou adaptés

- Profil sur une ligne, sélecteur, actions de l'accueil hors du héros et grille rapprochée sur les huit niveaux.
- Reprise d'une étape enregistrée avec « Continuer », puis retour au début avec l'entrée normale « Mon programme ».
- Unités, leçons, évaluations initiale/finale et destinations globales dans le panneau unique pour 3P et 6P.
- Navigation vers une leçon par lien direct et par unité.
- Parcours historiques adaptés à l'absence de liste locale redondante; ils utilisent le menu Alif.

## Avertissements non bloquants

Les builds Vite affichent l'avertissement déjà présent sur la résolution dynamique de `./locales/` et sur un bundle JavaScript supérieur à 500 kB. Le build Fire signale aussi l'usage Gradle déprécié et la différence de version XML du SDK. Ces avertissements n'ont pas empêché les builds et ne sont pas introduits par FIX-02.

## Intégrité

Les changements de code touchent uniquement `App.tsx`, `AnnualProgramPage.tsx`, `HomeView.tsx`, `GlobalNavigation.tsx`, `BottomPedagogicalNav.tsx` et le scénario Chromium. Aucun programme, média, audio, contrat pédagogique ou donnée persistée n'a été édité.
