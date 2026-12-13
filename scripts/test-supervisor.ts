import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readSupervisorPreferences } from '../src/context/supervisorPreferences';
import { createDefaultStoredProgressV2, validateStoredProgressV2 } from '../src/context/progressStorage';
import { allowsIntervention, exerciseScope } from '../src/components/ui/SupervisorContext';
import { buildActivePedagogicalContext } from '../src/curriculum/tutorConsultationService';
import { curriculumManager } from '../src/curriculum/curriculumRegistry';

test('les anciennes données de progression chargent les réglages par défaut sans migration destructive', () => {
  const baseline = createDefaultStoredProgressV2();
  const validated = validateStoredProgressV2(baseline);
  assert.ok(validated.valid);
  assert.deepEqual(validated.data, baseline);
  const options = readSupervisorPreferences(validated.data.supervisor);
  assert.equal(options.enabled, true);
  assert.equal(options.compact, false);
  assert.equal(readSupervisorPreferences({ audio: false, text: 'false' }).text, true);
});

test('chaque famille d’intervention suit la préférence correspondante', () => {
  const options = readSupervisorPreferences({ congratulations: false, encouragements: true, instructions: false, assistance: true });
  assert.equal(allowsIntervention(options, 'success'), false);
  assert.equal(allowsIntervention(options, 'encouragement'), true);
  assert.equal(allowsIntervention(options, 'instruction'), false);
  assert.equal(allowsIntervention(options, 'assistance'), true);
  assert.equal(allowsIntervention({ ...options, enabled: false }, 'result'), false);
});

test('le résultat seul garde le même exercice, la navigation invalide un ancien message', () => {
  const program = curriculumManager.getActiveCurriculum();
  const current = buildActivePedagogicalContext(program, 'numbers', { difficultyId: 'level-10', resourceId: 'num:2', interaction: 'learn' });
  assert.ok(current);
  const key = exerciseScope(current);
  assert.equal(exerciseScope({ ...current, outcome: 'correct' }), key);
  assert.notEqual(exerciseScope({ ...current, resourceId: 'num:3' }), key);
  assert.notEqual(exerciseScope({ ...current, interaction: 'count' }), key);
  assert.notEqual(exerciseScope({ ...current, difficultyId: 'level-20' }), key);
  assert.notEqual(exerciseScope({ ...current, schoolLevelId: '2P' }), key);
});
