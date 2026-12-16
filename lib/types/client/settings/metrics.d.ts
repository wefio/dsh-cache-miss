/**
 * Metric definitions: the single registry every value display reads from.
 *
 * One entry per non-obvious metric: plain name, symbol, definition, unit,
 * formula, data source kind and applicability. The Metrics panel renders the
 * full table; other surfaces attach a condensed tooltip via `tooltipOf`.
 * Definitions are documentation — the formulas themselves live in `src/math`
 * and `src/economics-text`, and this registry only quotes them.
 */
export type MetricSource = 'actual' | 'theory' | 'simulation';
/** One metric's documentation. */
export interface MetricDef {
    readonly key: string;
    readonly name: string;
    readonly symbol: string;
    readonly definition: string;
    readonly unit: string;
    readonly formula: string;
    readonly source: MetricSource;
    /** When the metric's math assumptions hold. */
    readonly applies: string;
}
export declare const METRIC_DEFS: Readonly<Record<string, MetricDef>>;
/** Condensed tooltip text for a metric shown outside the Metrics panel. */
export declare function tooltipOf(key: string): string | undefined;
