export type ReceiptRow = {
  label: string
  value: string | number
  /** Render the value as a full, copyable ID; the label names it ("Case ID"). */
  isId?: boolean
  /** Name for the copy button and toast when the label is not one, e.g. "Lineage ID". */
  idLabel?: string
  /** Muted line under the value, e.g. the note to keep the case ID. */
  note?: string
  /** Shows the value larger, e.g. the Case ID after a block (design README §9). */
  isProminent?: boolean
  /** Shows the value as a success badge, e.g. the case state "Closed" (m14). */
  isBadge?: boolean
  /** Neutral badge before the value, e.g. the target kind "Topic" before its ID (m16). */
  tag?: string
}

/** `success` (check, success colour) or `neutral` (info, foreground), e.g. "No change" (m18). */
export type ReceiptTone = 'success' | 'neutral'

export function formatReceiptDetails(title: string, rows: readonly ReceiptRow[]): string {
  return [
    title,
    ...rows.map((row) => `${row.label}: ${row.tag ? `${row.tag} ` : ''}${row.value}`),
  ].join('\n')
}
