import type { CefrLevel } from '@/shared/api/social-api'
import { LevelPill } from '@/shared/ui/level-pill'

/** On their tint, `text-primary` of these levels has a contrast below 4.5. */
const READABLE_TEXT: Partial<Record<CefrLevel, string>> = {
  B1: 'text-foreground',
  B2: 'text-foreground',
}

export function PartnerLevelPill({ level }: { level: CefrLevel }) {
  return <LevelPill level={level} className={READABLE_TEXT[level]} />
}
