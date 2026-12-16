/**
 * Session statistics: one derivation shared by every panel.
 *
 * All panel data — overview numbers, trace series, metric values — comes from
 * this module, so a caliber fix lands once. Pricing is injected: each request
 * is priced by its own model (with segment overrides applied by the caller),
 * keeping multi-model billing exact without this module knowing the catalog.
 * A request whose model has no price keeps its token counts but reports its
 * costs as `null`, and every aggregate over money turns `null` too: a partly
 * priced session has no honest total, so cost metrics read 不适用（无价格）
 * instead of inventing a number.
 */
import type { ImportedSession } from './session-import';
import type { Prices } from '../../math';
/** Token unit every price is denominated in. */
export declare const PRICE_UNIT = 1000000;
/** One priced request, in log order. `null` costs mean the model had no price. */
export interface RequestRow {
    readonly index: number;
    readonly input: number;
    readonly hit: number;
    readonly miss: number;
    readonly output: number;
    readonly costHit: number | null;
    readonly costMiss: number | null;
    readonly costOut: number | null;
    readonly cost: number | null;
    readonly provider: string;
    readonly model: string;
    /** The provider reported no cache fields; the input is billed as full miss. */
    readonly cacheUnconfirmed: boolean;
    /** Miss covered at least half the prompt (index > 0). */
    readonly rebuild: boolean;
    /** Model differs from the previous request's. */
    readonly modelSwitch: boolean;
}
/** One billed compaction-summary call. It is priced like a request but is not a conversation step. */
export interface AuxiliaryCallRow {
    readonly index: number;
    readonly input: number;
    readonly hit: number;
    readonly miss: number;
    readonly output: number;
    readonly costHit: number | null;
    readonly costMiss: number | null;
    readonly costOut: number | null;
    readonly cost: number | null;
    readonly provider: string;
    readonly model: string;
    readonly cacheUnconfirmed: boolean;
}
/** One contiguous same-model run. */
export interface CostSegment {
    readonly model: string;
    readonly provider: string;
    readonly from: number;
    readonly to: number;
    readonly requests: number;
    readonly miss: number;
    /** `null` when any request in the segment was unpriced. */
    readonly cost: number | null;
}
/** One cache cycle: requests between two rebuilds. */
export interface CachePeriod {
    readonly from: number;
    readonly to: number;
    readonly input: number;
    readonly miss: number;
    /** `null` when any request in the cycle was unpriced. */
    readonly cost: number | null;
}
/** Everything the panels need from one imported session. */
export interface DerivedSession {
    readonly sessionId: string;
    readonly title: string;
    readonly hasMore: boolean;
    readonly skipped: number;
    readonly rows: readonly RequestRow[];
    /** Compaction-summary calls in log order; billed but outside rows, segments and cycles. */
    readonly compactions: readonly AuxiliaryCallRow[];
    /** Billed tokens over every LLM call: conversation rows plus compaction summaries. */
    readonly totals: {
        readonly A: number;
        readonly U: number;
        readonly O: number;
        readonly H: number;
    };
    /** Conversation-request tokens only; shape and mean-context metrics read this. */
    readonly requestTotals: {
        readonly A: number;
        readonly U: number;
        readonly O: number;
        readonly H: number;
    };
    /** Compaction summaries that reported no usable usage; absent from the totals. */
    readonly unmeteredCompactions: number;
    /** `null` when any request was unpriced: a partly priced session has no total. */
    readonly costs: {
        readonly hit: number;
        readonly miss: number;
        readonly out: number;
        readonly total: number;
    } | null;
    readonly segments: readonly CostSegment[];
    readonly periods: readonly CachePeriod[];
    readonly rebuildCount: number;
    readonly contextWindow: number | null;
    /** Median requests per detected cycle. */
    readonly cycleLength: number | null;
    /** Shape factor (A − peak)/((m−1)·peak); descriptive when non-monotonic. */
    readonly k: number | null;
    /** Any adjacent request pair drops in length. */
    readonly nonMonotonic: boolean;
    /** Per-request cumulative share of input spend going to hits; `null` = unpriced. */
    readonly shareCurve: readonly (number | null)[];
    /** Model count and billing-segment count. */
    readonly modelCount: number;
    readonly segmentCount: number;
    /** Model calls the import counted (`step/start`); `null` when unknown. */
    readonly stepStarts: number | null;
    /** Steps that never produced a message with usage; `null` when unknown. */
    readonly interrupted: number | null;
    /** Why the whole-session projection was not used, shown with the fallback. */
    readonly readNote?: string;
}
/** Missing-share rule for prefix rebuild detection. */
export declare const REBUILD_SHARE = 0.5;
/**
 * Derive every panel's data from one imported session.
 * @param session - the imported session.
 * @param priceOf - per-request price resolver (may apply segment overrides);
 *   returning undefined marks the request unpriced.
 */
export declare function deriveSession(session: ImportedSession, priceOf: (request: ImportedSession['requests'][number], index: number) => Prices | undefined): DerivedSession;
/**
 * Per-request trace of the parameterized model run, for the no-session view.
 *
 * The monotone accounting: request 0 misses its whole prompt; every later
 * request reads the previous prompt from cache (hit = T_{i−1}) and pays the
 * growth (miss = T_i − T_{i−1}) — which reproduces H = A − N and U = N exactly.
 */
export interface TracePoint {
    readonly index: number;
    readonly input: number;
    readonly hit: number;
    readonly miss: number;
    readonly output: number;
    /** `null` when the model has no price. */
    readonly cost: number | null;
    readonly cumInput: number;
    readonly cumMiss: number;
    /** `null` when the model has no price. */
    readonly cumCost: number | null;
    readonly provider: string;
    readonly model: string;
}
export declare function deriveModelTrace(lengths: readonly number[], prices: Prices | undefined, outputPerRequest: number, modelId: string): TracePoint[];
/** Real rows reshaped into the same trace-point shape the panels consume. */
export declare function tracePointsOf(session: DerivedSession): TracePoint[];
