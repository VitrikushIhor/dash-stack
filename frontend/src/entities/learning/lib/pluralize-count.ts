export function pluralizeCount(count: number, singular: string): string {
  const noun = count === 1 ? singular : `${singular}s`
  return `${count.toLocaleString()} ${noun}`
}
