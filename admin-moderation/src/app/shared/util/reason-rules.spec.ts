import { describe, expect, it } from 'vitest'
import { reasonRules } from './reason-rules'

describe('reasonRules', () => {
  it.each([
    { name: 'empty', value: '', valid: false },
    { name: 'whitespace only', value: '          ', valid: false },
    { name: '7 characters', value: 'a'.repeat(7), valid: false },
    { name: '8 characters', value: 'a'.repeat(8), valid: true },
    { name: '500 characters', value: 'a'.repeat(500), valid: true },
    { name: '501 characters', value: 'a'.repeat(501), valid: false },
    { name: '7 characters padded to 9', value: ` ${'a'.repeat(7)} `, valid: false },
    { name: '8 characters padded with whitespace', value: `  ${'a'.repeat(8)}\n`, valid: true },
    { name: '500 characters padded with whitespace', value: ` ${'a'.repeat(500)} `, valid: true },
    { name: '501 characters padded with whitespace', value: ` ${'a'.repeat(501)} `, valid: false },
  ])('should report $name as valid=$valid', ({ value, valid }) => {
    expect(reasonRules.isValid(value)).toBe(valid)
  })

  it('should trim the value when normalizing', () => {
    expect(reasonRules.normalize('  spam wave \n')).toBe('spam wave')
  })

  it('should expose the documented message', () => {
    expect(reasonRules.message).toBe('Reason must be 8 to 500 characters.')
  })
})
