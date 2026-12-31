const BASE_DELAY_MS = 1_000
const MAX_DELAY_MS = 30_000

/**
 * The pause doubles with every failure in a row. Its random half spreads out clients that
 * lost the connection at the same moment, for example when the server restarts.
 */
export function reconnectDelay(failures: number): number {
  const ceiling = Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** failures)

  return (ceiling / 2) * (1 + Math.random())
}

export function pause(delayMs: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer)
      signal.removeEventListener('abort', finish)
      resolve()
    }
    const timer = setTimeout(finish, delayMs)
    signal.addEventListener('abort', finish, { once: true })
    if (signal.aborted) finish()
  })
}
