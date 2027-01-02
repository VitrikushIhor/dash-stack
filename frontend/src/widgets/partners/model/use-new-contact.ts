'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useRefreshOnLeave } from '@/shared/lib'
import { type Partner, type PartnerContact } from '@/entities/partner'

/**
 * What has changed since the server sent this copy of a partner. A newer copy is another object, so
 * it never gets an old change.
 */
const newContacts = new WeakMap<Partner, PartnerContact>()

/**
 * The partner with my last change. Going back shows the copy from before the change, and a refresh
 * can be late or lost: Next.js drops it when another page opens in the same moment. So the change
 * stays with the copy, and the copy is read again when it comes back.
 */
export function useNewContact(partner: Partner) {
  const router = useRouter()
  const refreshOnLeave = useRefreshOnLeave()
  const [changed, setChanged] = useState({
    partner,
    contact: newContacts.get(partner),
  })

  useEffect(() => {
    if (newContacts.has(partner)) router.refresh()
  }, [router, partner])

  const changeContact = (contact: PartnerContact) => {
    newContacts.set(partner, contact)
    setChanged({ partner, contact })
    refreshOnLeave()
  }

  return {
    partner:
      changed.partner === partner
        ? { ...partner, ...changed.contact }
        : partner,
    changeContact,
  }
}
