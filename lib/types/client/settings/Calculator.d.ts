import type { Context } from '@deepseek-ai/cordis';
/** The two real-data calibers the page can show. */
export type DataScope = 'full' | 'window';
export declare function CalculatorPage({ ctx }: {
    ctx: Context;
    close: () => void;
}): import("react").JSX.Element;
