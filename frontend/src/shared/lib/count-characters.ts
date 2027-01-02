/** Counts like social-chat and its database: Unicode code points, without spaces around the text. */
export function countCharacters(text: string): number {
  return [...text.trim()].length
}
