/**
 * Unpriced requests: a model missing from every price catalog keeps its token
 * statistics but must not contribute an invented dollar amount, so every
 * money aggregate the panels read turns `null` and the UI renders
 * 不适用（无价格） instead.
 */
import { describe, expect, it } from 'vitest'
import { deriveModelTrace, deriveSession, tracePointsOf } from '../src/client/settings/stats'
import { scopeToWindow } from '../src/client/settings/session-import'
import type { ImportedSession, SessionRequest } from '../src/client/settings/session-import'
import type { Prices } from '../src/math'

const request = (inputTokens: number, missTokens: number, model: string): SessionRequest => ({
  inputTokens, missTokens, outputTokens: 20, turn: 1, step: 1, time: 0,
  provider: 'p', model,
})

const session = (requests: SessionRequest[]): ImportedSession => ({
  sessionId: 's', title: 't', requests, skipped: 0, hasMore: false,
  segments: [], rebuilds: [],
})

const PRICES: Prices = { hit: 0.003, miss: 0.15, output: 0.6 }

describe('deriveSession with unpriced models', () => {
  it('keeps token totals but nulls every money aggregate', () => {
    const derived = deriveSession(session([request(1000, 500, 'known')]), () => PRICES)
    expect(derived.totals).toEqual({ A: 1000, U: 500, O: 20, H: 500 })
    expect(derived.costs?.hit).toBeCloseTo((0.003 * 500) / 1e6, 15)
    expect(derived.costs?.miss).toBeCloseTo((0.15 * 500) / 1e6, 15)
    expect(derived.costs?.out).toBeCloseTo((0.6 * 20) / 1e6, 15)
    expect(derived.costs?.total).toBeCloseTo((0.003 * 500 + 0.15 * 500 + 0.6 * 20) / 1e6, 15)
    expect(derived.segments[0]?.cost).not.toBeNull()
  })

  it('an unpriced request nulls the session costs and its segment', () => {
    const derived = deriveSession(
      session([request(1000, 500, 'known'), request(2000, 100, 'unknown')]),
      (req) => req.model === 'known' ? PRICES : undefined,
    )
    expect(derived.totals).toEqual({ A: 3000, U: 600, O: 40, H: 2400 })
    expect(derived.costs).toBeNull()
    expect(derived.rows[0]?.cost).not.toBeNull()
    expect(derived.rows[1]?.cost).toBeNull()
    // Different models are different billing segments; the unpriced one is hollow.
    expect(derived.segments).toHaveLength(2)
    expect(derived.segments[0]?.cost).not.toBeNull()
    expect(derived.segments[1]?.cost).toBeNull()
    expect(derived.periods[0]?.cost).toBeNull()
  })

  it('the cumulative share curve reads null from the first unpriced request on', () => {
    const derived = deriveSession(
      session([request(1000, 500, 'known'), request(2000, 100, 'unknown'), request(2000, 100, 'known')]),
      (req) => req.model === 'unknown' ? undefined : PRICES,
    )
    expect(derived.shareCurve[0]).not.toBeNull()
    expect(derived.shareCurve[1]).toBeNull()
    expect(derived.shareCurve[2]).toBeNull()
  })

  it('trace points carry the hole instead of a zero cost', () => {
    const derived = deriveSession(
      session([request(1000, 500, 'known'), request(2000, 100, 'unknown')]),
      (req) => req.model === 'known' ? PRICES : undefined,
    )
    const points = tracePointsOf(derived)
    expect(points[0]?.cost).not.toBeNull()
    expect(points[1]?.cost).toBeNull()
    expect(points[1]?.cumCost).toBeNull()
    expect(points[1]?.input).toBe(2000)
  })

  it('the simulated model trace without prices keeps tokens and nulls money', () => {
    const points = deriveModelTrace([100, 200], undefined, 20, 'm')
    expect(points[0]?.cost).toBeNull()
    expect(points[0]?.cumCost).toBeNull()
    expect(points[1]?.input).toBe(200)
    expect(points[1]?.hit).toBe(100)
  })
})

describe('scopeToWindow', () => {
  const windowed = (requests: SessionRequest[], windowRequests: number, rebuilds: readonly number[] = []): ImportedSession => ({
    sessionId: 's', title: 't', requests, skipped: 0, hasMore: false,
    segments: [], rebuilds, windowRequests,
  })

  it('slices the trailing window, shifts rebuild indexes and recomputes segments', () => {
    // Four requests, two models; rebuilds land at global 0 (behind the window) and 2 (inside).
    const requests = [
      request(100, 100, 'a'),
      request(200, 100, 'a'),
      request(300, 150, 'b'),
      request(400, 100, 'b'),
    ]
    const view = scopeToWindow(windowed(requests, 3, [0, 2]))
    expect(view.requests).toHaveLength(3)
    expect(view.requests[0]?.inputTokens).toBe(200)
    // The global rebuild at index 2 becomes 1; the one at index 0 stays behind.
    expect(view.rebuilds).toEqual([1])
    // The sliced run keeps two segments: a (1 request), b (2 requests).
    expect(view.segments).toEqual([
      { provider: 'p', model: 'a', from: 0, to: 0, requests: 1 },
      { provider: 'p', model: 'b', from: 1, to: 2, requests: 2 },
    ])
    expect(view.hasMore).toBe(true)
  })

  it('returns the input unchanged when the window covers everything or is unknown', () => {
    const requests = [request(100, 100, 'a'), request(200, 100, 'a')]
    const covering = windowed(requests, 2)
    const beyond = windowed(requests, 5)
    const unknown = { ...windowed(requests, 2), windowRequests: null }
    expect(scopeToWindow(covering)).toBe(covering)
    expect(scopeToWindow(beyond)).toBe(beyond)
    expect(scopeToWindow(unknown)).toBe(unknown)
  })
})
