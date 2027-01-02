import { describe, expect, it } from 'vitest'
import { splitLinks } from './split-links'

const linksOf = (text: string) =>
  splitLinks(text).flatMap(({ href }) => (href ? [href] : []))

describe('splitLinks', () => {
  it('should keep the whole text around a link', () => {
    expect(splitLinks('See https://example.com/a, please')).toEqual([
      { start: 0, text: 'See ', href: null },
      {
        start: 4,
        text: 'https://example.com/a',
        href: 'https://example.com/a',
      },
      { start: 25, text: ', please', href: null },
    ])
  })

  it.each([
    ['(https://example.com/a_(b))', 'https://example.com/a_(b)'],
    ['“https://example.com/a”.', 'https://example.com/a'],
    ['HTTP://EXAMPLE.COM/A', 'http://example.com/A'],
    ['https://example.com/a?b=1&c=%20#d', 'https://example.com/a?b=1&c=%20#d'],
  ])('should find the end of the link in %s', (text, href) => {
    expect(linksOf(text)).toEqual([href])
  })

  it.each([
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'ftp://example.com/file',
    'www.example.com',
    'https://',
    'https://bank.example@evil.example/login',
    'https://user:password@evil.example',
  ])('should leave %s as text', (text) => {
    expect(splitLinks(text)).toEqual([{ start: 0, text, href: null }])
  })

  it('should show the real letters of a domain that looks like another one', () => {
    expect(linksOf('https://аpple.com')).toEqual(['https://xn--pple-43d.com/'])
  })

  it('should end a link before a character that turns the direction', () => {
    expect(splitLinks('https://example.com/\u202Egpj.exe')).toEqual([
      { start: 0, text: 'https://example.com/', href: 'https://example.com/' },
      { start: 20, text: '\u202Egpj.exe', href: null },
    ])
  })

  it('should keep a text without links as it is', () => {
    expect(splitLinks('<b>Hi</b>\n👩‍👩‍👧')).toEqual([
      { start: 0, text: '<b>Hi</b>\n👩‍👩‍👧', href: null },
    ])
  })
})
