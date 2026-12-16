/**
 * Growth sequences and their shape factor.
 *
 * A run is a sequence of per-request increments `Δ_i`. The context after request
 * i is `T_i = Σ_{j≤i} Δ_j`, the final length is `N = T_m`, the cumulative input
 * is `A = Σ T_i = H + N`, and the ideal cumulative hit is `H = Σ_{i<m} T_i`.
 *
 * The shape factor normalises the growth trajectory into one scalar:
 *
 *   k = H / ((m - 1)·N) = (m - ī)/(m - 1),   ī = Σ i·Δ_i / N
 *
 * Runs with the same `N`, `m`, and `k` have the same ideal cumulative input cost,
 * whatever the individual increments were.
 */
/** One growth trajectory and the quantities every cost function reads. */
export interface GrowthFacts {
    /** Normalised increments, one per request. */
    readonly deltas: readonly number[];
    /** Context length after each request (`T_1..T_m`). */
    readonly lengths: readonly number[];
    /** Request count (`m`). */
    readonly m: number;
    /** Final context length (`N = T_m`). */
    readonly N: number;
    /** Ideal cumulative hit area `Σ_{i<m} T_i` (`H`). */
    readonly H: number;
    /** Cumulative input `Σ T_i = H + N` (`A`). */
    readonly A: number;
    /** Ideal cumulative miss `U = N`. */
    readonly U: number;
    /** Shape factor `H/((m-1)N)`; null when `m < 2` or `N = 0`. */
    readonly k: number | null;
    /** Token-weighted mean arrival request (`ī`); null when `N = 0`. */
    readonly meanArrival: number | null;
}
/**
 * Derive every growth quantity from a sequence of increments.
 * @param deltas - per-request increments in request order.
 * @returns the trajectory facts, or null when the sequence is not a valid run.
 */
export declare function growthFacts(deltas: readonly number[]): GrowthFacts | null;
/**
 * A constant increment per request.
 * @param m - request count.
 * @param s - increment per request.
 * @returns the increments, or null when either input is invalid.
 */
export declare function uniformDeltas(m: number, s: number): number[] | null;
/**
 * Constant increments that reach exactly `length`, with the final request smaller
 * when the length is not a multiple of the step.
 * @param length - final context length `N`.
 * @param step - increment per request `s`.
 * @returns the increments, or null when an input is invalid.
 */
export declare function uniformToLength(length: number, step: number): number[] | null;
/**
 * Arithmetic increments `Δ_i = a + (i-1)d`.
 * @param m - request count.
 * @param a - first increment.
 * @param d - increment change per request.
 * @returns the increments, or null when they would be negative.
 */
export declare function linearDeltas(m: number, a: number, d: number): number[] | null;
/** Continuous growth curves with a closed-form area coefficient. */
export type GrowthCurve = 'accelerating' | 'linear' | 'decelerating' | 'power';
/**
 * Area coefficient of a named continuous curve.
 * @param curve - preset name; `power` uses the supplied exponent.
 * @param alpha - exponent for `power`, α > 0.
 * @returns `κ = ∫₀¹ F(x)dx`, or null for an invalid exponent.
 */
export declare function curveKappa(curve: GrowthCurve, alpha?: number): number | null;
/**
 * Discretise a continuous curve into `m` increments that sum to `N`.
 * @param m - request count.
 * @param N - final context length.
 * @param curve - named curve.
 * @param alpha - exponent for `power`.
 * @param integer - round to whole tokens (the remainder goes to the last request).
 * @returns the increments, or null when an input is invalid.
 */
export declare function curveDeltas(m: number, N: number, curve: GrowthCurve, alpha?: number, integer?: boolean): number[] | null;
/**
 * Shape factor implied by a continuous area coefficient (piecewise-linear
 * interpolation through the discrete request points).
 * @param m - request count.
 * @param kappa - area coefficient `κ`.
 * @returns `k`, or null when the conversion does not apply.
 */
export declare function shapeFactorFromKappa(m: number, kappa: number): number | null;
/**
 * Area coefficient implied by a shape factor.
 * @param m - request count.
 * @param k - shape factor.
 * @returns `κ`, or null when the conversion does not apply.
 */
export declare function kappaFromShapeFactor(m: number, k: number): number | null;
