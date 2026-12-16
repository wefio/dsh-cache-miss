/** Host-half entry: the model-facing `session_economics` tool plus the
 * whole-session timeline projection the browser calculator reads. The rest of
 * the plugin (cache-miss line, settings page, economics service) is
 * browser-only. */
import type { Context } from '@deepseek-ai/cordis'
import { AgentToolRegistry } from '@deepseek-ai/dsh-tools/pipeline'
import { activateOnDemand } from './host/activation'
import { registerEconomicsCommand } from './host/command'
import { registerCompactCard } from './host/compact-card'
import { registerEconomicsTool } from './host/economics'
import { registerTimelineProjection } from './host/projection'

export const name = 'dsh-cache-miss'

/** The host half registers into a tool registry it includes with `ctx.tools`,
 * and reads `agents` to add the economics tool to one Agent on demand; the
 * browser half declares its own inject list in `src/client/index.tsx`. */
export const inject = ['tools', 'agents']

export function apply(ctx: Context): void {
  // Every Agent starts without the economics tool; naming it in a message adds
  // it to that Agent. Including the registry after registration lets a name
  // conflict fail this plugin at load instead of at the first call.
  const registry = new AgentToolRegistry()
  ctx.effect(() => registerEconomicsTool(ctx, registry), 'cache-miss: session_economics tool')
  ctx.effect(() => ctx.tools.include(registry), 'cache-miss: include the Agent tool registry')
  activateOnDemand(ctx, registry)
  registerEconomicsCommand(ctx, registry)
  ctx.effect(() => registerCompactCard(ctx), 'cache-miss: compaction card kind')
  registerTimelineProjection(ctx)
}
