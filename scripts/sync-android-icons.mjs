import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const ifPresent = process.argv.includes('--if-present');
const sourceResDir = path.join(rootDir, 'resources', 'android-res');
const targetResDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'res');
const manifestPath = path.join(rootDir, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');

if (!fs.existsSync(sourceResDir)) {
  if (ifPresent) process.exit(0);
  console.error(`❌ Dossier source introuvable : ${sourceResDir}`);
  process.exit(1);
}

if (!fs.existsSync(targetResDir)) {
  if (ifPresent) process.exit(0);
  console.error(`❌ Dossier Android introuvable : ${targetResDir}`);
  console.error('   Exécutez d’abord "npx cap add android" (ou vérifiez votre dossier android/).');
  process.exit(1);
}

// 1. Nettoyer TOUS les anciens fichiers d'icône par défaut (mipmap-* et drawable-*, PNG/WEBP/XML)
//    afin qu'Android 8+/9 (Fire OS 7) ne puisse jamais retomber sur l'icône Capacitor par défaut.
let removedCount = 0;
const launcherFilePattern = /^ic_launcher(?:_round|_foreground|_background|_monochrome)?\.(?:png|webp|xml)$/i;

for (const entry of fs.readdirSync(targetResDir, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  if (!/^(?:mipmap|drawable)(?:-|$)/i.test(entry.name)) continue;

  const subDir = path.join(targetResDir, entry.name);
  for (const fileEntry of fs.readdirSync(subDir, { withFileTypes: true })) {
    if (!fileEntry.isFile()) continue;
    if (launcherFilePattern.test(fileEntry.name)) {
      fs.unlinkSync(path.join(subDir, fileEntry.name));
      removedCount++;
    }
  }
}

// 2. Copier toutes les icônes Alif & MBA (raster PNG mdpi..xxxhdpi + adaptive icons API 26+)
let copiedCount = 0;
function copyRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
      copiedCount++;
    }
  }
}

copyRecursive(sourceResDir, targetResDir);
console.log(
  `✅ ${copiedCount} fichiers d'icônes Alif & MBA synchronisés dans android/app/src/main/res/ (${removedCount} anciens fichiers remplacés).`
);

// 3. Vérifier AndroidManifest.xml (et s'assurer qu'il pointe bien sur @mipmap/ic_launcher)
if (fs.existsSync(manifestPath)) {
  const manifestContent = fs.readFileSync(manifestPath, 'utf8');
  const hasIcon = /android:icon="@mipmap\/ic_launcher"/.test(manifestContent);
  const hasRoundIcon = /android:roundIcon="@mipmap\/ic_launcher_round"/.test(manifestContent);
  if (hasIcon && hasRoundIcon) {
    console.log('✅ AndroidManifest.xml pointe bien vers @mipmap/ic_launcher et @mipmap/ic_launcher_round.');
  } else {
    console.warn('⚠️ Vérifiez dans android/app/src/main/AndroidManifest.xml que <application> contient :');
    console.warn('   android:icon="@mipmap/ic_launcher"');
    console.warn('   android:roundIcon="@mipmap/ic_launcher_round"');
  }
}
