import { describe, expect, it } from 'vitest'
import {
  parseContentReference,
  type ContentKind,
  type ContentReferenceResult,
} from './content-reference.model'

type ParseCase = {
  name: string
  input: string
  bareIdKind?: ContentKind
  expected: ContentReferenceResult
}

const TEST_ID = '8f2c1a9e-4b7d-4e21-9c3a-61d0b2f7a114'
const TOPIC_ID = '41b7e0c2-9a5f-4c3e-8d16-2f7a90c1e5b3'
const HOST = 'https://dashstack.app'

function testRef(id: string): ContentReferenceResult {
  return { ok: true, reference: { kind: 'test', id } }
}

function topicRef(id: string, exerciseId?: string): ContentReferenceResult {
  return {
    ok: true,
    reference: exerciseId === undefined ? { kind: 'topic', id } : { kind: 'topic', id, exerciseId },
  }
}

function failed(kind: 'empty' | 'invalidLink' | 'invalidId'): ContentReferenceResult {
  return { ok: false, error: kind }
}

const LINK_CASES: readonly ParseCase[] = [
  { name: 'a test link', input: `${HOST}/learning/tests/${TEST_ID}`, expected: testRef(TEST_ID) },
  {
    name: 'a topic link',
    input: `${HOST}/learning/topics/${TOPIC_ID}`,
    expected: topicRef(TOPIC_ID),
  },
  {
    name: 'an exercise link',
    input: `${HOST}/learning/topics/${TOPIC_ID}/exercises/${TEST_ID}`,
    expected: topicRef(TOPIC_ID, TEST_ID),
  },
  {
    name: 'a link from another host',
    input: `http://localhost:3000/learning/tests/${TEST_ID}`,
    expected: testRef(TEST_ID),
  },
  {
    name: 'a link with a path prefix',
    input: `https://staging.example.org/en/learning/topics/${TOPIC_ID}`,
    expected: topicRef(TOPIC_ID),
  },
  {
    name: 'a link without a scheme',
    input: `dashstack.app/learning/tests/${TEST_ID}`,
    expected: testRef(TEST_ID),
  },
  { name: 'a bare path', input: `/learning/topics/${TOPIC_ID}`, expected: topicRef(TOPIC_ID) },
  {
    name: 'a trailing slash',
    input: `${HOST}/learning/tests/${TEST_ID}/`,
    expected: testRef(TEST_ID),
  },
  {
    name: 'several trailing slashes on an exercise link',
    input: `${HOST}/learning/topics/${TOPIC_ID}/exercises/${TEST_ID}//`,
    expected: topicRef(TOPIC_ID, TEST_ID),
  },
  {
    name: 'a query string',
    input: `${HOST}/learning/tests/${TEST_ID}?tab=questions&ref=share`,
    expected: testRef(TEST_ID),
  },
  {
    name: 'a query string without a scheme',
    input: `dashstack.app/learning/topics/${TOPIC_ID}/?from=mine`,
    expected: topicRef(TOPIC_ID),
  },
  {
    name: 'a fragment',
    input: `${HOST}/learning/topics/${TOPIC_ID}#materials`,
    expected: topicRef(TOPIC_ID),
  },
  {
    name: 'surrounding whitespace',
    input: `  ${HOST}/learning/tests/${TEST_ID}  `,
    expected: testRef(TEST_ID),
  },
  {
    name: 'a bare test ID link ignores the toggle',
    input: `${HOST}/learning/tests/${TEST_ID}`,
    bareIdKind: 'topic',
    expected: testRef(TEST_ID),
  },
  {
    name: 'an encoded ID',
    input: `${HOST}/learning/tests/abc%2Ddef`,
    expected: testRef('abc-def'),
  },
]

const INVALID_LINK_CASES: readonly ParseCase[] = [
  {
    name: 'a link outside learning',
    input: `${HOST}/vocab/${TEST_ID}`,
    expected: failed('invalidLink'),
  },
  { name: 'the tests list', input: `${HOST}/learning/tests/`, expected: failed('invalidLink') },
  {
    name: 'the new test page',
    input: `${HOST}/learning/tests/new`,
    expected: failed('invalidLink'),
  },
  {
    name: 'my topics page',
    input: `${HOST}/learning/topics/mine`,
    expected: failed('invalidLink'),
  },
  {
    name: 'a test edit page',
    input: `${HOST}/learning/tests/${TEST_ID}/edit`,
    expected: failed('invalidLink'),
  },
  {
    name: 'an exercises list without an exercise',
    input: `${HOST}/learning/topics/${TOPIC_ID}/exercises`,
    expected: failed('invalidLink'),
  },
  {
    name: 'an exercise path under a test',
    input: `${HOST}/learning/tests/${TEST_ID}/exercises/${TOPIC_ID}`,
    expected: failed('invalidLink'),
  },
  {
    name: 'a result page',
    input: `${HOST}/learning/results/${TEST_ID}`,
    expected: failed('invalidLink'),
  },
  {
    name: 'a non-http scheme',
    input: `ftp://dashstack.app/learning/tests/${TEST_ID}`,
    expected: failed('invalidLink'),
  },
  {
    name: 'a malformed URL',
    input: 'https://exa mple.com/learning/tests/x',
    expected: failed('invalidLink'),
  },
  {
    name: 'a broken escape',
    input: `${HOST}/learning/tests/%E0%A4%A`,
    expected: failed('invalidLink'),
  },
]

const BARE_ID_CASES: readonly ParseCase[] = [
  { name: 'a bare ID as a test', input: TEST_ID, expected: testRef(TEST_ID) },
  {
    name: 'a bare ID as a topic',
    input: TOPIC_ID,
    bareIdKind: 'topic',
    expected: topicRef(TOPIC_ID),
  },
  { name: 'a trimmed bare ID', input: `  ${TEST_ID}\n`, expected: testRef(TEST_ID) },
  { name: 'a 128-character ID', input: 'a'.repeat(128), expected: testRef('a'.repeat(128)) },
]

const INVALID_ID_CASES: readonly ParseCase[] = [
  { name: 'an empty value', input: '', expected: failed('empty') },
  { name: 'only whitespace', input: '   ', expected: failed('empty') },
  { name: 'a 129-character ID', input: 'a'.repeat(129), expected: failed('invalidId') },
  { name: 'an ID with a space', input: 'abc def', expected: failed('invalidId') },
  { name: 'an ID with a query mark', input: 'abc?x=1', expected: failed('invalidId') },
  {
    name: 'a 129-character ID in a link',
    input: `${HOST}/learning/tests/${'a'.repeat(129)}`,
    expected: failed('invalidId'),
  },
  {
    name: 'a 129-character exercise ID',
    input: `${HOST}/learning/topics/${TOPIC_ID}/exercises/${'b'.repeat(129)}`,
    expected: failed('invalidId'),
  },
  {
    name: 'an encoded space in a link ID',
    input: `${HOST}/learning/tests/abc%20def`,
    expected: failed('invalidId'),
  },
]

describe('parseContentReference', () => {
  describe.each([
    { group: 'links', cases: LINK_CASES },
    { group: 'invalid links', cases: INVALID_LINK_CASES },
    { group: 'bare IDs', cases: BARE_ID_CASES },
    { group: 'invalid IDs', cases: INVALID_ID_CASES },
  ])('$group', ({ cases }) => {
    it.each(cases)('should read $name', ({ input, bareIdKind, expected }) => {
      expect(parseContentReference(input, bareIdKind ?? 'test')).toEqual(expected)
    })
  })
})
