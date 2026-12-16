import type { ConversationNodeContext, ConversationNodeDefinition } from '@deepseek-ai/dsh-client-ui-conversation/client';
import { type CacheUsage } from './logic';
declare module '@deepseek-ai/dsh-client-ui-chat/client' {
    interface ChatNodeDataMap {
        /** Yellow cache-miss line published under an assistant reply whose request rebuilt the cache. */
        'cache-miss': CacheMissNodeData;
    }
}
/** State captured for one assistant step. */
export interface CacheMissState {
    readonly turn: number;
    readonly step: number;
    /** Token accounting from the stream's usage chunk (or assistant/message fallback). */
    readonly usage: CacheUsage | undefined;
    /** True when the step's usage omitted both cache-accounting fields. */
    readonly missingCacheFields: boolean;
    /** Provider id from the finalized assistant message, when available. */
    readonly provider: string | undefined;
    /** Model id from the finalized assistant message, used to price the request. */
    readonly model: string | undefined;
    /** step/start event time, or null when outside the loaded window. */
    readonly stepStartTime: number | null;
    /** First non-empty token delta event time, or null when none recorded. */
    readonly firstTokenTime: number | null;
    /** Event time of the deciding usage record, or null while unknown. */
    readonly missTime: number | null;
}
/** Published view data for the cache-miss node. */
export interface CacheMissNodeData {
    /** The assistant step backing this notice. */
    readonly turn: number;
    readonly step: number;
    readonly usage: CacheUsage | undefined;
    /** True when the step's usage omitted both cache-accounting fields. */
    readonly missingCacheFields: boolean;
    /** Provider id from the finalized assistant message, when available. */
    readonly provider: string | undefined;
    /** Model id from the finalized assistant message, used to price the request. */
    readonly model: string | undefined;
    /** step/start event time, or null when outside the loaded window. */
    readonly stepStartTime: number | null;
    /** First non-empty token delta event time, or null when none recorded. */
    readonly firstTokenTime: number | null;
    /** Event time of the deciding usage record, or null while unknown. */
    readonly missTime: number | null;
}
/**
 * Conversation node that emits one prompt-cache-miss notice per assistant
 * reply whose model request rebuilt the prompt cache.
 *
 * Two event dialects are accepted, because cores differ: cores that stream
 * `assistant/chunk` events carry the usage before the terminal finish (so a miss
 * publishes while tokens are still streaming) and expose the first token as a
 * delta chunk; cores that emit only `step/start` + `assistant/message` settle
 * everything on the message, including the rolled-up stream timeline the
 * first-token boundary is read from. Both are read explicitly — neither is
 * assumed to exist — and a core offering only the latter still publishes the
 * line, just when the reply settles.
 *
 * Each `turn:step` owns an independent Context: a request that missed renders a
 * line under that reply; one that hit renders nothing. It is additive: the node
 * uses its own kind and never takes the turn-tail chain, so it does not collide
 * with better-sidebar's produced-files row.
 */
export declare const cacheMissDefinition: ConversationNodeDefinition<CacheMissState>;
export type { ConversationNodeContext };
