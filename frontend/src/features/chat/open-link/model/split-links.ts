export type MessageLink = {
  /** As it is written in the message */
  text: string
  /** Where it really leads: the browser writes look-alike letters of a domain as `xn--…` */
  href: string
}

type TextPart = { text: string; href: string | null }

// Ends at invisible characters too: some of them turn the direction of the text.
const LINK_PATTERN = /https?:\/\/[^\s<>"\p{Cc}\p{Cf}]+/giu
const CLOSING_PUNCTUATION = new Set('.,;:!?\'"’”»…*_)]}')
const LINK_PROTOCOLS = new Set(['http:', 'https:'])

const count = (text: string, character: string) =>
  text.split(character).length - 1

/** "(see https://example.com/a_(b))." ends with two signs that do not belong to the link. */
function trimPunctuation(candidate: string): string {
  let end = candidate.length

  while (CLOSING_PUNCTUATION.has(candidate[end - 1])) {
    const link = candidate.slice(0, end)
    if (link.endsWith(')') && count(link, '(') >= count(link, ')')) break
    end -= 1
  }

  return candidate.slice(0, end)
}

/** Null for an address that is broken or misleading, such as `https://bank.com@evil.com`. */
function toHref(text: string): string | null {
  if (!URL.canParse(text)) return null

  const { protocol, username, password, href } = new URL(text)
  const isSafe = LINK_PROTOCOLS.has(protocol) && !username && !password

  return isSafe ? href : null
}

/** Finds http and https links in plain text. Everything else stays text. */
export function splitLinks(body: string): TextPart[] {
  const parts: TextPart[] = []
  let end = 0

  for (const { 0: candidate, index } of body.matchAll(LINK_PATTERN)) {
    const text = trimPunctuation(candidate)
    const href = toHref(text)
    if (!href) continue

    if (index > end) parts.push({ text: body.slice(end, index), href: null })
    parts.push({ text, href })
    end = index + text.length
  }
  if (end < body.length) parts.push({ text: body.slice(end), href: null })

  return parts
}
