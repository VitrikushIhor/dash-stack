'use client'

import { useChatHub } from '@/shared/api/social-chat'

export function ChatConnection() {
  useChatHub()

  return null
}
