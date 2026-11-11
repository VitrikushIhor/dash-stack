import { runInNewContext } from 'node:vm';
import { InternalErrorException } from '../../../../common/exceptions/domain.exception';
import { toPrismaJson } from '../../../infrastructure/persistence/mappers/learning-attempt.persistence-mapper';

describe('toPrismaJson', () => {
  it('should_accept_plain_json_objects_from_a_different_runtime_realm', () => {
    const value: unknown = runInNewContext('({ nested: { answer: 1 } })');

    expect(toPrismaJson(value)).toEqual({ nested: { answer: 1 } });
  });

  it('should_reject_non_json_objects_instead_of_silently_serializing_them', () => {
    expect(() => toPrismaJson(new Date())).toThrow(InternalErrorException);
  });

  it('should_keep_special_object_keys_as_data_without_changing_the_object_prototype', () => {
    const value: unknown = JSON.parse('{"__proto__":{"polluted":true}}');

    const result = toPrismaJson(value);

    expect(JSON.stringify(result)).toBe('{"__proto__":{"polluted":true}}');
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
  });
});
