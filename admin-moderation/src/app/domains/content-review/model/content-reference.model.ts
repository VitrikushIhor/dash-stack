import { ENTITY_ID_MAX_LENGTH } from '../../../shared/util'

export const CONTENT_KINDS = ['test', 'topic'] as const
export type ContentKind = (typeof CONTENT_KINDS)[number]

/** A published test or topic to review; `exerciseId` comes from an exercise link (§3). */
export type ContentReference = {
  kind: ContentKind
  id: string
  exerciseId?: string
}

export type ContentReferenceError = 'empty' | 'invalidLink' | 'invalidId'

export type ContentReferenceResult =
  { ok: true; reference: ContentReference } | { ok: false; error: ContentReferenceError }

const LEARNING_SEGMENT = 'learning'
const TESTS_SEGMENT = 'tests'
const TOPICS_SEGMENT = 'topics'
const EXERCISES_SEGMENT = 'exercises'
/** Main app pages under `/learning/tests/` and `/learning/topics/` that are not content IDs. */
const RESERVED_SEGMENTS: ReadonlySet<string> = new Set(['new', 'mine'])
const HTTP_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:'])
const SCHEME_PATTERN = /^[a-z][a-z\d+.-]*:\/\//i
const UNSAFE_ID_CHARACTER = /[\s/?#]/

function failure(error: ContentReferenceError): ContentReferenceResult {
  return { ok: false, error }
}

function isValidId(id: string): boolean {
  return id.length > 0 && id.length <= ENTITY_ID_MAX_LENGTH && !UNSAFE_ID_CHARACTER.test(id)
}

/** Path of a pasted link without query or fragment, or `null` if it is not an http(s) URL. */
function pathOf(link: string): string | null {
  if (!SCHEME_PATTERN.test(link)) return link.split(/[?#]/, 1)[0]
  try {
    const url = new URL(link)
    return HTTP_PROTOCOLS.has(url.protocol) ? url.pathname : null
  } catch {
    return null
  }
}

function decodeSegments(path: string): string[] | null {
  try {
    return path
      .split('/')
      .filter((segment) => segment.length > 0)
      .map((segment) => decodeURIComponent(segment))
  } catch {
    return null
  }
}

function referenceFromSegments(segments: readonly string[]): ContentReference | null {
  const [section, id, child, exerciseId, ...rest] = segments
  if (id === undefined || RESERVED_SEGMENTS.has(id) || rest.length > 0) return null
  if (section === TESTS_SEGMENT && child === undefined) return { kind: 'test', id }
  if (section !== TOPICS_SEGMENT) return null
  if (child === undefined) return { kind: 'topic', id }
  if (child === EXERCISES_SEGMENT && exerciseId !== undefined) {
    return { kind: 'topic', id, exerciseId }
  }
  return null
}

function parseLink(link: string): ContentReferenceResult {
  const path = pathOf(link)
  const segments = path === null ? null : decodeSegments(path)
  const learningIndex = segments?.indexOf(LEARNING_SEGMENT) ?? -1
  if (segments === null || learningIndex === -1) return failure('invalidLink')

  const reference = referenceFromSegments(segments.slice(learningIndex + 1))
  if (reference === null) return failure('invalidLink')
  const ids =
    reference.exerciseId === undefined ? [reference.id] : [reference.id, reference.exerciseId]
  return ids.every(isValidId) ? { ok: true, reference } : failure('invalidId')
}

/**
 * Reads the Find content field (logic map §3). Accepts, from any host, with or without a scheme,
 * trailing slashes, query string or fragment:
 * - `…/learning/tests/<testId>` → test;
 * - `…/learning/topics/<topicId>` → topic;
 * - `…/learning/topics/<topicId>/exercises/<testId>` → topic with that exercise highlighted;
 * - a bare ID (no `/`), typed by `bareIdKind` (the Test / Topic toggle).
 *
 * IDs are 1–128 characters without spaces, `/`, `?` or `#`.
 */
export function parseContentReference(
  input: string,
  bareIdKind: ContentKind
): ContentReferenceResult {
  const value = input.trim()
  if (value.length === 0) return failure('empty')
  if (value.includes('/')) return parseLink(value)
  return isValidId(value)
    ? { ok: true, reference: { kind: bareIdKind, id: value } }
    : failure('invalidId')
}
