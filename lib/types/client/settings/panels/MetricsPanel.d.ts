import type { DerivedSession } from '../stats';
import { type Prices } from '../../../math';
export declare function MetricsPanel(props: {
    session: DerivedSession | null;
    prices: Prices | undefined;
    window: number;
    hitShare: number;
    simulated: {
        total: number | null;
        input: number;
        requests: number;
        hitRate: number | null;
        k: number | null;
        reference: number | null;
        trigger: number | null;
        capacity: number | null;
        boundary: number | null;
    } | null;
}): import("react").JSX.Element;
