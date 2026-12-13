import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const ifPresent = process.argv.includes('--if-present');
const androidJavaRoot = path.join(rootDir, 'android', 'app', 'src', 'main', 'java');

if (!fs.existsSync(androidJavaRoot)) {
  if (ifPresent) process.exit(0);
  console.error(`❌ Dossier Android introuvable : ${androidJavaRoot}`);
  console.error('   Exécutez d’abord "npx cap add android" (ou vérifiez votre dossier android/).');
  process.exit(1);
}

function findMainActivity(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findMainActivity(fullPath);
      if (found) return found;
    } else if (entry.name === 'MainActivity.java' || entry.name === 'MainActivity.kt') {
      return fullPath;
    }
  }
  return null;
}

const mainActivityPath = findMainActivity(androidJavaRoot);
if (!mainActivityPath) {
  if (ifPresent) process.exit(0);
  console.error(`❌ MainActivity.java / MainActivity.kt introuvable dans ${androidJavaRoot}`);
  process.exit(1);
}

const mainActivityDir = path.dirname(mainActivityPath);
const isKotlin = mainActivityPath.endsWith('.kt');
const mainContent = fs.readFileSync(mainActivityPath, 'utf8');

const packageMatch = mainContent.match(/^\s*package\s+([a-zA-Z0-9_.]+)\s*;?/m);
if (!packageMatch) {
  console.error(`❌ Impossible de détecter le package dans ${mainActivityPath}`);
  process.exit(1);
}
const packageName = packageMatch[1];

// 1. Écrire le plugin natif Capacitor AlifExitPlugin.java (compatible Java & Kotlin, sans dépendance npm externe)
const pluginPath = path.join(mainActivityDir, 'AlifExitPlugin.java');
const pluginSource = `package ${packageName};

import android.app.Activity;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.Process;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "AlifExit")
public class AlifExitPlugin extends Plugin {
    @PluginMethod
    public void exitApp(PluginCall call) {
        call.resolve();
        final Activity activity = getActivity();
        if (activity == null) {
            return;
        }
        activity.runOnUiThread(() -> {
            try {
                activity.finishAffinity();
            } catch (Throwable ignored) {
            }
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    activity.finishAndRemoveTask();
                } else {
                    activity.finish();
                }
            } catch (Throwable ignored) {
            }
            try {
                activity.moveTaskToBack(true);
            } catch (Throwable ignored) {
            }
            new Handler(Looper.getMainLooper()).postDelayed(() -> {
                Process.killProcess(Process.myPid());
            }, 180);
        });
    }
}
`;

if (!fs.existsSync(pluginPath) || fs.readFileSync(pluginPath, 'utf8') !== pluginSource) {
  fs.writeFileSync(pluginPath, pluginSource, 'utf8');
}

// 2. Enregistrer AlifExitPlugin dans MainActivity avant super.onCreate(savedInstanceState)
const alreadyRegistered =
  mainContent.includes('registerPlugin(AlifExitPlugin.class)') ||
  mainContent.includes('registerPlugin(AlifExitPlugin::class.java)');

if (!alreadyRegistered) {
  let updated = mainContent;

  if (!isKotlin) {
    // Java MainActivity
    if (/super\.onCreate\s*\(\s*savedInstanceState\s*\)\s*;/.test(updated)) {
      updated = updated.replace(
        /super\.onCreate\s*\(\s*savedInstanceState\s*\)\s*;/,
        'registerPlugin(AlifExitPlugin.class);\n        super.onCreate(savedInstanceState);'
      );
    } else if (/public\s+class\s+MainActivity\s+extends\s+BridgeActivity\s*\{\s*\}/.test(updated)) {
      updated = updated.replace(
        /public\s+class\s+MainActivity\s+extends\s+BridgeActivity\s*\{\s*\}/,
        `public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(AlifExitPlugin.class);
        super.onCreate(savedInstanceState);
    }
}`
      );
    } else if (/public\s+class\s+MainActivity\s+extends\s+BridgeActivity\s*\{/.test(updated)) {
      updated = updated.replace(
        /public\s+class\s+MainActivity\s+extends\s+BridgeActivity\s*\{/,
        `public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(AlifExitPlugin.class);
        super.onCreate(savedInstanceState);
    }`
      );
    } else {
      console.warn(
        `⚠️ Impossible d'injecter automatiquement registerPlugin(AlifExitPlugin.class) dans ${mainActivityPath}. Ajoutez-le avant super.onCreate(savedInstanceState).`
      );
    }
  } else {
    // Kotlin MainActivity
    if (/super\.onCreate\s*\(\s*savedInstanceState\s*\)/.test(updated)) {
      updated = updated.replace(
        /super\.onCreate\s*\(\s*savedInstanceState\s*\)/,
        'registerPlugin(AlifExitPlugin::class.java)\n        super.onCreate(savedInstanceState)'
      );
    } else if (/class\s+MainActivity\s*:\s*BridgeActivity\s*\(\s*\)\s*(\{\s*\})?/.test(updated)) {
      updated = updated.replace(
        /class\s+MainActivity\s*:\s*BridgeActivity\s*\(\s*\)\s*(\{\s*\})?/,
        `class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: android.os.Bundle?) {
        registerPlugin(AlifExitPlugin::class.java)
        super.onCreate(savedInstanceState)
    }
}`
      );
    } else {
      console.warn(
        `⚠️ Impossible d'injecter automatiquement registerPlugin(AlifExitPlugin::class.java) dans ${mainActivityPath}.`
      );
    }
  }

  if (updated !== mainContent) {
    fs.writeFileSync(mainActivityPath, updated, 'utf8');
    console.log(`✅ Plugin natif AlifExit enregistré dans ${path.relative(rootDir, mainActivityPath)}`);
  }
} else {
  console.log(`✅ Plugin natif AlifExit déjà enregistré dans ${path.relative(rootDir, mainActivityPath)}`);
}

console.log(`✅ Fichier natif généré : ${path.relative(rootDir, pluginPath)}`);
