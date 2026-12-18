const MIN_LENGTH = 8
const MAX_LENGTH = 500

export const reasonRules = {
  minLength: MIN_LENGTH,
  maxLength: MAX_LENGTH,
  message: `Reason must be ${MIN_LENGTH} to ${MAX_LENGTH} characters.`,
  normalize: (value: string): string => value.trim(),
  isValid: (value: string): boolean => {
    const length = value.trim().length
    return length >= MIN_LENGTH && length <= MAX_LENGTH
  },
} as const
