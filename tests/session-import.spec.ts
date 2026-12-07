/** The ideal-model prediction the calculator diffs against the real session. */
import { describe, expect, it } from 'vitest'
import { predictFor } from '../src/client/settings/session-import'
import { accumulate, totalCost } from '../src/math/accounting'

describe('predictFor', () => {
  it('predicts the ideal monotonic areas for the same lengths', () => {
    const prediction = predictFor([100, 200, 300])
    expect(prediction?.A).toBe(600)
    expect(prediction?.U).toBe(300)
    expect(prediction?.H).toBe(300)
    expect(prediction?.k).toBeCloseTo(0.5, 12)
  })

  it('has no prediction without requests', () => {
    expect(predictFor([])).toBeNull()
  })
})

describe('accounting identity', () => {
  it('prices a walked request list with hit + miss + output', () => {
    // The shape walkEconomics emits; the notice line's three-way split is hit =
    // T − U, and the cache-write part already sits inside U.
    const requests = [
      { inputTokens: 21_500, missTokens: 1500, outputTokens: 300, provider: 'p', model: 'm' },
      { inputTokens: 1000, missTokens: 100, outputTokens: 12, provider: 'p', model: 'm' },
    ]
    const totals = accumulate(requests)
    expect(totals).toEqual({ A: 22_500, U: 1600, O: 312, H: 20_900 })
    expect(totalCost(totals as never, { hit: 0.003, miss: 0.15, output: 0.6 })).toBeCloseTo(
      (0.003 * 20_900 + 0.15 * 1600 + 0.6 * 312) / 1_000_000, 15,
    )
  })
})
