/**
 * Pre-build pedagogical curriculum verification CLI (ALIF-CURRICULUM-02-FIX).
 *
 * Reuses the exact runtime validator (`validateCurriculum`) and registered sources
 * (`DEFAULT_CURRICULUM_SOURCES`) with zero extra dependencies.
 *
 * Usage:
 *   npm run verify:curriculum
 *   npx tsx scripts/verify-curriculum.ts --fixture /tmp/invalid-curriculum.json
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_CURRICULUM_SOURCES,
  DEFAULT_SCHOOL_LEVEL_ID,
} from '../src/curriculum/curriculumRegistry';
import { isSchoolLevelId, validateCurriculum } from '../src/curriculum/curriculumValidator';
import { validateCurriculumActivitiesCompatibility } from '../src/curriculum/activityConfig';
import { validateNumbersActivityConfig } from '../src/curriculum/numbersConfig';
import { CURRICULUM_SCHEMA_VERSION } from '../src/curriculum/types';

function readFixtureArg(argv: string[]): string | null {
  const idx = argv.indexOf('--fixture');
  if (idx >= 0 && typeof argv[idx + 1] === 'string' && argv[idx + 1].trim().length > 0) {
    return argv[idx + 1].trim();
  }
  const envFixture = process.env.ALIF_CURRICULUM_FIXTURE;
  if (typeof envFixture === 'string' && envFixture.trim().length > 0) {
    return envFixture.trim();
  }
  return null;
}

function main(): void {
  const fixturePath = readFixtureArg(process.argv.slice(2));
  let sources: Record<string, unknown>;

  if (fixturePath) {
    const resolvedPath = path.resolve(fixturePath);
    let parsed: unknown;
    try {
      const rawText = fs.readFileSync(resolvedPath, 'utf8');
      parsed = JSON.parse(rawText);
    } catch (err) {
      console.error(
        `[AlifCurriculum][verify] Impossible de lire la fixture JSON "${resolvedPath}" : ${
          err instanceof Error ? err.message : String(err)
        }`
      );
      process.exit(1);
    }
    sources = { [DEFAULT_SCHOOL_LEVEL_ID]: parsed };
  } else {
    sources = { ...DEFAULT_CURRICULUM_SOURCES };
  }

  let errorCount = 0;
  let validatedCount = 0;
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

    validatedCount += 1;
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

  if (errorCount > 0) {
    console.error(
      `[AlifCurriculum][verify] ÉCHEC : ${errorCount} erreur(s) détectée(s) (schéma attendu v${CURRICULUM_SCHEMA_VERSION}).`
    );
    process.exit(1);
  }

  console.log(
    `[AlifCurriculum][verify] OK : ${validatedCount} programme(s) validé(s) (schéma v${CURRICULUM_SCHEMA_VERSION}, défaut ${DEFAULT_SCHOOL_LEVEL_ID} actif).`
  );
}

main();
