/**
 * Cache-miss decision and display logic. Pure functions, no DSH runtime
 * dependency: the Definition maps a session `usage` payload into {@link CacheUsage}
 * and calls these; the renderer formats via {@link formatLine}.
 */
import { type PrefixChange } from './prefix';
/** The token-accounting subset this plugin reads, aligned with the official
 * `TokenUsage` contract (@deepseek-ai/dsh-llm). Counts are DISJOINT;
 * cache fields are optional because some providers report none. */
export interface CacheUsage {
    inputTokens: number;
    cacheReadTokens?: number;
    cacheWriteTokens?: number;
}
/** Whether a usage record omits both cache-accounting fields. Absence can mean
 * either a full miss (adapters such as DeepSeek omit `cacheReadTokens` when it
 * is 0) or a provider that never reports cache fields; callers use
 * {@link hasCacheFields} together with per-provider evidence to distinguish. */
export declare function isCacheAccountingUnavailable(usage: CacheUsage | undefined): boolean;
/** Whether a usage record carries at least one cache-accounting field. */
export declare function hasCacheFields(usage: CacheUsage | undefined): boolean;
/**
 * Whether one request is a cache miss.
 *
 * The input counts are DISJOINT: `inputTokens` is the uncached (re-billed) part
 * and `cacheReadTokens` is the cached part of the same prefill, so
 * `hitRatio = cacheRead / (input + cacheRead)` is this request's cache-hit rate.
 * A miss requires billed uncached input, a hit ratio below {@link MISS_HIT_RATIO}
 * (over 20% uncached), and an absolute uncached amount of at least
 * {@link MIN_MISS_TOKENS} (1k).
 *
 * When the usage carries no cache fields, the result depends on
 * `hasCacheEvidence`: true means the caller already knows this provider reports
 * cache accounting (so an omitted field is a true 0 read and the request is a
 * full miss); false means the provider has never shown cache fields, so the
 * request cannot be classified here and the caller should surface the
 * {@link UNCONFIRMED_LINE} notice instead.
 *
 * @param usage - the request's token accounting, or undefined when the adapter reported none.
 * @param hasCacheEvidence - whether the provider has previously reported any cache field.
 */
export declare function isCacheMiss(usage: CacheUsage | undefined, hasCacheEvidence?: boolean): boolean;
/** Approximate prefill cost attached to one line, in USD (models.dev list prices). */
export interface LineCost {
    /** Which rebuild the amount describes: the Turn's context, one Step, or both. */
    scope: 'turn' | 'step' | 'both';
    /** Prompt cost of what was rebuilt, in USD. */
    amount: number;
    /** Prompt cost of the session, over the loaded window. */
    session?: number;
}
/** Presentable facts for one miss line. */
export interface LineFacts {
    idleMs: number;
    /** Uncached input re-billed by the rebuild (disjoint `inputTokens`). */
    rebilledTokens: number;
    /** Cached-read portion of the same prefill, or undefined when the provider reported none. */
    cacheReadTokens: number | undefined;
    ttftMs: number;
    /** Step inside the Turn. Anything past the Turn's first request is a mid-Turn
     * cache invalidation, whose relevant fact is which step it happened at. */
    step?: number;
    /** Approximate amounts; omitted when the model has no list price. */
    cost?: LineCost;
    /** Prompt-prefix change the core classified for this request, when known. */
    prefixChange?: PrefixChange;
}
/**
 * First-token latency from the recorded step boundaries, or 0 when absent.
 * Both boundary timestamps come from session event times (Unix epoch ms), so
 * the difference is wall-clock TTFT regardless of when the reader observed it.
 * @param stepStartTime - the step/start event time, or null when outside the window.
 * @param firstTokenTime - the first non-empty token delta event time, or null when none recorded.
 */
export declare function ttftMs(stepStartTime: number | null | undefined, firstTokenTime: number | null | undefined): number;
/**
 * First-token instant from a settled assistant message's stream timeline, or
 * null when the payload carries no token-bearing record.
 *
 * Cores that no longer emit `assistant/chunk` events roll the streaming
 * timeline into the settled message instead: each token-bearing record carries
 * the instant of its first delta as `time0` (later deltas are delta-encoded
 * inside `dt`). The earliest such instant is this request's first-token
 * boundary, which is what {@link ttftMs} needs.
 *
 * @param stream - a message's `stream` payload, read structurally.
 */
export declare function firstTokenTimeFromStream(stream: unknown): number | null;
/**
 * Format a Unix-epoch-ms instant in the browser's own locale and time zone.
 * @param epochMs - session event time (Unix epoch milliseconds).
 */
export declare function formatLocalTime(epochMs: number): string;
/**
 * Render one cache-miss line.
 *
 * The Turn's first request is reported with the idle gap since the previous Turn
 * — that gap is what usually expired the cache. A later step of the same Turn
 * missed because something invalidated the cache mid-Turn, so it is reported by
 * step instead: the Turn-level gap says nothing about that step.
 *
 * Amounts are approximate USD from the models.dev list price. The step and turn
 * amounts share one bracket behind the token count they price (the official
 * `step` / `turn` words), the session amount is a trailing segment, and a tool
 * catalog change — the usual cause of a prefix invalidation — is its own segment.
 *
 * @param facts - idle, re-billed (uncached) token count, optional cached-read
 *   count, TTFT (ms; 0 = absent), the step inside the Turn, optional cost, and an
 *   optional tool-catalog change.
 * @returns the single-line message, without leading/trailing punctuation.
 */
export declare function formatLine(facts: LineFacts): string;
/** Neutral one-time line for a provider that has never reported any cache
 * field. The plugin cannot tell a genuine full miss from a provider that hides
 * cached input, so it says exactly that instead of claiming a miss. */
export declare const UNCONFIRMED_LINE = "Provider reports no cache fields \u2014 cannot confirm cache status";
/** Formatter kept symmetrical with {@link formatLine} so the renderer can treat
 * both notice kinds uniformly. */
export declare function formatUnconfirmedLine(): string;
/** One turn's timing as the conversation records it. */
export interface TurnTiming {
    readonly startTime?: number;
    readonly endTime?: number;
}
/**
 * Opt-in placement debug switch.
 *
 * Set `localStorage['dsh-cache-miss:debug'] = '1'` and reload to force the notice
 * line on every Turn, cache hits included. The point is maintenance: the line is
 * placed against chat-view markup (`data-turn-process`) rather than a published
 * slot contract, so after a core update it must be possible to see where the line
 * actually lands without waiting for a real cache miss. Off by default — a normal
 * page load never shows a forced line.
 */
export declare const DEBUG_FLAG = "dsh-cache-miss:debug";
export declare function isDebugEnabled(storage?: {
    getItem(key: string): string | null;
} | null): boolean;
/**
 * Selector for one closed Turn's process summary row — the disclosure toggle
 * ("已完成，用时 …") the chat view renders above a Turn's process content.
 *
 * The notice anchors there because cores from 0.2 fold a completed Turn's
 * process content into that disclosure, and the chat view treats every node kind
 * outside its own `TURN_PROCESS_INDEPENDENT_KINDS` set — which a plugin cannot
 * join — as folded content. The toggle itself stays visible while folded, so a
 * line beside it survives the fold and still sits at the Turn head.
 *
 * `data-turn-process` belongs to the shipped chat view rather than to a
 * published slot contract, so callers must treat a missing anchor as "render
 * inline instead", never as a failure.
 *
 * @param turn - Turn number.
 */
export declare function turnProcessSelector(turn: number): string;
/**
 * Read a chat session snapshot's turn-timing map, whichever place it exposes it.
 *
 * Older cores publish `turnTimings` as a top-level snapshot field. Cores from
 * 0.2 keep it in the snapshot's `legacy` projection, which carries the same
 * fields for consumers written against the older shape. Reading both keeps the
 * idle gap available across the rename; an unavailable map yields undefined, and
 * the caller falls back to "no measurable idle" rather than guessing one.
 *
 * @param snapshot - the session snapshot delivered to a seat hook, structurally.
 */
export declare function resolveTurnTimings(snapshot: unknown): ReadonlyMap<number, TurnTiming> | undefined;
/** Inputs the opt-in debug line reports. */
export interface DebugLineInput {
    /** Turn number. */
    turn: number;
    /** Step number inside that Turn. */
    step: number;
    /** Idle gap the renderer measured, in ms. */
    idleMs: number;
    /** Whether any injected snapshot carried a turn-timing map at all. */
    hasTimings: boolean;
    /** First-token latency in ms; 0 when the step recorded none. */
    ttftMs: number;
}
/**
 * Render the opt-in debug line.
 *
 * It names itself as forced — never masquerading as a genuine notice — then
 * reports the facts a normal line cannot show: the idle gap it measured, whether
 * a turn-timing map was found in any snapshot, and TTFT when the step recorded
 * one. That makes a core update checkable in one glance: a missing timings
 * source reads `idle unavailable` instead of a plausible-looking `0s`.
 *
 * @param input - turn/step identity plus the resolved timing facts.
 */
export declare function formatDebugLine(input: DebugLineInput): string;
/** Facts about the turn's timing, resolved from the conversation snapshot. */
export interface TurnTimingFacts {
    /** Whether any prior turn exists. Turn numbers are global and monotonic
     * (1, 2, 3, ...), so any turn > 1 has a prior turn regardless of the loaded
     * window — window cropping must not turn a real miss into a cold start. */
    hasPriorTurn: boolean;
    /** Idle gap (previous turn end -> this turn start) in ms, or 0 when the
     * previous turn's end time is outside the window or unrecorded. */
    idleMs: number;
}
/**
 * Derive prior-turn presence and the idle gap from a turn's timing map.
 * @param turn - the turn number (global, monotonic from 1).
 * @param turnTimings - the conversation's in-window turn timings, or undefined
 *   when the snapshot did not expose them.
 * @returns prior-turn presence (turn > 1) plus the best-effort idle gap.
 */
export declare function deriveTurnTimingFacts(turn: number, turnTimings: ReadonlyMap<number, TurnTiming> | undefined): TurnTimingFacts;
/** Inputs the renderer resolves from session data before formatting. */
export interface LineInput {
    usage: CacheUsage | undefined;
    idleMs: number;
    ttftMs: number;
    /** Step inside the Turn; past 1 means the cache was invalidated mid-Turn. */
    step?: number;
    /** Approximate amounts; omitted when the model has no list price. */
    cost?: LineCost;
    /** Prompt-prefix change the core classified for this request, when known. */
    prefixChange?: PrefixChange;
    /** True when any prior turn exists (turn > 1; turn numbers are global and
     * monotonic, so window cropping or a missing turn/end must not turn a real
     * miss into a cold start). False means the first turn of a fresh cache,
     * which must not be shown as a cache miss. */
    hasPriorTurn: boolean;
    /** Whether the active provider has ever reported a cache-accounting field.
     * False for a provider with no cache evidence; such requests surface the
     * {@link UNCONFIRMED_LINE} notice instead of a miss. */
    hasCacheEvidence: boolean;
}
/** Union of render states: show a miss line, show an unconfirmed-provider
 * notice, or hide. */
export type LineStatus = {
    kind: 'show';
    line: string;
} | {
    kind: 'unconfirmed';
    line: string;
} | {
    kind: 'hidden';
};
/**
 * Decide whether and what to render for one turn.
 * @param input - usage plus timing facts for the turn's first assistant.
 * @returns a show status with the formatted line, an unconfirmed status with
 *   the provider notice, or hidden for a hit/absent or a cold-start first turn
 *   (no prior turn to have lost its cache).
 */
export declare function getLineStatus(input: LineInput): LineStatus;
