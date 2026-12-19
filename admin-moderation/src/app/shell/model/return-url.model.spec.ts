import { safeReturnUrl } from './return-url.model'

type ReturnUrlCase = { name: string; value: string | null | undefined; expected: string }

const CASES: readonly ReturnUrlCase[] = [
  { name: 'an internal path', value: '/cases/resolve', expected: '/cases/resolve' },
  {
    name: 'an internal path with query and fragment',
    value: '/tests/test-1?from=link#q2',
    expected: '/tests/test-1?from=link#q2',
  },
  { name: 'the root', value: '/', expected: '/' },
  { name: 'a missing value', value: undefined, expected: '/' },
  { name: 'null', value: null, expected: '/' },
  { name: 'an empty value', value: '', expected: '/' },
  { name: 'a relative path', value: 'cases/resolve', expected: '/' },
  { name: 'an absolute external URL', value: 'https://evil.example/phish', expected: '/' },
  { name: 'a javascript URL', value: 'javascript:alert(1)', expected: '/' },
  { name: 'a protocol-relative URL', value: '//evil.example', expected: '/' },
  { name: 'a backslash host', value: '/\\evil.example', expected: '/' },
  { name: 'a tab that browsers drop', value: '/\t/evil.example', expected: '/' },
  { name: 'a line break', value: '/\n/evil.example', expected: '/' },
  { name: 'the sign-in page', value: '/sign-in', expected: '/' },
  { name: 'the sign-in page with a query', value: '/sign-in?returnUrl=%2Faudit', expected: '/' },
  { name: 'the sign-in page with a trailing slash', value: '/sign-in/', expected: '/' },
  { name: 'the sign-in page in capitals', value: '/SIGN-IN', expected: '/' },
  {
    name: 'a page that only starts like sign-in',
    value: '/sign-in-help',
    expected: '/sign-in-help',
  },
]

describe('safeReturnUrl', () => {
  it.each(CASES)('should return $expected for $name', ({ value, expected }) => {
    expect(safeReturnUrl(value)).toBe(expected)
  })
})
