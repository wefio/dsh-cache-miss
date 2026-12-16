/**
 * Presentation primitives for the calculator page.
 *
 * The look is a quiet analytics sheet: no card chrome, labels in small dim type,
 * numbers set large, a hairline slider track, and a thin composition bar whose
 * legend carries the percentages. Charts are plain SVG with real ticks.
 */
import { type ReactNode } from 'react';
/** Page-scoped styles; the prefix keeps every rule inside this page. */
export declare const STYLES = "\n.ce-root{--ce-hit:#4a90ff;--ce-miss:#f0a03c;--ce-out:#3fb27f;\n  --ce-line:rgba(127,140,160,.22);--ce-line-soft:rgba(127,140,160,.10);\n  display:grid;gap:22px;font-size:13px;color:inherit;line-height:1.5;padding-bottom:10px;color-scheme:light dark}\n.ce-head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px}\n.ce-h1{margin:0;font-size:13.5px;font-weight:600;letter-spacing:.01em;opacity:.9}\n.ce-sub{margin:3px 0 0;font-size:11.5px;opacity:.45}\n.ce-section{display:grid;gap:10px;min-width:0}\n.ce-section-h{display:flex;justify-content:space-between;align-items:baseline;gap:10px;\n  font-size:11px;letter-spacing:.05em;text-transform:uppercase;opacity:.45}\n.ce-section-h small{text-transform:none;letter-spacing:0;font-size:11px;opacity:.85}\n.ce-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(132px,1fr));gap:12px 18px}\n.ce-metric{display:grid;gap:1px;min-width:0}\n.ce-metric-label{font-size:11px;opacity:.45}\n.ce-metric-value{font-size:21px;font-weight:600;line-height:1.25;letter-spacing:-.01em;\n  font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.ce-field{display:grid;gap:7px}\n.ce-field-top{display:flex;justify-content:space-between;align-items:baseline;gap:10px;font-size:12px}\n.ce-field-top>span{opacity:.6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.ce-entry{display:flex;align-items:baseline;gap:4px;flex:0 0 auto}\n.ce-input{width:76px;padding:0;border:none;background:transparent;color:inherit;text-align:right;\n  font-weight:600;font-size:13px;font-variant-numeric:tabular-nums;font-family:inherit}\n.ce-input:focus{outline:none;box-shadow:inset 0 0 0 1px var(--ce-line);border-radius:4px}\n.ce-unit{font-size:11px;opacity:.42;white-space:nowrap}\n.ce-slider{-webkit-appearance:none;appearance:none;width:100%;height:2px;border-radius:2px;\n  background:var(--ce-line);outline:none;margin:2px 0 1px}\n.ce-slider::-webkit-slider-thumb{-webkit-appearance:none;width:9px;height:9px;border-radius:50%;\n  background:var(--ce-hit);cursor:pointer}\n.ce-note{font-size:11px;opacity:.45;font-variant-numeric:tabular-nums}\n.ce-select{width:100%;padding:4px 6px;border:1px solid transparent;border-radius:5px;\n  background:transparent;color:inherit;font-size:12px;font-family:inherit}\n.ce-select:hover{border-color:var(--ce-line)}\n.ce-select option{background:#ffffff;color:#1b1f27}\n@media (prefers-color-scheme:dark){.ce-select option{background:#232730;color:#e9ecf1}}\n.ce-btn{padding:4px 12px;border-radius:6px;border:1px solid var(--ce-line);\n  background:transparent;color:inherit;font-size:12px;cursor:pointer;white-space:nowrap}\n.ce-btn:disabled{opacity:.4;cursor:default}\n.ce-btn[aria-pressed=\"true\"]{border-color:var(--ce-hit);color:var(--ce-hit)}\n.ce-tabs{display:flex;gap:2px;border-bottom:1px solid var(--ce-line)}\n.ce-tab{padding:6px 12px 7px;border:none;border-bottom:2px solid transparent;border-radius:0;\n  background:transparent;color:inherit;font-size:12.5px;font-family:inherit;cursor:pointer;opacity:.55}\n.ce-tab[aria-selected=\"true\"]{border-bottom-color:var(--ce-hit);opacity:1;font-weight:600}\n.ce-panel{display:grid;gap:18px;min-width:0}\n.ce-panel[hidden]{display:none}\n.ce-tip{cursor:help;text-decoration:underline dotted rgba(127,140,160,.5);text-underline-offset:2px}\n.ce-trace-wrap{position:relative;min-width:0}\n.ce-trace-tip{position:absolute;pointer-events:none;z-index:5;max-width:320px;\n  border:1px solid var(--ce-line);border-radius:6px;padding:7px 9px;\n  background:rgba(20,22,28,.97);font-size:11px;line-height:1.5;font-variant-numeric:tabular-nums}\n@media (prefers-color-scheme:light){.ce-trace-tip{background:rgba(255,255,255,.98)}}\n.ce-trace-tip b{font-weight:600}\n.ce-trace-tip .dim{opacity:.55}\n.ce-legend-flags{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:11px;opacity:.75}\n.ce-legend-flags i{display:inline-block;width:10px;height:2px;vertical-align:3px;margin-right:5px}\n.ce-legend{display:grid;gap:5px;font-size:12px}\n.ce-legend-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center}\n.ce-legend-name{display:flex;align-items:center;gap:7px;opacity:.72;min-width:0}\n.ce-legend-name i{flex:0 0 auto;width:7px;height:7px;border-radius:2px}\n.ce-legend-value{font-variant-numeric:tabular-nums;opacity:.9}\n.ce-bar{display:flex;height:10px;border-radius:2px;overflow:hidden;background:var(--ce-line-soft)}\n.ce-seg{min-width:0;height:100%}\n.ce-table{display:grid;font-size:12px;font-variant-numeric:tabular-nums;min-width:0}\n.ce-tr{display:grid;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid var(--ce-line-soft)}\n.ce-th{opacity:.42;font-size:11px;border-bottom:1px solid var(--ce-line);padding-bottom:5px}\n.ce-total{border-bottom:none;padding-top:8px;font-weight:600}\n.ce-num{text-align:right;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px}\n.ce-name{opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.ce-figure{width:100%;display:block;overflow:visible}\n.ce-empty{opacity:.45;font-size:12px}\n.ce-params{columns:2 230px;column-gap:28px}\n.ce-params .ce-section{gap:14px;break-inside:avoid;margin-bottom:20px}\n.ce-picker{position:relative}\n.ce-picker-list{position:absolute;z-index:10;left:0;right:0;top:100%;margin-top:2px;max-height:240px;overflow-y:auto;\n  border:1px solid var(--ce-line);border-radius:7px;background:inherit;padding:2px;\n  background-color:rgba(20,22,28,.98)}\n@media (prefers-color-scheme:light){.ce-picker-list{background-color:#fff}}\n.ce-picker-item{display:block;width:100%;text-align:left;padding:6px 9px;border:none;border-radius:5px;\n  background:transparent;color:inherit;font-size:12px;font-family:inherit;cursor:pointer;\n  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.ce-picker-item:hover{background:var(--ce-line-soft)}\n.ce-picker-item[data-active=\"true\"]{background:var(--ce-line-soft);outline:1px solid var(--ce-line)}\n.ce-picker-input{width:100%;padding:5px 8px;border:1px solid var(--ce-line);border-radius:6px;\n  background:transparent;color:inherit;font-size:12px;font-family:inherit}\n.ce-picker-input:focus{outline:none;border-color:var(--ce-hit)}\n";
/** A titled block without card chrome. */
export declare function Section(props: {
    title: string;
    aside?: ReactNode;
    children: ReactNode;
}): import("react").JSX.Element;
/** Semantic semantic palette: one colour per fee type, used everywhere alike. */
export declare const FEE_COLORS: {
    readonly hit: "#4a90ff";
    readonly miss: "#f0a03c";
    readonly out: "#3fb27f";
};
/** Simulated/reference styling marker: dashed where real data is solid. */
export declare const REF_STROKE = "rgba(176,124,245,.85)";
/**
 * Sixteen model colours, assigned by first appearance. Hues advance by the
 * golden angle so neighbouring models land far apart on the wheel; this palette
 * is independent of the fee-type colours and never mixed with them.
 */
export declare const MODEL_COLORS: readonly string[];
/** Tab row; every panel stays mounted, hidden panels keep their local state. */
export declare function Tabs(props: {
    tabs: ReadonlyArray<{
        id: string;
        label: string;
    }>;
    active: string;
    onChange: (id: string) => void;
}): import("react").JSX.Element;
/** A panel wrapper; hidden panels stay mounted so zoom/hover state survives. */
export declare function Panel(props: {
    id: string;
    active: string;
    children: ReactNode;
}): import("react").JSX.Element;
/** One headline number with its caption and optional metric documentation. */
export declare function Metric(props: {
    label: string;
    value: string;
    tip?: string | undefined;
}): import("react").JSX.Element;
/** Compact count with the exact value on hover: 12.4K / 1.2M / 3.1B. */
export declare function Count(props: {
    value: number;
}): import("react").JSX.Element;
/**
 * A searchable model picker: a text input that filters a long list, opening the
 * matches in a scrollable dropdown. Built for catalogs with hundreds of models
 * where a native <select> is impossible to scan.
 */
export declare function ModelPicker(props: {
    value: string;
    options: ReadonlyArray<{
        id: string;
        label?: string;
    }>;
    placeholder?: string;
    onPick: (id: string) => void;
}): import("react").JSX.Element;
/** Label + editable number on top, hairline slider below. */
export declare function SliderField(props: {
    label: string;
    unit?: string;
    value: number;
    min: number;
    max: number;
    step: number;
    hint?: string;
    onChange: (value: number) => void;
}): import("react").JSX.Element;
/** One legend row: swatch + name on the left, its share on the right. */
export declare function LegendRows(props: {
    items: ReadonlyArray<{
        label: string;
        color: string;
        share: number | null;
    }>;
}): import("react").JSX.Element;
/** Thin 100% stacked bar; the legend carries the numbers. */
export declare function CompositionBar(props: {
    segments: ReadonlyArray<{
        label: string;
        value: number;
        color: string;
    }>;
}): import("react").JSX.Element;
/** Numeric table with an optional total row. */
export declare function DataTable(props: {
    grid: string;
    head: readonly string[];
    rows: ReadonlyArray<readonly ReactNode[]>;
    total?: readonly ReactNode[];
}): import("react").JSX.Element;
/** First 1-based fractional request index where the cumulative share curve
 * reaches the target. Null when the curve never gets there, or when it carries
 * an unpriced hole before the crossing: a share past an unpriced request is
 * unknown, so no later crossing can be claimed either.
 * @param curve - per-request cumulative share, 0..1, `null` = unpriced hole.
 * @param target - the share target, 0..1.
 */
export declare function shareCrossing(curve: readonly (number | null)[], target: number): number | null;
/** Growth bars with the window line, drawn from the discrete trajectory only. */
export declare function GrowthFigure(props: {
    lengths: readonly number[];
    window: number;
    width?: number;
    /** Vertical marks over selected requests: cache rebuilds or model switches. */
    markers?: ReadonlyArray<{
        index: number;
        color: string;
    }>;
    /** Per-bar fill, so a run answered by different models shows that directly. */
    colors?: readonly string[];
    /** 1-based request index where the hit-spend share target is reached. */
    critical?: number | null;
    /** Per-request cumulative share of input spend going to hits (real mode). */
    shareCurve?: readonly (number | null)[];
    /** The share target, drawn as a horizontal line when a curve is present. */
    shareTarget?: number | null;
}): import("react").JSX.Element;
/** Average cost against cycle length, with the analytic reference marked. */
export declare function CostCurveFigure(props: {
    points: ReadonlyArray<{
        m: number;
        average: number;
    }>;
    reference: number | null;
    current: number | null;
    /** What the blue dot means, drawn beside it in the curve's colour. */
    currentLabel?: string | null;
    width?: number;
    height?: number;
}): import("react").JSX.Element;
/** The Trace view's switchable series. */
export type TraceSeries = 'input' | 'hitmiss' | 'cumInput' | 'cumMiss' | 'cost' | 'cumCost';
export declare const TRACE_SERIES: ReadonlyArray<{
    id: TraceSeries;
    label: string;
    unit: string;
}>;
/** One traced request; shape mirrors `stats.ts`. `null` costs = unpriced. */
export interface TraceChartPoint {
    readonly index: number;
    readonly input: number;
    readonly hit: number;
    readonly miss: number;
    readonly output: number;
    readonly cost: number | null;
    readonly cumInput: number;
    readonly cumMiss: number;
    readonly cumCost: number | null;
    readonly provider: string;
    readonly model: string;
}
/**
 * The core trace visualization: one bar or line per request, hoverable, with
 * zoom-by-drag. Real data draws solid/实心 shapes; the model run draws dashed
 * cumulative lines. Marker families stay separate: rebuilds, model switches
 * and cycle bounds are different concepts and never merged into one line.
 */
export declare function TraceChart(props: {
    points: readonly TraceChartPoint[];
    series: TraceSeries;
    real: boolean;
    height?: number;
    range: readonly [number, number];
    onRange: (range: readonly [number, number] | null) => void;
    window?: number | null;
    rebuilds: readonly number[];
    modelSwitches: readonly number[];
    cycleBounds: readonly number[];
}): import("react").JSX.Element;
