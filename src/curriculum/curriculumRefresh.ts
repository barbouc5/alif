import { buildCurriculumEnrichmentContext, resolveToolInstanceConfig } from './activityConfig';
import type { CurriculumResourceBundle } from './curriculumResourceLoader';
import type { ValidatedCurriculum } from './types';
import type { CurriculumRefreshCandidate } from '../utils/dynamicEnrichmentService';

/** A letter belongs to the first eligible activity in curriculum order. */
export function resolveCurriculumRefreshCandidates(
  curriculum: ValidatedCurriculum,
  resources: CurriculumResourceBundle,
): CurriculumRefreshCandidate[] {
  if (!curriculum.enrichmentPolicy?.sessionRefreshLetters) return [];
  const candidates = new Map<string, CurriculumRefreshCandidate>();
  for (const activity of curriculum.activities) {
    if (!activity.enabled || !activity.usesDynamicEnrichment || !activity.consumesDynamicCache) continue;
    const resolved = resolveToolInstanceConfig(curriculum, activity.id, { resources });
    if (!resolved.ok || !('letters' in resolved.config) || !('usesDynamicEnrichment' in resolved.config)) continue;
    const config = resolved.config;
    const curriculumContext = buildCurriculumEnrichmentContext(curriculum, {
      activityId: activity.id,
      difficultyId: activity.defaultDifficultyId,
      ...('minWordLetters' in config && 'maxWordLetters' in config ? {
        minWordLetters: config.minWordLetters,
        maxWordLetters: config.maxWordLetters,
      } : {}),
    });
    for (const letter of config.letters) {
      if (!candidates.has(letter.id)) candidates.set(letter.id, { letter, curriculumContext });
    }
  }
  return [...candidates.values()];
}
