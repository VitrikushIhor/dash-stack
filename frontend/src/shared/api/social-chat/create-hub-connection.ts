import type { HubConnection } from '@microsoft/signalr'
import { env } from '@/shared/config'

const HUB_URL =
  env.NEXT_PUBLIC_SOCIAL_CHAT_HUB_URL ?? 'http://localhost:8100/hubs/chat'

/** Loads SignalR on the first call, so pages without chat do not download it. */
export async function createHubConnection(
  requestToken: () => Promise<string>
): Promise<HubConnection> {
  const { HttpTransportType, HubConnectionBuilder, LogLevel } =
    await import('@microsoft/signalr')

  return (
    new HubConnectionBuilder()
      .withUrl(HUB_URL, {
        skipNegotiation: true,
        transport: HttpTransportType.WebSockets,
        accessTokenFactory: requestToken,
      })
      // SignalR writes the hub address with the token to the console.
      .configureLogging(LogLevel.None)
      .build()
  )
}
