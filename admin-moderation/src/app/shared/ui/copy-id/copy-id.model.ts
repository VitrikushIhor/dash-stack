export const SHORT_ID_LENGTH = 8

export const ELLIPSIS = '…'

export type CopyIdDisplay = 'short' | 'full'

export function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1)
}
