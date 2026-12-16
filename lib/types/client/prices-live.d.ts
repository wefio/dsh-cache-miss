import type { ModelPrice } from './prices.gen';
/**
 * The date of the live price catalog actually in force, or null when the page
 * is still on the bundled snapshot.
 *
 * The bundled snapshot date is a build constant, so a header that always prints
 * it would misrepresent the source once a refresh has landed. Provenance here
 * means the data currently being used, not the build.
 * @returns UTC date (day precision) of the last successful refresh.
 */
export declare function livePriceDate(): string | null;
/**
 * Whether a refresh attempt is allowed now.
 *
 * @param attemptedAt - when this page last tried, or undefined when it never did.
 * @param now - current time in ms.
 */
export declare function shouldAttempt(attemptedAt: number | undefined, now: number): boolean;
/**
 * Whether the stored price data is past its one-day trust window.
 *
 * A stale catalog still prices lines — it is simply no longer authoritative, so
 * the page fetches a fresher one in the background. This is what keeps a reprice
 * from going unnoticed just because the bundled snapshot happens to list the model.
 *
 * @param fetchedAt - when the stored catalog was fetched, or undefined when none.
 * @param now - current time in ms.
 */
export declare function isStale(fetchedAt: number | undefined, now: number): boolean;
export declare function parseCatalog(text: string): Record<string, ModelPrice> | undefined;
/**
 * Catalog to price with: the refreshed one when this page has one, so a refresh
 * applies to the next render rather than mutating completed output.
 */
export declare function priceCatalog(): Readonly<Record<string, ModelPrice>>;
/**
 * Refresh when the stored prices are past their one-day trust window.
 *
 * Called once per plugin apply, so a page picked up after a day starts one
 * background refresh instead of trusting an old catalog indefinitely.
 *
 * @param now - current time in ms, injectable for tests.
 * @returns whether a request was actually started.
 */
export declare function refreshIfStale(now?: number): boolean;
/**
 * Models this page has actually rendered, with how often: the picker's
 * "used" tier when no session is loaded.
 */
export declare function seenModelCounts(): Record<string, number>;
/**
 * Note the model a freshly rendered line carries and refresh when it switched.
 *
 * A switch means the reader is now paying different rates, and the stored catalog
 * may be up to a day old — so this is the second moment the plugin spends a
 * request. The first line of a page only records the model: there is nothing to
 * compare it with yet.
 *
 * @param model - model id from the line's assistant message source.
 */
export declare function noteModel(model: unknown): void;
/**
 * Subscribe to catalog refreshes, so a line that rendered without amounts can
 * render again once the prices arrive.
 *
 * @param listener - called after a refresh lands.
 * @returns unsubscribe function.
 */
export declare function subscribePrices(listener: () => void): () => void;
/**
 * Refresh the stored catalog now, unless this page already tried recently.
 *
 * Never throws and never blocks a render; a failure leaves the bundled snapshot
 * in charge and is reported once.
 *
 * @param now - current time in ms, injectable for tests.
 * @returns whether a request was actually started.
 */
export declare function requestPriceRefresh(now?: number): boolean;
