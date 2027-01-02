import { z } from 'zod'
import {
  isValidOAuthConfiguration,
  isValidProductionOrigin,
  isValidProductionServiceOrigin,
  isValidProductionUrl,
} from './env-validation'

// Docker passes an unset build argument as an empty string.
function blankAsUnset<T extends z.ZodType>(schema: T) {
  return z.preprocess((value) => (value === '' ? undefined : value), schema)
}

type SocialChatEnv = {
  NODE_ENV: string
  NEXT_PUBLIC_SOCIAL_CHAT_ENABLED: boolean
  NEXT_PUBLIC_SOCIAL_CHAT_HUB_URL?: string
  SOCIAL_CHAT_URL?: string
}

const optionalHttpUrl = z.url({ protocol: /^https?$/ }).optional()

// A wrong address must not break the app while chat is off, so the fields accept any text
// and are checked here.
function checkSocialChatUrls(
  value: SocialChatEnv,
  context: z.RefinementCtx
): void {
  if (!value.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED) return

  const { SOCIAL_CHAT_URL: url, NEXT_PUBLIC_SOCIAL_CHAT_HUB_URL: hubUrl } =
    value
  const isProduction = value.NODE_ENV === 'production'
  const isUrlValid = isProduction
    ? isValidProductionServiceOrigin(url ?? '')
    : optionalHttpUrl.safeParse(url).success
  const isHubUrlValid = isProduction
    ? isValidProductionUrl(hubUrl ?? '')
    : optionalHttpUrl.safeParse(hubUrl).success

  if (!isUrlValid) {
    context.addIssue({
      code: 'custom',
      path: ['SOCIAL_CHAT_URL'],
      message:
        'Valid origin required when chat is on (HTTPS or a private service name in production)',
    })
  }
  if (!isHubUrlValid) {
    context.addIssue({
      code: 'custom',
      path: ['NEXT_PUBLIC_SOCIAL_CHAT_HUB_URL'],
      message: 'Valid address required when chat is on (HTTPS in production)',
    })
  }
}

export const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    AWS_CLOUDFRONT_DOMAIN: z.string().optional(),
    NEXT_PUBLIC_API_URL: z.url().optional(),
    NEXT_PUBLIC_AUTH0_DOMAIN: z.string().optional(),
    NEXT_PUBLIC_AUTH0_CLIENT_ID: z.string().optional(),
    NEXT_PUBLIC_APP_URL: z.string().optional(),
    FRONTEND_URL: z.string().optional(),
    API_URL: z.url().optional(),
    COOKIE_SECURE: z.string().optional(),
    NEXT_PUBLIC_SOCIAL_CHAT_ENABLED: blankAsUnset(
      z.stringbool({ truthy: ['true'], falsy: ['false'] }).default(false)
    ),
    NEXT_PUBLIC_SOCIAL_CHAT_HUB_URL: blankAsUnset(z.string().optional()),
    SOCIAL_CHAT_URL: blankAsUnset(z.string().optional()),
  })
  .superRefine(checkSocialChatUrls)
  .superRefine((value, context) => {
    if (value.NODE_ENV !== 'production') return

    const appOrigin = value.NEXT_PUBLIC_APP_URL ?? value.FRONTEND_URL
    if (!appOrigin || !isValidProductionOrigin(appOrigin)) {
      context.addIssue({
        code: 'custom',
        path: ['NEXT_PUBLIC_APP_URL'],
        message: 'Valid app origin required in production',
      })
    }

    const domain = value.NEXT_PUBLIC_AUTH0_DOMAIN
    const clientId = value.NEXT_PUBLIC_AUTH0_CLIENT_ID
    const hasOAuthConfiguration = Boolean(domain || clientId)

    if (
      hasOAuthConfiguration &&
      !isValidOAuthConfiguration(
        domain,
        clientId,
        value.NEXT_PUBLIC_APP_URL ?? value.FRONTEND_URL
      )
    ) {
      context.addIssue({
        code: 'custom',
        path: ['NEXT_PUBLIC_AUTH0_DOMAIN'],
        message: 'Invalid OAuth configuration',
      })
    }

    if (!value.API_URL) {
      context.addIssue({
        code: 'custom',
        path: ['API_URL'],
        message: 'Required in production',
      })
    } else if (!isValidProductionServiceOrigin(value.API_URL)) {
      context.addIssue({
        code: 'custom',
        path: ['API_URL'],
        message: 'HTTPS or a private service name required',
      })
    }
  })
