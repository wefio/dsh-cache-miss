/**
 * Fit the Lab presets to a real session.
 *
 * The growth shape is a *descriptive* fit, not a claim about the mechanism: four
 * normalised families compete on the session's own in-cycle samples, and the one
 * with the best AIC wins. Calling the result "a power law" would only mean "this
 * family described the data best", so the readout lists every family's R² next to
 * the winner.
 *
 *  - `window`       the `request/context` window the session ran under
 *  - `finalLength`  the longest prompt actually sent
 *  - `requests`     the number of priced requests
 *  - `outputPerTurn` mean completion tokens per request
 *  - `cycleStart`   median prompt length at a cycle start (first request and
 *                   every request that rebuilt the prefix)
 *  - `cyclePrefix`  median surviving prefix at a cycle start (`T − U`)
 *  - `cycleStep`    median positive growth between two requests of one cycle
 *  - `boundaryCost` zero: the log prices compacted tokens, not a separate
 *                   boundary operation
 */
import type { GrowthCurve } from '../../math';
import type { ImportedSession } from './session-import';
/** The families compared on the session's in-cycle growth. */
export type GrowthFamily = 'linear' | 'power' | 'exponential' | 'quadratic';
/** One family's fit result. */
export interface FamilyFit {
    readonly family: GrowthFamily;
    /** The family's single parameter: exponent, rate or curvature; null for linear. */
    readonly param: number | null;
    readonly r2: number;
    readonly aic: number;
}
/** The knobs a session can propose, plus the shape evidence they were read from. */
export interface FitResult {
    readonly window: number | null;
    readonly finalLength: number;
    readonly requests: number;
    readonly curve: GrowthCurve;
    readonly alpha: number;
    readonly outputPerTurn: number;
    readonly cycleStart: number;
    readonly cycleStep: number;
    readonly cyclePrefix: number;
    readonly boundaryCost: number;
    /** Measured shape factor `k = (A − N)/((m−1)N)`. */
    readonly k: number;
    /** Number of detected cycle starts (1 = no rebuild in the window). */
    readonly cycles: number;
    /** Every family's fit, best first; empty when there was too little to solve. */
    readonly families: readonly FamilyFit[];
    /** The richer basis ladder, best first; empty when there was too little to solve. */
    readonly bases: readonly BasisFit[];
    /** The truncated series: how many terms the session's growth actually needs. */
    readonly series: SeriesFit | null;
}
/**
 * Compare the four growth families on the session's in-cycle samples.
 * @param lengths - request input lengths in log order.
 * @param starts - cycle start indexes (0 and every rebuild).
 * @returns every family's fit sorted best first, or null when there is too little data.
 */
export declare function compareGrowthFamilies(lengths: readonly number[], starts: readonly number[]): FamilyFit[] | null;
/** One richer basis, scored in sample and out of sample. */
export interface BasisFit {
    /** Stable key, also used as the display label. */
    readonly name: string;
    /** Free parameters (the linear baseline has none). */
    readonly params: number;
    readonly r2: number;
    /** Root mean square error on held-out points; the honest comparison. */
    readonly cvRmse: number;
    readonly aic: number;
}
/**
 * Compare a ladder of bases, from a parameter-free line to a two-harmonic
 * series, and score each one out of sample. A richer basis can always lower the
 * in-sample error — Taylor and Fourier both converge — so the ranking uses AIC
 * and held-out error, not R².
 * @param lengths - request input lengths in log order.
 * @param starts - cycle start indexes (0 and every rebuild).
 * @returns the scored bases sorted best first, or null when there is too little data.
 */
export declare function compareBases(lengths: readonly number[], starts: readonly number[]): BasisFit[] | null;
/** A truncated power series: how many terms the data actually needs. */
export interface SeriesFit {
    /** Chosen number of terms (highest power). */
    readonly order: number;
    /** Largest order that was attempted. */
    readonly maxOrder: number;
    /** Relative error drop from adding one more term; null when already at the cap. */
    readonly tailImprovement: number | null;
    readonly r2: number;
    readonly cvRmse: number;
    /** Coefficients of x¹…x^order for the chosen truncation. */
    readonly coefficients: readonly number[];
}
/**
 * Choose the series length the way a Taylor expansion is truncated: keep adding
 * terms until the next one stops mattering. The rule is marginal — the smallest
 * order whose next term would improve the residual by less than `epsilon` — not a
 * fixed error budget.
 * @param lengths - request input lengths in log order.
 * @param starts - cycle start indexes (0 and every rebuild).
 * @param epsilon - relative improvement below which a further term is neglected.
 * @returns the truncation, or null when there is too little data.
 */
export declare function truncatePolynomial(lengths: readonly number[], starts: readonly number[], epsilon?: number): SeriesFit | null;
/**
 * Read the Lab presets off a session.
 * @param session - an imported session.
 * @returns the fitted knobs, or null when the session has no priced request.
 */
export declare function fitFromSession(session: ImportedSession): FitResult | null;
