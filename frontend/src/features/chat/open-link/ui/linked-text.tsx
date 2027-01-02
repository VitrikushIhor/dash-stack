'use client'

import { useMemo } from 'react'
import { type MessageLink, splitLinks } from '../model/split-links'

type LinkedTextProps = {
  text: string
  onOpenLink: (link: MessageLink) => void
}

/**
 * Plain text with links. A link is a button: an address in `href` would open without the question
 * by a middle click or from the menu of the browser.
 */
export function LinkedText({ text, onOpenLink }: LinkedTextProps) {
  const parts = useMemo(() => splitLinks(text), [text])

  return parts.map(({ text: part, href }, index) =>
    href ? (
      <button
        key={index}
        type='button'
        dir='ltr'
        aria-haspopup='dialog'
        className='cursor-pointer text-start wrap-anywhere underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-current'
        onClick={() => onOpenLink({ text: part, href })}
      >
        {part}
      </button>
    ) : (
      part
    )
  )
}
