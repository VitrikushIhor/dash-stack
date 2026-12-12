export type LearningLineageParentLink = {
  readonly id: string;
  readonly parentId: string | null;
};

export function collectLearningLineageSubtree(
  lineages: readonly LearningLineageParentLink[],
  anchorLineageId: string,
): string[] {
  if (!lineages.some(({ id }) => id === anchorLineageId)) return [];

  const childrenByParent = new Map<string, string[]>();
  for (const { id, parentId } of lineages) {
    if (parentId === null) continue;
    const children = childrenByParent.get(parentId) ?? [];
    children.push(id);
    childrenByParent.set(parentId, children);
  }

  const subtree = new Set<string>();
  const pending = [anchorLineageId];
  while (pending.length > 0) {
    const lineageId = pending.pop();
    if (lineageId === undefined || subtree.has(lineageId)) continue;
    subtree.add(lineageId);
    pending.push(...(childrenByParent.get(lineageId) ?? []));
  }
  return [...subtree].sort(compareByCodeUnit);
}

function compareByCodeUnit(left: string, right: string): number {
  if (left < right) return -1;
  return left > right ? 1 : 0;
}
