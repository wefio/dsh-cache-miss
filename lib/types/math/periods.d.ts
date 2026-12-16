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
import type { Totals } from './accounting.ts';
/** One cache-continuous period. */
export interface PeriodInput {
    /** Context length carried into the period (`B`). */
    readonly startLength: number;
    /** Increments inside the period, one per request. */
    readonly deltas: readonly number[];
    /** Prefix still cached when the period starts (`p`). */
    readonly reusablePrefix: number;
    /** Output tokens produced inside the period (`O`). */
    readonly outputTokens?: number;
}
/** Derived quantities of one period. */
export interface PeriodFacts {
    readonly m: number;
    /** Context length at the period's last request (`N`). */
    readonly N: number;
    /** Cumulative input inside the period (`A`). */
    readonly A: number;
    /** Cumulative miss inside the period (`U = N − p`). */
    readonly U: number;
    /** Cumulative hit inside the period (`H = A − U`). */
    readonly H: number;
    readonly O: number;
}
/**
 * Derive one period from its increments.
 * @param input - start length, increments, reusable prefix, and optional output.
 * @returns the period facts, or null when the input cannot describe a period.
 */
export declare function periodFacts(input: PeriodInput): PeriodFacts | null;
/** Uniform-growth period parameters. */
export interface UniformPeriodInput {
    readonly startLength: number;
    readonly step: number;
    readonly requests: number;
    readonly reusablePrefix: number;
    readonly outputTokens?: number;
}
/**
 * Closed-form period for uniform growth.
 * @param input - `A = mB + s·m(m+1)/2`, `N = B + s·m`, `U = N − p`.
 * @returns the period facts, or null when the input cannot describe a period.
 */
export declare function uniformPeriod(input: UniformPeriodInput): PeriodFacts | null;
/**
 * Add periods into whole-run totals.
 * @param periods - periods in any order.
 * @returns accumulated totals, or null when the list is empty.
 */
export declare function combinePeriods(periods: readonly PeriodFacts[]): Totals | null;
