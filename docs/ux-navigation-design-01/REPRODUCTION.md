# Consulter ou reproduire les contrôles

## Consultation hors ligne

Ouvrir [ALIF-NAVIGATION.html](ALIF-NAVIGATION.html) directement. Le [comparateur](index.html) et le [diaporama](demonstrations.html) utilisent les images du dossier extrait. Aucun serveur, paquet ou accès à la production n’est nécessaire pour la consultation. Les essais n’ont pas vocation à accueillir des informations personnelles. Le stockage de fichiers locaux dépend du navigateur. Si le stockage est refusé, la session reste utilisable sans garantie de reprise après rechargement.

## Origine des images

- `captures` conserve 22 vues de référence de l’exécution précédente et 145 nouvelles vues de la maquette en dossier. A correspond à la bibliothèque 3P, B au programme 6P, C aux mots 2P, D à la collection 6P, E à la variante 1P.
- `preuves` contient les 55 nouvelles captures d’audit Web et les résultats des tests des sources de référence. Les captures d’application ont été prises depuis un profil neuf sur le bundle déjà disponible.
- `essais` regroupe les 86 PNG du fichier autonome sur onze tailles. Le numéro indique la même scène à travers les tailles. Les profils parcourus après le premier essai peuvent afficher les progrès et la reprise déjà obtenus.
- `comparaison` contient le démarrage original en erreur, les quatre rendus HTML du pilote après isolation du script et la vue du comparateur. Les PNG du pilote ont été consultés à leur emplacement initial. Ils ne sont pas présentés comme des captures de notre prototype.
- Les extraits historiques `prototype/1p-*.png` et `prototype/2p-word-builder.png` sont conservés pour la traçabilité. Les interactions utilisent le modèle de données et les médias du dossier media.

## Reproduction technique facultative

Environnement de mesure, Node 22.23.5, Chrome 158.0.8127.108 et playwright-core 1.66.0. Exécuter depuis `docs/ux-navigation-design-01` dans le worktree avec ses dépendances existantes, de préférence sur une copie car les scripts de capture remplacent leurs sorties documentaires. Le ZIP suffit pour la consultation. La reproduction des extractions dépend des sources du dépôt. Le répertoire `ALIF_BROWSER_WORK_DIR` contient `node_modules/playwright-core` et sert à créer des profils temporaires. `ALIF_CHROMIUM` permet de préciser le navigateur.

```powershell
$env:ALIF_BROWSER_WORK_DIR = 'D:\Temp\alif-nav01'
$env:ALIF_CHROMIUM = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
node reference.mjs 'D:\dev\IA\alif-curriculum-work\ux-navigation-design-01\references'
node audit-panels.mjs
node --import tsx generate.mjs
node autonome.mjs
node qualify.mjs
node coverage.mjs
node recette.mjs ALIF-NAVIGATION.html
node controle-livraison.mjs
```

Le premier script consigne l’erreur du HTML pilote avant de parcourir le script isolé. Le script d’audit nécessite le bundle Web existant. Les observations initiales déjà produites par `before.mjs` ont été réutilisées. Les deux générateurs écrivent le modèle, les index et les fichiers du prototype uniquement. Ils ne régénèrent aucun média. Le navigateur de test bloque les requêtes externes. Le test de livraison accepte aussi un dossier extrait en argument et vérifie chaque lien documentaire local ainsi que les vues des deux galeries.

Les suites source ont été lancées à la racine via `node --import tsx scripts/verify-curriculum.ts`, `node --import tsx scripts/test-navigation-hierarchy.ts`, `node --import tsx scripts/test-navigation-unification.ts` et `node node_modules/typescript/bin/tsc --project tsconfig.json --noEmit`. Aucune commande de build de l’application n’est nécessaire.
