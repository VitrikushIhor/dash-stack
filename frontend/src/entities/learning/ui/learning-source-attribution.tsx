import { getFileUrl } from '@/shared/api'
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/core/avatar'
import { type LearningSourceAttribution as SourceAttribution } from '../model/schemas/learning-source-attribution.schema'

export function LearningSourceAttribution({
  attribution,
}: {
  attribution: SourceAttribution
}) {
  const avatarUrl = getFileUrl(attribution.avatarKey)
  return (
    <div className='text-muted-foreground mt-4 flex items-center gap-2 text-sm'>
      <Avatar className='size-7' aria-hidden='true'>
        {avatarUrl ? <AvatarImage src={avatarUrl} alt='' /> : null}
        <AvatarFallback>
          {attribution.displayName.slice(0, 1).toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <span>
        Created by{' '}
        <span className='text-foreground font-medium'>
          {attribution.displayName}
        </span>
      </span>
    </div>
  )
}
