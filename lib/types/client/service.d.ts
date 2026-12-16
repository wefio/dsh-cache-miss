/**
 * The economics service other plugins can read.
 *
 * Everything the calculator assembles — per-request usage, model segments,
 * cache rebuilds, the shared price cache — is exposed as a Cordis service named
 * `cache-miss.economics`. Any client plugin on the same page reads it with
 * `ctx.get('cache-miss.economics')` the same way it reads `slots` or `theme`.
 *
 * The service hands out plain, owned JSON only: usage records are structs this
 * plugin built from the session log, never live DSH snapshots, so consumers can
 * hold or serialize them freely.
 */
import type { Context } from '@deepseek-ai/cordis';
import type { EconomicsRequest, EconomicsSegment } from '../economics-text';
import type { ModelPrice } from './prices';
/** Service name under which the API is provided. */
export declare const ECONOMICS_SERVICE = "cache-miss.economics";
/** One priced request as consumers see it: hit = inputTokens − missTokens. */
export type UsageRecord = EconomicsRequest;
/** One contiguous same-model run. */
export type UsageSegment = EconomicsSegment;
/** The session summary the service exposes. */
export interface SessionEconomics {
    readonly sessionId: string;
    readonly title: string;
    /** Priced requests in log order; `inputTokens` is the full prompt (hit + miss). */
    readonly requests: readonly UsageRecord[];
    /** Billed compaction-summary calls; outside `requests`, `segments` and `rebuilds`. */
    readonly compactions: readonly UsageRecord[];
    /** Summary calls whose usage was missing and therefore not billed. */
    readonly unmeteredCompactions: number;
    readonly segments: readonly UsageSegment[];
    /** Request indexes that rebuilt the cache prefix. */
    readonly rebuilds: readonly number[];
    /** Whether the loaded window is shorter than the session log. */
    readonly hasMore: boolean;
}
/** The API provided under `cache-miss.economics`. */
export interface EconomicsApi {
    /** Sessions the client can list right now. */
    sessions(): ReadonlyArray<{
        id: string;
        title: string;
    }>;
    /**
     * Read a session's usage and remember it as the current summary.
     * Repeat calls with the same id are cheap; a different id replaces the summary.
     */
    import(sessionId: string): Promise<SessionEconomics | null>;
    /** The current summary, or null when nothing has been imported. */
    current(): SessionEconomics | null;
    /** Subscribe to import changes; returns the unsubscribe function. */
    subscribe(listener: () => void): () => void;
    /**
     * Send a prompt into a session as the next user message.
     * @param text - the prompt text, sent verbatim.
     * @param sessionId - the session to send to; defaults to the current summary's.
     * @returns completion; rejects when no session is selected or the target has
     *   no live scope (not open on this page) — the caller should fall back to copy.
     */
    inject(text: string, sessionId?: string): Promise<void>;
    /** models.dev list price for a model id, spelling-tolerant; undefined when unknown. */
    price(model: unknown): ModelPrice | undefined;
    /** Trigger the shared, rate-limited price refresh for an unpriced model. */
    ensurePrice(model: unknown): void;
}
/**
 * Provide the economics service on the client context.
 * @param ctx - client plugin context.
 * @returns the disposer that revokes the service.
 */
export declare function registerEconomicsService(ctx: Context): () => void;
