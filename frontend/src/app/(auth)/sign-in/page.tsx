import { OAUTH_LOGIN_FAILURE } from '@/shared/api/oauth'
import { SignIn } from '@/views/auth'

interface SignInRouteProps {
  searchParams: Promise<{ redirect?: string; oauth?: string }>
}

export default async function SignInRoute({ searchParams }: SignInRouteProps) {
  const { redirect, oauth } = await searchParams

  return (
    <SignIn
      redirectTo={redirect}
      oauthFailed={oauth === OAUTH_LOGIN_FAILURE.QUERY_VALUE}
    />
  )
}
