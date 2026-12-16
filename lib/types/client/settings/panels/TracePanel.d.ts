import type { Context } from '@deepseek-ai/cordis';
import { type TraceSeries } from '../ui';
import type { ImportedSession } from '../session-import';
import type { Prices } from '../../../math';
/** The trace panel's own state that must survive tab switches. */
export interface TraceState {
    readonly series: TraceSeries;
    readonly range: readonly [number, number] | null;
}
export declare function TracePanel(props: {
    ctx: Context;
    imported: ImportedSession | null;
    modelTraceLengths: readonly number[];
    window: number;
    prices: Prices | undefined;
    outputPerTurn: number;
    modelId: string;
    priceOf: (request: ImportedSession['requests'][number], index: number) => Prices | undefined;
    state: TraceState;
    onState: (state: TraceState) => void;
}): import("react").JSX.Element;
