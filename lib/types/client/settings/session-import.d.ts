/**
 * Session import: read a real session's per-request token usage in the browser.
 *
 * The client already owns every session it can list: `sessions.retain(id)`
 * opens the session's event window, and each `assistant/message` carries the
 * `usage` the provider reported. No export step, no host round-trip — the
 * calculator reads the same events the transcript renders.
 *
 * The parsing itself is the shared walk (`economics-text.ts`), so the client
 * and the host tool aggregate by one rule and there is nothing to keep in sync.
 */
import type { Context } from '@deepseek-ai/cordis';
import { type EconomicsRequest, type EconomicsSegment } from '../../economics-text';
/** One priced request of an imported session, in log order. */
export type SessionRequest = EconomicsRequest;
/** A contiguous run of requests answered by one model. */
export type SessionSegment = EconomicsSegment;
/** One imported session, ordered and segmented. */
export interface ImportedSession {
    readonly sessionId: string;
    readonly title: string;
    readonly requests: readonly SessionRequest[];
    /** Billed compaction-summary calls, kept apart from conversation requests. */
    readonly compactions?: readonly SessionRequest[];
    /** Summary calls in the window/whole log whose usage was missing. */
    readonly unmeteredCompactions?: number;
    /** Requests whose event carried no usage (aborted, or the provider omitted it). */
    readonly skipped: number;
    /** Whether the loaded events stop short of the session log's beginning. */
    readonly hasMore: boolean;
    /** Contiguous model runs, in order. */
    readonly segments: readonly SessionSegment[];
    /** Request indexes where the prefix was rebuilt (most of the prompt missed). */
    readonly rebuilds: readonly number[];
    /** How many trailing requests the page's initial event window covered, so the
     * 已载入窗口 caliber can be derived by slicing. `null` = unknown.
     */
    readonly windowRequests: number | null;
    /** How many trailing compaction-summary calls the loaded window covered; `null` = unknown. */
    readonly windowCompactions?: number | null;
    /** Model calls the log opened (`step/start`), including interrupted ones.
     * Whole-session caliber only; `null` when unknown or sliced. */
    readonly stepStarts: number | null;
    /** Steps that never produced a message with usage; `null` when unknown. */
    readonly interrupted: number | null;
    /** Why the whole-session projection was not used, shown with the fallback. */
    readonly readNote?: string;
}
/** Structural view of the client session list the picker needs. */
export interface SessionRow {
    readonly id: string;
    readonly title: string;
}
/**
 * Read the sessions the client can list, newest first.
 * @param ctx - client plugin context.
 * @returns the rows, or an empty list when the session service is absent.
 */
export declare function listSessions(ctx: Context): SessionRow[];
/**
 * Load one session's requests: the whole log arrives as ONE host-computed
 * projection read (`cache-miss.timeline`, checkpoint-cached), and the page's
 * initial event window only marks the 已载入窗口 caliber's slice length.
 * @param ctx - client plugin context.
 * @param sessionId - session to read.
 * @returns the imported session, or null when the service or the session is unavailable.
 */
export declare function importSession(ctx: Context, sessionId: string): Promise<ImportedSession | null>;
/**
 * The 已载入窗口 caliber of one imported session: the trailing requests the
 * page's initial event window covered, with rebuild indexes shifted and the
 * billing segments recomputed for the slice.
 * @param imported - the whole-session import.
 * @returns the sliced view, or the input unchanged when the window is unknown
 *   or already covers everything.
 */
export declare function scopeToWindow(imported: ImportedSession): ImportedSession;
/** Ideal monotonic prediction for the same request lengths. */
export interface Prediction {
    /** Cumulative hit area the ideal model predicts. */
    readonly H: number;
    /** Cumulative input the ideal model predicts. */
    readonly A: number;
    /** Cumulative miss the ideal model predicts (`N`). */
    readonly U: number;
    /** Shape factor of the real trajectory, measured from its own lengths. */
    readonly k: number | null;
}
/**
 * Predict what an ideal cache-continuous run over the same request lengths would
 * have paid: every earlier request's input hits, the last request's input misses.
 * @param lengths - the session's real request input lengths, in order.
 * @returns the predicted areas, or null when the session has no requests.
 */
export declare function predictFor(lengths: readonly number[]): Prediction | null;
