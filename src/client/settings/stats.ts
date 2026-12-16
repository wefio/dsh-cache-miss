/**
 * Session statistics: one derivation shared by every panel.
 *
 * All panel data — overview numbers, trace series, metric values — comes from
 * this module, so a caliber fix lands once. Pricing is injected: each request
 * is priced by its own model (with segment overrides applied by the caller),
 * keeping multi-model billing exact without this module knowing the catalog.
 * A request whose model has no price keeps its token counts but reports its
 * costs as `null`, and every aggregate over money turns `null` too: a partly
 * priced session has no honest total, so cost metrics read 不适用（无价格）
 * instead of inventing a number.
 */
import type { ImportedSession } from './session-import'
import type { Prices } from '../../math'

/** Token unit every price is denominated in. */
export const PRICE_UNIT = 1_000_000

/** One priced request, in log order. `null` costs mean the model had no price. */
export interface RequestRow {
  readonly index: number
  readonly input: number
  readonly hit: number
  readonly miss: number
  readonly output: number
  readonly costHit: number | null
  readonly costMiss: number | null
  readonly costOut: number | null
  readonly cost: number | null
  readonly provider: string
  readonly model: string
  /** The provider reported no cache fields; the input is billed as full miss. */
  readonly cacheUnconfirmed: boolean
  /** Miss covered at least half the prompt (index > 0). */
  readonly rebuild: boolean
  /** Model differs from the previous request's. */
  readonly modelSwitch: boolean
}

/** One billed compaction-summary call. It is priced like a request but is not a conversation step. */
export interface AuxiliaryCallRow {
  readonly index: number
  readonly input: number
  readonly hit: number
  readonly miss: number
  readonly output: number
  readonly costHit: number | null
  readonly costMiss: number | null
  readonly costOut: number | null
  readonly cost: number | null
  readonly provider: string
  readonly model: string
  readonly cacheUnconfirmed: boolean
}

/** One contiguous same-model run. */
export interface CostSegment {
  readonly model: string
  readonly provider: string
  readonly from: number
  readonly to: number
  readonly requests: number
  readonly miss: number
  /** `null` when any request in the segment was unpriced. */
  readonly cost: number | null
}

/** One cache cycle: requests between two rebuilds. */
export interface CachePeriod {
  readonly from: number
  readonly to: number
  readonly input: number
  readonly miss: number
  /** `null` when any request in the cycle was unpriced. */
  readonly cost: number | null
}

/** Everything the panels need from one imported session. */
export interface DerivedSession {
  readonly sessionId: string
  readonly title: string
  readonly hasMore: boolean
  readonly skipped: number
  readonly rows: readonly RequestRow[]
  /** Compaction-summary calls in log order; billed but outside rows, segments and cycles. */
  readonly compactions: readonly AuxiliaryCallRow[]
  /** Billed tokens over every LLM call: conversation rows plus compaction summaries. */
  readonly totals: { readonly A: number; readonly U: number; readonly O: number; readonly H: number }
  /** Conversation-request tokens only; shape and mean-context metrics read this. */
  readonly requestTotals: { readonly A: number; readonly U: number; readonly O: number; readonly H: number }
  /** Compaction summaries that reported no usable usage; absent from the totals. */
  readonly unmeteredCompactions: number
  /** `null` when any request was unpriced: a partly priced session has no total. */
  readonly costs: { readonly hit: number; readonly miss: number; readonly out: number; readonly total: number } | null
  readonly segments: readonly CostSegment[]
  readonly periods: readonly CachePeriod[]
  readonly rebuildCount: number
  readonly contextWindow: number | null
  /** Median requests per detected cycle. */
  readonly cycleLength: number | null
  /** Shape factor (A − peak)/((m−1)·peak); descriptive when non-monotonic. */
  readonly k: number | null
  /** Any adjacent request pair drops in length. */
  readonly nonMonotonic: boolean
  /** Per-request cumulative share of input spend going to hits; `null` = unpriced. */
  readonly shareCurve: readonly (number | null)[]
  /** Model count and billing-segment count. */
  readonly modelCount: number
  readonly segmentCount: number
  /** Model calls the import counted (`step/start`); `null` when unknown. */
  readonly stepStarts: number | null
  /** Steps that never produced a message with usage; `null` when unknown. */
  readonly interrupted: number | null
  /** Why the whole-session projection was not used, shown with the fallback. */
  readonly readNote?: string
}

/** Missing-share rule for prefix rebuild detection. */
export const REBUILD_SHARE = 0.5

const isFiniteNumber = (value: number): boolean => Number.isFinite(value) && value >= 0

/**
 * Derive every panel's data from one imported session.
 * @param session - the imported session.
 * @param priceOf - per-request price resolver (may apply segment overrides);
 *   returning undefined marks the request unpriced.
 */
export function deriveSession(
  session: ImportedSession,
  priceOf: (request: ImportedSession['requests'][number], index: number) => Prices | undefined,
): DerivedSession {
  const rows: RequestRow[] = session.requests.map((request, index) => {
    const price = priceOf(request, index)
    const hit = isFiniteNumber(request.inputTokens) ? request.inputTokens - request.missTokens : 0
    const costHit = price === undefined ? null : (price.hit * Math.max(0, hit)) / PRICE_UNIT
    const costMiss = price === undefined ? null : (price.miss * request.missTokens) / PRICE_UNIT
    const costOut = price === undefined ? null : (price.output * request.outputTokens) / PRICE_UNIT
    const previous = session.requests[index - 1]
    return {
      index,
      input: request.inputTokens,
      hit: Math.max(0, hit),
      miss: request.missTokens,
      output: request.outputTokens,
      costHit,
      costMiss,
      costOut,
      cost: costHit === null || costMiss === null || costOut === null ? null : costHit + costMiss + costOut,
      provider: request.provider,
      model: request.model,
      cacheUnconfirmed: request.cacheUnconfirmed === true,
      // An unconfirmed request's cache split is unknown, so it cannot claim a rebuild.
      rebuild: request.cacheUnconfirmed !== true && index > 0 && request.inputTokens > 0 && request.missTokens / request.inputTokens >= REBUILD_SHARE,
      modelSwitch: previous !== undefined && (previous.model !== request.model || previous.provider !== request.provider),
    }
  })

  const compactions: AuxiliaryCallRow[] = (session.compactions ?? []).map((call, index) => {
    // Summary calls are outside the conversation billing segments, so no
    // segment override applies; the call's own model prices it.
    const price = priceOf(call, -1)
    const hit = isFiniteNumber(call.inputTokens) ? call.inputTokens - call.missTokens : 0
    const costHit = price === undefined ? null : (price.hit * Math.max(0, hit)) / PRICE_UNIT
    const costMiss = price === undefined ? null : (price.miss * call.missTokens) / PRICE_UNIT
    const costOut = price === undefined ? null : (price.output * call.outputTokens) / PRICE_UNIT
    return {
      index,
      input: call.inputTokens,
      hit: Math.max(0, hit),
      miss: call.missTokens,
      output: call.outputTokens,
      costHit,
      costMiss,
      costOut,
      cost: costHit === null || costMiss === null || costOut === null ? null : costHit + costMiss + costOut,
      provider: call.provider,
      model: call.model,
      cacheUnconfirmed: call.cacheUnconfirmed === true,
    }
  })

  let A = 0
  let U = 0
  let O = 0
  let H = 0
  let auxiliaryA = 0
  let auxiliaryU = 0
  let auxiliaryO = 0
  let auxiliaryH = 0
  let costHit = 0
  let costMiss = 0
  let costOut = 0
  let unpricedSeen = false
  const shareCurve: Array<number | null> = []
  for (const row of rows) {
    A += row.input
    U += row.miss
    O += row.output
    H += row.hit
    if (row.costHit === null || row.costMiss === null) {
      unpricedSeen = true
      shareCurve.push(null)
      continue
    }
    costHit += row.costHit
    costMiss += row.costMiss
    costOut += row.costOut ?? 0
    // The cumulative share past an unpriced request is unknowable, so the
    // curve reads `null` from the first hole onward.
    if (unpricedSeen) {
      shareCurve.push(null)
      continue
    }
    const inputSpend = costHit + costMiss
    shareCurve.push(inputSpend > 0 ? costHit / inputSpend : 0)
  }
  for (const call of compactions) {
    auxiliaryA += call.input
    auxiliaryU += call.miss
    auxiliaryO += call.output
    auxiliaryH += call.hit
    if (call.costHit === null || call.costMiss === null || call.costOut === null) {
      unpricedSeen = true
      continue
    }
    costHit += call.costHit
    costMiss += call.costMiss
    costOut += call.costOut
  }
  const costs = unpricedSeen
    ? null
    : { hit: costHit, miss: costMiss, out: costOut, total: costHit + costMiss + costOut }

  const segments: CostSegment[] = []
  let current: { model: string; provider: string; from: number } | null = null
  /** Segment/cycle cost: `null` as soon as one request in the slice is unpriced. */
  const sliceCost = (slice: readonly RequestRow[]): number | null => {
    let total = 0
    for (const row of slice) {
      if (row.cost === null) return null
      total += row.cost
    }
    return total
  }
  const flushSegment = (to: number): void => {
    if (current === null) return
    const slice = rows.slice(current.from, to + 1)
    segments.push({
      model: current.model,
      provider: current.provider,
      from: current.from,
      to,
      requests: slice.length,
      miss: slice.reduce((sum, row) => sum + row.miss, 0),
      cost: sliceCost(slice),
    })
  }
  for (const row of rows) {
    const key = `${row.provider}/${row.model}`
    const activeKey = current === null ? null : `${current.provider}/${current.model}`
    if (current === null || activeKey !== key) {
      flushSegment(row.index - 1)
      current = { model: row.model, provider: row.provider, from: row.index }
    }
  }
  flushSegment(rows.length - 1)

  const bounds = [0, ...session.rebuilds.filter(index => index > 0 && index < rows.length), rows.length]
  const periods: CachePeriod[] = []
  for (let part = 0; part < bounds.length - 1; part += 1) {
    const from = bounds[part] ?? 0
    const to = (bounds[part + 1] ?? rows.length) - 1
    const slice = rows.slice(from, to + 1)
    periods.push({
      from,
      to,
      input: slice.reduce((sum, row) => sum + row.input, 0),
      miss: slice.reduce((sum, row) => sum + row.miss, 0),
      cost: sliceCost(slice),
    })
  }

  const lengths = rows.map(row => row.input)
  const peak = lengths.length > 0 ? Math.max(...lengths) : 0
  const k = rows.length >= 2 && peak > 0 ? (A - peak) / ((rows.length - 1) * peak) : null
  let nonMonotonic = false
  for (let index = 1; index < lengths.length; index += 1) {
    if ((lengths[index] ?? 0) < (lengths[index - 1] ?? 0)) {
      nonMonotonic = true
      break
    }
  }

  const periodLengths = periods.map(period => period.to - period.from + 1)
  const sorted = [...periodLengths].sort((left, right) => left - right)
  const middle = Math.floor(sorted.length / 2)
  const cycleLength = sorted.length === 0
    ? null
    : sorted.length % 2 === 1
      ? (sorted[middle] ?? null)
      : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2

  const windowCounts = new Map<number, number>()
  for (const request of session.requests) {
    if (request.contextWindow !== undefined) windowCounts.set(request.contextWindow, (windowCounts.get(request.contextWindow) ?? 0) + 1)
  }
  let contextWindow: number | null = null
  let bestCount = 0
  for (const [value, times] of windowCounts) {
    if (times > bestCount) {
      bestCount = times
      contextWindow = value
    }
  }

  return {
    sessionId: session.sessionId,
    title: session.title,
    hasMore: session.hasMore,
    skipped: session.skipped,
    rows,
    compactions,
    totals: { A: A + auxiliaryA, U: U + auxiliaryU, O: O + auxiliaryO, H: H + auxiliaryH },
    requestTotals: { A, U, O, H },
    unmeteredCompactions: session.unmeteredCompactions ?? 0,
    costs,
    segments,
    periods,
    rebuildCount: session.rebuilds.length,
    contextWindow,
    cycleLength,
    k,
    nonMonotonic,
    shareCurve,
    modelCount: new Set(rows.map(row => `${row.provider}/${row.model}`)).size,
    segmentCount: segments.length,
    stepStarts: session.stepStarts,
    interrupted: session.interrupted,
    ...(session.readNote === undefined ? {} : { readNote: session.readNote }),
  }
}

/**
 * Per-request trace of the parameterized model run, for the no-session view.
 *
 * The monotone accounting: request 0 misses its whole prompt; every later
 * request reads the previous prompt from cache (hit = T_{i−1}) and pays the
 * growth (miss = T_i − T_{i−1}) — which reproduces H = A − N and U = N exactly.
 */
export interface TracePoint {
  readonly index: number
  readonly input: number
  readonly hit: number
  readonly miss: number
  readonly output: number
  /** `null` when the model has no price. */
  readonly cost: number | null
  readonly cumInput: number
  readonly cumMiss: number
  /** `null` when the model has no price. */
  readonly cumCost: number | null
  readonly provider: string
  readonly model: string
}

export function deriveModelTrace(
  lengths: readonly number[],
  prices: Prices | undefined,
  outputPerRequest: number,
  modelId: string,
): TracePoint[] {
  const points: TracePoint[] = []
  let cumInput = 0
  let cumMiss = 0
  let cumCost = 0
  for (let index = 0; index < lengths.length; index += 1) {
    const input = lengths[index] ?? 0
    const hit = index === 0 ? 0 : (lengths[index - 1] ?? 0)
    const miss = Math.max(0, input - hit)
    const cost = prices === undefined
      ? null
      : (prices.hit * hit + prices.miss * miss + prices.output * outputPerRequest) / PRICE_UNIT
    cumInput += input
    cumMiss += miss
    if (cost !== null) cumCost += cost
    points.push({
      index,
      input,
      hit,
      miss,
      output: outputPerRequest,
      cost,
      cumInput,
      cumMiss,
      cumCost: prices === undefined ? null : cumCost,
      provider: '',
      model: modelId,
    })
  }
  return points
}

/** Real rows reshaped into the same trace-point shape the panels consume. */
export function tracePointsOf(session: DerivedSession): TracePoint[] {
  let cumInput = 0
  let cumMiss = 0
  let cumCost = 0
  return session.rows.map(row => {
    cumInput += row.input
    cumMiss += row.miss
    if (row.cost === null) {
      return {
        index: row.index,
        input: row.input,
        hit: row.hit,
        miss: row.miss,
        output: row.output,
        cost: null,
        cumInput,
        cumMiss,
        cumCost: null,
        provider: row.provider,
        model: row.model,
      }
    }
    cumCost += row.cost
    return {
      index: row.index,
      input: row.input,
      hit: row.hit,
      miss: row.miss,
      output: row.output,
      cost: row.cost,
      cumInput,
      cumMiss,
      cumCost,
      provider: row.provider,
      model: row.model,
    }
  })
}
