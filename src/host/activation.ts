/**
 * Host half: making `session_economics` available only after the reader asks.
 *
 * The tool is registered into an `AgentToolRegistry`, which every Agent starts
 * without. Naming the tool in a message adds it to that Agent; the agent loop
 * then records a `tool-addition`, so the tool is declared from that point on and
 * costs nothing in sessions that never ask. Request headers restore the
 * declaration on resume and fork, and Agents created before this plugin loaded
 * are restored once at apply time.
 *
 * `deferLoading` is deliberately not used: it only reaches a model through a
 * route that forwards deferred definitions to its provider, and a pi-ai route
 * drops declarations still waiting for one.
 */
import type { Context } from '@deepseek-ai/cordis'

/** Tool this plugin adds on demand. */
export const ECONOMICS_TOOL = 'session_economics'

/** The registry slice this module uses. */
export interface AgentToolSet {
  set(agent: unknown, names: readonly string[]): void
}

/** An Agent as this module reads it. */
export interface AgentLike {
  readonly session?: {
    readonly id?: string
    readonly requestHeader?: () => unknown
  }
}

/** The `agents` service slice this module uses. */
export interface AgentsFace {
  list(): Iterable<unknown>
  get(id: string): unknown
}

/**
 * Add the tool to one Agent. The Agent still owns its own set: other Agents,
 * including its descendants, keep whatever they had.
 * @param registry - the registry holding the registered tool.
 * @param agent - the Agent whose next request should declare it.
 */
export function offerEconomicsTool(registry: AgentToolSet, agent: unknown): void {
  try {
    registry.set(agent, [ECONOMICS_TOOL])
  } catch (error) {
    console.warn('[dsh-cache-miss] could not add session_economics to an Agent', error)
  }
}

/** Text blocks of a user message, in order. */
function textOfContent(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  const parts: string[] = []
  for (const block of content) {
    if (typeof block !== 'object' || block === null) continue
    const record = block as { readonly type?: unknown; readonly text?: unknown }
    if (record.type === 'text' && typeof record.text === 'string') parts.push(record.text)
  }
  return parts.join('\n')
}

/**
 * Readable text of one `session/event` payload.
 * @param event - the event the listener received.
 * @returns the message text, or an empty string for any other event.
 */
export function userMessageText(event: unknown): string {
  if (typeof event !== 'object' || event === null) return ''
  const record = event as { readonly type?: unknown; readonly data?: unknown }
  if (record.type !== 'user/message') return ''
  if (typeof record.data !== 'object' || record.data === null) return ''
  return textOfContent((record.data as { readonly content?: unknown }).content)
}

/**
 * Whether a message asks for the tool by name.
 * @param text - user message text.
 * @returns whether the name appears as a standalone word.
 */
export function mentionsTool(text: string): boolean {
  return new RegExp(`(^|[^A-Za-z0-9_])${ECONOMICS_TOOL}($|[^A-Za-z0-9_])`).test(text)
}

/**
 * Whether a recorded request header already declares the tool, which is how a
 * resumed or forked Agent keeps it without repeating the request.
 * @param header - `session.requestHeader()`, possibly undefined.
 * @returns whether the declaration is present.
 */
export function headerDeclares(header: unknown): boolean {
  if (typeof header !== 'object' || header === null) return false
  const tools = (header as { readonly tools?: unknown }).tools
  if (!Array.isArray(tools)) return false
  return tools.some((tool) => {
    if (typeof tool !== 'object' || tool === null) return false
    return (tool as { readonly name?: unknown }).name === ECONOMICS_TOOL
  })
}

/** Session id of the `session/event` payload, when it carries one. */
function sessionIdOf(session: unknown): string | undefined {
  if (typeof session !== 'object' || session === null) return undefined
  const id = (session as { readonly id?: unknown }).id
  return typeof id === 'string' ? id : undefined
}

/**
 * Add the tool to an Agent as soon as a message names it.
 * @param ctx - host plugin context.
 * @param registry - the registry holding the registered tool.
 */
export function activateOnDemand(ctx: Context, registry: AgentToolSet): void {
  const agents = ctx.get('agents') as AgentsFace | undefined
  if (agents === undefined) {
    console.warn('[dsh-cache-miss] agents service absent; session_economics stays unregistered for every Agent')
    return
  }
  const events = ctx as unknown as {
    on(name: string, listener: (...args: unknown[]) => void): unknown
  }
  const add = (agent: AgentLike): void => { offerEconomicsTool(registry, agent) }
  events.on('session/event', (...args) => {
    const [session, event] = args
    if (!mentionsTool(userMessageText(event))) return
    const id = sessionIdOf(session)
    if (id === undefined) return
    const agent = agents.get(id) as AgentLike | undefined
    if (agent !== undefined) add(agent)
  })
  events.on('agent/created', (...args) => {
    const payload = args[0] as { readonly agent?: AgentLike } | undefined
    const agent = payload?.agent
    if (agent !== undefined && headerDeclares(agent.session?.requestHeader?.())) add(agent)
  })
  // Agents created before this plugin loaded receive no creation event.
  for (const candidate of agents.list()) {
    const agent = candidate as AgentLike
    if (headerDeclares(agent.session?.requestHeader?.())) add(agent)
  }
}
