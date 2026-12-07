/**
 * Cost critical points.
 *
 * Two different critical points must never be confused:
 *
 *  - cumulative: at the end of request `i`, total hit cost has caught up with
 *    total miss cost, `H ≥ r·U`;
 *  - single request: the next request's hit cost on the existing context equals
 *    the largest possible cost of its new tokens, `T = r·Δ`.
 *
 * The cumulative critical turn of an ideal monotonic run follows from
 * `H = (m−1)Nk` and `U = N`: `(m−1)k = r`, so `m = 1 + r/k`. With uniform growth
 * (`k = 1/2`) that is `m = 2r + 1`.
 */

import { hitAreaMax, hitAreaMin } from './bounds.ts'

import type { Prices } from './accounting.ts'

/** Price ratio `r = P_miss / P_hit`; null when the hit price is zero. */
export function missToHitRatio(prices: Prices): number | null {
  if (!(prices.hit > 0) || !Number.isFinite(prices.miss)) return null
  return prices.miss / prices.hit
}

/**
 * Cumulative critical turn implied by a fixed shape factor.
 *
 * Generalized by a target hit-spend share: the turn where the hit part of the
 * input spend reaches `hitShare` of the total input spend. `H/U = (m−1)k` grows
 * with every round, so setting `P_hit·H = hitShare/(1−hitShare)·P_miss·U` gives
 * `m = 1 + hitShare/(1−hitShare)·r/k`; the default share of one half reduces
 * to the classic `1 + r/k`.
 * @param k - shape factor, 0 < k ≤ 1.
 * @param r - price ratio.
 * @param hitShare - target share of input spend going to hits, 0 < share < 1.
 * @returns `m_crit`, or null when any input is out of range.
 */
export function cumulativeCriticalTurn(
  k: number | null,
  r: number | null,
  hitShare: number = 0.5,
): number | null {
  if (k === null || r === null) return null
  if (!(k > 0) || !(r > 0)) return null
  if (!(hitShare > 0) || !(hitShare < 1)) return null
  return 1 + (hitShare / (1 - hitShare)) * (r / k)
}

/**
 * Average per-request increment at which the critical turn equals `m`.
 * @param N - final context length.
 * @param k - shape factor.
 * @param r - price ratio.
 * @returns `s_crit = Nk/(r+k)`, or null when the inputs are out of range.
 */
export function criticalGrowthStep(N: number, k: number | null, r: number | null): number | null {
  if (k === null || r === null) return null
  if (!(N > 0) || !(k > 0) || !(r > 0)) return null
  return (N * k) / (r + k)
}

/**
 * Cumulative hit rate at which the hit part of the input spend reaches `hitShare`.
 *
 * With `H = hitShare/(1−hitShare)·r·U` the hit rate is `H/A = ρr/(ρr+1)` where
 * `ρ = hitShare/(1−hitShare)`; the default share of one half gives the classic
 * `r/(r+1)`.
 * @param r - price ratio.
 * @param hitShare - target share of input spend going to hits, 0 < share < 1.
 * @returns `h_crit`, or null when an input is unusable.
 */
export function criticalHitRate(r: number | null, hitShare: number = 0.5): number | null {
  if (r === null || !Number.isFinite(r) || r < 0) return null
  if (!(hitShare > 0) || !(hitShare < 1)) return null
  const rho = hitShare / (1 - hitShare)
  return (rho * r) / (rho * r + 1)
}

/**
 * Context length above which the cached history costs more than the largest
 * possible addition, `T_boundary = r·L/(r+1)`.
 * @param L - maximum input length allowed.
 * @param r - price ratio.
 * @returns the boundary length, or null when the inputs are unusable.
 */
export function singleTurnBoundary(L: number, r: number | null): number | null {
  if (r === null || !Number.isFinite(r) || r <= 0) return null
  if (!(L > 0)) return null
  return (r * L) / (r + 1)
}

/**
 * Increment at which the next request's hit cost equals its addition cost.
 * @param T - current context length.
 * @param r - price ratio.
 * @returns `Δ = T/r`, or null when the inputs are unusable.
 */
export function singleTurnEqualStep(T: number, r: number | null): number | null {
  if (r === null || !Number.isFinite(r) || r <= 0) return null
  if (!(T >= 0)) return null
  return T / r
}

/** One turn of the latest-first-crossing trajectory. */
export interface CrossTurn {
  readonly turn: number
  /** Context length the turn must reach (`T*`). */
  readonly T: number
  /** Cumulative hit area before the turn (`H*`). */
  readonly H: number
}

/**
 * Latest turn at which cumulative hit cost can still stay strictly below miss
 * cost, using the smallest legal growth at every step.
 *
 * `H_i = H_{i−1} + T_{i−1}`, `T_i = max(T_{i−1} + 1, ⌊H_i/r⌋ + 1)`.
 *
 * @param L - maximum input length allowed.
 * @param r - price ratio.
 * @param maxTurns - safety bound on the iteration count.
 * @returns the first turn whose required length exceeds `L`, or null when the
 * inputs are unusable or the bound is reached first.
 */
export function latestFirstCrossing(L: number, r: number | null, maxTurns = 5_000_000): CrossTurn | null {
  if (r === null || !Number.isFinite(r) || r <= 0) return null
  if (!(L > 0) || !Number.isInteger(maxTurns) || maxTurns <= 0) return null
  let T = 0
  let H = 0
  for (let turn = 1; turn <= maxTurns; turn += 1) {
    H += T
    const byCost = Math.floor(H / r) + 1
    T = Math.max(T + 1, byCost)
    if (T > L) return { turn, T, H }
  }
  return null
}

/** Whether every, some, or no trajectory has crossed the cumulative critical point. */
export type CriticalVerdict = 'none' | 'partial' | 'all'

/**
 * Classify a fixed-(m, N) family by whether `H ≥ r·N` can be reached.
 * @param m - request count.
 * @param N - final context length.
 * @param r - price ratio.
 * @returns the verdict, or null when the inputs are unusable.
 */
export function criticalVerdict(m: number, N: number, r: number | null): CriticalVerdict | null {
  if (r === null || !Number.isFinite(r) || r <= 0) return null
  const min = hitAreaMin(m)
  const max = hitAreaMax(m, N)
  if (min === null || max === null) return null
  const threshold = r * N
  if (max < threshold) return 'none'
  if (min >= threshold) return 'all'
  return 'partial'
}
