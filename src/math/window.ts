/**
 * Cycle economics: what a chosen compaction window costs on average.
 *
 * For uniform growth inside a cycle of `m` requests,
 *
 *   A(m) = m·B + s·m(m+1)/2
 *   U(m) = B + s·m − p
 *   C(m) = [P_hit·A(m) + (P_miss − P_hit)·U(m) + P_out·O(m)] / Q + K
 *   C_avg(m) = C(m)/m = c + a·m + d/m
 *
 * with `a = P_hit·s/(2Q)` and `d = (P_miss − P_hit)(B − p)/Q + K`, so the
 * analytic reference minimum of the *average* sits at `m_ref = √(d/a)`.
 *
 * That reference is a property of the stated assumptions only. It is shown as a
 * guide line, never as an instruction to compact at that point.
 */

import { PRICE_UNIT } from './accounting.ts'

import type { Prices } from './accounting.ts'

/** Uniform-growth cycle parameters (all token counts). */
export interface CycleParams {
  /** Context carried into a cycle (`B`). */
  readonly startLength: number
  /** New tokens per request (`s`). */
  readonly step: number
  /** Prefix still cached when the cycle starts (`p`). */
  readonly reusablePrefix: number
  /** Extra boundary cost per cycle, in currency (`K`). */
  readonly boundaryCost: number
  /** Output tokens per request; defaults to 0. */
  readonly outputPerRequest?: number
}

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0

function valid(params: CycleParams): boolean {
  return isCount(params.startLength)
    && isCount(params.step)
    && isCount(params.reusablePrefix)
    && isCount(params.boundaryCost)
    && (params.outputPerRequest === undefined || isCount(params.outputPerRequest))
}

/**
 * Cumulative input inside a cycle of `m` requests.
 * @param params - cycle parameters.
 * @param m - request count.
 * @returns `A(m)`, or null when an input is invalid.
 */
export function cycleArea(params: CycleParams, m: number): number | null {
  if (!valid(params) || !Number.isInteger(m) || m <= 0) return null
  return m * params.startLength + (params.step * m * (m + 1)) / 2
}

/**
 * Cumulative miss inside a cycle of `m` requests.
 * @param params - cycle parameters.
 * @param m - request count.
 * @returns `U(m) = B + s·m − p`, or null when an input is invalid.
 */
export function cycleMiss(params: CycleParams, m: number): number | null {
  if (!valid(params) || !Number.isInteger(m) || m <= 0) return null
  if (params.reusablePrefix > params.startLength + params.step * m) return null
  return params.startLength + params.step * m - params.reusablePrefix
}

/**
 * Cost of one cycle, including its boundary cost.
 * @param params - cycle parameters.
 * @param prices - per-unit prices.
 * @param m - request count.
 * @returns `C(m)`, or null when an input is invalid.
 */
export function cycleCost(params: CycleParams, prices: Prices, m: number): number | null {
  const A = cycleArea(params, m)
  const U = cycleMiss(params, m)
  if (A === null || U === null) return null
  if (!(prices.hit >= 0) || !(prices.miss >= 0) || !(prices.output >= 0)) return null
  const unit = prices.unit ?? PRICE_UNIT
  if (!(unit > 0)) return null
  const output = (params.outputPerRequest ?? 0) * m
  return (prices.hit * A + (prices.miss - prices.hit) * U + prices.output * output) / unit
    + params.boundaryCost
}

/**
 * Average cost per request inside a cycle.
 * @param params - cycle parameters.
 * @param prices - per-unit prices.
 * @param m - request count.
 * @returns `C(m)/m`, or null when an input is invalid.
 */
export function cycleAverageCost(params: CycleParams, prices: Prices, m: number): number | null {
  const cost = cycleCost(params, prices, m)
  if (cost === null) return null
  return cost / m
}

/**
 * Analytic reference minimum of the average-cost curve under the stated
 * assumptions: `m_ref = √(2[(P_miss − P_hit)(B − p) + Q·K] / (P_hit·s))`.
 * @param params - cycle parameters.
 * @param prices - per-unit prices.
 * @returns the reference request count, or null when the curve has no minimum.
 */
export function referenceCycle(params: CycleParams, prices: Prices): number | null {
  if (!valid(params)) return null
  const unit = prices.unit ?? PRICE_UNIT
  if (!(unit > 0)) return null
  const marginal = (prices.miss - prices.hit) * (params.startLength - params.reusablePrefix) + unit * params.boundaryCost
  const slope = prices.hit * params.step
  if (!(slope > 0) || !(marginal > 0)) return null
  return Math.sqrt((2 * marginal) / slope)
}

/**
 * Context length a reference cycle reaches: `T_ref = B + s·m_ref`.
 * @param params - cycle parameters.
 * @param prices - per-unit prices.
 * @returns the trigger length, or null when no reference cycle exists.
 */
export function referenceTriggerLength(params: CycleParams, prices: Prices): number | null {
  const m = referenceCycle(params, prices)
  if (m === null) return null
  return params.startLength + params.step * m
}

/**
 * Largest request count that stays inside the window: `⌊(L − B)/s⌋`.
 * @param L - maximum context length.
 * @param B - cycle start length.
 * @param s - new tokens per request.
 * @returns the count, or null when the inputs cannot produce one.
 */
export function capacityLimit(L: number, B: number, s: number): number | null {
  if (!isCount(L) || !isCount(B) || !isCount(s)) return null
  if (L < B) return null
  if (s === 0) return null
  return Math.floor((L - B) / s)
}

/**
 * Requests left before the window fills, `(L − T)/s` — a capacity estimate, not a
 * task-length prediction.
 * @param L - maximum context length.
 * @param T - current context length.
 * @param s - new tokens per request.
 * @returns the estimate, or null when the inputs cannot produce one.
 */
export function roundsToLength(L: number, T: number, s: number): number | null {
  if (!isCount(L) || !isCount(T) || !isCount(s)) return null
  if (!(s > 0) || L < T) return null
  return (L - T) / s
}
