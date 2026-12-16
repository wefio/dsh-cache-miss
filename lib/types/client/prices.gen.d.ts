/** Catalog the snapshot was taken from. */
export declare const PRICE_SOURCE = "https://models.dev/api.json";
/** Snapshot date (UTC, day precision). */
export declare const PRICE_SNAPSHOT = "2026-10-17";
/** One model's list prices, USD per 1M tokens. */
export interface ModelPrice {
    /** Uncached prompt input. */
    readonly input: number;
    /** Cache-hit prompt input. */
    readonly cacheRead: number;
    /** Completion output. */
    readonly output: number;
}
/** List prices keyed by the model id the provider reports. */
export declare const MODEL_PRICES: Readonly<Record<string, ModelPrice>>;
