/**
 * Pre-build pedagogical, application, language, discovery & resource verification CLI
 * (ALIF-CURRICULUM-02-FIX + SCHEMA-01 + RESOURCES-01 + IMPORT-01).
 *
 * Reuses the exact runtime discovery & validators (`discoverDefaultCurricula`,
 * `discoverCurriculumDirectory`, `validateCurriculum`, `validateConfigurationStack`,
 * `validateCurriculumActivitiesCompatibility` (including the number engine),
 * `validateAllPedagogicalResources`) with zero extra dependencies.
 *
 * Usage:
 *   npm run verify:curriculum
 *   npx tsx scripts/verify-curriculum.ts --levels-dir /tmp/test-levels
 *   npx tsx scripts/verify-curriculum.ts --fixture /tmp/invalid-curriculum.json
 *   npx tsx scripts/verify-curriculum.ts --app-fixture /tmp/invalid-app.json
 *   npx tsx scripts/verify-curriculum.ts --lang-fixture /tmp/invalid-lang.json
 *   npx tsx scripts/verify-curriculum.ts --resource-fixture alphabet=/tmp/invalid-alphabet.json
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_CURRICULUM_DISCOVERY,
  DEFAULT_SCHOOL_LEVEL_ID,
} from '../src/curriculum/curriculumRegistry';
import {
  discoverCurriculumDirectory,
  type CurriculumDiscoveryResult,
} from '../src/curriculum/curriculumDiscovery';
import { isSchoolLevelId, validateCurriculum } from '../src/curriculum/curriculumValidator';
import {
  DEFAULT_APPLICATION_CONFIG_SOURCE,
  DEFAULT_ARABIC_LANGUAGE_CONFIG_SOURCE,
  validateConfigurationStack,
} from '../src/curriculum/configValidator';
import { validateCurriculumActivitiesCompatibility } from '../src/curriculum/activityConfig';
import { annualTasks } from '../src/curriculum/annualPlan';
import { resolveCurriculumResources } from '../src/curriculum/curriculumResourceLoader';
import { type AudioManifest } from '../src/utils/audioInventory';
import {
  PEDAGOGICAL_RESOURCE_SCHEMA_VERSION,
  validateAllPedagogicalResources,
  type PedagogicalResourcesBundle,
} from '../src/curriculum/resourceValidator';
import {
  APPLICATION_CONFIG_SCHEMA_VERSION,
  CURRICULUM_SCHEMA_VERSION,
  LANGUAGE_CONFIG_SCHEMA_VERSION,
  type ValidatedCurriculum,
} from '../src/curriculum/types';
import rawAlphabet from '../src/curriculum/resources/ar/alphabet.json';
import rawWordChallenges from '../src/curriculum/resources/ar/word-challenges.json';
import rawTreasureStickers from '../src/curriculum/resources/ar/treasure-stickers.json';
import rawAnimalShapes from '../src/curriculum/resources/shared/animal-shapes.json';
import rawAnimalDrawingBank from '../src/curriculum/resources/ar/animal-drawing-bank.json';
import rawWordSlateBank from '../src/curriculum/resources/ar/word-slate-bank.json';
import rawNumbers from '../src/curriculum/resources/ar/numbers.json';
import rawAudioPhrases from '../src/curriculum/resources/instructions/fr/audio-phrases.json';

const ROOT_DIR = path.resolve(process.cwd());

const RESOURCE_FIXTURE_KEYS: Record<string, keyof PedagogicalResourcesBundle> = {
  alphabet: 'alphabet',
  'word-challenges': 'wordChallenges',
  'treasure-stickers': 'treasureStickers',
  'animal-shapes': 'animalShapes',
  'animal-drawing-bank': 'animalDrawingBank',
  'word-slate-bank': 'wordSlateBank',
  numbers: 'numbers',
  'audio-phrases': 'audioPhrases',
};

function readFlagArg(argv: string[], flag: string, envKey?: string): string | null {
  const idx = argv.indexOf(flag);
  if (idx >= 0 && typeof argv[idx + 1] === 'string' && argv[idx + 1].trim().length > 0) {
    return argv[idx + 1].trim();
  }
  if (envKey) {
    const envVal = process.env[envKey];
    if (typeof envVal === 'string' && envVal.trim().length > 0) {
      return envVal.trim();
    }
  }
  return null;
}

function loadJsonFixtureOrExit(filePath: string, label: string): unknown {
  const resolvedPath = path.resolve(filePath);
  try {
    const rawText = fs.readFileSync(resolvedPath, 'utf8');
    return JSON.parse(rawText);
  } catch (err) {
    console.error(
      `[AlifCurriculum][verify] Impossible de lire la fixture ${label} "${resolvedPath}" : ${
        err instanceof Error ? err.message : String(err)
      }`
    );
    process.exit(1);
  }
}

function loadBaseAudioManifest(): AudioManifest {
  const manifestPath = path.resolve(ROOT_DIR, 'public/audio/manifest.json');
  try {
    const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as AudioManifest;
    if (!parsed || typeof parsed.entries !== 'object') {
      throw new Error('Champ "entries" manquant dans public/audio/manifest.json.');
    }
    return parsed;
  } catch (err) {
    console.error(
      `[AlifResources][verify] Impossible de lire "public/audio/manifest.json" : ${
        err instanceof Error ? err.message : String(err)
      }`
    );
    process.exit(1);
  }
}

function main(): void {
  const argv = process.argv.slice(2);
  const levelsDirOverride = readFlagArg(argv, '--levels-dir', 'ALIF_CURRICULUM_LEVELS_DIR');
  const curriculumFixturePath = readFlagArg(argv, '--fixture', 'ALIF_CURRICULUM_FIXTURE');
  const appFixturePath = readFlagArg(argv, '--app-fixture', 'ALIF_APP_CONFIG_FIXTURE');
  const langFixturePath = readFlagArg(argv, '--lang-fixture', 'ALIF_LANG_CONFIG_FIXTURE');
  const resourceFixtureSpec = readFlagArg(
    argv,
    '--resource-fixture',
    'ALIF_RESOURCE_FIXTURE'
  );

  let errorCount = 0;

  let discoveryResult: CurriculumDiscoveryResult | null = null;
  let sources: Record<string, unknown>;
  if (curriculumFixturePath) {
    sources = {
      [DEFAULT_SCHOOL_LEVEL_ID]: loadJsonFixtureOrExit(curriculumFixturePath, 'curriculum'),
    };
  } else if (levelsDirOverride) {
    discoveryResult = discoverCurriculumDirectory(path.resolve(levelsDirOverride));
    sources = { ...discoveryResult.sources };
  } else {
    discoveryResult = DEFAULT_CURRICULUM_DISCOVERY;
    sources = { ...discoveryResult.sources };
  }

  // Block build immediately on any discovery issue (duplicates, bad directory, invalid JSON, mismatch)
  if (discoveryResult && discoveryResult.issues.length > 0) {
    errorCount += discoveryResult.issues.length;
    for (const issue of discoveryResult.issues) {
      console.error(
        `[AlifCurriculum][verify] discovery · file="${issue.sourcePath}" · ${issue.code} : ${issue.message}`
      );
    }
  }

  const rawAppConfig = appFixturePath
    ? loadJsonFixtureOrExit(appFixturePath, 'application')
    : DEFAULT_APPLICATION_CONFIG_SOURCE;

  const rawLangConfig = langFixturePath
    ? loadJsonFixtureOrExit(langFixturePath, 'language')
    : DEFAULT_ARABIC_LANGUAGE_CONFIG_SOURCE;

  const resourceBundle: PedagogicalResourcesBundle = {
    alphabet: rawAlphabet,
    wordChallenges: rawWordChallenges,
    treasureStickers: rawTreasureStickers,
    animalShapes: rawAnimalShapes,
    animalDrawingBank: rawAnimalDrawingBank,
    wordSlateBank: rawWordSlateBank,
    numbers: rawNumbers,
    audioPhrases: rawAudioPhrases,
  };

  if (resourceFixtureSpec) {
    const eqIndex = resourceFixtureSpec.indexOf('=');
    if (eqIndex <= 0) {
      console.error(
        `[AlifResources][verify] Format --resource-fixture invalide "${resourceFixtureSpec}" (attendu <kind>=<path>).`
      );
      process.exit(1);
    }
    const kind = resourceFixtureSpec.slice(0, eqIndex).trim();
    const fixtureFile = resourceFixtureSpec.slice(eqIndex + 1).trim();
    const bundleKey = RESOURCE_FIXTURE_KEYS[kind];
    if (!bundleKey) {
      console.error(
        `[AlifResources][verify] Type de ressource inconnu "${kind}". Attendus : ${Object.keys(
          RESOURCE_FIXTURE_KEYS
        ).join(', ')}.`
      );
      process.exit(1);
    }
    resourceBundle[bundleKey] = loadJsonFixtureOrExit(fixtureFile, `resource:${kind}`);
  }

  const validatedCurricula: ValidatedCurriculum[] = [];
  let default1pValidActive = false;

  for (const [registryKey, rawPayload] of Object.entries(sources)) {
    if (!isSchoolLevelId(registryKey)) {
      errorCount += 1;
      console.error(
        `[AlifCurriculum][verify] programme="${registryKey}" · path="$" · INVALID_LEVEL_ID : Clé de registre non reconnue (attendu 1P..8P).`
      );
      continue;
    }

    const result = validateCurriculum(rawPayload);
    if (!result.valid) {
      errorCount += result.issues.length;
      for (const issue of result.issues) {
        console.error(
          `[AlifCurriculum][verify] programme="${registryKey}" · path="${issue.path}" · ${issue.code} : ${issue.message}`
        );
      }
      continue;
    }

    if (result.curriculum.metadata.id !== registryKey) {
      errorCount += 1;
      console.error(
        `[AlifCurriculum][verify] programme="${registryKey}" · path="$.metadata.id" · INVALID_LEVEL_ID : La clé "${registryKey}" ne correspond pas à metadata.id "${result.curriculum.metadata.id}".`
      );
      continue;
    }

    const baseAudioManifestForCheck = loadBaseAudioManifest();
    const resolvedResources = resolveCurriculumResources(
      result.curriculum,
      baseAudioManifestForCheck
    );

    if (resolvedResources.packValidationIssues.length > 0) {
      errorCount += resolvedResources.packValidationIssues.length;
      for (const issue of resolvedResources.packValidationIssues) {
        console.error(
          `[AlifCurriculum][verify] programme="${registryKey}" · pack="${issue.packRef}" · subject="${issue.subjectId}" · ${issue.code} : ${issue.message}`
        );
      }
      continue;
    }

    // Verify physical existence of every SVG & extra MP3 referenced by declared curriculum packs
    let packAssetMissing = false;
    for (const word of resolvedResources.completePackWords) {
      if (word.visual.type === 'shared-svg') {
        const svgDiskPath = path.resolve(ROOT_DIR, 'public', word.visual.svgPath);
        if (!fs.existsSync(svgDiskPath)) {
          errorCount += 1;
          packAssetMissing = true;
          console.error(
            `[AlifCurriculum][verify] programme="${registryKey}" · asset="public/${word.visual.svgPath}" · MISSING_PACK_SVG : Illustration SVG partagée introuvable sur disque.`
          );
        }
      }
    }
    for (const extraManifestRef of resolvedResources.audioManifestPackRefs) {
      const absManifest = path.resolve(ROOT_DIR, extraManifestRef);
      if (fs.existsSync(absManifest)) {
        try {
          const parsedExtra = JSON.parse(fs.readFileSync(absManifest, 'utf8')) as {
            entries?: Record<string, { file?: string }>;
          };
          for (const [k, entry] of Object.entries(parsedExtra.entries ?? {})) {
            const relFile = entry?.file || (entry as { path?: string })?.path;
            if (!relFile || !fs.existsSync(path.resolve(ROOT_DIR, 'public', relFile))) {
              errorCount += 1;
              packAssetMissing = true;
              console.error(
                `[AlifCurriculum][verify] programme="${registryKey}" · manifest="${extraManifestRef}" · key="${k}" · MISSING_PACK_AUDIO : Fichier MP3 introuvable sur disque ("public/${relFile ?? ''}").`
              );
            }
          }
        } catch (err) {
          errorCount += 1;
          packAssetMissing = true;
          console.error(
            `[AlifCurriculum][verify] programme="${registryKey}" · manifest="${extraManifestRef}" · INVALID_PACK_MANIFEST : ${
              err instanceof Error ? err.message : String(err)
            }`
          );
        }
      }
    }
    if (packAssetMissing) {
      continue;
    }

    if (result.curriculum.annualPlan) {
      const plan = result.curriculum.annualPlan;
      for (const { id, audioId } of [
        ...annualTasks(plan).map((task) => ({ id: task.id, audioId: task.listening?.audioId })),
        ...(plan.supports ?? []),
      ]) {
        if (!audioId) continue;
        const audio = resolvedResources.audioCatalog.resolve(audioId);
        if (audio?.language !== 'ar' || !fs.existsSync(path.resolve(ROOT_DIR, 'public', audio.path))) {
          errorCount += 1;
          console.error(`[AlifCurriculum][verify] programme="${registryKey}" · élément="${id}" · MISSING_ANNUAL_AUDIO : ${audioId}`);
        }
      }
      for (const support of plan.supports ?? []) {
        if (support.illustration && !fs.existsSync(path.resolve(ROOT_DIR, 'public', support.illustration.path))) {
          errorCount += 1;
          console.error(`[AlifCurriculum][verify] programme="${registryKey}" · support="${support.id}" · MISSING_ANNUAL_ILLUSTRATION : ${support.illustration.path}`);
        }
      }
    }

    const activitiesValidation = validateCurriculumActivitiesCompatibility(
      result.curriculum,
      resolvedResources.lexicalCatalog,
      { resources: resolvedResources }
    );
    if (!activitiesValidation.valid) {
      errorCount += activitiesValidation.issues.length;
      for (const issue of activitiesValidation.issues) {
        console.error(
          `[AlifCurriculum][verify] programme="${registryKey}" · activity="${issue.activityId}" · scope="${issue.scope}" · path="${issue.path}" · ${issue.code} : ${issue.message}`
        );
      }
      continue;
    }

    validatedCurricula.push(result.curriculum);
    if (
      registryKey === DEFAULT_SCHOOL_LEVEL_ID &&
      result.curriculum.metadata.status === 'active'
    ) {
      default1pValidActive = true;
    }
  }

  if (!default1pValidActive) {
    errorCount += 1;
    console.error(
      `[AlifCurriculum][verify] programme="${DEFAULT_SCHOOL_LEVEL_ID}" · path="$" · INVALID_STATUS : Le programme par défaut 1P doit être enregistré, valide et actif.`
    );
  }

  // Validate ApplicationConfig + LanguageConfig + cross-config coherence & real capability support
  const fileExists = (relPath: string): boolean => fs.existsSync(path.resolve(ROOT_DIR, relPath));

  const stackResult = validateConfigurationStack({
    application: rawAppConfig,
    language: rawLangConfig,
    curricula: validatedCurricula,
    options: { fileExists },
  });

  if (!stackResult.valid) {
    errorCount += stackResult.issues.length;
    for (const issue of stackResult.issues) {
      console.error(
        `[AlifCurriculum][verify] target="${issue.target}" · scope="${issue.scope}" · path="${issue.path}" · ${issue.code} : ${issue.message}`
      );
    }
  }

  // Validate all 8 externalized pedagogical JSON resources + cross-references + audio presence
  const baseAudioManifest = loadBaseAudioManifest();
  const manifestEntries = baseAudioManifest.entries;
  const resourcesResult = validateAllPedagogicalResources(resourceBundle, {
    expectedTaughtLanguageId: stackResult.valid ? stackResult.data.language.id : 'ar',
    expectedInstructionLanguageId: stackResult.valid
      ? stackResult.data.application.instructionLanguageId
      : 'fr',
    fileExists,
    hasManifestKey: (manifestKey) => {
      const entry = manifestEntries[manifestKey];
      if (!entry || typeof entry.file !== 'string' || entry.file.length === 0) {
        return false;
      }
      return fileExists(`public/${entry.file}`);
    },
  });

  if (!resourcesResult.valid) {
    errorCount += resourcesResult.issues.length;
    for (const issue of resourcesResult.issues) {
      console.error(
        `[AlifResources][verify] resource="${issue.resource}" · path="${issue.path}" · ${issue.code} : ${issue.message}`
      );
    }
  }

  if (errorCount > 0) {
    console.error(
      `[AlifCurriculum][verify] ÉCHEC : ${errorCount} erreur(s) détectée(s) (schémas attendus app=v${APPLICATION_CONFIG_SCHEMA_VERSION}, lang=v${LANGUAGE_CONFIG_SCHEMA_VERSION}, curriculum=v${CURRICULUM_SCHEMA_VERSION}, resources=v${PEDAGOGICAL_RESOURCE_SCHEMA_VERSION}).`
    );
    process.exit(1);
  }

  const appData = stackResult.valid ? stackResult.data.application : null;
  const langData = stackResult.valid ? stackResult.data.language : null;
  const resData = resourcesResult.valid ? resourcesResult.data : null;
  const discoveredLevels = validatedCurricula.map((c) => c.metadata.id).join(', ');
  console.log(
    `[AlifCurriculum][verify] OK : app="${appData?.appId}" (v${APPLICATION_CONFIG_SCHEMA_VERSION}), langue="${langData?.id}"/${langData?.writingDirection} (v${LANGUAGE_CONFIG_SCHEMA_VERSION}), ${validatedCurricula.length} programme(s) auto-découvert(s) [${discoveredLevels}] (v${CURRICULUM_SCHEMA_VERSION}, défaut ${DEFAULT_SCHOOL_LEVEL_ID} actif), 8 ressources pédagogiques JSON validées (v${PEDAGOGICAL_RESOURCE_SCHEMA_VERSION} : ${resData?.alphabet.letters.length} lettres, ${resData?.animalDrawingBank.items.length} animaux, ${resData?.wordSlateBank.items.length} mots d'ardoise, ${resData?.wordChallenges.items.length} défis, ${resData?.treasureStickers.items.length} autocollants, ${Object.keys(resData?.animalShapes.shapes ?? {}).length} formes SVG, ${resData?.numbers.numbers.length} nombres, ${resData?.audioPhrases.phrases.length} phrases FR).`
  );
}

main();
