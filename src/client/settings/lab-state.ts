/**
 * Remembered Lab presets.
 *
 * Only the knobs the user set are stored: growth shape and lengths, the cycle
 * parameters, the cycle count and the selected model id. Prices are never
 * stored — they are read from the models.dev snapshot every load, so a manually
 * dragged price reverts to the catalog value on reload instead of silently
 * outliving the data it came from.
 */
import type { GrowthCurve } from '../../math'

/** The knobs a Lab preset carries. */
export interface LabState {
  /** Model id whose catalog prices the page starts from. */
  readonly modelId: string
  readonly window: number
  readonly finalLength: number
  readonly requests: number
  readonly curve: GrowthCurve
  readonly alpha: number
  readonly outputPerTurn: number
  readonly cycleStart: number
  readonly cycleStep: number
  readonly cyclePrefix: number
  readonly boundaryCost: number
  /** Target share of input spend going to cache hits, 0.05–0.95. */
  readonly hitShare: number
  readonly cycles: number
}

/** Storage key; versioned so a shape change can be ignored rather than misread. */
export const LAB_STATE_KEY = 'dsh-cache-miss:lab-params'

/** Values the page opens with before anyone touches a control. */
export const LAB_DEFAULTS: LabState = {
  modelId: 'deepseek-v4-flash',
  window: 300_000,
  finalLength: 200_000,
  requests: 120,
  curve: 'linear',
  alpha: 1.2,
  outputPerTurn: 400,
  cycleStart: 25_000,
  cycleStep: 2_000,
  cyclePrefix: 0,
  boundaryCost: 0.009,
  hitShare: 0.5,
  cycles: 10,
}

const CURVES: readonly GrowthCurve[] = ['accelerating', 'linear', 'decelerating', 'power']

/** The part of the Storage interface this module needs. */
export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

const number = (value: unknown, fallback: number, min: number, max: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback

/**
 * Read the remembered preset.
 * @param storage - storage to read, defaulting to the page's `localStorage`.
 * @returns the stored values with each field validated, or the defaults.
 */
export function readLabState(storage: StorageLike | null | undefined = globalThis.localStorage): LabState {
  let raw: string | null = null
  try {
    raw = storage?.getItem(LAB_STATE_KEY) ?? null
  } catch {
    return LAB_DEFAULTS
  }
  if (raw === null) return LAB_DEFAULTS
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return LAB_DEFAULTS
  }
  if (typeof parsed !== 'object' || parsed === null) return LAB_DEFAULTS
  const record = parsed as Record<string, unknown>
  const curve = typeof record['curve'] === 'string' && CURVES.includes(record['curve'] as GrowthCurve)
    ? record['curve'] as GrowthCurve
    : LAB_DEFAULTS.curve
  return {
    modelId: typeof record['modelId'] === 'string' && record['modelId'] !== '' ? record['modelId'] : LAB_DEFAULTS.modelId,
    window: number(record['window'], LAB_DEFAULTS.window, 8_000, 2_000_000),
    finalLength: number(record['finalLength'], LAB_DEFAULTS.finalLength, 1_000, 2_000_000),
    requests: Math.round(number(record['requests'], LAB_DEFAULTS.requests, 2, 2_000)),
    curve,
    alpha: number(record['alpha'], LAB_DEFAULTS.alpha, 0.2, 4),
    outputPerTurn: number(record['outputPerTurn'], LAB_DEFAULTS.outputPerTurn, 0, 4_000),
    cycleStart: number(record['cycleStart'], LAB_DEFAULTS.cycleStart, 0, 2_000_000),
    cycleStep: number(record['cycleStep'], LAB_DEFAULTS.cycleStep, 100, 200_000),
    cyclePrefix: number(record['cyclePrefix'], LAB_DEFAULTS.cyclePrefix, 0, 2_000_000),
    boundaryCost: number(record['boundaryCost'], LAB_DEFAULTS.boundaryCost, 0, 0.2),
    hitShare: number(record['hitShare'], LAB_DEFAULTS.hitShare, 0.05, 0.95),
    cycles: Math.round(number(record['cycles'], LAB_DEFAULTS.cycles, 1, 100)),
  }
}

/**
 * Write the current preset; a storage failure leaves the page state unchanged.
 * @param state - the knobs to remember.
 * @param storage - storage to write, defaulting to the page's `localStorage`.
 */
export function writeLabState(state: LabState, storage: StorageLike | null | undefined = globalThis.localStorage): void {
  try {
    storage?.setItem(LAB_STATE_KEY, JSON.stringify(state))
  } catch {
    // Storage unavailable or full: the page keeps working for this view.
  }
}
