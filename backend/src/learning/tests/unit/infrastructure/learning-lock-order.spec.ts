import { orderIdsForLocking } from '../../../infrastructure/persistence/learning-lock-order';

describe('Learning row lock ordering', () => {
  it('should_deduplicate_and_order_identifiers_by_code_unit', () => {
    expect(orderIdsForLocking(['topic-b', 'topic-a', 'topic-b'])).toEqual(['topic-a', 'topic-b']);
  });
});
