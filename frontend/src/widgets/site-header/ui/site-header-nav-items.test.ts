import { afterEach, describe, expect, it } from 'vitest'
import { env } from '@/shared/config'
import { type User } from '@/entities/user'
import { getVisibleNavItems } from '../model/get-visible-nav-items'
import { getSiteHeaderNavItems } from './site-header-nav-items'
import {
  SITE_HEADER_VARIANT,
  type SiteHeaderVariant,
} from './site-header-variants'

const user: User = {
  id: 'user-1',
  email: 'olena@example.com',
  firstName: 'Olena',
}

function labels(variant: SiteHeaderVariant, viewer: User | null) {
  return getVisibleNavItems(getSiteHeaderNavItems(variant), viewer).map(
    (item) => item.label
  )
}

describe('getSiteHeaderNavItems', () => {
  afterEach(() => {
    env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED = false
  })

  it('should have no chat items while chat is off', () => {
    expect(labels(SITE_HEADER_VARIANT.LEARNING, user)).toEqual([
      'Decks',
      'Tests',
      'Topics',
    ])
  })

  describe('when chat is on', () => {
    it('should end the main navigation with Partners and Chat', () => {
      env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED = true

      expect(labels(SITE_HEADER_VARIANT.LEARNING, user)).toEqual([
        'Decks',
        'Tests',
        'Topics',
        'Partners',
        'Chat',
      ])
    })

    it('should hide both items from a guest', () => {
      env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED = true

      expect(labels(SITE_HEADER_VARIANT.LEARNING, null)).toEqual([
        'Decks',
        'Tests',
        'Topics',
      ])
    })

    it.each([
      ['/partners', 'Partners'],
      ['/chat/42', 'Chat'],
    ])('should mark the item of %s as active', (pathname, label) => {
      env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED = true
      const active = getSiteHeaderNavItems(SITE_HEADER_VARIANT.LEARNING).find(
        (item) => item.match(pathname, new URLSearchParams())
      )

      expect(active?.label).toBe(label)
    })
  })
})
