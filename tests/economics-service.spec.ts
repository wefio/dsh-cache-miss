/** The economics service: provide/consume round trip over a fake context. */
import { describe, expect, it } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { ECONOMICS_SERVICE, registerEconomicsService, type EconomicsApi } from '../src/client/service'

/** Minimal context: records provides and serves the fake sessions service. */
function fakeContext(withSessions: boolean = true): Context & { provided: Map<string, unknown> } {
  const provided = new Map<string, unknown>()
  const ctx = {
    provided,
    get(name: string) {
      if (name === 'sessions' && !withSessions) return undefined
      return provided.get(name)
    },
    provide(name: string, value: unknown) {
      provided.set(name, value)
      return () => { provided.delete(name) }
    },
  }
  return ctx as unknown as Context & { provided: Map<string, unknown> }
}

describe('economics service', () => {
  it('provides the API and revokes it on dispose', () => {
    const ctx = fakeContext()
    const dispose = registerEconomicsService(ctx)
    const api = ctx.provided.get(ECONOMICS_SERVICE) as EconomicsApi | undefined
    expect(api).toBeDefined()
    expect(api?.current()).toBeNull()
    dispose()
    expect(ctx.provided.has(ECONOMICS_SERVICE)).toBe(false)
  })

  it('degrades quietly without the sessions service', async () => {
    const ctx = fakeContext(false)
    const dispose = registerEconomicsService(ctx)
    const api = ctx.provided.get(ECONOMICS_SERVICE) as EconomicsApi
    expect(api.sessions()).toEqual([])
    await expect(api.import('missing')).resolves.toBeNull()
    expect(api.current()).toBeNull()
    dispose()
  })

  it('notifies subscribers after an import lands', async () => {
    const ctx = fakeContext()
    const dispose = registerEconomicsService(ctx)
    const api = ctx.provided.get(ECONOMICS_SERVICE) as EconomicsApi
    // No real session service: import resolves to null, but the notification
    // path must still fire so consumers can forget a cleared summary.
    let calls = 0
    api.subscribe(() => { calls += 1 })
    await api.import('whatever')
    expect(calls).toBe(1)
    dispose()
  })
})
