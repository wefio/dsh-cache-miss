/**
 * Shared panel helpers: the compact fit summary shown under the trace chart.
 */
import type { ReactNode } from 'react';
import type { DerivedSession } from '../stats';
/** The one-line fit summary under the trace chart (session mode only). */
export declare function fitSummaryRows(session: DerivedSession): ReactNode;
