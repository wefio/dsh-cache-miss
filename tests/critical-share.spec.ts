/** The generalized critical points: a target hit-spend share replaces 50/50. */
import { describe, expect, it } from 'vitest'
import { criticalHitRate, cumulativeCriticalTurn } from '../src/math/critical'

describe('cumulativeCriticalTurn with a hit-spend share', () => {
  it('reduces to the classic 1 + r/k at the default half share', () => {
    expect(cumulativeCriticalTurn(0.5, 50)).toBe(101)
    expect(cumulativeCriticalTurn(0.5, 50, 0.5)).toBe(101)
  })

  it('scales with the target share: a 75% hit share needs three times the ratio', () => {
    // ρ = 0.75/0.25 = 3 ⇒ m = 1 + 3·(50/0.5) = 301.
    expect(cumulativeCriticalTurn(0.5, 50, 0.75)).toBe(301)
    // A 25% share is reached sooner: ρ = 1/3 ⇒ m ≈ 34.33.
    expect(cumulativeCriticalTurn(0.5, 50, 0.25)).toBeCloseTo(1 + 50 / 1.5, 10)
  })

  it('rejects shares outside (0, 1)', () => {
    expect(cumulativeCriticalTurn(0.5, 50, 0)).toBeNull()
    expect(cumulativeCriticalTurn(0.5, 50, 1)).toBeNull()
  })
})

describe('criticalHitRate with a hit-spend share', () => {
  it('keeps r/(r+1) at the default and maps the share through ρ', () => {
    expect(criticalHitRate(50)).toBeCloseTo(50 / 51, 12)
    expect(criticalHitRate(50, 0.75)).toBeCloseTo(150 / 151, 12)
    expect(criticalHitRate(50, 0.25)).toBeCloseTo((50 / 3) / (50 / 3 + 1), 12)
  })

  it('rejects unusable shares', () => {
    expect(criticalHitRate(50, 0)).toBeNull()
    expect(criticalHitRate(50, 1)).toBeNull()
  })
})
