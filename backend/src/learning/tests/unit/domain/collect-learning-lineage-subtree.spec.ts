import { collectLearningLineageSubtree } from '../../../domain/moderation/collect-learning-lineage-subtree';

describe('collectLearningLineageSubtree', () => {
  it('should_include_the_selected_lineage_and_descendants_without_ancestors_or_siblings', () => {
    const lineages = [
      { id: 'root', parentId: null },
      { id: 'branch-a', parentId: 'root' },
      { id: 'selected', parentId: 'branch-a' },
      { id: 'selected-child', parentId: 'selected' },
      { id: 'sibling', parentId: 'root' },
    ];

    expect(collectLearningLineageSubtree(lineages, 'selected')).toEqual([
      'selected',
      'selected-child',
    ]);
  });

  it('should_return_an_empty_scope_when_the_selected_lineage_is_missing', () => {
    expect(collectLearningLineageSubtree([{ id: 'root', parentId: null }], 'missing')).toEqual([]);
  });
});
