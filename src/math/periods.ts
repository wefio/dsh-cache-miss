/**
 * Multi-period model: a run is a sequence of cache-continuous monotonic periods.
 *
 * Inside one period the reusable prefix stays cached, new tokens miss once, and
 * nothing is deleted. A period therefore has
 *
 *   U_period = N − p
 *
 * whatever happened between its first and last request: the misses of the
 * growing requests and the initial rebuild cancel each other in the telescoping
 * sum. Total cost is
 *
 *   C = [P_hit·ΣA_j + (P_miss − P_hit)·Σ(N_j − p_j) + P_out·O] / Q
 *
 * Compaction, full rebuilds, and partial prefix invalidations are all period
 * boundaries — none of them needs its own billing formula.
 */

import { growthFacts } from './growth.ts'

import type { Totals } from './accounting.ts'

/** One cache-continuous period. */
export interface PeriodInput {
  /** Context length carried into the period (`B`). */
  readonly startLength: number
  /** Increments inside the period, one per request. */
  readonly deltas: readonly number[]
  /** Prefix still cached when the period starts (`p`). */
  readonly reusablePrefix: number
  /** Output tokens produced inside the period (`O`). */
  readonly outputTokens?: number
}

/** Derived quantities of one period. */
export interface PeriodFacts {
  readonly m: number
  /** Context length at the period's last request (`N`). */
  readonly N: number
  /** Cumulative input inside the period (`A`). */
  readonly A: number
  /** Cumulative miss inside the period (`U = N − p`). */
  readonly U: number
  /** Cumulative hit inside the period (`H = A − U`). */
  readonly H: number
  readonly O: number
}

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0

/**
 * Derive one period from its increments.
 * @param input - start length, increments, reusable prefix, and optional output.
 * @returns the period facts, or null when the input cannot describe a period.
 */
export function periodFacts(input: PeriodInput): PeriodFacts | null {
  if (!isCount(input.startLength)) return null
  const facts = growthFacts(input.deltas)
  if (facts === null) return null
  const outputTokens = input.outputTokens ?? 0
  if (!isCount(outputTokens)) return null
  if (!isCount(input.reusablePrefix)) return null
  const N = input.startLength + facts.N
  // A reusable prefix must already exist in the period's first prompt. The
  // final length N says nothing about that: later requests may have grown a
  // long prompt after a small first request.
  const firstRequestLength = input.startLength + facts.lengths[0]!
  if (input.reusablePrefix > firstRequestLength) return null
  return {
    m: facts.m,
    N,
    A: facts.A + facts.m * input.startLength,
    U: N - input.reusablePrefix,
    H: facts.A + facts.m * input.startLength - (N - input.reusablePrefix),
    O: outputTokens,
  }
}

/** Uniform-growth period parameters. */
export interface UniformPeriodInput {
  readonly startLength: number
  readonly step: number
  readonly requests: number
  readonly reusablePrefix: number
  readonly outputTokens?: number
}

/**
 * Closed-form period for uniform growth.
 * @param input - `A = mB + s·m(m+1)/2`, `N = B + s·m`, `U = N − p`.
 * @returns the period facts, or null when the input cannot describe a period.
 */
export function uniformPeriod(input: UniformPeriodInput): PeriodFacts | null {
  const { startLength: B, step: s, requests: m, reusablePrefix: p } = input
  if (!isCount(B) || !isCount(s) || !isCount(p)) return null
  if (!Number.isInteger(m) || m <= 0) return null
  const outputTokens = input.outputTokens ?? 0
  if (!isCount(outputTokens)) return null
  const N = B + s * m
  if (p > B + s) return null
  const A = m * B + (s * m * (m + 1)) / 2
  return { m, N, A, U: N - p, H: A - (N - p), O: outputTokens }
}

/**
 * Add periods into whole-run totals.
 * @param periods - periods in any order.
 * @returns accumulated totals, or null when the list is empty.
 */
export function combinePeriods(periods: readonly PeriodFacts[]): Totals | null {
  if (periods.length === 0) return null
  let A = 0
  let U = 0
  let O = 0
  for (const period of periods) {
    if (!isCount(period.A) || !isCount(period.U) || !isCount(period.O)) return null
    A += period.A
    U += period.U
    O += period.O
  }
  return { A, U, O, H: A - U }
}
