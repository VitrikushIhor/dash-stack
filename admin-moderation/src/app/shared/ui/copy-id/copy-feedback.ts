import { toast } from '@spartan-ng/brain/sonner'
import { copyToClipboard } from '../../util'

export const COPY_COPY = {
  copiedTitle: 'Copied',
  failedTitle: 'Couldn’t copy',
} as const

export async function copyWithToast(text: string, detail?: string): Promise<boolean> {
  const copied = await copyToClipboard(text)
  if (copied) toast.success(COPY_COPY.copiedTitle, { description: detail })
  else toast.error(COPY_COPY.failedTitle)
  return copied
}
