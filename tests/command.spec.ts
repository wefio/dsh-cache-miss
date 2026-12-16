import { describe, expect, it } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { ACTIVATION_PROMPT } from '../src/activation-prompt'
import {
  ECONOMICS_COMMAND, registerEconomicsCommand, submitEconomicsRequest,
  type CommandAgent, type CommandDefinitionFace, type CommandsFace,
} from '../src/host/command'
import { ECONOMICS_TOOL, mentionsTool, type AgentToolSet } from '../src/host/activation'

/** A registry that records every `set` call. */
function registry() {
  const calls: { agent: unknown; names: readonly string[] }[] = []
  const set: AgentToolSet = { set: (agent, names) => { calls.push({ agent, names }) } }
  return { set, calls }
}

/** A context whose `inject` records the dependency request instead of mounting a fork. */
function runtime() {
  const injected: { dependencies: readonly string[]; callback: (context: unknown) => void }[] = []
  const ctx = {
    inject: (dependencies: readonly string[], callback: (context: unknown) => void) => {
      injected.push({ dependencies, callback })
    },
  }
  return { ctx: ctx as unknown as Context, injected }
}

describe('the economics slash command', () => {
  it('submits the same prompt the calculator copies, and that line names the tool', () => {
    expect(mentionsTool(ACTIVATION_PROMPT)).toBe(true)
    expect(ACTIVATION_PROMPT).toContain(ECONOMICS_TOOL)
  })

  it('adds the tool to the receiving Agent and steers the activation line as a user message', () => {
    const toolSet = registry()
    const steered: unknown[] = []
    const agent: CommandAgent = { steer: message => { steered.push(message) } }
    submitEconomicsRequest(toolSet.set, agent)

    expect(toolSet.calls).toEqual([{ agent, names: [ECONOMICS_TOOL] }])
    expect(steered).toHaveLength(1)
    const message = steered[0] as { role: string; id: string; content: unknown[]; source: unknown }
    expect(message.role).toBe('user')
    expect(message.id).toEqual(expect.any(String))
    expect(message.content).toEqual([{ type: 'text', text: ACTIVATION_PROMPT }])
    expect(message.source).toEqual({ kind: 'user' })
  })

  it('registers once on the optional commands service and handles an invocation', () => {
    const toolSet = registry()
    const { ctx, injected } = runtime()
    registerEconomicsCommand(ctx, toolSet.set)
    expect(injected).toHaveLength(1)
    expect(injected[0]?.dependencies).toEqual(['commands'])

    const definitions: CommandDefinitionFace[] = []
    const commands: CommandsFace = {
      register: (definition) => { definitions.push(definition); return () => {} },
    }
    injected[0]?.callback({ commands })
    expect(definitions).toHaveLength(1)
    const definition = definitions[0]
    expect(definition?.name).toBe(ECONOMICS_COMMAND)
    expect(definition?.description.trim().length).toBeGreaterThan(0)

    const steered: unknown[] = []
    const agent = { steer: (message: unknown) => { steered.push(message) } }
    const result = definition?.handler({ agent })
    expect(result?.kind).toBe('success')
    expect(toolSet.calls).toEqual([{ agent, names: [ECONOMICS_TOOL] }])
    expect(steered).toHaveLength(1)
  })

  it('does nothing when the mounted command context offers no registry', () => {
    const { ctx, injected } = runtime()
    registerEconomicsCommand(ctx, registry().set)
    expect(() => injected[0]?.callback({})).not.toThrow()
  })
})
