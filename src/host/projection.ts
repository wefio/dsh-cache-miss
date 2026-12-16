/**
 * Host half: the `cache-miss.timeline` session projection.
 *
 * The projection folds the whole session log with the shared transition
 * (`applyEconomicsEvent`), one committed event at a time, so the client
 * calculator reads entire-session economics in one wire call. The projection
 * cache keeps a checkpoint per session, so repeated reads only fold the log's
 * tail. The value is large (every priced request), so it stays out of Session
 * summaries (`summary: false`); only explicit projection reads carry it.
 */
import type { EconomicsRequest } from '../economics-text'
import { applyEconomicsEvent, ECONOMICS_FOLD_INIT, type EconomicsFoldState } from '../economics-text'

/** The client-visible whole value: every priced request of the entire log. */
export interface TimelineValue {
  readonly requests: readonly EconomicsRequest[]
  /** Billed compaction-summary calls; outside `requests` and its rebuild/cycle accounting. */
  readonly compactions: readonly EconomicsRequest[]
  readonly unmeteredCompactions: number
  readonly skipped: number
  /** Model calls the log opened (`step/start`), including interrupted ones. */
  readonly stepStarts: number
  /** Steps that never produced a message with usage (interrupted or failed). */
  readonly interrupted: number
}

/** The projection key the client reads the timeline under. */
export const TIMELINE_KEY = 'cache-miss.timeline'

/** Structural face of the `sessionProjections` registry (it drives `parse`). */
interface ProjectionRegistry {
  register(definition: {
    key: string
    stateVersion: number
    stateSchema: { parse(value: unknown): EconomicsFoldState }
    init(): EconomicsFoldState
    apply(state: EconomicsFoldState, event: unknown): EconomicsFoldState
    wire: {
      viewSchema: { parse(value: unknown): TimelineValue }
      view(state: EconomicsFoldState): TimelineValue
      summary: boolean
    }
  }): Promise<{ dispose(): Promise<void> }>
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const countOf = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined

/** A step or turn boundary closing the current step's span. */
const isStepBoundary = (event: unknown): boolean => {
  if (!isRecord(event)) return false
  return event['type'] === 'step/end' || event['type'] === 'turn/end'
}

/**
 * Count one interrupted step when the step that just closed produced no
 * priced request since the previous boundary. The fold state cannot carry
 * per-step bookkeeping (the shared transition is context-free), so the count
 * derives from the step ledger kept in the host wrapper's own registry.
 */
const interruptedOf = (state: EconomicsFoldState, event: unknown): number => {
  const boundary = isRecord(event) && isRecord(event['data']) ? event['data'] : {}
  const turn = typeof boundary['turn'] === 'number' ? boundary['turn'] : null
  const step = typeof boundary['step'] === 'number' ? boundary['step'] : null
  const key = turn === null ? 'turn' : `t${turn}s${step}`
  const opened = stepRequests.get(key)
  stepRequests.delete(key)
  return opened !== undefined && opened === state.requests.length ? state.interrupted + 1 : state.interrupted
}

/** Per-step request-count ledger, filled at step/start, read at step/end. */
const stepRequests = new Map<string, number>()

/** Record the request count when a step opens, for the interrupted check. */
function noteStepOpen(state: EconomicsFoldState, event: unknown): EconomicsFoldState {
  const data = isRecord(event) && isRecord(event['data']) ? event['data'] : {}
  const turn = typeof data['turn'] === 'number' ? data['turn'] : null
  const step = typeof data['step'] === 'number' ? data['step'] : null
  const key = turn === null ? 'turn' : `t${turn}s${step}`
  stepRequests.set(key, state.requests.length)
  return state
}

/** Parse one persisted request row; a mismatch throws so the cache row is discarded. */
function parseRequest(value: unknown): EconomicsRequest {
  if (!isRecord(value)) throw new Error('cache-miss timeline state: request row is not an object')
  const inputTokens = countOf(value['inputTokens'])
  const missTokens = countOf(value['missTokens'])
  const outputTokens = countOf(value['outputTokens'])
  if (inputTokens === undefined || missTokens === undefined || outputTokens === undefined) {
    throw new Error('cache-miss timeline state: request row misses token counts')
  }
  const provider = typeof value['provider'] === 'string' ? value['provider'] : ''
  const model = typeof value['model'] === 'string' ? value['model'] : ''
  const contextWindow = countOf(value['contextWindow'])
  return {
    inputTokens,
    missTokens,
    outputTokens,
    provider,
    model,
    ...(contextWindow === undefined ? {} : { contextWindow }),
    ...(value['cacheUnconfirmed'] === true ? { cacheUnconfirmed: true } : {}),
  }
}

/** Parse the persisted fold state; a mismatch throws so the fold restarts at seq 0. */
function parseState(value: unknown): EconomicsFoldState {
  if (!isRecord(value) || !Array.isArray(value['requests'])) {
    throw new Error('cache-miss timeline state: not a fold state')
  }
  return {
    requests: value['requests'].map(parseRequest),
    compactions: Array.isArray(value['compactions']) ? value['compactions'].map(parseRequest) : [],
    unmeteredCompactions: countOf(value['unmeteredCompactions']) ?? 0,
    provider: typeof value['provider'] === 'string' ? value['provider'] : '',
    model: typeof value['model'] === 'string' ? value['model'] : '',
    contextWindow: countOf(value['contextWindow']) ?? null,
    skipped: countOf(value['skipped']) ?? 0,
    stepStarts: countOf(value['stepStarts']) ?? 0,
    interrupted: countOf(value['interrupted']) ?? 0,
  }
}

/** Parse one client timeline value; a mismatch throws so the read fails loud. */
function parseTimeline(value: unknown): TimelineValue {
  if (!isRecord(value) || !Array.isArray(value['requests'])) {
    throw new Error('cache-miss timeline value: not a timeline')
  }
  return {
    requests: value['requests'].map(parseRequest),
    compactions: Array.isArray(value['compactions']) ? value['compactions'].map(parseRequest) : [],
    unmeteredCompactions: countOf(value['unmeteredCompactions']) ?? 0,
    skipped: countOf(value['skipped']) ?? 0,
    stepStarts: countOf(value['stepStarts']) ?? 0,
    interrupted: countOf(value['interrupted']) ?? 0,
  }
}

/** The awaited timeline registration shape the tool reads through. */
interface ProjectionHandle {
  dispose(): Promise<void>
  stateOf(session: never): unknown
}

/**
 * Register the timeline projection under the plugin fiber.
 * @param ctx - host plugin context carrying `sessionProjections` (optional read).
 * @returns the disposer the registration effect owns.
 */
export function registerTimelineProjection(ctx: {
  get(name: string): unknown
  effect(apply: () => () => void, label?: string): () => void
}): () => void {
  const registry = ctx.get('sessionProjections') as ProjectionRegistry | undefined
  if (registry === undefined) {
    console.warn('[dsh-cache-miss] sessionProjections absent; the calculator keeps its window walk only')
    return () => {}
  }
  let handle: ProjectionHandle | undefined
  let released = false
  // Expose the awaited registration for the tool's data path before the
  // asynchronous handoff settles; the tool awaits the same promise.
  const ready = registry.register({
      key: TIMELINE_KEY,
      // v5 appends billed compaction-summary calls to the folded state.
      stateVersion: 5,
      stateSchema: { parse: parseState },
      init: () => ECONOMICS_FOLD_INIT,
      // The interrupted count needs per-step event context, which the bare
      // transition does not track; the host wrapper counts it around the fold.
      apply: (state, event) => {
        if (isRecord(event) && event['type'] === 'step/start') {
          const opened = noteStepOpen(state, event)
          return { ...applyEconomicsEvent(opened, event), }
        }
        if (isStepBoundary(event)) {
          const next = applyEconomicsEvent(state, event)
          const counted = interruptedOf(next, event)
          return counted === next.interrupted ? next : { ...next, interrupted: counted }
        }
        return applyEconomicsEvent(state, event)
      },
      wire: {
        viewSchema: { parse: parseTimeline },
        view: state => ({
          requests: state.requests,
          compactions: state.compactions,
          unmeteredCompactions: state.unmeteredCompactions,
          skipped: state.skipped,
          stepStarts: state.stepStarts,
          interrupted: state.interrupted,
        }),
        summary: false,
      },
    }) as Promise<ProjectionHandle>
  ready.then((registration) => {
    if (released) void registration.dispose()
    else handle = registration
  }, (error: unknown) => {
    console.warn('[dsh-cache-miss] timeline projection registration failed', error)
  })
  ctx.effect(() => () => {
    released = true
    if (handle !== undefined) void handle.dispose()
  }, 'cache-miss: timeline projection')
  // The tool's data path: the ready handle reads any live session through the
  // driven fold, identical to what the client calculator reads over the wire.
  timelineReady = ready
  return () => {}
}

/** The awaited timeline registration, set by registerTimelineProjection. */
let timelineReady: Promise<ProjectionHandle> | undefined

/**
 * Read one session's whole-log economics through the timeline projection —
 * the same value the client calculator reads over the wire, so the tool's
 * numbers and the page's agree by construction.
 * @param ctx - host plugin context.
 * @param session - the live session to read.
 * @returns the timeline value, or null when the projection is not registered.
 */
export async function readTimeline(ctx: { get(name: string): unknown }, session: unknown): Promise<TimelineValue | null> {
  void ctx
  if (timelineReady === undefined) return null
  const handle = await timelineReady
  return handle.stateOf(session as never) as TimelineValue
}
