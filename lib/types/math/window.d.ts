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
import type { Prices } from './accounting.ts';
/** Uniform-growth cycle parameters (all token counts). */
export interface CycleParams {
    /** Context carried into a cycle (`B`). */
    readonly startLength: number;
    /** New tokens per request (`s`). */
    readonly step: number;
    /** Prefix still cached when the cycle starts (`p`). */
    readonly reusablePrefix: number;
    /** Extra boundary cost per cycle, in currency (`K`). */
    readonly boundaryCost: number;
    /** Output tokens per request; defaults to 0. */
    readonly outputPerRequest?: number;
}
/**
 * Cumulative input inside a cycle of `m` requests.
 * @param params - cycle parameters.
 * @param m - request count.
 * @returns `A(m)`, or null when an input is invalid.
 */
export declare function cycleArea(params: CycleParams, m: number): number | null;
/**
 * Cumulative miss inside a cycle of `m` requests.
 * @param params - cycle parameters.
 * @param m - request count.
 * @returns `U(m) = B + s·m − p`, or null when an input is invalid.
 */
export declare function cycleMiss(params: CycleParams, m: number): number | null;
/**
 * Cost of one cycle, including its boundary cost.
 * @param params - cycle parameters.
 * @param prices - per-unit prices.
 * @param m - request count.
 * @returns `C(m)`, or null when an input is invalid.
 */
export declare function cycleCost(params: CycleParams, prices: Prices, m: number): number | null;
/**
 * Average cost per request inside a cycle.
 * @param params - cycle parameters.
 * @param prices - per-unit prices.
 * @param m - request count.
 * @returns `C(m)/m`, or null when an input is invalid.
 */
export declare function cycleAverageCost(params: CycleParams, prices: Prices, m: number): number | null;
/**
 * Analytic reference minimum of the average-cost curve under the stated
 * assumptions: `m_ref = √(2[(P_miss − P_hit)(B − p) + Q·K] / (P_hit·s))`.
 * @param params - cycle parameters.
 * @param prices - per-unit prices.
 * @returns the reference request count, or null when the curve has no minimum.
 */
export declare function referenceCycle(params: CycleParams, prices: Prices): number | null;
/**
 * Context length a reference cycle reaches: `T_ref = B + s·m_ref`.
 * @param params - cycle parameters.
 * @param prices - per-unit prices.
 * @returns the trigger length, or null when no reference cycle exists.
 */
export declare function referenceTriggerLength(params: CycleParams, prices: Prices): number | null;
/**
 * Largest request count that stays inside the window: `⌊(L − B)/s⌋`.
 * @param L - maximum context length.
 * @param B - cycle start length.
 * @param s - new tokens per request.
 * @returns the count, or null when the inputs cannot produce one.
 */
export declare function capacityLimit(L: number, B: number, s: number): number | null;
/**
 * Requests left before the window fills, `(L − T)/s` — a capacity estimate, not a
 * task-length prediction.
 * @param L - maximum context length.
 * @param T - current context length.
 * @param s - new tokens per request.
 * @returns the estimate, or null when the inputs cannot produce one.
 */
export declare function roundsToLength(L: number, T: number, s: number): number | null;
