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
export const PRICE_UNIT = 1_000_000

/** Per-request token counts. All values are non-negative token counts. */
export interface Usage {
  /** Token count of the complete input the request sent (`T`). */
  readonly inputTokens: number
  /** Part of the input the prompt cache did not serve (`U`). */
  readonly missTokens: number
  /** Token count the request produced (`O`). */
  readonly outputTokens: number
}

/** Prices per {@link PRICE_UNIT} tokens, in the pricing currency. */
export interface Prices {
  /** Cached-hit input price per unit (`P_hit`). */
  readonly hit: number
  /** Uncached (miss) input price per unit (`P_miss`). */
  readonly miss: number
  /** Output price per unit (`P_out`). */
  readonly output: number
  /** Tokens per price unit; defaults to {@link PRICE_UNIT}. */
  readonly unit?: number
}

/** Accumulated token totals for one run, one period, or one whole session. */
export interface Totals {
  /** Σ input tokens over every request (`A`). */
  readonly A: number
  /** Σ cache-miss input tokens (`U`). */
  readonly U: number
  /** Σ output tokens (`O`). */
  readonly O: number
  /** Σ cache-hit input tokens (`H = A - U`). */
  readonly H: number
}

/** Cost split into its three billable components. */
export interface BillShares {
  readonly costHit: number
  readonly costMiss: number
  readonly costOutput: number
  readonly total: number
  /** Hit share of the total, 0..1; null when the total is zero. */
  readonly hitShare: number | null
  readonly missShare: number | null
  readonly outputShare: number | null
}

/** Dimensionless view of the same bill, normalised by the miss price. */
export interface NormalizedBill {
  /** Token-weighted cumulative cache-hit rate `h = H/A`. */
  readonly h: number
  /** Price ratio `r = P_miss/P_hit`; null when `P_hit` is zero. */
  readonly r: number | null
  /** Input/output ratio `η = A/O`; null when `O` is zero. */
  readonly eta: number | null
  /** Output/miss price ratio `r_o = P_out/P_miss`; null when `P_miss` is zero. */
  readonly rOutput: number | null
  /** `Z = h/r + (1-h) + r_o/η`; null when a component is undefined. */
  readonly Z: number | null
  readonly fHit: number | null
  readonly fMiss: number | null
  readonly fOutput: number | null
}

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0

const isPrice = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0

const unitOf = (prices: Prices): number | null =>
  prices.unit === undefined ? PRICE_UNIT : (Number.isFinite(prices.unit) && prices.unit > 0 ? prices.unit : null)

/**
 * Check one request's token counts.
 * @param usage - the request's counts.
 * @returns a reason when the counts cannot describe a real request, else null.
 */
export function usageProblem(usage: Usage): string | null {
  if (!isCount(usage.inputTokens)) return 'input is not a non-negative token count'
  if (!isCount(usage.missTokens)) return 'miss is not a non-negative token count'
  if (!isCount(usage.outputTokens)) return 'output is not a non-negative token count'
  if (usage.missTokens > usage.inputTokens) return 'miss exceeds input'
  return null
}

/**
 * Cost of one request.
 * @param usage - input, miss, and output counts.
 * @param prices - per-unit prices in one currency.
 * @returns the request cost, or null when the inputs do not describe a request.
 */
export function requestCost(usage: Usage, prices: Prices): number | null {
  if (usageProblem(usage) !== null) return null
  if (!isPrice(prices.hit) || !isPrice(prices.miss) || !isPrice(prices.output)) return null
  const unit = unitOf(prices)
  if (unit === null) return null
  const hit = prices.hit
  const miss = prices.miss
  const output = prices.output
  return (hit * (usage.inputTokens - usage.missTokens) + miss * usage.missTokens + output * usage.outputTokens) / unit
}

/**
 * Accumulate requests into totals in one pass.
 * @param requests - requests in any order.
 * @returns the totals, or null when one request is not a valid usage record.
 */
export function accumulate(requests: readonly Usage[]): Totals | null {
  let A = 0
  let U = 0
  let O = 0
  for (const request of requests) {
    if (usageProblem(request) !== null) return null
    A += request.inputTokens
    U += request.missTokens
    O += request.outputTokens
  }
  return { A, U, O, H: A - U }
}

/**
 * Add one request to running totals in O(1).
 * @param totals - running totals.
 * @param usage - the next request.
 * @returns the new totals, or null when the request is not a valid usage record.
 */
export function addUsage(totals: Totals, usage: Usage): Totals | null {
  if (usageProblem(usage) !== null) return null
  return {
    A: totals.A + usage.inputTokens,
    U: totals.U + usage.missTokens,
    O: totals.O + usage.outputTokens,
    H: totals.A + usage.inputTokens - (totals.U + usage.missTokens),
  }
}

/** Totals of an empty run. */
export const EMPTY_TOTALS: Totals = { A: 0, U: 0, O: 0, H: 0 }

/**
 * Total cost from accumulated totals (the authoritative billing identity).
 * @param totals - accumulated token totals.
 * @param prices - per-unit prices in one currency.
 * @returns the total cost, or null when the prices are unusable.
 */
export function totalCost(totals: Totals, prices: Prices): number | null {
  if (!isPrice(prices.hit) || !isPrice(prices.miss) || !isPrice(prices.output)) return null
  const unit = unitOf(prices)
  if (unit === null) return null
  return (prices.hit * totals.A + (prices.miss - prices.hit) * totals.U + prices.output * totals.O) / unit
}

/**
 * Split a bill into hit, miss, and output components.
 * @param totals - accumulated token totals.
 * @param prices - per-unit prices in one currency.
 * @returns the components and their shares, or null when the prices are unusable.
 */
export function billShares(totals: Totals, prices: Prices): BillShares | null {
  if (!isPrice(prices.hit) || !isPrice(prices.miss) || !isPrice(prices.output)) return null
  const unit = unitOf(prices)
  if (unit === null) return null
  const costHit = prices.hit * totals.H / unit
  const costMiss = prices.miss * totals.U / unit
  const costOutput = prices.output * totals.O / unit
  const total = costHit + costMiss + costOutput
  const share = (part: number): number | null => (total > 0 ? part / total : null)
  return {
    costHit, costMiss, costOutput, total,
    hitShare: share(costHit), missShare: share(costMiss), outputShare: share(costOutput),
  }
}

/**
 * Dimensionless bill: hit rate, price ratios, and the three normalised shares.
 * @param totals - accumulated token totals.
 * @param prices - per-unit prices in one currency.
 * @returns the normalised view; undefined components are null rather than NaN.
 */
export function normalizedBill(totals: Totals, prices: Prices): NormalizedBill {
  const h = totals.A > 0 ? totals.H / totals.A : 0
  const r = prices.hit > 0 ? prices.miss / prices.hit : null
  const eta = totals.O > 0 ? totals.A / totals.O : null
  const rOutput = prices.miss > 0 ? prices.output / prices.miss : null
  if (r === null || eta === null || rOutput === null) {
    return { h, r, eta, rOutput, Z: null, fHit: null, fMiss: null, fOutput: null }
  }
  const hitTerm = h / r
  const missTerm = 1 - h
  const outputTerm = rOutput / eta
  const Z = hitTerm + missTerm + outputTerm
  if (!(Z > 0)) return { h, r, eta, rOutput, Z, fHit: null, fMiss: null, fOutput: null }
  return { h, r, eta, rOutput, Z, fHit: hitTerm / Z, fMiss: missTerm / Z, fOutput: outputTerm / Z }
}
