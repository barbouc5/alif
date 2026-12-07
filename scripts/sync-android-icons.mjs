import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const sourceResDir = path.join(rootDir, 'resources', 'android-res');
const targetResDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'res');
const manifestPath = path.join(rootDir, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');

if (!fs.existsSync(sourceResDir)) {
  console.error(`❌ Dossier source introuvable : ${sourceResDir}`);
  process.exit(1);
}

if (!fs.existsSync(targetResDir)) {
  console.error(`❌ Dossier Android introuvable : ${targetResDir}`);
  console.error('   Exécutez d’abord "npx cap add android" (ou vérifiez votre dossier android/).');
  process.exit(1);
}

// 1. Supprimer les anciens vecteurs/webp Capacitor par défaut qui prennent le dessus sur Android 8+ (API 26+)
const conflictingRelativePaths = [
  'drawable/ic_launcher_foreground.xml',
  'drawable-v24/ic_launcher_foreground.xml',
  'mipmap-mdpi/ic_launcher.webp',
  'mipmap-mdpi/ic_launcher_round.webp',
  'mipmap-hdpi/ic_launcher.webp',
  'mipmap-hdpi/ic_launcher_round.webp',
  'mipmap-xhdpi/ic_launcher.webp',
  'mipmap-xhdpi/ic_launcher_round.webp',
  'mipmap-xxhdpi/ic_launcher.webp',
  'mipmap-xxhdpi/ic_launcher_round.webp',
  'mipmap-xxxhdpi/ic_launcher.webp',
  'mipmap-xxxhdpi/ic_launcher_round.webp',
];

let removedCount = 0;
for (const relPath of conflictingRelativePaths) {
  const fullPath = path.join(targetResDir, relPath);
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
    removedCount++;
    console.log(`🧹 Supprimé (ancien modèle par défaut) : res/${relPath}`);
  }
}

// 2. Copier toutes les icônes Alif & MBA (mdpi..xxxhdpi + adaptive icons API 26+)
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
console.log(`✅ ${copiedCount} fichiers d'icônes Alif & MBA copiés dans android/app/src/main/res/ (${removedCount} anciens fichiers nettoyés).`);

// 3. Vérifier AndroidManifest.xml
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
