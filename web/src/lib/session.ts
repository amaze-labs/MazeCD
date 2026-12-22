import { ApiError } from '../api/client'

/**
 * Is there a session? Asked once at start-up, and only an answer counts.
 *
 * A 401 is MazeCD saying no. Anything else -- no network, a proxy's 502 while
 * the pod is being replaced -- says nothing about the cookie, which lasts 90
 * days: treating it as a no would send the operator to type a password that
 * was never the problem. So it keeps asking until it is told.
 */
export async function checkSession(o: {
  ask: () => Promise<unknown>
  onAnswer: (authenticated: boolean) => void
  onUnreachable: (reason: string) => void
  wait: () => Promise<void>
  signal: AbortSignal
}): Promise<void> {
  while (!o.signal.aborted) {
    try {
      await o.ask()
      if (!o.signal.aborted) o.onAnswer(true)
      return
    } catch (e) {
      if (o.signal.aborted) return
      if (e instanceof ApiError && e.status === 401) return o.onAnswer(false)
      o.onUnreachable(e instanceof Error ? e.message : String(e))
    }
    await o.wait()
  }
}

/** What went wrong with a login, without blaming the password for a server
 * that never looked at it. */
export function loginError(e: unknown): string {
  const status = e instanceof ApiError ? e.status : 0
  if (status === 401) return 'That password was not accepted. Check it and try again.'
  if (status === 429) return 'Too many attempts. Wait a few minutes, then try again.'
  return 'MazeCD did not answer, so the password was not checked. Try again in a moment.'
}
