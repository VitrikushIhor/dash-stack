import { getLearningRequestTracker } from './learning-request-tracker';

describe('getLearningRequestTracker', () => {
  it('should_track_authenticated_learners_by_user_id', () => {
    const request = {
      user: { id: 'learner-1', email: 'learner@example.test' },
      headers: { 'x-real-ip': '203.0.113.7' },
      ip: '172.18.0.2',
    } satisfies object;

    expect(getLearningRequestTracker(request)).toBe('user:learner-1');
  });

  it('should_track_guests_by_the_trusted_ingress_address', () => {
    const request = {
      headers: { 'x-real-ip': '203.0.113.7' },
      ip: '172.18.0.2',
    } satisfies object;

    expect(getLearningRequestTracker(request)).toBe('ip:203.0.113.7');
  });

  it('should_ignore_invalid_forwarded_addresses_and_use_the_socket_address', () => {
    const request = {
      headers: { 'x-real-ip': 'attacker, 203.0.113.7' },
      ip: '172.18.0.2',
    } satisfies object;

    expect(getLearningRequestTracker(request)).toBe('ip:172.18.0.2');
  });
});
