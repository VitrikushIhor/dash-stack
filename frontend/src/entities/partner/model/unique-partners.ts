import type { Partner, PartnerPage } from './types'

/** People can move to a later page while I read, so the same person can come twice. */
export function toUniquePartners(pages: readonly PartnerPage[]): Partner[] {
  const partners = new Map<string, Partner>()

  for (const partner of pages.flatMap(({ items }) => items)) {
    const { userId } = partner.profile
    if (!partners.has(userId)) partners.set(userId, partner)
  }

  return [...partners.values()]
}
