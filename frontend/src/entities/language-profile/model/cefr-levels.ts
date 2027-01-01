import { CefrLevel } from '@/shared/api/social-api'

export const CEFR_LEVELS = Object.values(CefrLevel)

export const CEFR_LEVEL_LABELS: Record<CefrLevel, string> = {
  A1: 'A1, beginner',
  A2: 'A2, elementary',
  B1: 'B1, intermediate',
  B2: 'B2, upper intermediate',
  C1: 'C1, advanced',
  C2: 'C2, proficient',
}
