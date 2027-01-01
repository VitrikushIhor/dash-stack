import { toast } from 'sonner'
import { ROUTES } from '@/shared/config'

export function redirectToSignIn(): void {
  if (
    typeof window !== 'undefined' &&
    !window.location.pathname.startsWith(ROUTES.signIn)
  ) {
    toast.error('Session expired!')
    window.location.href = ROUTES.signIn
  }
}
