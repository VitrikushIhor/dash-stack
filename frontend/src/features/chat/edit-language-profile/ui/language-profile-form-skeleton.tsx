import { Skeleton } from '@/shared/ui/core/skeleton'

export function LanguageProfileFormSkeleton() {
  return (
    <div className='bg-card flex flex-col gap-6 rounded-xl border p-4 shadow-xs sm:p-6'>
      <div className='flex items-center gap-4'>
        <Skeleton className='size-16 rounded-full' />
        <Skeleton className='h-9 flex-1' />
      </div>
      <div className='grid gap-4 sm:grid-cols-2'>
        <Skeleton className='h-9' />
        <Skeleton className='h-9' />
        <Skeleton className='h-9 sm:col-span-2' />
      </div>
      <Skeleton className='h-26' />
      <Skeleton className='h-26' />
      <Skeleton className='h-9 w-48 self-end' />
    </div>
  )
}
