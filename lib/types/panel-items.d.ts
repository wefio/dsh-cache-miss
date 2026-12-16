/**
 * Rows the Session panel section lists for one session: the whole-session
 * ledger head, then one row per cache rebuild.
 *
 * Pure: the browser plugin hands in the same imported session the calculator
 * bills, and a price lookup. Amounts are omitted where a model has no price
 * rather than shown as zero.
 */
import type { EconomicsRequest } from './economics-text';
/** One row of the section, matching the Session panel's activity item fields. */
export interface LedgerRow {
    readonly id: string;
    readonly status: 'done';
    /** One-line text of the row. */
    readonly text: string;
    /** No trailing time: a request row carries no timestamp. */
    readonly time: null;
    readonly details: {
        readonly title: string;
        readonly description?: readonly string[];
        readonly usage?: {
            readonly tokens?: number;
        };
    };
}
/** A session's priced requests and the indexes that rebuilt the cache. */
export interface LedgerInput {
    readonly requests: readonly EconomicsRequest[];
    readonly rebuilds: readonly number[];
}
/** A resolved prompt price: what one million uncached and cached tokens cost. */
export interface LedgerPrice {
    readonly input: number;
    readonly cacheRead: number;
}
/**
 * Build the section's rows.
 * @param input - the session's priced requests and rebuild indexes.
 * @param priceOf - resolves the price for one model id.
 * @param limit - most rebuild rows to list, newest first.
 * @returns the rows, or an empty list when the session has no priced request.
 */
export declare function ledgerRows(input: LedgerInput, priceOf: (model: string) => LedgerPrice | undefined, limit?: number): readonly LedgerRow[];
