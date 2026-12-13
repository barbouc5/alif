export const DEFAULT_SUPERVISOR_PREFERENCES = {
  enabled: true,
  text: true,
  audio: true,
  animated: true,
  congratulations: true,
  encouragements: true,
  instructions: true,
  assistance: true,
  compact: false,
};

export type SupervisorPreferences = typeof DEFAULT_SUPERVISOR_PREFERENCES;
export type SupervisorPreference = keyof SupervisorPreferences;

export const supervisorPreferenceKeys = Object.keys(DEFAULT_SUPERVISOR_PREFERENCES) as SupervisorPreference[];

export function readSupervisorPreferences(value: unknown): SupervisorPreferences {
  const result = { ...DEFAULT_SUPERVISOR_PREFERENCES };
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const values = value as Record<string, unknown>;
    for (const key of supervisorPreferenceKeys) {
      const option = values[key];
      if (typeof option === 'boolean') result[key] = option;
    }
  }
  return result;
}
