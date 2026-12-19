import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { form } from '@angular/forms/signals'
import { describe, expect, it } from 'vitest'
import {
  ACKNOWLEDGE_MESSAGE,
  ENTITY_ID_MESSAGE,
  validateAcknowledge,
  validateEntityId,
  validateOptionalReason,
  validateReason,
  validateTypedConfirmation,
} from './validators'

function textErrors(
  value: string,
  apply: (path: Parameters<typeof validateReason>[0]) => void
): (string | undefined)[] {
  return TestBed.runInInjectionContext(() => {
    const model = signal({ value })
    const tree = form(model, (path) => apply(path.value))
    return tree
      .value()
      .errors()
      .map((error) => error.message)
  })
}

describe('validateReason', () => {
  it.each([
    { value: 'a'.repeat(7), messages: ['Reason must be 8 to 500 characters.'] },
    { value: 'a'.repeat(8), messages: [] },
    { value: 'a'.repeat(500), messages: [] },
    { value: 'a'.repeat(501), messages: ['Reason must be 8 to 500 characters.'] },
    { value: '         ', messages: ['Reason must be 8 to 500 characters.'] },
    { value: `  ${'a'.repeat(7)}  `, messages: ['Reason must be 8 to 500 characters.'] },
    { value: `  ${'a'.repeat(8)}  `, messages: [] },
  ])('should give $messages for $value.length characters', ({ value, messages }) => {
    expect(textErrors(value, validateReason)).toEqual(messages)
  })
})

describe('validateOptionalReason', () => {
  it.each([
    { value: '', messages: [] },
    { value: '    ', messages: [] },
    { value: 'spam', messages: ['Reason must be 8 to 500 characters.'] },
    { value: `  ${'a'.repeat(7)}  `, messages: ['Reason must be 8 to 500 characters.'] },
    { value: 'a'.repeat(8), messages: [] },
    { value: 'a'.repeat(500), messages: [] },
    { value: 'a'.repeat(501), messages: ['Reason must be 8 to 500 characters.'] },
  ])('should give $messages for $value.length characters', ({ value, messages }) => {
    expect(textErrors(value, validateOptionalReason)).toEqual(messages)
  })
})

describe('validateEntityId', () => {
  it.each([
    { value: '', messages: [ENTITY_ID_MESSAGE] },
    { value: '   ', messages: [ENTITY_ID_MESSAGE] },
    { value: 'a', messages: [] },
    { value: 'a'.repeat(128), messages: [] },
    { value: 'a'.repeat(129), messages: [ENTITY_ID_MESSAGE] },
  ])('should give $messages for $value.length characters', ({ value, messages }) => {
    expect(textErrors(value, validateEntityId)).toEqual(messages)
  })
})

describe('validateTypedConfirmation', () => {
  it.each([
    { value: 'DELETE', messages: [] },
    { value: 'delete', messages: ['Type DELETE to confirm.'] },
    { value: 'DELETE ', messages: ['Type DELETE to confirm.'] },
    { value: '', messages: ['Type DELETE to confirm.'] },
  ])('should give $messages for "$value"', ({ value, messages }) => {
    expect(textErrors(value, (path) => validateTypedConfirmation(path, 'DELETE'))).toEqual(messages)
  })
})

describe('validateAcknowledge', () => {
  it.each([
    { checked: true, messages: [] },
    { checked: false, messages: [ACKNOWLEDGE_MESSAGE] },
  ])('should give $messages when checked is $checked', ({ checked, messages }) => {
    const result = TestBed.runInInjectionContext(() => {
      const model = signal({ checked })
      const tree = form(model, (path) => validateAcknowledge(path.checked))
      return tree
        .checked()
        .errors()
        .map((error) => error.message)
    })
    expect(result).toEqual(messages)
  })
})
