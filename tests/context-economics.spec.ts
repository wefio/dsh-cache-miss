/**
 * Acceptance cases for the context-economics math core (spec §16).
 *
 * The prices below are fixed test data only; no model defaults are asserted here.
 */
import { describe, expect, it } from 'vitest'
import {
  PRICE_UNIT, accumulate, billShares, normalizedBill, requestCost, totalCost,
  type Prices, type Usage,
} from '../src/math/accounting'
import { extremalRuns, hitAreaMax, hitAreaMin, shapeFactorBounds } from '../src/math/bounds'
import {
  criticalHitRate, criticalVerdict, cumulativeCriticalTurn, latestFirstCrossing, missToHitRatio,
  singleTurnBoundary,
} from '../src/math/critical'
import { growthFacts, uniformToLength, uniformDeltas, curveDeltas, shapeFactorFromKappa } from '../src/math/growth'
import { combinePeriods, periodFacts, uniformPeriod } from '../src/math/periods'
import { capacityLimit, cycleArea, cycleCost, cycleMiss, referenceCycle, referenceTriggerLength } from '../src/math/window'

const Q = PRICE_UNIT
const PRICES: Prices = { hit: 0.003, miss: 0.15, output: 0.6 }
const R = 50

const usage = (inputTokens: number, missTokens: number, outputTokens = 0): Usage =>
  ({ inputTokens, missTokens, outputTokens })

describe('test 1 — uniform growth from empty context to 1M', () => {
  const cases: ReadonlyArray<readonly [step: number, expected: number]> = [
    [1, 1500.1485], [10, 150.1485], [100, 15.1485], [1000, 1.6485], [10000, 0.2985],
  ]
  it.each(cases)('step %i tokens costs $%f of input', (step, expected) => {
    const deltas = uniformToLength(1_000_000, step)
    expect(deltas).not.toBeNull()
    const facts = growthFacts(deltas ?? [])
    expect(facts).not.toBeNull()
    if (facts === null) return
    const input = (PRICES.hit * facts.H + PRICES.miss * facts.N) / Q
    expect(input).toBeCloseTo(expected, 8)
    // The same number must come out of the general two-bucket billing identity.
    const billed = totalCost({ A: facts.A, U: facts.N, O: 0, H: facts.H }, PRICES)
    expect(billed).toBeCloseTo(expected, 8)
  })
})

describe('test 2 — cumulative critical point', () => {
  it('uses r = 50, m_crit = 101, h_crit = 50/51, T_boundary = 50L/51', () => {
    expect(missToHitRatio(PRICES)).toBe(R)
    expect(cumulativeCriticalTurn(0.5, R)).toBe(101)
    expect(criticalHitRate(R)).toBeCloseTo(50 / 51, 12)
    expect(singleTurnBoundary(1_000_000, R)).toBeCloseTo((50 * 1_000_000) / 51, 6)
  })

  it('classifies a fixed (m, N) family with the strict bounds', () => {
    expect(criticalVerdict(5, 6, R)).toBe('none')
    expect(criticalVerdict(1000, 1000, R)).toBe('all')
    expect(criticalVerdict(100, 1_000_000, R)).toBe('partial')
  })
})

describe('test 3 — growth shape', () => {
  const sequences: ReadonlyArray<readonly [readonly number[], number, number]> = [
    [[1, 2, 3, 4, 5], 20, 1 / 3],
    [[3, 3, 3, 3, 3], 30, 1 / 2],
    [[5, 4, 3, 2, 1], 40, 2 / 3],
  ]
  it.each(sequences)('sequence %j has H = %i and k = %f', (deltas, H, k) => {
    const facts = growthFacts(deltas)
    expect(facts).not.toBeNull()
    if (facts === null) return
    expect(facts.N).toBe(15)
    expect(facts.m).toBe(5)
    expect(facts.H).toBe(H)
    expect(facts.k).toBeCloseTo(k, 12)
  })
})

describe('test 4 — area bounds', () => {
  it('reaches both strict bounds with constructible trajectories', () => {
    expect(hitAreaMin(100)).toBe(4950)
    expect(hitAreaMax(100, 1_000_000)).toBe(98_995_050)
    const runs = extremalRuns(100, 1_000_000)
    expect(runs).not.toBeNull()
    if (runs === null) return
    expect(runs.factsMax.H).toBe(98_995_050)
    expect(runs.factsMin.H).toBe(4950)
    expect(runs.maxHit[0]).toBe(999_901)
    expect(runs.minHit[99]).toBe(999_901)
    const bounds = shapeFactorBounds(100, 1_000_000)
    expect(bounds).not.toBeNull()
    if (bounds === null) return
    expect(bounds.min).toBeCloseTo(4950 / (99 * 1_000_000), 12)
    expect(bounds.max).toBeCloseTo(98_995_050 / (99 * 1_000_000), 12)
  })
})

describe('test 5 — multi-period cache rebuild', () => {
  const requests: Usage[] = [
    usage(100, 100), usage(200, 100), usage(300, 100),
    usage(350, 350), usage(450, 100), usage(500, 50),
  ]

  it('accumulates A = 1900, U = 800, H = 1100', () => {
    const totals = accumulate(requests)
    expect(totals).toEqual({ A: 1900, U: 800, O: 0, H: 1100 })
  })

  it('agrees with per-request billing', () => {
    const totals = accumulate(requests)
    expect(totals).not.toBeNull()
    if (totals === null) return
    const perRequest = requests.reduce((sum, request) => sum + (requestCost(request, PRICES) ?? Number.NaN), 0)
    expect(perRequest).toBeCloseTo(totalCost(totals, PRICES) ?? Number.NaN, 12)
  })

  it('splits into two periods ending at 300 and 500', () => {
    const first = periodFacts({ startLength: 0, deltas: [100, 100, 100], reusablePrefix: 0 })
    const second = periodFacts({ startLength: 0, deltas: [350, 100, 50], reusablePrefix: 0 })
    expect(first?.N).toBe(300)
    expect(second?.N).toBe(500)
    expect(first?.U).toBe(300)
    expect(second?.U).toBe(500)
    const totals = combinePeriods([first, second].filter(period => period !== null))
    expect(totals).toEqual({ A: 1900, U: 800, O: 0, H: 1100 })
  })
})

describe('test 6 — partial cache rebuild', () => {
  it('keeps only the reusable prefix out of the miss count', () => {
    const period = periodFacts({ startLength: 0, deltas: [350, 100, 50], reusablePrefix: 100 })
    expect(period?.N).toBe(500)
    expect(period?.U).toBe(400)
  })

  it('rejects a reusable prefix longer than the period first request', () => {
    // First request is 10K, last request is 100K. A 20K prefix cannot have been
    // present when the period started even though it fits under the final length.
    expect(periodFacts({ startLength: 0, deltas: [10_000, 90_000], reusablePrefix: 10_000 })?.N).toBe(100_000)
    expect(periodFacts({ startLength: 0, deltas: [10_000, 90_000], reusablePrefix: 10_001 })).toBeNull()
    expect(periodFacts({ startLength: 0, deltas: [10_000, 90_000], reusablePrefix: 20_000 })).toBeNull()
    expect(uniformPeriod({ startLength: 10_000, step: 2_000, requests: 10, reusablePrefix: 12_000 })?.U).toBe(30_000 - 12_000)
    expect(uniformPeriod({ startLength: 10_000, step: 2_000, requests: 10, reusablePrefix: 12_001 })).toBeNull()
  })
})

describe('test 7 — long-run average cost curve', () => {
  const params = { startLength: 25_000, step: 2_000, reusablePrefix: 0, boundaryCost: 0.009 }
  const noOutput: Prices = { hit: 0.003, miss: 0.15, output: 0 }

  it('finds the reference cycle at 65 requests / 155K context', () => {
    expect(referenceCycle(params, noOutput)).toBeCloseTo(65, 9)
    expect(referenceTriggerLength(params, noOutput)).toBeCloseTo(155_000, 6)
  })

  it('prices that cycle at $0.04953, $0.000762 per request', () => {
    expect(cycleArea(params, 65)).toBe(5_915_000)
    expect(cycleMiss(params, 65)).toBe(155_000)
    const cost = cycleCost(params, noOutput, 65)
    expect(cost).toBeCloseTo(0.04953, 10)
    expect((cost ?? Number.NaN) / 65).toBeCloseTo(0.000762, 9)
  })

  it('respects the capacity limit', () => {
    expect(capacityLimit(1_000_000, 25_000, 2_000)).toBe(487)
  })

  it('bounds the reusable prefix by the first request input, not by the final length', () => {
    const firstRequest = 10_000
    const base = { startLength: 10_000, step: 2_000, boundaryCost: 0.009 }
    const valid = { ...base, reusablePrefix: 12_000 }
    const tooLong = { ...base, reusablePrefix: 12_001 }
    // At m=45 the cycle ends at 100K, yet the prefix still must fit the first 12K prompt.
    expect(cycleMiss(valid, 45)).toBe(100_000 - 12_000)
    expect(cycleMiss(tooLong, 45)).toBeNull()
    expect(cycleArea(tooLong, 45)).toBeNull()
    expect(cycleCost(tooLong, noOutput, 45)).toBeNull()
    expect(referenceCycle(tooLong, noOutput)).toBeNull()
    expect(referenceCycle(valid, noOutput)).not.toBeNull()
    expect(cycleMiss({ ...base, reusablePrefix: firstRequest + 2_001 }, 45)).toBeNull()
  })
})

describe('test 8 — latest first crossing', () => {
  it('needs turn 566, whose length no longer fits the window', () => {
    const cross = latestFirstCrossing(1_000_000, R)
    expect(cross).not.toBeNull()
    if (cross === null) return
    expect(cross.turn).toBe(566)
    expect(cross.T).toBe(1_013_272)
  })

  it('matches the reference trajectory at turns 565 and 566', () => {
    let T = 0
    let H = 0
    const lengths: number[] = []
    for (let turn = 1; turn <= 566; turn += 1) {
      H += T
      T = Math.max(T + 1, Math.floor(H / R) + 1)
      lengths.push(T)
    }
    expect(lengths[564]).toBe(993_404)
    expect(lengths[565]).toBe(1_013_272)
  })
})

describe('test 9 — generality and invalid input', () => {
  it('reports undefined ratios instead of NaN when cache pricing is absent', () => {
    const free: Prices = { hit: 0, miss: 0.15, output: 0.6 }
    expect(missToHitRatio(free)).toBeNull()
    expect(criticalHitRate(null)).toBeNull()
    expect(singleTurnBoundary(1_000_000, null)).toBeNull()
    expect(totalCost({ A: 1000, U: 1000, O: 0, H: 0 }, free)).toBeCloseTo(0.00015, 12)
  })

  it('handles equal miss and hit prices', () => {
    const flat: Prices = { hit: 0.1, miss: 0.1, output: 0.2 }
    expect(missToHitRatio(flat)).toBe(1)
    expect(criticalHitRate(1)).toBe(0.5)
    expect(totalCost({ A: 2_000_000, U: 1_000_000, O: 0, H: 1_000_000 }, flat)).toBeCloseTo(0.2, 12)
  })

  it('handles a model without caching (every input token misses)', () => {
    const totals = accumulate([usage(1000, 1000), usage(2000, 2000)])
    expect(totals).toEqual({ A: 3000, U: 3000, O: 0, H: 0 })
    if (totals === null) return
    const shares = billShares(totals, PRICES)
    expect(shares?.hitShare).toBe(0)
    expect(shares?.missShare).toBe(1)
  })

  it('treats a single request as having no shape factor', () => {
    const facts = growthFacts([1000])
    expect(facts?.k).toBeNull()
    expect(facts?.meanArrival).toBe(1)
  })

  it('allocates the remainder instead of dropping it', () => {
    const deltas = uniformToLength(10, 3)
    expect(deltas).toEqual([3, 3, 3, 1])
    const facts = growthFacts(deltas ?? [])
    expect(facts?.N).toBe(10)
    expect(facts?.m).toBe(4)
  })

  it('refuses impossible inputs', () => {
    expect(uniformToLength(0, 3)).toBeNull()
    expect(uniformDeltas(0, 3)).toBeNull()
    expect(capacityLimit(1_000_000, 25_000, 0)).toBeNull()
    expect(usageProblemProbe(-1, 0)).toBeNull()
    expect(usageProblemProbe(10, 11)).toBeNull()
    expect(accumulate([usage(-1, 0)])).toBeNull()
    expect(totalCost({ A: 1, U: 1, O: 0, H: 0 }, { hit: -1, miss: 1, output: 1 })).toBeNull()
  })

  it('honours a price unit other than one million tokens', () => {
    const perToken: Prices = { hit: 0.003, miss: 0.15, output: 0.6, unit: 1 }
    expect(totalCost({ A: 10, U: 10, O: 0, H: 0 }, perToken)).toBeCloseTo(1.5, 12)
    expect(totalCost({ A: 10, U: 10, O: 0, H: 0 }, { ...perToken, unit: 0 })).toBeNull()
  })

  it('lets prices differ between requests', () => {
    const first = requestCost(usage(1000, 1000), { hit: 0.003, miss: 0.15, output: 0.6 })
    const second = requestCost(usage(1000, 0), { hit: 0.003, miss: 0.15, output: 0.6 })
    expect(first).toBeCloseTo(0.00015, 12)
    expect(second).toBeCloseTo(0.000003, 12)
  })

  it('keeps normalised shares summing to one', () => {
    const bill = normalizedBill({ A: 2_000_000, U: 500_000, O: 100_000, H: 1_500_000 }, PRICES)
    const sum = (bill.fHit ?? Number.NaN) + (bill.fMiss ?? Number.NaN) + (bill.fOutput ?? Number.NaN)
    expect(sum).toBeCloseTo(1, 12)
  })

  it('maps continuous coefficients back to discrete shape factors', () => {
    expect(shapeFactorFromKappa(101, 1 / 3)).toBeCloseTo((101 / 3 - 0.5) / 100, 12)
    const uniform = growthFacts(uniformDeltas(100, 2000) ?? [])
    expect(uniform?.k).toBeCloseTo(0.5, 12)
    const doubled = curveDeltas(1000, 1_000_000, 'accelerating')
    const facts = growthFacts(doubled ?? [])
    expect(facts?.N).toBe(1_000_000)
    expect(facts?.k).toBeLessThan(0.5)
  })
})

/** Probe a usage record directly, returning null when it is invalid. */
function usageProblemProbe(input: number, miss: number): Usage | null {
  const record = usage(input, miss)
  return requestCost(record, PRICES) === null ? null : record
}
