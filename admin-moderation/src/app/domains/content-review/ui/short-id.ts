const HEAD_LENGTH = 8
const TAIL_LENGTH = 4
const ELLIPSIS = '…'

/** `8f2c1a9e…` (m02 exercise ID). */
export function headId(id: string): string {
  return id.length <= HEAD_LENGTH ? id : `${id.slice(0, HEAD_LENGTH)}${ELLIPSIS}`
}

/** `8f2c1a9e…a114` (m01 "Recently opened"). */
export function middleId(id: string): string {
  return id.length <= HEAD_LENGTH + TAIL_LENGTH + 1
    ? id
    : `${id.slice(0, HEAD_LENGTH)}${ELLIPSIS}${id.slice(-TAIL_LENGTH)}`
}
