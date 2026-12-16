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
import type { GrowthFacts } from './growth.ts';
/** Smallest possible hit area for `m` requests: `m(m−1)/2`. */
export declare function hitAreaMin(m: number): number | null;
/**
 * Largest possible hit area for `m` requests ending at `N`.
 * @param m - request count.
 * @param N - final context length.
 * @returns `H_max`, or null when the inputs cannot describe a run.
 */
export declare function hitAreaMax(m: number, N: number): number | null;
/**
 * Shape-factor range implied by the two extremal trajectories.
 * @param m - request count.
 * @param N - final context length.
 * @returns the closed interval `[k_min, k_max]`, or null when it cannot exist.
 */
export declare function shapeFactorBounds(m: number, N: number): {
    min: number;
    max: number;
} | null;
/** Extremal trajectories that reach the bounds. */
export interface ExtremalRuns {
    /** Front-loaded trajectory reaching `H_max`. */
    readonly maxHit: readonly number[];
    /** Back-loaded trajectory reaching `H_min`. */
    readonly minHit: readonly number[];
    readonly factsMax: GrowthFacts;
    readonly factsMin: GrowthFacts;
}
/**
 * Construct trajectories that reach the hit-area bounds under per-request limits.
 * @param m - request count.
 * @param N - final context length.
 * @param minPerRequest - smallest allowed increment (default 1).
 * @param maxPerRequest - largest allowed increment (default unbounded).
 * @returns both extremal runs, or null when no trajectory satisfies the limits.
 */
export declare function extremalRuns(m: number, N: number, minPerRequest?: number, maxPerRequest?: number): ExtremalRuns | null;
