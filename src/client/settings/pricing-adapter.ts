/**
 * Price adapter: the calculator's generic `Prices` fed from the same models.dev
 * snapshot the cache-miss line uses.
 *
 * The math core knows only three unit prices (`hit`, `miss`, `output`); the
 * catalog knows provider-shaped rows. This file is the single place that maps
 * one onto the other, so a catalog refresh reprices the calculator without
 * touching the math.
 */
import { MODEL_PRICES, PRICE_SNAPSHOT, priceCatalog, resolveModelPrice, type ModelPrice } from '../prices'
import type { Prices } from '../../math/accounting'

/** One selectable model with its list prices. */
export interface ModelOption {
  readonly id: string
  /** `input` is the miss price, `cacheRead` the hit price, `output` the output price. */
  readonly price: ModelPrice
}

/** Snapshot date of the bundled catalog (UTC, day precision). */
export { PRICE_SNAPSHOT }

/**
 * Every model the bundled snapshot can price, sorted by id.
 * @returns the catalog rows as selectable options.
 */
export function catalogModels(): ModelOption[] {
  return Object.keys(MODEL_PRICES)
    .sort()
    .flatMap((id) => {
      const price = MODEL_PRICES[id]
      return price === undefined ? [] : [{ id, price }]
    })
}

/**
 * Map a catalog row onto the math core's three unit prices.
 * @param price - catalog row in USD per million tokens.
 * @returns prices ready for the accounting functions.
 */
export function pricesFrom(price: ModelPrice): Prices {
  return { hit: price.cacheRead, miss: price.input, output: price.output }
}

/**
 * Resolve one model id to math prices, live catalog first.
 *
 * The same cache the cache-miss notice line maintains: a model the page has
 * already paid for is priced from the refreshed catalog, the bundled snapshot
 * answers otherwise.
 * @param id - model id as the provider reports it.
 * @returns the prices, or undefined when no known catalog can price the model.
 */
export function pricesForModel(id: string): Prices | undefined {
  const price = resolveModelPrice(id)
  return price === undefined ? undefined : pricesFrom(price)
}

/**
 * Every model any known catalog can price: the bundled snapshot plus whatever the
 * live cache has picked up from the lines already rendered.
 * @returns selectable models sorted by id.
 */
export function knownModels(): Array<{ id: string; price: Prices }> {
  const merged: Record<string, ModelPrice> = { ...MODEL_PRICES }
  for (const [id, price] of Object.entries(priceCatalog())) {
    if (typeof price?.input === 'number' && merged[id] === undefined) merged[id] = price
  }
  return Object.keys(merged)
    .sort()
    .flatMap((id) => {
      const price = pricesForModel(id)
      return price === undefined ? [] : [{ id, price }]
    })
}

/**
 * Ranked picker options: models the loaded session ran on first (by request
 * count), then models this reader has rendered lines for (persisted usage),
 * then the bundled snapshot defaults, then the rest alphabetically. One
 * implementation shared by every picker in the page.
 * @param usedCounts - model id → request count for the loaded session.
 * @param seenCounts - model id → rendered-line count for this page install.
 */
export function rankedModelOptions(
  usedCounts: Readonly<Record<string, number>>,
  seenCounts: Readonly<Record<string, number>>,
): Array<{ id: string; label: string }> {
  const bundled = new Set(Object.keys(MODEL_PRICES))
  return knownModels()
    .map((option) => {
      const used = usedCounts[option.id] ?? 0
      const seen = seenCounts[option.id] ?? 0
      const label = used > 0
        ? `${option.id} · ${used} 次`
        : seen > 0 ? `${option.id} · 用过` : option.id
      return { id: option.id, label, used, seen, bundled: bundled.has(option.id) }
    })
    .sort((left, right) => {
      if (left.used !== right.used) return right.used - left.used
      if (left.seen !== right.seen) return right.seen - left.seen
      if (left.bundled !== right.bundled) return right.bundled ? -1 : 1
      return left.id.localeCompare(right.id)
    })
    .map(({ id, label }) => ({ id, label }))
}
