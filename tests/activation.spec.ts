import { describe, expect, it } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import {
  activateOnDemand, ECONOMICS_TOOL, headerDeclares, mentionsTool, userMessageText,
  type AgentToolSet,
} from '../src/host/activation'

/** A message event carrying the given content blocks. */
const message = (...content: unknown[]) => ({ type: 'user/message', data: { content } })

/** A bare context with a fake `agents` service and recorded listeners. */
function runtime(agents: unknown) {
  const listeners = new Map<string, ((...args: unknown[]) => void)[]>()
  const ctx = {
    get: (name: string) => (name === 'agents' ? agents : undefined),
    on: (name: string, listener: (...args: unknown[]) => void) => {
      const list = listeners.get(name) ?? []
      list.push(listener)
      listeners.set(name, list)
    },
  }
  return {
    ctx: ctx as unknown as Context,
    fire: (name: string, ...args: unknown[]) => {
      for (const listener of listeners.get(name) ?? []) listener(...args)
    },
  }
}

/** Registry that records every `set` call. */
function registry() {
  const calls: { agent: unknown; names: readonly string[] }[] = []
  const set: AgentToolSet = {
    set: (agent, names) => { calls.push({ agent, names }) },
  }
  return { set, calls }
}

describe('tool activation', () => {
  it('reads the text of a user message and ignores every other event', () => {
    expect(userMessageText(message({ type: 'text', text: '用 session_economics 读一下' }))).toBe('用 session_economics 读一下')
    expect(userMessageText(message({ type: 'image', url: 'x' }, { type: 'text', text: 'b' }))).toBe('b')
    expect(userMessageText({ type: 'assistant/message', data: { content: [{ type: 'text', text: 'hi' }] } })).toBe('')
    expect(userMessageText(undefined)).toBe('')
  })

  it('matches the tool name only as a standalone word', () => {
    expect(mentionsTool('用 session_economics 工具读')).toBe(true)
    expect(mentionsTool('session_economics')).toBe(true)
    expect(mentionsTool('session_economics_backup')).toBe(false)
    expect(mentionsTool('看下缓存账本')).toBe(false)
  })

  it('recognizes a declaration recorded in a request header', () => {
    expect(headerDeclares({ tools: [{ name: ECONOMICS_TOOL }] })).toBe(true)
    expect(headerDeclares({ tools: [{ name: 'other' }] })).toBe(false)
    expect(headerDeclares({})).toBe(false)
    expect(headerDeclares(undefined)).toBe(false)
  })

  it('adds the tool to the Agent whose message names it', () => {
    const agent = { session: { id: 's1' } }
    const agents = { get: (id: string) => (id === 's1' ? agent : undefined), list: () => [] }
    const { ctx, fire } = runtime(agents)
    const toolSet = registry()
    activateOnDemand(ctx, toolSet.set)
    fire('session/event', { id: 's1' }, message({ type: 'text', text: '用 session_economics 读一遍' }))
    expect(toolSet.calls).toEqual([{ agent, names: [ECONOMICS_TOOL] }])
    fire('session/event', { id: 's1' }, message({ type: 'text', text: '随便聊聊' }))
    expect(toolSet.calls).toHaveLength(1)
  })

  it('restores the declaration on a resumed Agent and for Agents created earlier', () => {
    const resumed = { session: { id: 's2', requestHeader: () => ({ tools: [{ name: ECONOMICS_TOOL }] }) } }
    const plain = { session: { id: 's3', requestHeader: () => ({ tools: [] }) } }
    const agents = { get: () => undefined, list: () => [plain, resumed] }
    const { ctx, fire } = runtime(agents)
    const toolSet = registry()
    activateOnDemand(ctx, toolSet.set)
    expect(toolSet.calls).toEqual([{ agent: resumed, names: [ECONOMICS_TOOL] }])
    fire('agent/created', { agent: resumed })
    expect(toolSet.calls).toHaveLength(2)
  })
})
