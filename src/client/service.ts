/**
 * The economics service other plugins can read.
 *
 * Everything the calculator assembles — per-request usage, model segments,
 * cache rebuilds, the shared price cache — is exposed as a Cordis service named
 * `cache-miss.economics`. Any client plugin on the same page reads it with
 * `ctx.get('cache-miss.economics')` the same way it reads `slots` or `theme`.
 *
 * The service hands out plain, owned JSON only: usage records are structs this
 * plugin built from the session log, never live DSH snapshots, so consumers can
 * hold or serialize them freely.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { EconomicsRequest, EconomicsSegment } from '../economics-text'
import type { ModelPrice } from './prices'
import { ensurePriceModel, resolveModelPrice } from './prices'
import { importSession, type ImportedSession, listSessions } from './settings/session-import'

/** Service name under which the API is provided. */
export const ECONOMICS_SERVICE = 'cache-miss.economics'

/** One priced request as consumers see it: hit = inputTokens − missTokens. */
export type UsageRecord = EconomicsRequest

/** One contiguous same-model run. */
export type UsageSegment = EconomicsSegment

/** The session summary the service exposes. */
export interface SessionEconomics {
  readonly sessionId: string
  readonly title: string
  /** Priced requests in log order; `inputTokens` is the full prompt (hit + miss). */
  readonly requests: readonly UsageRecord[]
  /** Billed compaction-summary calls; outside `requests`, `segments` and `rebuilds`. */
  readonly compactions: readonly UsageRecord[]
  /** Summary calls whose usage was missing and therefore not billed. */
  readonly unmeteredCompactions: number
  readonly segments: readonly UsageSegment[]
  /** Request indexes that rebuilt the cache prefix. */
  readonly rebuilds: readonly number[]
  /** Whether the loaded window is shorter than the session log. */
  readonly hasMore: boolean
}

/** The API provided under `cache-miss.economics`. */
export interface EconomicsApi {
  /** Sessions the client can list right now. */
  sessions(): ReadonlyArray<{ id: string; title: string }>
  /**
   * Read a session's usage and remember it as the current summary.
   * Repeat calls with the same id are cheap; a different id replaces the summary.
   */
  import(sessionId: string): Promise<SessionEconomics | null>
  /** The current summary, or null when nothing has been imported. */
  current(): SessionEconomics | null
  /** Subscribe to import changes; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void
  /**
   * Send a prompt into a session as the next user message.
   * @param text - the prompt text, sent verbatim.
   * @param sessionId - the session to send to; defaults to the current summary's.
   * @returns completion; rejects when no session is selected or the target has
   *   no live scope (not open on this page) — the caller should fall back to copy.
   */
  inject(text: string, sessionId?: string): Promise<void>
  /** models.dev list price for a model id, spelling-tolerant; undefined when unknown. */
  price(model: unknown): ModelPrice | undefined
  /** Trigger the shared, rate-limited price refresh for an unpriced model. */
  ensurePrice(model: unknown): void
}

/** Cached summary; owned plain data, replaced wholesale on each import. */
let current: SessionEconomics | null = null
const listeners = new Set<() => void>()

function notify(): void {
  for (const listener of listeners) {
    try {
      listener()
    } catch {
      // A broken subscriber must not break the others.
    }
  }
}

/** Project an imported session onto the exposed shape (owned structs only). */
function toEconomics(imported: ImportedSession): SessionEconomics {
  return {
    sessionId: imported.sessionId,
    title: imported.title,
    requests: imported.requests.map(request => ({
      inputTokens: request.inputTokens,
      missTokens: request.missTokens,
      outputTokens: request.outputTokens,
      provider: request.provider,
      model: request.model,
      ...(request.contextWindow === undefined ? {} : { contextWindow: request.contextWindow }),
    })),
    compactions: (imported.compactions ?? []).map(call => ({
      inputTokens: call.inputTokens,
      missTokens: call.missTokens,
      outputTokens: call.outputTokens,
      provider: call.provider,
      model: call.model,
    })),
    unmeteredCompactions: imported.unmeteredCompactions ?? 0,
    segments: imported.segments.map(segment => ({
      model: segment.model,
      provider: segment.provider,
      from: segment.from,
      to: segment.to,
      requests: segment.requests,
    })),
    rebuilds: [...imported.rebuilds],
    hasMore: imported.hasMore,
  }
}

/**
 * Provide the economics service on the client context.
 * @param ctx - client plugin context.
 * @returns the disposer that revokes the service.
 */
export function registerEconomicsService(ctx: Context): () => void {
  const api: EconomicsApi = {
    sessions: () => listSessions(ctx),
    async import(sessionId) {
      const imported = await importSession(ctx, sessionId)
      current = imported === null ? null : toEconomics(imported)
      notify()
      return current
    },
    current: () => current,
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    async inject(text, sessionId) {
      const target = sessionId ?? current?.sessionId
      if (target === undefined) throw new Error('cache-miss: no session selected for injection')
      // The sessions service keeps one live scope per bound session; the
      // conversation package itself reaches the same face this way.
      const holder = ctx.get('sessions') as { scope?(id: string): { get(name: string): unknown } | undefined } | undefined
      const scoped = holder?.scope?.(target)
      const conversation = scoped === undefined
        ? undefined
        : scoped.get('conversation') as { send?(text: string): Promise<void> } | undefined
      if (conversation?.send === undefined) {
        throw new Error('cache-miss: the target session has no live scope on this page; copy the prompt instead')
      }
      await conversation.send(text)
    },
    price: model => resolveModelPrice(model),
    ensurePrice: model => { ensurePriceModel(model) },
  }
  return ctx.provide(ECONOMICS_SERVICE, api)
}
