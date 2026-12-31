import { type NextRequest, NextResponse } from 'next/server'
import {
  type ProxyRouteContext,
  SOCIAL_CHAT_TARGET,
  forwardProxyRequestFacade,
} from '@/shared/api/proxy'
import { env } from '@/shared/config/env'

async function handle(req: NextRequest, { params }: ProxyRouteContext) {
  if (!env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED) {
    return new NextResponse(null, { status: 404 })
  }
  const { path } = await params
  return forwardProxyRequestFacade(req, path, SOCIAL_CHAT_TARGET)
}

export const GET = handle
export const POST = handle
export const PUT = handle
export const PATCH = handle
export const DELETE = handle
