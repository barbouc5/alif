/**
 * Pre-build pedagogical & application configuration verification CLI
 * (ALIF-CURRICULUM-02-FIX + ALIF-CURRICULUM-SCHEMA-01).
 *
 * Reuses the exact runtime validators (`validateCurriculum`, `validateConfigurationStack`,
 * `validateNumbersActivityConfig`, `validateCurriculumActivitiesCompatibility`) and registered
 * sources with zero extra dependencies.
 *
 * Usage:
 *   npm run verify:curriculum
 *   npx tsx scripts/verify-curriculum.ts --fixture /tmp/invalid-curriculum.json
 *   npx tsx scripts/verify-curriculum.ts --app-fixture /tmp/invalid-app.json
 *   npx tsx scripts/verify-curriculum.ts --lang-fixture /tmp/invalid-lang.json
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_CURRICULUM_SOURCES,
  DEFAULT_SCHOOL_LEVEL_ID,
} from '../src/curriculum/curriculumRegistry';
import { isSchoolLevelId, validateCurriculum } from '../src/curriculum/curriculumValidator';
import {
  DEFAULT_APPLICATION_CONFIG_SOURCE,
  DEFAULT_ARABIC_LANGUAGE_CONFIG_SOURCE,
  validateConfigurationStack,
} from '../src/curriculum/configValidator';
import { validateCurriculumActivitiesCompatibility } from '../src/curriculum/activityConfig';
import { validateNumbersActivityConfig } from '../src/curriculum/numbersConfig';
import {
  APPLICATION_CONFIG_SCHEMA_VERSION,
  CURRICULUM_SCHEMA_VERSION,
  LANGUAGE_CONFIG_SCHEMA_VERSION,
  type ValidatedCurriculum,
} from '../src/curriculum/types';

const ROOT_DIR = path.resolve(process.cwd());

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

function main(): void {
  const argv = process.argv.slice(2);
  const curriculumFixturePath = readFlagArg(argv, '--fixture', 'ALIF_CURRICULUM_FIXTURE');
  const appFixturePath = readFlagArg(argv, '--app-fixture', 'ALIF_APP_CONFIG_FIXTURE');
  const langFixturePath = readFlagArg(argv, '--lang-fixture', 'ALIF_LANG_CONFIG_FIXTURE');

  const sources: Record<string, unknown> = curriculumFixturePath
    ? { [DEFAULT_SCHOOL_LEVEL_ID]: loadJsonFixtureOrExit(curriculumFixturePath, 'curriculum') }
    : { ...DEFAULT_CURRICULUM_SOURCES };

  const rawAppConfig = appFixturePath
    ? loadJsonFixtureOrExit(appFixturePath, 'application')
    : DEFAULT_APPLICATION_CONFIG_SOURCE;

  const rawLangConfig = langFixturePath
    ? loadJsonFixtureOrExit(langFixturePath, 'language')
    : DEFAULT_ARABIC_LANGUAGE_CONFIG_SOURCE;

  let errorCount = 0;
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

    const numbersActivity = result.curriculum.activities.find((a) => a.id === 'numbers');
    if (numbersActivity && numbersActivity.enabled) {
      const numbersValidation = validateNumbersActivityConfig(numbersActivity);
      if (!numbersValidation.valid) {
        errorCount += numbersValidation.issues.length;
        for (const issue of numbersValidation.issues) {
          console.error(
            `[AlifCurriculum][verify] programme="${registryKey}" · scope="${issue.scope}" · path="${issue.path}" · ${issue.code} : ${issue.message}`
          );
        }
        continue;
      }
    }

    const activitiesValidation = validateCurriculumActivitiesCompatibility(result.curriculum);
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
  const stackResult = validateConfigurationStack({
    application: rawAppConfig,
    language: rawLangConfig,
    curricula: validatedCurricula,
    options: {
      fileExists: (relPath) => fs.existsSync(path.resolve(ROOT_DIR, relPath)),
    },
  });

  if (!stackResult.valid) {
    errorCount += stackResult.issues.length;
    for (const issue of stackResult.issues) {
      console.error(
        `[AlifCurriculum][verify] target="${issue.target}" · scope="${issue.scope}" · path="${issue.path}" · ${issue.code} : ${issue.message}`
      );
    }
  }

  if (errorCount > 0) {
    console.error(
      `[AlifCurriculum][verify] ÉCHEC : ${errorCount} erreur(s) détectée(s) (schémas attendus app=v${APPLICATION_CONFIG_SCHEMA_VERSION}, lang=v${LANGUAGE_CONFIG_SCHEMA_VERSION}, curriculum=v${CURRICULUM_SCHEMA_VERSION}).`
    );
    process.exit(1);
  }

  const appData = stackResult.valid ? stackResult.data.application : null;
  const langData = stackResult.valid ? stackResult.data.language : null;
  console.log(
    `[AlifCurriculum][verify] OK : app="${appData?.appId}" (v${APPLICATION_CONFIG_SCHEMA_VERSION}), langue="${langData?.id}"/${langData?.writingDirection} (v${LANGUAGE_CONFIG_SCHEMA_VERSION}), ${validatedCurricula.length} programme(s) validé(s) (v${CURRICULUM_SCHEMA_VERSION}, défaut ${DEFAULT_SCHOOL_LEVEL_ID} actif).`
  );
}

main();
