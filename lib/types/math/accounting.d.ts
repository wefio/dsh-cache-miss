/**
 * Exact per-request accounting for prompt-cache billing.
 *
 * One request sends `T` input tokens and receives `H = T - U` of them from the
 * prompt cache, so the bill is
 *
 *   C = [P_hit·H + P_miss·U + P_out·O] / Q
 *     = [P_hit·T + (P_miss - P_hit)·U + P_out·O] / Q
 *
 * Accumulating instead of summing per-request terms gives the cost identity the
 * whole calculator rests on:
 *
 *   C = [P_hit·A + (P_miss - P_hit)·U + P_out·O] / Q
 *   A = ΣT, U = ΣU, O = ΣO, H = A - U
 *
 * The identity holds for any growth, deletion, compaction, or prefix rebuild
 * sequence because every miss token is counted exactly once, inside the request
 * that paid for it.
 */
/** Every published price is quoted per this many tokens. */
export declare const PRICE_UNIT = 1000000;
/** Per-request token counts. All values are non-negative token counts. */
export interface Usage {
    /** Token count of the complete input the request sent (`T`). */
    readonly inputTokens: number;
    /** Part of the input the prompt cache did not serve (`U`). */
    readonly missTokens: number;
    /** Token count the request produced (`O`). */
    readonly outputTokens: number;
}
/** Prices per {@link PRICE_UNIT} tokens, in the pricing currency. */
export interface Prices {
    /** Cached-hit input price per unit (`P_hit`). */
    readonly hit: number;
    /** Uncached (miss) input price per unit (`P_miss`). */
    readonly miss: number;
    /** Output price per unit (`P_out`). */
    readonly output: number;
    /** Tokens per price unit; defaults to {@link PRICE_UNIT}. */
    readonly unit?: number;
}
/** Accumulated token totals for one run, one period, or one whole session. */
export interface Totals {
    /** Σ input tokens over every request (`A`). */
    readonly A: number;
    /** Σ cache-miss input tokens (`U`). */
    readonly U: number;
    /** Σ output tokens (`O`). */
    readonly O: number;
    /** Σ cache-hit input tokens (`H = A - U`). */
    readonly H: number;
}
/** Cost split into its three billable components. */
export interface BillShares {
    readonly costHit: number;
    readonly costMiss: number;
    readonly costOutput: number;
    readonly total: number;
    /** Hit share of the total, 0..1; null when the total is zero. */
    readonly hitShare: number | null;
    readonly missShare: number | null;
    readonly outputShare: number | null;
}
/** Dimensionless view of the same bill, normalised by the miss price. */
export interface NormalizedBill {
    /** Token-weighted cumulative cache-hit rate `h = H/A`. */
    readonly h: number;
    /** Price ratio `r = P_miss/P_hit`; null when `P_hit` is zero. */
    readonly r: number | null;
    /** Input/output ratio `η = A/O`; null when `O` is zero. */
    readonly eta: number | null;
    /** Output/miss price ratio `r_o = P_out/P_miss`; null when `P_miss` is zero. */
    readonly rOutput: number | null;
    /** `Z = h/r + (1-h) + r_o/η`; null when a component is undefined. */
    readonly Z: number | null;
    readonly fHit: number | null;
    readonly fMiss: number | null;
    readonly fOutput: number | null;
}
/**
 * Check one request's token counts.
 * @param usage - the request's counts.
 * @returns a reason when the counts cannot describe a real request, else null.
 */
export declare function usageProblem(usage: Usage): string | null;
/**
 * Cost of one request.
 * @param usage - input, miss, and output counts.
 * @param prices - per-unit prices in one currency.
 * @returns the request cost, or null when the inputs do not describe a request.
 */
export declare function requestCost(usage: Usage, prices: Prices): number | null;
/**
 * Accumulate requests into totals in one pass.
 * @param requests - requests in any order.
 * @returns the totals, or null when one request is not a valid usage record.
 */
export declare function accumulate(requests: readonly Usage[]): Totals | null;
/**
 * Add one request to running totals in O(1).
 * @param totals - running totals.
 * @param usage - the next request.
 * @returns the new totals, or null when the request is not a valid usage record.
 */
export declare function addUsage(totals: Totals, usage: Usage): Totals | null;
/** Totals of an empty run. */
export declare const EMPTY_TOTALS: Totals;
/**
 * Total cost from accumulated totals (the authoritative billing identity).
 * @param totals - accumulated token totals.
 * @param prices - per-unit prices in one currency.
 * @returns the total cost, or null when the prices are unusable.
 */
export declare function totalCost(totals: Totals, prices: Prices): number | null;
/**
 * Split a bill into hit, miss, and output components.
 * @param totals - accumulated token totals.
 * @param prices - per-unit prices in one currency.
 * @returns the components and their shares, or null when the prices are unusable.
 */
export declare function billShares(totals: Totals, prices: Prices): BillShares | null;
/**
 * Dimensionless bill: hit rate, price ratios, and the three normalised shares.
 * @param totals - accumulated token totals.
 * @param prices - per-unit prices in one currency.
 * @returns the normalised view; undefined components are null rather than NaN.
 */
export declare function normalizedBill(totals: Totals, prices: Prices): NormalizedBill;
