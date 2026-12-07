/** Fitting the Lab presets to a real session's own request stream. */
import { describe, expect, it } from 'vitest'
import { fitFromSession, truncatePolynomial } from '../src/client/settings/fit'
import type { ImportedSession, SessionRequest } from '../src/client/settings/session-import'

const request = (inputTokens: number, missTokens: number, outputTokens = 20, contextWindow = 300_000): SessionRequest => ({
  inputTokens, missTokens, outputTokens, turn: 1, step: 1, time: 0,
  provider: 'deepseek-official', model: 'deepseek-v4-flash', contextWindow,
})

const session = (requests: SessionRequest[], rebuilds: number[] = []): ImportedSession => ({
  sessionId: 's', title: 't', requests, skipped: 0, hasMore: false,
  segments: [], rebuilds,
})

describe('fitFromSession', () => {
  it('reads the two-cycle shape out of the request stream', () => {
    // 100 → 110 → 120, rebuild to 50, then 60 → 70.
    const fit = fitFromSession(session([
      request(100, 100), request(110, 10), request(120, 10),
      request(50, 50), request(60, 10), request(70, 10),
    ], [3]))
    expect(fit).not.toBeNull()
    expect(fit?.requests).toBe(6)
    expect(fit?.finalLength).toBe(120)
    expect(fit?.cycleStart).toBe(75)          // median of 100 and 50
    expect(fit?.cycleStep).toBe(10)           // median positive delta
    expect(fit?.cyclePrefix).toBe(0)          // nothing survived either rebuild
    expect(fit?.outputPerTurn).toBe(20)
    expect(fit?.window).toBe(300_000)
    expect(fit?.cycles).toBe(2)
    expect(fit?.boundaryCost).toBe(0)
    // k = (510 − 120) / (5 · 120) = 0.65, and each cycle grows linearly, so the
    // numeric exponent lands on 1 with an almost perfect fit.
    expect(fit?.k).toBeCloseTo(0.65, 10)
    // Constant per-request growth is explained exactly by the parameter-free
    // linear family, which wins on AIC against the one-parameter families.
    expect(fit?.curve).toBe('linear')
    expect(fit?.families[0]?.family).toBe('linear')
    expect(fit?.families[0]?.r2 ?? 0).toBeGreaterThan(0.999)
  })

  it('keeps a surviving prefix and falls back to the power curve when no fixed shape fits', () => {
    // A long flat start with a late spike: k lands outside the three fixed shapes.
    const requests = [
      request(1_000, 1_000), request(1_000, 0), request(1_000, 0), request(1_000, 0),
      request(100_000, 99_000),
    ]
    const fit = fitFromSession(session(requests))
    expect(fit?.curve).toBe('power')
    // A late spike wants a very convex curve, so the exponent saturates the slider.
    expect(fit?.alpha).toBeGreaterThan(1.5)
    expect(fit?.alpha).toBeLessThanOrEqual(4)
    expect(fit?.r2).not.toBeNull()
    expect(fit?.r2 ?? 0).toBeLessThan(0.99)
    expect(fit?.cycles).toBe(1)
    expect(fit?.cycleStart).toBe(1_000)
  })

  it('has nothing to fit without priced requests', () => {
    expect(fitFromSession(session([]))).toBeNull()
  })
})

describe('truncatePolynomial', () => {
  it('stops at one term when the growth is already linear', () => {
    const lengths = [1000, 1100, 1200, 1300, 1400, 1500, 1600, 1700]
    const series = truncatePolynomial(lengths, [0])
    expect(series?.order).toBe(1)
    expect(series?.tailImprovement ?? 1).toBeLessThanOrEqual(1e-3)
  })

  it('keeps two terms when the growth is genuinely curved', () => {
    const lengths = [1000, 1040, 1160, 1360, 1640, 2000, 2440, 2960, 3560]
    const series = truncatePolynomial(lengths, [0])
    expect(series?.order).toBeGreaterThanOrEqual(2)
  })

  it('has nothing to truncate without enough points', () => {
    expect(truncatePolynomial([1000, 1100], [0])).toBeNull()
  })
})