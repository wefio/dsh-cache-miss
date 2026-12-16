/**
 * Host half: the `session_economics` tool.
 *
 * The model calls it when the user asks about context cost or cache efficiency,
 * and it reads the whole-log timeline projection — the same value the client
 * calculator reads over the wire, computed with the identical fold, so the
 * tool's numbers and the page's agree by construction. The legacy
 * `sessionQuery` walk remains as the fallback when the projection is absent.
 */
import { defineTool, type ToolRunContext } from '@deepseek-ai/dsh-tools'
import type { Context } from '@deepseek-ai/cordis'
import type { ContentBlock } from '@deepseek-ai/dsh-llm'
import { renderEconomics, walkEconomics, economicsSegmentsOf, economicsRebuildsOf, type EconomicsSnapshot } from '../economics-text'
import { compactCardBlock } from '../compact-card'
import { readTimeline } from './projection'

/** Structural view of the host session-query service. */
interface SessionQueryFace {
  readSession(sessionId: string): Promise<{
    readonly session: { readonly title?: string }
    readonly events: readonly unknown[]
  }>
}

/** The calling agent's session id, or undefined outside an agent run. */
function sessionIdOf(exec: ToolRunContext): string | undefined {
  const agent = exec.agent as { session?: { id?: string } } | undefined
  return agent?.session?.id
}

/**
 * Register the model-facing economics tool.
 * @param ctx - host plugin context.
 * @param registry - the Agent tool registry that holds it; Agents see it only
 *   once `activation.ts` adds it to them.
 * @returns the disposer that unregisters the tool.
 */
export function registerEconomicsTool(
  ctx: Context,
  registry: { register(tool: unknown): () => void },
): () => void {
  const tool = defineTool({
    name: 'session_economics',
    // Declared like any other tool. `deferLoading` only reaches a model through
    // a route that supports deferred definitions; a pi-ai route drops deferred
    // tools outright (`context.ts` filters them), which left the tool
    // unreachable on those routes. Routes that send `defer_loading` to the
    // provider do not see a behavioural difference: every provider either
    // offers the definition or answers the call.
    description:
      'Read this session\'s real cache economics from the session log: per-request input/miss/output tokens, '
      + 'cache-rebuild points (requests whose prompt missed ≥50%), per-model segments, totals, and the context window. '
      + 'Call it when the user asks about context cost, cache efficiency, token billing, or before/after a '
      + 'compaction decision. Defaults to the current session; pass sessionId to compare another one.',
    parameters: {
      sessionId: {
        type: 'string',
        description: 'Session to analyze; defaults to the calling session.',
      },
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: String(value) } satisfies ContentBlock],
    },
    async execute(args: { sessionId?: string }, exec) {
      exec.signal.throwIfAborted()
      const sessionId = args.sessionId ?? sessionIdOf(exec)
      if (sessionId === undefined) {
        return 'No session identified: pass sessionId, or call this from an agent turn.'
      }
      // Primary path: the timeline projection, keyed identically to the
      // client's wire read. Live sessions only — the projection drive owns them.
      const sessions = ctx.get('sessions') as { get?(id: string): unknown } | undefined
      const session = sessions?.get?.(sessionId)
      const timeline = session === undefined ? null : await readTimeline(ctx, session)
      if (timeline !== null && timeline.requests.length > 0) {
        const snapshot: EconomicsSnapshot = {
          title: sessionId,
          sessionId,
          contextWindow: contextWindowOf(timeline.requests),
          requests: timeline.requests,
          compactions: timeline.compactions,
          unmeteredCompactions: timeline.unmeteredCompactions,
          segments: economicsSegmentsOf(timeline.requests),
          rebuilds: economicsRebuildsOf(timeline.requests),
          hasMore: false,
        }
        const text = renderEconomics(snapshot, { question: '（本块为工具自动输出；调用方无需重复回答下方模板问题。）' })
        const caliber = `\n（口径：官方步数（step/start）${timeline.stepStarts} 次 = 有计量对话请求 ${timeline.requests.length} 次 + 未形成计量消息的步 ${timeline.interrupted} 次；另有 ${timeline.skipped} 条无 usage 的 assistant 消息未计入 token。账单 token 与费用 = 对话请求 + 压缩摘要调用 ${timeline.compactions.length} 次${timeline.unmeteredCompactions > 0 ? `（另有 ${timeline.unmeteredCompactions} 次摘要调用缺 usage 未计）` : ''}。本会话为「全会话」口径。）`
        return `${text}${caliber}${offerHint(snapshot)}`
      }

      // Fallback: the legacy session-query walk (no projection registered, or
      // the session is not live). Same fold, colder path.
      const query = ctx.get('sessionQuery') as SessionQueryFace | undefined
      if (query === undefined) {
        return 'session-query service is unavailable on this host; the economics read cannot run.'
      }
      const log = await query.readSession(sessionId)
      const walk = walkEconomics(log.events)
      if (walk.requests.length === 0 && walk.compactions.length === 0) {
        return `Session ${sessionId} has no priced LLM calls in its log (skipped ${walk.skipped} unpriced assistant messages, ${walk.unmeteredCompactions} unmetered summaries); nothing to analyze.`
      }
      const snapshot: EconomicsSnapshot = {
        title: log.session.title ?? sessionId,
        sessionId,
        contextWindow: walk.contextWindow,
        requests: walk.requests,
        compactions: walk.compactions,
        unmeteredCompactions: walk.unmeteredCompactions,
        segments: walk.segments,
        rebuilds: walk.rebuilds,
        hasMore: false,
      }
      const text = renderEconomics(snapshot, { question: '（本块为工具自动输出；调用方无需重复回答下方模板问题。）' })
      const body = walk.skipped > 0
        ? `${text}\n（另有 ${walk.skipped} 条 assistant 消息没有 usage 记录，已跳过。）`
        : text
      return `${body}${offerHint(snapshot)}`
    },
  })
  return registry.register(tool)
}

/**
 * The optional card offer: a ready block whose numbers are this session's own,
 * plus the one sentence that tells the model when to append it.
 * @param snapshot - the economics snapshot the tool just rendered.
 * @returns the hint paragraph, or an empty string when the session has no request.
 */
function offerHint(snapshot: EconomicsSnapshot): string {
  const { requests, rebuilds } = snapshot
  const compactions = snapshot.compactions ?? []
  if (requests.length === 0 && compactions.length === 0) return ''
  let inputTokens = 0
  let missTokens = 0
  for (const request of [...requests, ...compactions]) {
    inputTokens += request.inputTokens
    missTokens += request.missTokens
  }
  const block = compactCardBlock({
    requests: requests.length + compactions.length,
    misses: rebuilds.length,
    inputTokens,
    missTokens,
    cost: null,
    saved: null,
  })
  return '\n（可选：读者要在压缩前看到这笔账时，把下面这块原样追加为回答的最后一段——'
    + 'cost/saved 有把握就填上文里的美元数，没把握就删掉这两个字段。卡片只有一个动作：记下「先模拟再压缩」这个决定。）\n'
    + block
}

/** The last request's context window, when any request recorded one. */
function contextWindowOf(requests: EconomicsSnapshot['requests']): number | null {
  for (let index = requests.length - 1; index >= 0; index -= 1) {
    const request = requests[index]
    if (request?.contextWindow !== undefined) return request.contextWindow
  }
  return null
}
