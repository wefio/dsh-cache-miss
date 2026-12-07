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
import type { GrowthCurve } from '../../math'
import type { ImportedSession } from './session-import'

/** The families compared on the session's in-cycle growth. */
export type GrowthFamily = 'linear' | 'power' | 'exponential' | 'quadratic'

/** One family's fit result. */
export interface FamilyFit {
  readonly family: GrowthFamily
  /** The family's single parameter: exponent, rate or curvature; null for linear. */
  readonly param: number | null
  readonly r2: number
  readonly aic: number
}

/** The knobs a session can propose, plus the shape evidence they were read from. */
export interface FitResult {
  readonly window: number | null
  readonly finalLength: number
  readonly requests: number
  readonly curve: GrowthCurve
  readonly alpha: number
  readonly outputPerTurn: number
  readonly cycleStart: number
  readonly cycleStep: number
  readonly cyclePrefix: number
  readonly boundaryCost: number
  /** Measured shape factor `k = (A − N)/((m−1)N)`. */
  readonly k: number
  /** Number of detected cycle starts (1 = no rebuild in the window). */
  readonly cycles: number
  /** Every family's fit, best first; empty when there was too little to solve. */
  readonly families: readonly FamilyFit[]
  /** The richer basis ladder, best first; empty when there was too little to solve. */
  readonly bases: readonly BasisFit[]
  /** The truncated series: how many terms the session's growth actually needs. */
  readonly series: SeriesFit | null
}

const median = (values: readonly number[]): number | null => {
  if (values.length === 0) return null
  const sorted = [...values].sort((left, right) => left - right)
  const middle = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return sorted[middle] ?? null
  const left = sorted[middle - 1]
  const right = sorted[middle]
  return left === undefined || right === undefined ? null : (left + right) / 2
}

const mode = (values: readonly number[]): number | null => {
  const counts = new Map<number, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  let best: number | null = null
  let bestCount = 0
  for (const [value, times] of counts) {
    if (times > bestCount) {
      best = value
      bestCount = times
    }
  }
  return best
}

/** One normalised sample of a cycle: position within it, and how much it grew. */
interface GrowthSample {
  readonly x: number
  readonly y: number
}

/**
 * Normalise each cycle to `(position, fraction of that cycle's growth)` so a long
 * cycle and a short one weigh the same and rebuild drops cannot pollute the shape.
 * @param lengths - request input lengths.
 * @param starts - cycle start indexes.
 * @returns the samples of every cycle that grew.
 */
function growthSamples(lengths: readonly number[], starts: readonly number[]): GrowthSample[] {
  const samples: GrowthSample[] = []
  const bounds = [...starts, lengths.length]
  for (let part = 0; part < bounds.length - 1; part += 1) {
    const from = bounds[part] ?? 0
    const to = (bounds[part + 1] ?? lengths.length) - 1
    const first = lengths[from]
    const last = lengths[to]
    if (first === undefined || last === undefined || to - from < 2 || last <= first) continue
    const span = last - first
    for (let index = from; index <= to; index += 1) {
      const length = lengths[index]
      if (length === undefined) continue
      samples.push({ x: (index - from) / (to - from), y: (length - first) / span })
    }
  }
  return samples
}

/** Predicted growth fraction for one family and its parameter. */
function predict(family: GrowthFamily, param: number, x: number): number {
  switch (family) {
    case 'linear':
      return x
    case 'power':
      return Math.pow(x, param)
    case 'exponential': {
      if (Math.abs(param) < 1e-6) return x
      return (Math.exp(param * x) - 1) / (Math.exp(param) - 1)
    }
    case 'quadratic':
      return x + param * x * (1 - x)
  }
}

/** Residual sum of squares for one family. */
function sse(samples: readonly GrowthSample[], family: GrowthFamily, param: number): number {
  let total = 0
  for (const sample of samples) total += (sample.y - predict(family, param, sample.x)) ** 2
  return total
}

/** Coarse scan then ternary refinement; every family is smooth over its range. */
function solve(samples: readonly GrowthSample[], family: GrowthFamily, min: number, max: number): number {
  let best = (min + max) / 2
  let bestValue = Number.POSITIVE_INFINITY
  const steps = 160
  for (let step = 0; step <= steps; step += 1) {
    const param = min + ((max - min) * step) / steps
    const value = sse(samples, family, param)
    if (value < bestValue) {
      bestValue = value
      best = param
    }
  }
  const span = (max - min) / steps
  let low = Math.max(min, best - span)
  let high = Math.min(max, best + span)
  for (let iteration = 0; iteration < 60; iteration += 1) {
    const left = low + (high - low) / 3
    const right = high - (high - low) / 3
    if (sse(samples, family, left) < sse(samples, family, right)) high = right
    else low = left
  }
  return (low + high) / 2
}

const FAMILIES: ReadonlyArray<{ family: GrowthFamily; min: number; max: number; params: number }> = [
  { family: 'linear', min: 0, max: 0, params: 0 },
  { family: 'power', min: 0.1, max: 5, params: 1 },
  { family: 'exponential', min: -4, max: 4, params: 1 },
  { family: 'quadratic', min: -2, max: 2, params: 1 },
]

/**
 * Compare the four growth families on the session's in-cycle samples.
 * @param lengths - request input lengths in log order.
 * @param starts - cycle start indexes (0 and every rebuild).
 * @returns every family's fit sorted best first, or null when there is too little data.
 */
export function compareGrowthFamilies(lengths: readonly number[], starts: readonly number[]): FamilyFit[] | null {
  const samples = growthSamples(lengths, starts)
  if (samples.length < 4) return null
  const mean = samples.reduce((sum, sample) => sum + sample.y, 0) / samples.length
  const total = samples.reduce((sum, sample) => sum + (sample.y - mean) ** 2, 0)
  const fits = FAMILIES.map(({ family, min, max, params }) => {
    const param = params === 0 ? 0 : solve(samples, family, min, max)
    const value = sse(samples, family, param)
    const r2 = total > 0 ? Math.max(0, Math.min(1, 1 - value / total)) : 0
    // AIC with the variance counted as one more parameter; only ranking matters.
    const aic = samples.length * Math.log(Math.max(value, 1e-12) / samples.length) + 2 * (params + 1)
    return { family, param: params === 0 ? null : param, r2, aic }
  })
  return fits.sort((left, right) => left.aic - right.aic)
}

/** One richer basis, scored in sample and out of sample. */
export interface BasisFit {
  /** Stable key, also used as the display label. */
  readonly name: string
  /** Free parameters (the linear baseline has none). */
  readonly params: number
  readonly r2: number
  /** Root mean square error on held-out points; the honest comparison. */
  readonly cvRmse: number
  readonly aic: number
}

/** Gaussian elimination with partial pivoting; null when the system is singular. */
function solveLinear(matrix: number[][], vector: number[]): number[] | null {
  const size = vector.length
  const a = matrix.map((row, index) => [...row, vector[index] ?? 0])
  for (let column = 0; column < size; column += 1) {
    let pivot = column
    for (let row = column + 1; row < size; row += 1) {
      if (Math.abs(a[row]?.[column] ?? 0) > Math.abs(a[pivot]?.[column] ?? 0)) pivot = row
    }
    const pivotRow = a[pivot]
    if (pivotRow === undefined || Math.abs(pivotRow[column] ?? 0) < 1e-12) return null
    const current = a[column]
    if (current === undefined) return null
    a[column] = pivotRow
    a[pivot] = current
    const scale = current[column] ?? 1
    for (let index = column; index <= size; index += 1) current[index] = (current[index] ?? 0) / scale
    for (let row = 0; row < size; row += 1) {
      if (row === column) continue
      const target = a[row]
      if (target === undefined) continue
      const factor = target[column] ?? 0
      if (factor === 0) continue
      for (let index = column; index <= size; index += 1) {
        target[index] = (target[index] ?? 0) - factor * (current[index] ?? 0)
      }
    }
  }
  return a.map(row => row[size] ?? 0)
}

/** Least squares over an explicit feature map; null when the basis is degenerate. */
function leastSquares(samples: readonly GrowthSample[], features: (x: number) => number[]): number[] | null {
  const width = features(samples[0]?.x ?? 0).length
  const gram = Array.from({ length: width }, () => new Array<number>(width).fill(0))
  const rhs = new Array<number>(width).fill(0)
  for (const sample of samples) {
    const row = features(sample.x)
    for (let left = 0; left < width; left += 1) {
      rhs[left] = (rhs[left] ?? 0) + (row[left] ?? 0) * sample.y
      for (let right = 0; right < width; right += 1) {
        const cell = gram[left]
        if (cell !== undefined) cell[right] = (cell[right] ?? 0) + (row[left] ?? 0) * (row[right] ?? 0)
      }
    }
  }
  return solveLinear(gram, rhs)
}

/** Predicted value of a linear basis for one x. */
const basisPredict = (coefficients: readonly number[], row: readonly number[]): number =>
  row.reduce((sum, value, index) => sum + value * (coefficients[index] ?? 0), 0)

/** Piecewise-linear growth: rises to (x0, y0), then continues to (1, 1). */
const kneePredict = (x: number, x0: number, y0: number): number =>
  x <= x0 ? (y0 * x) / x0 : y0 + ((1 - y0) * (x - x0)) / (1 - x0)

/** Score one candidate over a train/test split. */
interface Scored {
  readonly predictions: (x: number) => number
  readonly params: number
}

/** Fit one basis on a subset and score it on the complement. */
function crossValidate(samples: readonly GrowthSample[], make: (train: readonly GrowthSample[]) => Scored | null, folds = 5): number {
  let squared = 0
  let count = 0
  for (let fold = 0; fold < folds; fold += 1) {
    const train = samples.filter((_, index) => index % folds !== fold)
    const test = samples.filter((_, index) => index % folds === fold)
    if (train.length < 3 || test.length === 0) continue
    const fitted = make(train)
    if (fitted === null) continue
    for (const sample of test) {
      squared += (sample.y - fitted.predictions(sample.x)) ** 2
      count += 1
    }
  }
  return count === 0 ? Number.NaN : Math.sqrt(squared / count)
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
export function compareBases(lengths: readonly number[], starts: readonly number[]): BasisFit[] | null {
  const samples = growthSamples(lengths, starts)
  if (samples.length < 6) return null
  const mean = samples.reduce((sum, sample) => sum + sample.y, 0) / samples.length
  const total = samples.reduce((sum, sample) => sum + (sample.y - mean) ** 2, 0)

  const candidates: Array<{ name: string; make: (train: readonly GrowthSample[]) => Scored | null }> = [
    { name: '线性 x', make: () => ({ predictions: x => x, params: 0 }) },
    {
      name: '幂 x^α',
      make: (train) => {
        const alpha = solve(train, 'power', 0.1, 5)
        return { predictions: x => Math.pow(x, alpha), params: 1 }
      },
    },
    {
      name: '指数',
      make: (train) => {
        const beta = solve(train, 'exponential', -4, 4)
        return { predictions: x => predict('exponential', beta, x), params: 1 }
      },
    },
    {
      name: '二次 x+cx(1−x)',
      make: (train) => {
        const curvature = solve(train, 'quadratic', -2, 2)
        return { predictions: x => predict('quadratic', curvature, x), params: 1 }
      },
    },
    {
      name: '多项式 2 项',
      make: (train) => {
        const coefficients = leastSquares(train, x => [x, x * x])
        return coefficients === null ? null : { predictions: x => basisPredict(coefficients, [x, x * x]), params: 2 }
      },
    },
    {
      name: '多项式 3 项',
      make: (train) => {
        const coefficients = leastSquares(train, x => [x, x * x, x * x * x])
        return coefficients === null ? null : { predictions: x => basisPredict(coefficients, [x, x * x, x * x * x]), params: 3 }
      },
    },
    {
      name: '傅里叶 1 项',
      make: (train) => {
        const coefficients = leastSquares(train, x => [x, Math.sin(Math.PI * x)])
        return coefficients === null ? null : { predictions: x => basisPredict(coefficients, [x, Math.sin(Math.PI * x)]), params: 1 }
      },
    },
    {
      name: '傅里叶 2 项',
      make: (train) => {
        const coefficients = leastSquares(train, x => [x, Math.sin(Math.PI * x), Math.sin(2 * Math.PI * x)])
        return coefficients === null
          ? null
          : { predictions: x => basisPredict(coefficients, [x, Math.sin(Math.PI * x), Math.sin(2 * Math.PI * x)]), params: 2 }
      },
    },
    {
      name: '折线拐点',
      make: (train) => {
        let bestX0 = 0.5
        let bestY0 = 0.5
        let bestValue = Number.POSITIVE_INFINITY
        for (let i = 1; i <= 39; i += 1) {
          const x0 = i / 40
          for (let j = 1; j <= 39; j += 1) {
            const y0 = j / 40
            let value = 0
            for (const sample of train) value += (sample.y - kneePredict(sample.x, x0, y0)) ** 2
            if (value < bestValue) {
              bestValue = value
              bestX0 = x0
              bestY0 = y0
            }
          }
        }
        return { predictions: x => kneePredict(x, bestX0, bestY0), params: 2 }
      },
    },
  ]

  const scored = candidates.map(({ name, make }) => {
    const fitted = make(samples)
    if (fitted === null) return null
    let error = 0
    for (const sample of samples) error += (sample.y - fitted.predictions(sample.x)) ** 2
    const r2 = total > 0 ? Math.max(0, Math.min(1, 1 - error / total)) : 0
    const aic = samples.length * Math.log(Math.max(error, 1e-12) / samples.length) + 2 * (fitted.params + 1)
    return { name, params: fitted.params, r2, cvRmse: crossValidate(samples, make), aic }
  }).filter((entry): entry is BasisFit => entry !== null)

  return scored.sort((left, right) => left.aic - right.aic)
}

/** A truncated power series: how many terms the data actually needs. */
export interface SeriesFit {
  /** Chosen number of terms (highest power). */
  readonly order: number
  /** Largest order that was attempted. */
  readonly maxOrder: number
  /** Relative error drop from adding one more term; null when already at the cap. */
  readonly tailImprovement: number | null
  readonly r2: number
  readonly cvRmse: number
  /** Coefficients of x¹…x^order for the chosen truncation. */
  readonly coefficients: readonly number[]
}

/** Residual sum of squares of the degree-k polynomial fit. */
function polynomialSse(samples: readonly GrowthSample[], order: number): { sse: number; coefficients: number[] } | null {
  const coefficients = leastSquares(samples, x => Array.from({ length: order }, (_, index) => Math.pow(x, index + 1)))
  if (coefficients === null) return null
  let sse = 0
  for (const sample of samples) {
    let predicted = 0
    for (let index = 0; index < order; index += 1) predicted += (coefficients[index] ?? 0) * Math.pow(sample.x, index + 1)
    sse += (sample.y - predicted) ** 2
  }
  return { sse, coefficients }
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
export function truncatePolynomial(lengths: readonly number[], starts: readonly number[], epsilon = 1e-3): SeriesFit | null {
  const samples = growthSamples(lengths, starts)
  if (samples.length < 6) return null
  const maxOrder = Math.min(5, samples.length - 1)
  const fits: Array<{ sse: number; coefficients: number[] }> = []
  for (let order = 1; order <= maxOrder; order += 1) {
    const fit = polynomialSse(samples, order)
    if (fit === null) break
    fits.push(fit)
  }
  if (fits.length === 0) return null

  const mean = samples.reduce((sum, sample) => sum + sample.y, 0) / samples.length
  const total = samples.reduce((sum, sample) => sum + (sample.y - mean) ** 2, 0)

  let chosen = fits.length
  let tail: number | null = null
  for (let index = 0; index < fits.length; index += 1) {
    const current = fits[index]
    const next = fits[index + 1]
    if (current === undefined) continue
    if (next === undefined) {
      chosen = index + 1
      tail = null
      break
    }
    const improvement = current.sse > 0 ? (current.sse - next.sse) / current.sse : 0
    if (improvement <= epsilon) {
      chosen = index + 1
      tail = improvement
      break
    }
  }

  const picked = fits[chosen - 1]
  if (picked === undefined) return null
  const r2 = total > 0 ? Math.max(0, Math.min(1, 1 - picked.sse / total)) : 0
  const cvRmse = crossValidate(samples, (train) => {
    const fitted = polynomialSse(train, chosen)
    if (fitted === null) return null
    return {
      params: chosen,
      predictions: (x: number) => fitted.coefficients.reduce((sum, value, index) => sum + value * Math.pow(x, index + 1), 0),
    }
  })
  return { order: chosen, maxOrder: fits.length, tailImprovement: tail, r2, cvRmse, coefficients: picked.coefficients }
}
/** Map the winning family onto the Lab's four selectable curves. */
function curveOf(best: FamilyFit | undefined): { curve: GrowthCurve; alpha: number } {
  if (best === undefined) return { curve: 'power', alpha: 1.2 }
  switch (best.family) {
    case 'linear':
      return { curve: 'linear', alpha: 1.2 }
    case 'power':
      return { curve: 'power', alpha: Math.min(4, Math.max(0.2, best.param ?? 1)) }
    case 'quadratic':
      // The Lab's presets are x² and 2x − x², i.e. this family at ±1.
      return best.param === null || best.param >= 0
        ? { curve: 'decelerating', alpha: 1.2 }
        : { curve: 'accelerating', alpha: 1.2 }
    case 'exponential':
      return best.param === null || best.param >= 0
        ? { curve: 'accelerating', alpha: 1.2 }
        : { curve: 'decelerating', alpha: 1.2 }
  }
}

/**
 * Read the Lab presets off a session.
 * @param session - an imported session.
 * @returns the fitted knobs, or null when the session has no priced request.
 */
export function fitFromSession(session: ImportedSession): FitResult | null {
  const requests = session.requests
  const count = requests.length
  if (count === 0) return null
  const lengths = requests.map(request => request.inputTokens)
  const peak = Math.max(...lengths)
  const totalOutput = requests.reduce((sum, request) => sum + request.outputTokens, 0)
  const window = mode(requests.flatMap(request => (request.contextWindow === undefined ? [] : [request.contextWindow])))

  const starts = [0, ...session.rebuilds.filter(index => index > 0 && index < count)]
  const anchors = starts.map((index) => ({
    length: lengths[index] ?? 0,
    hit: Math.max(0, (lengths[index] ?? 0) - (requests[index]?.missTokens ?? 0)),
  }))
  const cycleStart = median(anchors.map(anchor => anchor.length)) ?? (lengths[0] ?? 0)
  const cyclePrefix = median(anchors.map(anchor => anchor.hit)) ?? 0

  const bounds = [...starts, count]
  const deltas: number[] = []
  for (let part = 0; part < bounds.length - 1; part += 1) {
    const from = bounds[part] ?? 0
    const to = bounds[part + 1] ?? count
    for (let index = from + 1; index < to; index += 1) {
      const delta = (lengths[index] ?? 0) - (lengths[index - 1] ?? 0)
      if (delta > 0) deltas.push(delta)
    }
  }
  const first = lengths[0] ?? 0
  const cycleStep = median(deltas) ?? (count > 1 ? Math.max(0, (peak - first) / (count - 1)) : 0)

  const area = lengths.reduce((sum, value) => sum + value, 0)
  const k = count >= 2 && peak > 0 ? (area - peak) / ((count - 1) * peak) : 0.5
  const families = compareGrowthFamilies(lengths, starts) ?? []
  const bases = compareBases(lengths, starts) ?? []
  const series = truncatePolynomial(lengths, starts)
  const { curve, alpha } = curveOf(families[0])

  return {
    window,
    finalLength: peak,
    requests: count,
    curve,
    alpha,
    outputPerTurn: totalOutput / count,
    cycleStart,
    cycleStep,
    cyclePrefix,
    boundaryCost: 0,
    k,
    cycles: starts.length,
    families,
    bases,
    series,
  }
}
