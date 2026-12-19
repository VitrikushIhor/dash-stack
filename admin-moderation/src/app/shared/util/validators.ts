import { type SchemaPath, validate } from '@angular/forms/signals'
import { reasonRules } from './reason-rules'

export const ENTITY_ID_MAX_LENGTH = 128
export const ENTITY_ID_MESSAGE = `ID must be 1 to ${ENTITY_ID_MAX_LENGTH} characters.`
export const ACKNOWLEDGE_MESSAGE = 'Tick the box to confirm you understand.'

export function validateReason(path: SchemaPath<string>): void {
  validate(path, ({ value }) =>
    reasonRules.isValid(value()) ? undefined : { kind: 'reason', message: reasonRules.message }
  )
}

/** Optional reason (Find content, m03): blank is fine, anything typed must pass `reasonRules`. */
export function validateOptionalReason(path: SchemaPath<string>): void {
  validate(path, ({ value }) =>
    value().trim().length === 0 || reasonRules.isValid(value())
      ? undefined
      : { kind: 'reason', message: reasonRules.message }
  )
}

export function validateEntityId(path: SchemaPath<string>): void {
  validate(path, ({ value }) => {
    const length = value().trim().length
    return length >= 1 && length <= ENTITY_ID_MAX_LENGTH
      ? undefined
      : { kind: 'entityId', message: ENTITY_ID_MESSAGE }
  })
}

export function validateTypedConfirmation(path: SchemaPath<string>, expected: string): void {
  validate(path, ({ value }) =>
    value() === expected
      ? undefined
      : { kind: 'typedConfirmation', message: `Type ${expected} to confirm.` }
  )
}

export function validateAcknowledge(path: SchemaPath<boolean>): void {
  validate(path, ({ value }) =>
    value() ? undefined : { kind: 'acknowledge', message: ACKNOWLEDGE_MESSAGE }
  )
}
