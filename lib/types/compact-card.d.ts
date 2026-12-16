/**
 * Shared model of the "simulate before compacting" action card.
 *
 * The Host half registers the card kind and the browser half renders its body,
 * so both sides parse `details` with this one function: the card the model
 * offered and the card the frame renders therefore agree on every field. The
 * numbers come from the same whole-session timeline the calculator and the
 * `session_economics` tool read.
 */
/** Value of the card's `action` field, matched by both halves. */
export declare const COMPACT_CARD_ACTION = "cache-miss-compact";
/** The recorded phase after the reader accepts the card. */
export declare const COMPACT_CARD_CONFIRMED = "confirmed";
/** Numbers one offer carries: what the session already cost, and what a
 * compaction is expected to save on the next request. */
export interface CompactCardDetails {
    /** Priced requests in the session log. */
    readonly requests: number;
    /** Requests that rebuilt the prompt cache. */
    readonly misses: number;
    /** Prompt tokens across the session. */
    readonly inputTokens: number;
    /** Tokens the rebuilds re-billed instead of reading from cache. */
    readonly missTokens: number;
    /** Prompt cost of the session in USD, or null when a model had no price. */
    readonly cost: number | null;
    /** Prompt cost the next request avoids by sending a summary instead, in USD. */
    readonly saved: number | null;
    /** One line of context the reader needs, such as the model or the caliber. */
    readonly note?: string;
}
/**
 * Parse one card's `details`.
 * @param value - the card's `details` as the log carried them.
 * @returns the validated details, or null when a required count is missing.
 */
export declare function parseCompactCardDetails(value: unknown): CompactCardDetails | null;
/**
 * Render the fenced block that offers the card.
 * @param details - numbers the offer carries.
 * @param title - card title.
 * @param brief - one sentence describing what accepting does.
 * @returns the block, ready to append to an answer.
 */
export declare function compactCardBlock(details: CompactCardDetails, title?: string, brief?: string): string;
