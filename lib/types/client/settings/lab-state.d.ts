/**
 * Remembered Lab presets.
 *
 * Only the knobs the user set are stored: growth shape and lengths, the cycle
 * parameters, the cycle count and the selected model id. Prices are never
 * stored — they are read from the models.dev snapshot every load, so a manually
 * dragged price reverts to the catalog value on reload instead of silently
 * outliving the data it came from.
 */
import type { GrowthCurve } from '../../math';
/** The knobs a Lab preset carries. */
export interface LabState {
    /** Model id whose catalog prices the page starts from. */
    readonly modelId: string;
    readonly window: number;
    readonly finalLength: number;
    readonly requests: number;
    readonly curve: GrowthCurve;
    readonly alpha: number;
    readonly outputPerTurn: number;
    readonly cycleStart: number;
    readonly cycleStep: number;
    readonly cyclePrefix: number;
    readonly boundaryCost: number;
    /** Target share of input spend going to cache hits, 0.05–0.95. */
    readonly hitShare: number;
    readonly cycles: number;
}
/** Storage key; versioned so a shape change can be ignored rather than misread. */
export declare const LAB_STATE_KEY = "dsh-cache-miss:lab-params";
/** Values the page opens with before anyone touches a control. */
export declare const LAB_DEFAULTS: LabState;
/** The part of the Storage interface this module needs. */
export interface StorageLike {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
}
/**
 * Read the remembered preset.
 * @param storage - storage to read, defaulting to the page's `localStorage`.
 * @returns the stored values with each field validated, or the defaults.
 */
export declare function readLabState(storage?: StorageLike | null | undefined): LabState;
/**
 * Write the current preset; a storage failure leaves the page state unchanged.
 * @param state - the knobs to remember.
 * @param storage - storage to write, defaulting to the page's `localStorage`.
 */
export declare function writeLabState(state: LabState, storage?: StorageLike | null | undefined): void;
