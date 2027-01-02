import type {
  ConversationView,
  MessageView,
  ConversationPage as ServicePage,
} from '@/shared/api/social-api'

export type { MessagePage } from '@/shared/api/social-api'

// TEMP(CH-B9)
type ReadState = {
  unreadCount: number
  lastReadSeq: number
  partnerLastReadSeq: number | null
}

export type Conversation = ConversationView & ReadState

export type ConversationPage = Omit<ServicePage, 'items'> & {
  items: Conversation[]
}

export type Message = MessageView
