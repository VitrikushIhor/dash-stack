import {
  canOpenLearningTopic,
  shouldCountLearningTopicOpening,
} from '../../../domain/policies/learning-topic-opening.policy';

describe('learning topic opening policy', () => {
  const publishedPublicTopic = {
    ownerUserId: 'owner-1',
    visibility: 'PUBLIC',
    deletedAt: null,
    publishedAt: new Date('2026-12-01T00:00:00.000Z'),
    currentVersionId: 'version-1',
  } as const;

  it.each([
    ['a public topic', publishedPublicTopic, undefined, true],
    ['an unlisted topic', { ...publishedPublicTopic, visibility: 'UNLISTED' }, undefined, true],
    [
      'a private topic to its owner',
      { ...publishedPublicTopic, visibility: 'PRIVATE' },
      'owner-1',
      true,
    ],
    [
      'a private topic to another visitor',
      { ...publishedPublicTopic, visibility: 'PRIVATE' },
      'learner-1',
      false,
    ],
    [
      'a topic without a publication',
      { ...publishedPublicTopic, currentVersionId: null },
      undefined,
      false,
    ],
    ['a never-published topic', { ...publishedPublicTopic, publishedAt: null }, undefined, false],
    ['a deleted topic', { ...publishedPublicTopic, deletedAt: new Date() }, 'owner-1', false],
  ] as const)('should_%s', (_description, topic, actorUserId, expected) => {
    expect(canOpenLearningTopic(topic, actorUserId)).toBe(expected);
  });

  it.each([
    ['ordinary visitor opening', false, false, true],
    ['author preview', true, false, false],
    ['known bot or prefetch request', false, true, false],
  ] as const)(
    'should_count_%s_as_expected',
    (_description, isAuthorPreview, excludeFromViewCount, expected) => {
      expect(shouldCountLearningTopicOpening({ isAuthorPreview, excludeFromViewCount })).toBe(
        expected,
      );
    },
  );
});
