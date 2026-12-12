export function orderIdsForLocking(ids: readonly string[]): string[] {
  return [...new Set(ids)].sort(compareIdsByCodeUnit);
}

function compareIdsByCodeUnit(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}
