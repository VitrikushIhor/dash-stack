import { QUERY_KEYS } from '@/shared/api'
import type { RequestList } from '../model/types'

export const chatRequestKeys = {
  all: [QUERY_KEYS.CHAT_REQUESTS] as const,
  list: (list: RequestList) => [...chatRequestKeys.all, 'list', list] as const,
}
