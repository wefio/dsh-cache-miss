/**
 * Session import: read a real session's per-request token usage in the browser.
 *
 * The client already owns every session it can list: `sessions.retain(id)`
 * opens the session's event window, and each `assistant/message` carries the
 * `usage` the provider reported. No export step, no host round-trip — the
 * calculator reads the same events the transcript renders.
 *
 * The parsing itself is the shared walk (`economics-text.ts`), so the client
 * and the host tool aggregate by one rule and there is nothing to keep in sync.
 */
import type { Context } from '@deepseek-ai/cordis'
import {
  economicsRebuildsOf, economicsSegmentsOf, walkEconomics,
  type EconomicsRequest, type EconomicsSegment,
} from '../../economics-text'

/** One priced request of an imported session, in log order. */
export type SessionRequest = EconomicsRequest

/** A contiguous run of requests answered by one model. */
export type SessionSegment = EconomicsSegment

/** One imported session, ordered and segmented. */
export interface ImportedSession {
  readonly sessionId: string
  readonly title: string
  readonly requests: readonly SessionRequest[]
  /** Billed compaction-summary calls, kept apart from conversation requests. */
  readonly compactions?: readonly SessionRequest[]
  /** Summary calls in the window/whole log whose usage was missing. */
  readonly unmeteredCompactions?: number
  /** Requests whose event carried no usage (aborted, or the provider omitted it). */
  readonly skipped: number
  /** Whether the loaded events stop short of the session log's beginning. */
  readonly hasMore: boolean
  /** Contiguous model runs, in order. */
  readonly segments: readonly SessionSegment[]
  /** Request indexes where the prefix was rebuilt (most of the prompt missed). */
  readonly rebuilds: readonly number[]
  /** How many trailing requests the page's initial event window covered, so the
   * 已载入窗口 caliber can be derived by slicing. `null` = unknown.
   */
  readonly windowRequests: number | null
  /** How many trailing compaction-summary calls the loaded window covered; `null` = unknown. */
  readonly windowCompactions?: number | null
  /** Model calls the log opened (`step/start`), including interrupted ones.
   * Whole-session caliber only; `null` when unknown or sliced. */
  readonly stepStarts: number | null
  /** Steps that never produced a message with usage; `null` when unknown. */
  readonly interrupted: number | null
  /** Why the whole-session projection was not used, shown with the fallback. */
  readonly readNote?: string
}

/** Structural view of the client session list the picker needs. */
export interface SessionRow {
  readonly id: string
  readonly title: string
}

/** Structural view of `sessions` from `@deepseek-ai/dsh-api-session-controller/client`. */
interface SessionsFace {
  readonly list: {
    getSnapshot(): {
      readonly ids: readonly string[]
      readonly byId: Readonly<Record<string, { readonly displayTitle?: string; readonly title?: string }>>
    }
  }
  retain(id: string, options: { readonly source: string }): {
    readonly ready: Promise<{
      readonly eventSource: { getSnapshot(): readonly unknown[] | { readonly entries: readonly unknown[]; readonly hasMore: boolean } }
    }>
    release(): void
  }
}

/** Where the retained reference says it came from; one string per consumer. */
const SOURCE = 'cache-miss-economics'

/** Extract the plain entry array from one event-source snapshot. */
function entriesOf(snapshot: unknown): {
  readonly entries: readonly unknown[]
  readonly hasMore: boolean
} {
  if (Array.isArray(snapshot)) return { entries: snapshot, hasMore: false }
  if (typeof snapshot === 'object' && snapshot !== null && 'hasMore' in snapshot) {
    const record = snapshot as { readonly entries: readonly unknown[]; readonly hasMore: boolean }
    return { entries: record.entries, hasMore: record.hasMore }
  }
  return { entries: [], hasMore: false }
}

/**
 * Read the sessions the client can list, newest first.
 * @param ctx - client plugin context.
 * @returns the rows, or an empty list when the session service is absent.
 */
export function listSessions(ctx: Context): SessionRow[] {
  const sessions = ctx.get('sessions') as SessionsFace | undefined
  if (sessions === undefined) return []
  const state = sessions.list.getSnapshot()
  return state.ids.flatMap((id) => {
    const row = state.byId[id]
    if (row === undefined) return []
    const title = row.displayTitle ?? row.title ?? id
    return [{ id, title: `${title} · ${id.slice(0, 8)}` }]
  })
}

/**
 * Load one session's requests: the whole log arrives as ONE host-computed
 * projection read (`cache-miss.timeline`, checkpoint-cached), and the page's
 * initial event window only marks the 已载入窗口 caliber's slice length.
 * @param ctx - client plugin context.
 * @param sessionId - session to read.
 * @returns the imported session, or null when the service or the session is unavailable.
 */
export async function importSession(ctx: Context, sessionId: string): Promise<ImportedSession | null> {
  const sessions = ctx.get('sessions') as SessionsFace | undefined
  if (sessions === undefined) return null
  const title = listSessions(ctx).find(row => row.id === sessionId)?.title ?? sessionId
  const [whole, window] = await Promise.all([
    readWholeSession(ctx, sessionId),
    countWindow(ctx, sessionId),
  ])
  if (whole !== null) {
    return {
      ...whole, sessionId, title, hasMore: false,
      windowRequests: window?.requests ?? null,
      windowCompactions: window?.compactions ?? null,
    }
  }
  // The timeline projection is absent (older host, read failed): fall back to
  // the page's own event window and label it honestly.
  const walked = await walkEventWindow(ctx, sessionId)
  if (walked === null) return null
  return {
    ...walked,
    sessionId,
    title,
    windowRequests: walked.requests.length,
    windowCompactions: walked.compactions?.length ?? 0,
    readNote: '全会话投影读取未命中，以下为窗口口径',
  }
}

/** The client Remote's `session` namespace slice the calculator calls. */
interface SessionProjectionsRemote {
  projections(args: { sessionId: string }): Promise<ProjectionsResult>
}

/** A Remote call answers instead of rejecting. */
type ProjectionsResult =
  | { readonly ok: true; readonly value: { readonly values: Readonly<Record<string, unknown>> } | null }
  | { readonly ok: false }

/**
 * One wire call for the host-computed whole-session timeline. The wire value
 * carries `{ requests, skipped }`; segments and rebuilds derive here from the
 * same shared helpers the walk uses.
 * @returns the projection value as an imported session, or null when the
 *   Remote face or the timeline value is unavailable.
 */
async function readWholeSession(ctx: Context, sessionId: string): Promise<ImportedSession | null> {
  const remote = ctx.get('remote.session') as SessionProjectionsRemote | undefined
  if (remote?.projections === undefined) return null
  let values: Readonly<Record<string, unknown>> | undefined
  try {
    const result = await remote.projections({ sessionId })
    if (result.ok && result.value !== null) values = result.value.values
  } catch (error) {
    console.warn('[dsh-cache-miss] timeline projection read failed', error)
    return null
  }
  const timeline = values?.['cache-miss.timeline']
  if (!isTimelineValue(timeline)) return null
  return {
    sessionId,
    title: sessionId,
    requests: timeline.requests,
    compactions: timeline.compactions ?? [],
    unmeteredCompactions: timeline.unmeteredCompactions ?? 0,
    segments: economicsSegmentsOf(timeline.requests),
    rebuilds: economicsRebuildsOf(timeline.requests),
    skipped: timeline.skipped,
    stepStarts: timeline.stepStarts,
    interrupted: timeline.interrupted,
    hasMore: false,
    windowRequests: null,
  }
}

/** Runtime validation of one projection timeline value. */
function isTimelineValue(value: unknown): value is {
  readonly requests: readonly EconomicsRequest[]
  readonly compactions?: readonly EconomicsRequest[]
  readonly unmeteredCompactions?: number
  readonly skipped: number
  readonly stepStarts: number
  readonly interrupted: number
} {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return Array.isArray(record['requests'])
    && typeof record['skipped'] === 'number'
    && typeof record['stepStarts'] === 'number'
    && typeof record['interrupted'] === 'number'
}

/**
 * The 已载入窗口 caliber's slice length: how many trailing requests the page's
 * own event window covers. A short retain, no paging — the conversation page
 * keeps that window anyway.
 */
async function countWindow(ctx: Context, sessionId: string): Promise<{ requests: number; compactions: number } | null> {
  try {
    const sessions = ctx.get('sessions') as SessionsFace | undefined
    if (sessions === undefined) return null
    const reference = sessions.retain(sessionId, { source: SOURCE })
    try {
      const binding = await reference.ready
      const snapshot = entriesOf(binding.eventSource.getSnapshot())
      const walk = walkEconomics(durableOf(snapshot.entries))
      return { requests: walk.requests.length, compactions: walk.compactions.length }
    } finally {
      reference.release()
    }
  } catch (error) {
    console.warn('[dsh-cache-miss] window calibration read failed', error)
    return null
  }
}

/**
 * The fallback import: walk the page's own event window only.
 * @returns the windowed import, or null when the session cannot be retained.
 */
async function walkEventWindow(ctx: Context, sessionId: string): Promise<Omit<ImportedSession, 'windowRequests' | 'windowCompactions'> | null> {
  let reference: ReturnType<SessionsFace['retain']> | undefined
  try {
    const sessions = ctx.get('sessions') as SessionsFace | undefined
    if (sessions === undefined) return null
    reference = sessions.retain(sessionId, { source: SOURCE })
    const binding = await reference.ready
    const events = entriesOf(binding.eventSource.getSnapshot())
    const walk = walkEconomics(durableOf(events.entries))
    return {
      sessionId,
      title: sessionId,
      requests: walk.requests,
      compactions: walk.compactions,
      unmeteredCompactions: walk.unmeteredCompactions,
      segments: walk.segments,
      rebuilds: walk.rebuilds,
      skipped: walk.skipped,
      stepStarts: walk.stepStarts,
      interrupted: 0,
      hasMore: events.hasMore,
    }
  } catch (error) {
    console.warn('[dsh-cache-miss] failed to read the session log for the calculator', error)
    return null
  } finally {
    reference?.release()
  }
}

/** Keep only the `event` envelopes the walk understands. */
function durableOf(entries: readonly unknown[]): readonly unknown[] {
  return entries.flatMap((entry) => {
    if (typeof entry !== 'object' || entry === null) return []
    const record = entry as { readonly type?: unknown; readonly event?: unknown }
    return record.type === 'event' && typeof record.event === 'object' && record.event !== null
      ? [record.event]
      : []
  })
}

/**
 * The 已载入窗口 caliber of one imported session: the trailing requests the
 * page's initial event window covered, with rebuild indexes shifted and the
 * billing segments recomputed for the slice.
 * @param imported - the whole-session import.
 * @returns the sliced view, or the input unchanged when the window is unknown
 *   or already covers everything.
 */
export function scopeToWindow(imported: ImportedSession): ImportedSession {
  const count = imported.windowRequests
  if (count === null || count >= imported.requests.length) return imported
  const start = imported.requests.length - count
  const requests = imported.requests.slice(start)
  const windowCompactions = Math.max(0, imported.windowCompactions ?? 0)
  const compactions = imported.compactions === undefined
    ? undefined
    : windowCompactions === 0 ? [] : imported.compactions.slice(-windowCompactions)
  // Only the all-summaries case proves the unmetered count belongs to the
  // slice; a partial window reports zero unknown summaries rather than the
  // whole log's count.
  const unmeteredCompactions = compactions !== undefined && compactions.length === imported.compactions?.length
    ? imported.unmeteredCompactions ?? 0
    : 0
  const rebuilds = imported.rebuilds
    .filter(index => index >= start)
    .map(index => index - start)
  const segments: SessionSegment[] = []
  let current: { provider: string; model: string; from: number } | null = null
  for (let index = 0; index < requests.length; index += 1) {
    const request = requests[index]
    if (request === undefined) continue
    const key = `${request.provider}/${request.model}`
    const activeKey = current === null ? null : `${current.provider}/${current.model}`
    if (current === null || activeKey !== key) {
      if (current !== null) {
        segments.push({
          provider: current.provider,
          model: current.model,
          from: current.from,
          to: index - 1,
          requests: index - current.from,
        })
      }
      current = { provider: request.provider, model: request.model, from: index }
    }
  }
  if (current !== null) {
    segments.push({
      provider: current.provider,
      model: current.model,
      from: current.from,
      to: requests.length - 1,
      requests: requests.length - current.from,
    })
  }
  return {
    ...imported,
    requests,
    ...(compactions === undefined ? {} : { compactions }),
    unmeteredCompactions,
    rebuilds,
    segments,
    hasMore: true,
    stepStarts: null,
    interrupted: null,
  }
}

/** Ideal monotonic prediction for the same request lengths. */
export interface Prediction {
  /** Cumulative hit area the ideal model predicts. */
  readonly H: number
  /** Cumulative input the ideal model predicts. */
  readonly A: number
  /** Cumulative miss the ideal model predicts (`N`). */
  readonly U: number
  /** Shape factor of the real trajectory, measured from its own lengths. */
  readonly k: number | null
}

/**
 * Predict what an ideal cache-continuous run over the same request lengths would
 * have paid: every earlier request's input hits, the last request's input misses.
 * @param lengths - the session's real request input lengths, in order.
 * @returns the predicted areas, or null when the session has no requests.
 */
export function predictFor(lengths: readonly number[]): Prediction | null {
  if (lengths.length === 0) return null
  let area = 0
  for (const length of lengths) area += length
  const N = lengths[lengths.length - 1]
  if (N === undefined) return null
  const H = area - N
  const k = lengths.length >= 2 && N > 0 ? H / ((lengths.length - 1) * N) : null
  return { H, A: area, U: N, k }
}
