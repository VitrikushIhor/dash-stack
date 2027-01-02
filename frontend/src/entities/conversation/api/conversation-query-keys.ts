import { QUERY_KEYS } from '@/shared/api'

export const conversationKeys = {
  all: [QUERY_KEYS.CONVERSATIONS] as const,
  list: () => [...conversationKeys.all, 'list'] as const,
  detail: (id: string) => [...conversationKeys.all, 'detail', id] as const,
  history: (id: string) => [...conversationKeys.all, 'history', id] as const,
}
