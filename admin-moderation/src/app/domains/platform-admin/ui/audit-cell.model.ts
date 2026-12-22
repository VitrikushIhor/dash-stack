export const SHORT_ID_LENGTH = 8

export function shortId(id: string): string {
  return id.length > SHORT_ID_LENGTH ? `${id.slice(0, SHORT_ID_LENGTH)}…` : id
}

export function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1)
}

/** Wrapped text in a cell of the virtual table, whose cells truncate to one line by default. */
export const WRAP = 'block whitespace-normal break-words line-clamp-2'
