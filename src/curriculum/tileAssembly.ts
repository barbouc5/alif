export function matchesTileSequence(placed: readonly string[], expected: readonly string[]): boolean {
  return placed.length === expected.length && placed.every((tile, index) => tile === expected[index]);
}
