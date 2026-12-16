/**
 * Register into a service that may mount before or after this plugin.
 *
 * Loader entry order decides which of two sibling plugins applies first, so a
 * service this plugin contributes to can be absent at `apply()` time and appear
 * a moment later. Reading it once would then silently disable the contribution;
 * this helper registers now when the service is already there and otherwise
 * waits for it, exactly as a declared injection would.
 */
import type { Context } from '@deepseek-ai/cordis'

/** The `inject` call this helper needs, which the base types do not declare for
 * services contributed by other plugins. */
interface Injectable {
  inject(deps: readonly string[], callback: (scope: Context) => void): void
}

/**
 * Register into one service, present or future.
 * @param ctx - plugin context owning the registration.
 * @param name - exact service key.
 * @param register - builds the contribution; returns its disposer.
 * @returns a disposer that cancels the registration or the wait.
 */
export function whenService<T>(
  ctx: Context,
  name: string,
  register: (service: T) => () => void,
): () => void {
  const present = ctx.get(name) as T | undefined
  if (present !== undefined) return ctx.effect(() => register(present), `cache-miss: ${name}`)
  const injectable = ctx as unknown as Injectable
  if (typeof injectable.inject !== 'function') {
    console.warn(`[dsh-cache-miss] service "${name}" is absent and cannot be awaited; that half stays disabled`)
    return () => {}
  }
  try {
    injectable.inject([name], (scope) => {
      const service = scope.get(name) as T | undefined
      if (service === undefined) return
      scope.effect(() => register(service), `cache-miss: ${name}`)
    })
  } catch (error) {
    console.warn(`[dsh-cache-miss] failed to wait for service "${name}"`, error)
    return () => {}
  }
  return () => {}
}
