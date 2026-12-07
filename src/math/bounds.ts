/**
 * Strict discrete bounds on the cumulative hit area.
 *
 * Fixing the final length `N` and the request count `m` (at least one new token
 * per request) leaves exactly two extremal trajectories:
 *
 *   front-loaded  Δ = [N−m+1, 1, …, 1]  →  H_max = (m−1)(N − m/2)
 *   back-loaded   Δ = [1, …, 1, N−m+1]  →  H_min = m(m−1)/2
 *
 * Moving `δ` tokens from request `j` to an earlier request `i` changes the area
 * by `δ(j−i) > 0`, so every trajectory sits between these two. With per-request
 * growth limits `a ≤ Δ_i ≤ b` the same argument gives a greedy construction.
 */

import { growthFacts } from './growth.ts'

import type { GrowthFacts } from './growth.ts'

/** Smallest possible hit area for `m` requests: `m(m−1)/2`. */
export function hitAreaMin(m: number): number | null {
  if (!Number.isInteger(m) || m < 1) return null
  return (m * (m - 1)) / 2
}

/**
 * Largest possible hit area for `m` requests ending at `N`.
 * @param m - request count.
 * @param N - final context length.
 * @returns `H_max`, or null when the inputs cannot describe a run.
 */
export function hitAreaMax(m: number, N: number): number | null {
  if (!Number.isInteger(m) || m < 1) return null
  if (!Number.isFinite(N) || N <= 0) return null
  if (N < m) return null
  return (m - 1) * (N - m / 2)
}

/**
 * Shape-factor range implied by the two extremal trajectories.
 * @param m - request count.
 * @param N - final context length.
 * @returns the closed interval `[k_min, k_max]`, or null when it cannot exist.
 */
export function shapeFactorBounds(m: number, N: number): { min: number; max: number } | null {
  if (!Number.isInteger(m) || m < 2) return null
  if (!Number.isFinite(N) || N <= 0) return null
  const min = hitAreaMin(m)
  const max = hitAreaMax(m, N)
  if (min === null || max === null) return null
  const scale = (m - 1) * N
  return { min: min / scale, max: max / scale }
}

/** Extremal trajectories that reach the bounds. */
export interface ExtremalRuns {
  /** Front-loaded trajectory reaching `H_max`. */
  readonly maxHit: readonly number[]
  /** Back-loaded trajectory reaching `H_min`. */
  readonly minHit: readonly number[]
  readonly factsMax: GrowthFacts
  readonly factsMin: GrowthFacts
}

/**
 * Construct trajectories that reach the hit-area bounds under per-request limits.
 * @param m - request count.
 * @param N - final context length.
 * @param minPerRequest - smallest allowed increment (default 1).
 * @param maxPerRequest - largest allowed increment (default unbounded).
 * @returns both extremal runs, or null when no trajectory satisfies the limits.
 */
export function extremalRuns(
  m: number, N: number, minPerRequest = 1, maxPerRequest = Number.POSITIVE_INFINITY,
): ExtremalRuns | null {
  if (!Number.isInteger(m) || m < 1) return null
  if (!Number.isFinite(N) || N < 0) return null
  if (!Number.isFinite(minPerRequest) || minPerRequest < 0) return null
  if (!(maxPerRequest >= minPerRequest)) return null
  if (m * minPerRequest > N) return null
  if (N > m * maxPerRequest) return null
  const slackPerRequest = maxPerRequest - minPerRequest
  const build = (frontLoaded: boolean): number[] | null => {
    const deltas: number[] = Array.from({ length: m }, () => minPerRequest)
    let remaining = N - m * minPerRequest
    const order = frontLoaded
      ? Array.from({ length: m }, (_, index) => index)
      : Array.from({ length: m }, (_, index) => m - 1 - index)
    for (const index of order) {
      if (remaining <= 0) break
      const extra = Math.min(slackPerRequest, remaining)
      const current = deltas[index]
      if (current === undefined) return null
      deltas[index] = current + extra
      remaining -= extra
    }
    return remaining === 0 ? deltas : null
  }
  const maxDeltas = build(true)
  const minDeltas = build(false)
  if (maxDeltas === null || minDeltas === null) return null
  const factsMax = growthFacts(maxDeltas)
  const factsMin = growthFacts(minDeltas)
  if (factsMax === null || factsMin === null) return null
  return { maxHit: maxDeltas, minHit: minDeltas, factsMax, factsMin }
}
