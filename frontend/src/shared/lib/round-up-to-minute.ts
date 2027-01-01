const MS_PER_MINUTE = 60_000

export function roundUpToMinute(value: string): Date {
  return new Date(
    Math.ceil(new Date(value).getTime() / MS_PER_MINUTE) * MS_PER_MINUTE
  )
}
