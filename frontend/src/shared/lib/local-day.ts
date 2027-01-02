const MS_PER_DAY = 24 * 60 * 60_000

const twoDigits = (value: number) => String(value).padStart(2, '0')

/** The calendar day in the time zone of this device, such as "2027-01-14". */
export function getLocalDay(moment: Date): string {
  return [
    moment.getFullYear(),
    twoDigits(moment.getMonth() + 1),
    twoDigits(moment.getDate()),
  ].join('-')
}

/** Calendar days from one local day to another; clock changes do not matter. */
export function countDaysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / MS_PER_DAY)
}
