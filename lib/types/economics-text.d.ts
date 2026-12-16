/**
 * The shared economics text: one renderer used by both halves.
 *
 * The host tool renders a session's real usage for the calling model, and the
 * client can hand the identical format to other plugins, so "reading the page"
 * and "asking a model" always see the same numbers. Requests are listed in log
 * order with the rebuild points spelled out, because the interesting question —
 * where did the cache stop hitting — lives in the sequence, not in the totals.
 */
/** One priced request as both halves see it. */
export interface EconomicsRequest {
    /** Full prompt tokens (cache hit + miss, including cache writes). */
    readonly inputTokens: number;
    /** Uncached prompt tokens: re-billed input plus cache writes. */
    readonly missTokens: number;
    readonly outputTokens: number;
    readonly provider: string;
    readonly model: string;
    /** Context window this request ran under, when a `request/context` preceded it. */
    readonly contextWindow?: number;
    /**
     * The provider reported no cache fields for this request: the input is
     * billed at full price (miss), but whether any of it was actually cached is
     * unknown. The UI notes these requests instead of folding them silently.
     */
    readonly cacheUnconfirmed?: true;
}
/** One contiguous same-model run. */
export interface EconomicsSegment {
    readonly provider: string;
    readonly model: string;
    /** First request index (0-based). */
    readonly from: number;
    /** Last request index (0-based). */
    readonly to: number;
    readonly requests: number;
}
/** The snapshot both halves render. */
export interface EconomicsSnapshot {
    readonly title: string;
    readonly sessionId: string;
    /** Context window the requests ran under, when the log recorded one. */
    readonly contextWindow: number | null;
    readonly requests: ReadonlyArray<EconomicsRequest>;
    /**
     * Billed compaction-summary calls in log order. They are real LLM calls with
     * their own provider-reported usage, but they are not conversation requests:
     * they do not enter model segments, rebuild detection, or cache cycles.
     */
    readonly compactions?: readonly EconomicsRequest[];
    /** Summary calls whose provider reported no usable usage. */
    readonly unmeteredCompactions?: number;
    readonly segments: ReadonlyArray<EconomicsSegment>;
    /** Request indexes (0-based) whose miss covered at least half the prompt. */
    readonly rebuilds: readonly number[];
    /** Whether the walk covered the whole log (client window mode only). */
    readonly hasMore: boolean;
}
/** Renderer options. */
export interface EconomicsTextOptions {
    /** Final question block; the default analysis ask when omitted. */
    readonly question?: string;
    /** Per-request lines kept verbatim before the middle is elided. */
    readonly maxLines?: number;
}
/**
 * Render one economics snapshot as the LLM-ready text.
 * @param snapshot - the aggregated session economics.
 * @param options - question and elision settings.
 * @returns the full prompt text.
 */
export declare function renderEconomics(snapshot: EconomicsSnapshot, options?: EconomicsTextOptions): string;
/** Share of the prompt that must miss before a request counts as a rebuild. */
export declare const REBUILD_SHARE = 0.5;
/** One raw session event, read structurally so neither half imports session types. */
export type RawEvent = unknown;
/** Aggregated economics from a raw event walk. */
export interface WalkResult {
    readonly requests: readonly EconomicsRequest[];
    /** Billed compaction-summary calls in log order; outside `requests` by design. */
    readonly compactions: readonly EconomicsRequest[];
    /** Summary calls that reported no usable usage. */
    readonly unmeteredCompactions: number;
    readonly segments: readonly EconomicsSegment[];
    readonly rebuilds: readonly number[];
    readonly contextWindow: number | null;
    readonly skipped: number;
    /** Model calls the log opened (`step/start`), including interrupted ones. */
    readonly stepStarts: number;
    /** Steps that never produced a message with usage (interrupted or failed). */
    readonly interrupted: number;
}
/**
 * Walk raw session events into the economics snapshot inputs.
 *
 * Works on both halves' event dialects: an `assistant/message` with a cache
 * price counts, its model comes from the preceding `request/context` (falling
 * back to the message's own source), and a request whose usage lacks a cache
 * read count is skipped rather than guessed.
 *
 * The walk is the batch form of {@link createEconomicsFold}: one transition
 * shared by the client's window read and the host's whole-session projection,
 * so both calibers aggregate by one rule.
 * @param events - raw session events in log order.
 * @returns the aggregated requests, segments, rebuilds and window.
 */
export declare function walkEconomics(events: readonly RawEvent[]): WalkResult;
/** Mutable fold state: the walk result plus the two carry-over context fields. */
export interface EconomicsFoldState {
    readonly requests: readonly EconomicsRequest[];
    readonly compactions: readonly EconomicsRequest[];
    readonly unmeteredCompactions: number;
    readonly provider: string;
    readonly model: string;
    readonly contextWindow: number | null;
    readonly skipped: number;
    /** Model calls the log opened (`step/start`), including interrupted ones. */
    readonly stepStarts: number;
    /**
     * Steps that opened but never produced a message with usage: interrupted
     * calls or provider failures. Counted directly, not derived by subtraction.
     */
    readonly interrupted: number;
}
/** The empty fold state for a log with no counted events yet. */
export declare const ECONOMICS_FOLD_INIT: EconomicsFoldState;
/**
 * The one transition every consumer shares: previous state + one committed
 * event → next state. An uninteresting event returns the same state reference,
 * so the session projection's drive can suppress no-op publication by `Object.is`.
 * @param state - the state covering all prior events.
 * @param event - the next committed session event.
 * @returns the next state (same reference when the event changes nothing).
 */
export declare function applyEconomicsEvent(state: EconomicsFoldState, event: RawEvent): EconomicsFoldState;
/** A fold that consumes session events one at a time. */
export interface EconomicsFold {
    /** Fold one event; an uninteresting event leaves the state untouched. */
    apply(event: RawEvent): void;
    /** The aggregated snapshot inputs for everything applied so far. */
    result(): WalkResult;
}
/**
 * The stateful form of {@link applyEconomicsEvent} for a plain loop.
 * @returns a fold whose `apply` advances the state and `result` reads it out.
 */
export declare function createEconomicsFold(): EconomicsFold;
/**
 * Contiguous same-model runs of one request list, in order.
 * @param requests - priced requests in log order.
 */
export declare function economicsSegmentsOf(requests: readonly EconomicsRequest[]): EconomicsSegment[];
/**
 * Conversation-request indexes whose miss covered at least half the prompt, in
 * log order. This is a descriptive event-classification threshold, not an exact
 * mathematical boundary between cache periods.
 * @param requests - priced requests in log order.
 */
export declare function economicsRebuildsOf(requests: readonly EconomicsRequest[]): number[];
