import { normalizeTextAnswer } from '../../../domain/questions/normalize-text-answer';

describe('normalizeTextAnswer', () => {
  it('should_ignore_case_and_edge_whitespace_only', () => {
    expect(normalizeTextAnswer('  DO NOT\t')).toBe('do not');
    expect(normalizeTextAnswer('do  not')).not.toBe(normalizeTextAnswer('do not'));
    expect(normalizeTextAnswer('don’t')).not.toBe(normalizeTextAnswer("don't"));
  });

  it('should_normalize_canonically_equivalent_unicode_without_removing_accents', () => {
    expect(normalizeTextAnswer('\u00e9')).toBe(normalizeTextAnswer('e\u0301'));
    expect(normalizeTextAnswer('e')).not.toBe(normalizeTextAnswer('\u00e9'));
  });
});
