import { type ModelPrice } from './prices.gen';
export { livePriceDate, priceCatalog, seenModelCounts, subscribePrices } from './prices-live';
export { MODEL_PRICES, PRICE_SNAPSHOT, PRICE_SOURCE, type ModelPrice } from './prices.gen';
/** Currency symbol shown in front of every amount. models.dev prices are USD,
 * so the line shows USD too: one less approximation between the catalog and the
 * reader, and nothing to guess about exchange rates. */
export declare const CURRENCY = "$";
/** Token accounting read structurally, so this module needs no contract import. */
export interface UsageLike {
    readonly inputTokens?: unknown;
    readonly cacheReadTokens?: unknown;
    readonly cacheWriteTokens?: unknown;
}
/** One request's prompt cost split the same way the notice line splits tokens. */
export interface PrefillCost {
    /** Uncached prompt input (plus cache writes, billed at the miss price). */
    readonly rebilled: number;
    /** Cache-hit prompt input; undefined when the provider reported no hit count. */
    readonly cached: number | undefined;
}
/**
 * Resolve a provider-reported model id inside one catalog.
 *
 * Providers report ids in several spellings (`deepseek-flash`,
 * `deepseek/deepseek-v4-flash`, `deepseek-v4-flash-0813`), so the id is matched
 * verbatim first and then by its last path segment with a trailing release date
 * removed. An unknown model yields undefined and the line omits the amounts —
 * a made-up price is worse than no price.
 *
 * @param catalog - price rows to resolve against.
 * @param model - model id from the assistant message source, when reported.
 */
export declare function resolveIn(catalog: Readonly<Record<string, ModelPrice>>, model: unknown): ModelPrice | undefined;
/**
 * Resolve a provider-reported model id against the prices in force.
 *
 * A catalog refreshed from models.dev in the background wins, so a new model or a
 * reprice reaches existing installs without publishing a release; the bundled
 * snapshot answers when nothing has been refreshed (offline, first run, blocked
 * storage). Both go through the same spelling-tolerant lookup.
 *
 * @param model - model id from the assistant message source, when reported.
 */
export declare function resolveModelPrice(model: unknown): ModelPrice | undefined;
/**
 * Pick between the live-catalog row and the bundled-snapshot row for one id.
 * The first nonzero row wins, so a cross-provider all-zero entry in the
 * refreshed catalog (e.g. a same-named model from another provider that
 * declares no cost) cannot shadow the real price the snapshot already knows.
 * When no nonzero row exists the live row still wins: an all-zero price is
 * then the honest answer, whether the model is free or simply unpriced.
 *
 * @param live - the refreshed-catalog row, or undefined.
 * @param bundled - the shipped-snapshot row, or undefined.
 */
export declare function pickPricedRow(live: ModelPrice | undefined, bundled: ModelPrice | undefined): ModelPrice | undefined;
/**
 * Make sure a model can be priced, fetching the live catalog when it cannot.
 *
 * Called with the model of every rendered line. A model the bundled snapshot
 * knows costs nothing; a model it does not know — a newly released one, or one a
 * relay reports with a new spelling — triggers one background refresh, deduplicated
 * and rate-limited inside {@link requestPriceRefresh}. Line lengths and the offline
 * case behave exactly as before: an unresolvable model simply omits amounts.
 *
 * @param model - model id from the assistant message source, when reported.
 */
export declare function ensurePriceModel(model: unknown): void;
/**
 * Prompt cost of one request, in USD.
 *
 * Output tokens are deliberately excluded: the notice is about what the prompt
 * cost, and the totals compare the same basis across steps.
 *
 * @param price - resolved list price.
 * @param usage - the request's token accounting.
 */
export declare function prefillCost(price: ModelPrice, usage: UsageLike): PrefillCost;
/** Prefill cost of a cost record, in USD. */
export declare function totalOf(cost: PrefillCost): number;
/**
 * Prefill cost of the loaded conversation window, per Turn and in total, in USD.
 *
 * Nodes are read structurally: the renderer hands over the chat snapshot's
 * legacy slice, whose assistant records carry `turn` and `usage`. The session
 * figure therefore covers the loaded window — older Turns that the chat view has
 * not loaded are not counted, which is why the line labels it as an estimate.
 *
 * @param nodes - loaded Conversation nodes, structurally.
 * @param price - resolved list price for the current model.
 * @param turn - Turn the notice belongs to, when known.
 * @returns the two totals, or undefined when the snapshot exposes no node list.
 */
export declare function loadedPrefillTotals(nodes: unknown, price: ModelPrice, turn: number | undefined): {
    turn: number;
    session: number;
} | undefined;
/**
 * Usage of one loaded assistant record, looked up by Turn and Step.
 *
 * The notice decides which rebuild it pays for (the Turn's whole context or just
 * this Step) from the Turn's first request, so that request's accounting is read
 * straight out of the loaded window.
 *
 * @param nodes - loaded Conversation nodes, structurally.
 * @param turn - owning Turn.
 * @param step - owning Step.
 * @returns the record's usage, or undefined when it is not loaded.
 */
export declare function loadedStepUsage(nodes: unknown, turn: number | undefined, step: number): UsageLike | undefined;
/**
 * Format one USD amount, without the parentheses or symbol.
 *
 * Three decimals below one dollar keep sub-cent amounts visible (0.003), two
 * decimals above keep the line short.
 *
 * @param usd - amount in USD, as models.dev publishes it.
 * @returns digits only.
 */
export declare function formatCost(usd: number): string;
