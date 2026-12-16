import type { DerivedSession } from '../stats';
export declare function OverviewPanel(props: {
    session: DerivedSession | null;
    simulated: {
        total: number | null;
        input: number;
        output: number;
        miss: number;
        hitRate: number | null;
        requests: number;
        meanCost: number | null;
        meanContext: number | null;
    } | null;
    /** Segment index → the model whose prices replace that segment's own. */
    priceOverrides: Readonly<Record<number, string>>;
    onPriceOverride: (segmentIndex: number, modelId: string) => void;
    onFocusModel: (modelId: string) => void;
}): import("react").JSX.Element;
