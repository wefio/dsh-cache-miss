/**
 * Growth sequences and their shape factor.
 *
 * A run is a sequence of per-request increments `Δ_i`. The context after request
 * i is `T_i = Σ_{j≤i} Δ_j`, the final length is `N = T_m`, the cumulative input
 * is `A = Σ T_i = H + N`, and the ideal cumulative hit is `H = Σ_{i<m} T_i`.
 *
 * The shape factor normalises the growth trajectory into one scalar:
 *
 *   k = H / ((m - 1)·N) = (m - ī)/(m - 1),   ī = Σ i·Δ_i / N
 *
 * Runs with the same `N`, `m`, and `k` have the same ideal cumulative input cost,
 * whatever the individual increments were.
 */

/** One growth trajectory and the quantities every cost function reads. */
export interface GrowthFacts {
  /** Normalised increments, one per request. */
  readonly deltas: readonly number[]
  /** Context length after each request (`T_1..T_m`). */
  readonly lengths: readonly number[]
  /** Request count (`m`). */
  readonly m: number
  /** Final context length (`N = T_m`). */
  readonly N: number
  /** Ideal cumulative hit area `Σ_{i<m} T_i` (`H`). */
  readonly H: number
  /** Cumulative input `Σ T_i = H + N` (`A`). */
  readonly A: number
  /** Ideal cumulative miss `U = N`. */
  readonly U: number
  /** Shape factor `H/((m-1)N)`; null when `m < 2` or `N = 0`. */
  readonly k: number | null
  /** Token-weighted mean arrival request (`ī`); null when `N = 0`. */
  readonly meanArrival: number | null
}

const isStep = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0

/**
 * Derive every growth quantity from a sequence of increments.
 * @param deltas - per-request increments in request order.
 * @returns the trajectory facts, or null when the sequence is not a valid run.
 */
export function growthFacts(deltas: readonly number[]): GrowthFacts | null {
  if (deltas.length === 0) return null
  for (const delta of deltas) if (!isStep(delta)) return null
  const m = deltas.length
  const lengths: number[] = []
  let running = 0
  let area = 0
  for (const delta of deltas) {
    running += delta
    lengths.push(running)
    area += running
  }
  const N = running
  const H = area - N
  const k = m >= 2 && N > 0 ? H / ((m - 1) * N) : null
  let weighted = 0
  for (let index = 0; index < deltas.length; index += 1) {
    const delta = deltas[index]
    if (delta === undefined) continue
    weighted += (index + 1) * delta
  }
  const meanArrival = N > 0 ? weighted / N : null
  return { deltas, lengths, m, N, H, A: area, U: N, k, meanArrival }
}

/**
 * A constant increment per request.
 * @param m - request count.
 * @param s - increment per request.
 * @returns the increments, or null when either input is invalid.
 */
export function uniformDeltas(m: number, s: number): number[] | null {
  if (!Number.isInteger(m) || m <= 0) return null
  if (!isStep(s) || s <= 0) return null
  return Array.from({ length: m }, () => s)
}

/**
 * Constant increments that reach exactly `length`, with the final request smaller
 * when the length is not a multiple of the step.
 * @param length - final context length `N`.
 * @param step - increment per request `s`.
 * @returns the increments, or null when an input is invalid.
 */
export function uniformToLength(length: number, step: number): number[] | null {
  if (!isStep(length) || length <= 0) return null
  if (!isStep(step) || step <= 0) return null
  const full = Math.floor(length / step)
  const deltas: number[] = Array.from({ length: full }, () => step)
  const remainder = length - full * step
  if (remainder > 0) deltas.push(remainder)
  return deltas.length > 0 ? deltas : null
}

/**
 * Arithmetic increments `Δ_i = a + (i-1)d`.
 * @param m - request count.
 * @param a - first increment.
 * @param d - increment change per request.
 * @returns the increments, or null when they would be negative.
 */
export function linearDeltas(m: number, a: number, d: number): number[] | null {
  if (!Number.isInteger(m) || m <= 0) return null
  if (!Number.isFinite(a) || !Number.isFinite(d)) return null
  const deltas: number[] = []
  for (let index = 0; index < m; index += 1) {
    const delta = a + index * d
    if (!isStep(delta)) return null
    deltas.push(delta)
  }
  return deltas
}

/** Continuous growth curves with a closed-form area coefficient. */
export type GrowthCurve = 'accelerating' | 'linear' | 'decelerating' | 'power'

/**
 * Area coefficient of a named continuous curve.
 * @param curve - preset name; `power` uses the supplied exponent.
 * @param alpha - exponent for `power`, α > 0.
 * @returns `κ = ∫₀¹ F(x)dx`, or null for an invalid exponent.
 */
export function curveKappa(curve: GrowthCurve, alpha = 1): number | null {
  switch (curve) {
    case 'accelerating': return 1 / 3
    case 'linear': return 1 / 2
    case 'decelerating': return 2 / 3
    case 'power':
      if (!Number.isFinite(alpha) || alpha <= 0) return null
      return 1 / (alpha + 1)
  }
}

/**
 * Discretise a continuous curve into `m` increments that sum to `N`.
 * @param m - request count.
 * @param N - final context length.
 * @param curve - named curve.
 * @param alpha - exponent for `power`.
 * @param integer - round to whole tokens (the remainder goes to the last request).
 * @returns the increments, or null when an input is invalid.
 */
export function curveDeltas(
  m: number, N: number, curve: GrowthCurve, alpha = 1, integer = true,
): number[] | null {
  if (!Number.isInteger(m) || m <= 0) return null
  if (!isStep(N) || N <= 0) return null
  const kappa = curveKappa(curve, alpha)
  if (kappa === null) return null
  const exponent = curve === 'power' ? alpha : curve === 'accelerating' ? 2 : curve === 'decelerating' ? 1 : 1
  /** Normalised height at fraction x for the selected curve. */
  const shape = (x: number): number => {
    if (curve === 'linear') return x
    if (curve === 'accelerating') return x * x
    if (curve === 'decelerating') return 2 * x - x * x
    if (exponent === 1) return x
    return x ** exponent
  }
  const raw: number[] = []
  let previous = 0
  for (let index = 1; index <= m; index += 1) {
    const height = shape(index / m) * N
    raw.push(height - previous)
    previous = height
  }
  if (!integer) return raw
  const rounded = raw.map(delta => Math.floor(delta))
  const spent = rounded.reduce((sum, delta) => sum + delta, 0)
  const last = rounded.length - 1
  const tail = rounded[last]
  if (tail !== undefined) rounded[last] = tail + Math.round(N - spent)
  return rounded
}

/**
 * Shape factor implied by a continuous area coefficient (piecewise-linear
 * interpolation through the discrete request points).
 * @param m - request count.
 * @param kappa - area coefficient `κ`.
 * @returns `k`, or null when the conversion does not apply.
 */
export function shapeFactorFromKappa(m: number, kappa: number): number | null {
  if (!Number.isInteger(m) || m < 2) return null
  if (!Number.isFinite(kappa)) return null
  return (m * kappa - 0.5) / (m - 1)
}

/**
 * Area coefficient implied by a shape factor.
 * @param m - request count.
 * @param k - shape factor.
 * @returns `κ`, or null when the conversion does not apply.
 */
export function kappaFromShapeFactor(m: number, k: number): number | null {
  if (!Number.isInteger(m) || m < 2) return null
  if (!Number.isFinite(k)) return null
  return (k * (m - 1) + 0.5) / m
}
