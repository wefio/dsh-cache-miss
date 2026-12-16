/**
 * Host half: the `cache-miss.timeline` session projection.
 *
 * The projection folds the whole session log with the shared transition
 * (`applyEconomicsEvent`), one committed event at a time, so the client
 * calculator reads entire-session economics in one wire call. The projection
 * cache keeps a checkpoint per session, so repeated reads only fold the log's
 * tail. The value is large (every priced request), so it stays out of Session
 * summaries (`summary: false`); only explicit projection reads carry it.
 */
import type { EconomicsRequest } from '../economics-text';
/** The client-visible whole value: every priced request of the entire log. */
export interface TimelineValue {
    readonly requests: readonly EconomicsRequest[];
    /** Billed compaction-summary calls; outside `requests` and its rebuild/cycle accounting. */
    readonly compactions: readonly EconomicsRequest[];
    readonly unmeteredCompactions: number;
    readonly skipped: number;
    /** Model calls the log opened (`step/start`), including interrupted ones. */
    readonly stepStarts: number;
    /** Steps that never produced a message with usage (interrupted or failed). */
    readonly interrupted: number;
}
/** The projection key the client reads the timeline under. */
export declare const TIMELINE_KEY = "cache-miss.timeline";
/**
 * Register the timeline projection under the plugin fiber.
 * @param ctx - host plugin context carrying `sessionProjections` (optional read).
 * @returns the disposer the registration effect owns.
 */
export declare function registerTimelineProjection(ctx: {
    get(name: string): unknown;
    effect(apply: () => () => void, label?: string): () => void;
}): () => void;
/**
 * Read one session's whole-log economics through the timeline projection —
 * the same value the client calculator reads over the wire, so the tool's
 * numbers and the page's agree by construction.
 * @param ctx - host plugin context.
 * @param session - the live session to read.
 * @returns the timeline value, or null when the projection is not registered.
 */
export declare function readTimeline(ctx: {
    get(name: string): unknown;
}, session: unknown): Promise<TimelineValue | null>;
