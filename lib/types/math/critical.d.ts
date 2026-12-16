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
import type { Prices } from './accounting.ts';
/** Price ratio `r = P_miss / P_hit`; null when the hit price is zero. */
export declare function missToHitRatio(prices: Prices): number | null;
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
export declare function cumulativeCriticalTurn(k: number | null, r: number | null, hitShare?: number): number | null;
/**
 * Average per-request increment at which the critical turn equals `m`.
 * @param N - final context length.
 * @param k - shape factor.
 * @param r - price ratio.
 * @returns `s_crit = Nk/(r+k)`, or null when the inputs are out of range.
 */
export declare function criticalGrowthStep(N: number, k: number | null, r: number | null): number | null;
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
export declare function criticalHitRate(r: number | null, hitShare?: number): number | null;
/**
 * Context length above which the cached history costs more than the largest
 * possible addition, `T_boundary = r·L/(r+1)`.
 * @param L - maximum input length allowed.
 * @param r - price ratio.
 * @returns the boundary length, or null when the inputs are unusable.
 */
export declare function singleTurnBoundary(L: number, r: number | null): number | null;
/**
 * Increment at which the next request's hit cost equals its addition cost.
 * @param T - current context length.
 * @param r - price ratio.
 * @returns `Δ = T/r`, or null when the inputs are unusable.
 */
export declare function singleTurnEqualStep(T: number, r: number | null): number | null;
/** One turn of the latest-first-crossing trajectory. */
export interface CrossTurn {
    readonly turn: number;
    /** Context length the turn must reach (`T*`). */
    readonly T: number;
    /** Cumulative hit area before the turn (`H*`). */
    readonly H: number;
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
export declare function latestFirstCrossing(L: number, r: number | null, maxTurns?: number): CrossTurn | null;
/** Whether every, some, or no trajectory has crossed the cumulative critical point. */
export type CriticalVerdict = 'none' | 'partial' | 'all';
/**
 * Classify a fixed-(m, N) family by whether `H ≥ r·N` can be reached.
 * @param m - request count.
 * @param N - final context length.
 * @param r - price ratio.
 * @returns the verdict, or null when the inputs are unusable.
 */
export declare function criticalVerdict(m: number, N: number, r: number | null): CriticalVerdict | null;
