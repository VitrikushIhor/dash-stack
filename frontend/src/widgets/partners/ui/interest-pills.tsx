import type { Interest } from '@/shared/api/social-api'
import { Pill } from '@/shared/ui/pill'
import { getInterestLabel } from '@/entities/language-profile'

export function InterestPills({
  interests,
}: {
  interests: readonly Interest[]
}) {
  return interests.map((interest) => (
    <Pill
      key={interest}
      className='bg-muted text-muted-foreground py-1 font-medium'
    >
      {getInterestLabel(interest)}
    </Pill>
  ))
}
