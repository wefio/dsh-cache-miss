/**
 * Rows the Session panel section lists for one session: the whole-session
 * ledger head, then one row per cache rebuild.
 *
 * Pure: the browser plugin hands in the same imported session the calculator
 * bills, and a price lookup. Amounts are omitted where a model has no price
 * rather than shown as zero.
 */
import type { EconomicsRequest } from './economics-text'

/** One row of the section, matching the Session panel's activity item fields. */
export interface LedgerRow {
  readonly id: string
  readonly status: 'done'
  /** One-line text of the row. */
  readonly text: string
  /** No trailing time: a request row carries no timestamp. */
  readonly time: null
  readonly details: {
    readonly title: string
    readonly description?: readonly string[]
    readonly usage?: { readonly tokens?: number }
  }
}

/** A session's priced requests and the indexes that rebuilt the cache. */
export interface LedgerInput {
  readonly requests: readonly EconomicsRequest[]
  readonly rebuilds: readonly number[]
}

/** A resolved prompt price: what one million uncached and cached tokens cost. */
export interface LedgerPrice {
  readonly input: number
  readonly cacheRead: number
}

/** Thousands-separated count, shortened above 100k. */
function tokens(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`
  return String(Math.round(value))
}

/** USD amount at the precision the calculator uses. */
function usd(value: number): string {
  return `$${value < 0.01 ? value.toFixed(4) : value.toFixed(2)}`
}

/** Prompt cost of one request in USD, or undefined without a price. */
function promptCost(request: EconomicsRequest, price: LedgerPrice | undefined): number | undefined {
  if (price === undefined) return undefined
  const hit = Math.max(0, request.inputTokens - request.missTokens)
  return (request.missTokens * price.input + hit * price.cacheRead) / 1_000_000
}

/**
 * Build the section's rows.
 * @param input - the session's priced requests and rebuild indexes.
 * @param priceOf - resolves the price for one model id.
 * @param limit - most rebuild rows to list, newest first.
 * @returns the rows, or an empty list when the session has no priced request.
 */
export function ledgerRows(
  input: LedgerInput,
  priceOf: (model: string) => LedgerPrice | undefined,
  limit = 8,
): readonly LedgerRow[] {
  const { requests, rebuilds } = input
  if (requests.length === 0) return []
  let inputTokens = 0
  let missTokens = 0
  let cost = 0
  let priced = false
  for (const request of requests) {
    inputTokens += request.inputTokens
    missTokens += request.missTokens
    const amount = promptCost(request, priceOf(request.model))
    if (amount !== undefined) {
      priced = true
      cost += amount
    }
  }
  const hit = Math.max(0, inputTokens - missTokens)
  const hitRate = inputTokens === 0 ? 0 : (hit / inputTokens) * 100
  const head: LedgerRow = {
    id: 'ledger',
    status: 'done',
    text: `全账本 ${requests.length} 次请求 · 命中 ${hitRate.toFixed(1)}%`
      + (priced ? ` · ${usd(cost)}` : ''),
    time: null,
    details: {
      title: '本会话缓存账本（全会话口径）',
      description: [
        `输入 ${tokens(inputTokens)} tok · 命中 ${tokens(hit)} tok · 重建 ${rebuilds.length} 次`,
        priced ? `提示词成本 ${usd(cost)}（仅在能取到价格的模型上累加）` : '没有可解析的价格，CE 只报 token',
      ],
      usage: { tokens: inputTokens },
    },
  }
  const rows: LedgerRow[] = [head]
  for (const index of [...rebuilds].reverse().slice(0, limit)) {
    const request = requests[index]
    if (request === undefined) continue
    const amount = promptCost(request, priceOf(request.model))
    rows.push({
      id: `rebuild-${index}`,
      status: 'done',
      text: `重建 #${index + 1} · miss ${tokens(request.missTokens)} tok`
        + (amount === undefined ? '' : ` · ${usd(amount)}`),
      time: null,
      details: {
        title: `第 ${index + 1} 次请求重建了缓存前缀`,
        description: [
          `输入 ${tokens(request.inputTokens)} tok · 其中 ${tokens(request.missTokens)} tok 按未命中计费`,
          `${request.provider}/${request.model}`,
        ],
        usage: { tokens: request.inputTokens },
      },
    })
  }
  return rows
}
