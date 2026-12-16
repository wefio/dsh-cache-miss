import type { Context } from '@deepseek-ai/cordis';
import { type GrowthCurve, type Prices } from '../../../math';
import type { ImportedSession } from '../session-import';
/** The calculator panel's bound state, owned by the shell so tabs preserve it. */
export interface CalculatorState {
    readonly hitShare: number;
    readonly cycles: number;
}
export declare function CalculatorPanel(props: {
    ctx: Context;
    modelId: string;
    onModelId: (id: string) => void;
    /** `undefined` = the model is not in any price catalog; money outputs then
     * read 不适用 until a price is entered in the 价格 section. */
    prices: Prices | undefined;
    onPrices: (prices: Prices) => void;
    window: number;
    onWindow: (value: number) => void;
    finalLength: number;
    onFinalLength: (value: number) => void;
    requests: number;
    onRequests: (value: number) => void;
    curve: GrowthCurve;
    onCurve: (value: GrowthCurve) => void;
    alpha: number;
    onAlpha: (value: number) => void;
    outputPerTurn: number;
    onOutputPerTurn: (value: number) => void;
    cycleStart: number;
    onCycleStart: (value: number) => void;
    cycleStep: number;
    onCycleStep: (value: number) => void;
    cyclePrefix: number;
    onCyclePrefix: (value: number) => void;
    boundaryCost: number;
    onBoundaryCost: (value: number) => void;
    state: CalculatorState;
    onState: (state: CalculatorState) => void;
    imported: ImportedSession | null;
    priceEditsCount: number;
}): import("react").JSX.Element;
