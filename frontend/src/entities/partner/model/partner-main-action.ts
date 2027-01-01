import { RequestBox } from '@/shared/api/social-api'
import type { Partner } from './types'

export const PARTNER_ACTION = {
  OPEN_CHAT: 'OPEN_CHAT',
  ANSWER: 'ANSWER',
  SENT: 'SENT',
  WAIT: 'WAIT',
  SEND: 'SEND',
} as const

type PartnerMainActionState =
  | { kind: typeof PARTNER_ACTION.OPEN_CHAT; conversationId: string }
  | { kind: typeof PARTNER_ACTION.ANSWER }
  | { kind: typeof PARTNER_ACTION.SENT }
  | { kind: typeof PARTNER_ACTION.WAIT; nextRequestAt: string }
  | { kind: typeof PARTNER_ACTION.SEND }

/** What I can do with this person now. The first state that fits wins. */
export function getPartnerMainAction({
  conversationId,
  request,
  nextRequestAt,
}: Pick<
  Partner,
  'conversationId' | 'request' | 'nextRequestAt'
>): PartnerMainActionState {
  if (conversationId) return { kind: PARTNER_ACTION.OPEN_CHAT, conversationId }
  if (request) {
    return {
      kind:
        request.box === RequestBox.INCOMING
          ? PARTNER_ACTION.ANSWER
          : PARTNER_ACTION.SENT,
    }
  }
  if (nextRequestAt) return { kind: PARTNER_ACTION.WAIT, nextRequestAt }

  return { kind: PARTNER_ACTION.SEND }
}
