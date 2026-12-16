/**
 * Browser half: the `cache-miss` activity in the Session panel.
 *
 * The section lists this session's cache ledger — one head row and one row per
 * cache rebuild — read through the same import the calculator bills, so the
 * panel and the calculator cannot disagree. Data follows the open session: the
 * panel subscribes to the session's retained event source and re-reads after a
 * short debounce, which keeps a streaming turn from issuing one read per event.
 *
 * Both the activity service and the sessions service are read structurally and
 * best-effort: a core without them shows no section and keeps everything else.
 */
import type { Context } from '@deepseek-ai/cordis'
import { ledgerRows, type LedgerRow } from '../panel-items'
import { whenService } from '../when-service'
import { ensurePriceModel, resolveModelPrice } from './prices'
import { importSession } from './settings/session-import'

/** The activity id, which also names the section's slots. */
const ACTIVITY_ID = 'cache-miss'

/** Where the panel sorts this section: after jobs (300). */
const ACTIVITY_ORDER = 340

/** Retained-reference source, one string per consumer. */
const SOURCE = 'cache-miss-panel'

/** How long a burst of session events collapses into one read. */
const DEBOUNCE_MS = 400

/** Rows reused while a session reports nothing. */
const EMPTY: readonly LedgerRow[] = []

/** The `sessionPanelActivities` slice this plugin uses. */
interface PanelActivities {
  register(activity: unknown): () => void
}

/** An observable the panel reads synchronously. */
interface ObservableSnapshot<T> {
  getSnapshot(): T
  subscribe(listener: () => void): () => void
}

/** The `sessions` slice this plugin uses. */
interface SessionsFace {
  retain(id: string, options: { source: string }): {
    readonly ready: Promise<{ readonly eventSource?: { subscribe?(listener: () => void): () => void } }>
    release(): void
  }
}

/** Whether two row lists render the same. */
function sameRows(left: readonly LedgerRow[], right: readonly LedgerRow[]): boolean {
  if (left.length !== right.length) return false
  return left.every((row, index) => {
    const other = right[index]
    return other !== undefined && row.id === other.id && row.text === other.text
  })
}

/**
 * Build one session's observable row list.
 * @param ctx - client plugin context.
 * @param sessionId - session whose ledger to observe.
 * @returns the snapshot the panel subscribes to.
 */
function observeLedger(ctx: Context, sessionId: string): ObservableSnapshot<readonly LedgerRow[]> {
  let rows: readonly LedgerRow[] = EMPTY
  const listeners = new Set<() => void>()
  let loading: Promise<void> | undefined
  let closed = false
  let pending = false

  const publish = (): void => {
    for (const listener of [...listeners]) {
      try {
        listener()
      } catch {
        // A broken subscriber must not stop the others.
      }
    }
  }

  const read = async (): Promise<void> => {
    try {
      const imported = await importSession(ctx, sessionId)
      if (closed) return
      if (imported === null) {
        if (rows !== EMPTY) {
          rows = EMPTY
          publish()
        }
        return
      }
      for (const request of imported.requests) ensurePriceModel(request.model)
      const next = ledgerRows(imported, model => resolveModelPrice(model))
      if (sameRows(next, rows)) return
      rows = next
      publish()
    } catch (error) {
      console.warn('[dsh-cache-miss] session panel ledger read failed', error)
    }
  }

  /** One read at a time; a trigger during a read schedules exactly one more. */
  const schedule = (): void => {
    if (closed) return
    if (loading !== undefined) return
    loading = read().finally(() => {
      loading = undefined
      if (pending) {
        pending = false
        schedule()
      }
    })
  }
  return {
    getSnapshot: () => rows,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      if (listeners.size > 1) return () => { listeners.delete(listener) }
      closed = false
      const sessions = ctx.get('sessions') as SessionsFace | undefined
      if (sessions === undefined) {
        console.warn('[dsh-cache-miss] sessions service absent; the panel section stays empty')
        return () => { listeners.delete(listener) }
      }
      const reference = sessions.retain(sessionId, { source: SOURCE })
      let timer: ReturnType<typeof setTimeout> | undefined
      let unsubscribeEvents: (() => void) | undefined
      const trigger = (): void => {
        if (closed) return
        if (loading !== undefined) {
          pending = true
          return
        }
        if (timer !== undefined) clearTimeout(timer)
        timer = setTimeout(() => {
          timer = undefined
          schedule()
        }, DEBOUNCE_MS)
      }
      void reference.ready.then((binding) => {
        if (closed) return
        unsubscribeEvents = binding.eventSource?.subscribe?.(trigger)
        schedule()
      }, (error: unknown) => {
        console.warn('[dsh-cache-miss] session panel could not retain the session', error)
      })
      return () => {
        listeners.delete(listener)
        if (listeners.size > 0) return
        closed = true
        if (timer !== undefined) clearTimeout(timer)
        unsubscribeEvents?.()
        reference.release()
      }
    },
  }
}

/**
 * Register the ledger section for this plugin's lifetime.
 * @param ctx - client plugin context.
 * @returns the disposer that unregisters the activity.
 */
export function registerPanelActivity(ctx: Context): () => void {
  return whenService<PanelActivities>(ctx, 'sessionPanelActivities', activities => activities.register({
    id: ACTIVITY_ID,
    title: () => '缓存账本',
    order: ACTIVITY_ORDER,
    // The rows carry two calibers (a whole-log head and individual rebuilds);
    // a single count would misdescribe them.
    uncounted: true,
    observe: (sessionId: string) => observeLedger(ctx, String(sessionId)),
  }))
}
