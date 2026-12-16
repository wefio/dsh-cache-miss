/** Host-half entry: the model-facing `session_economics` tool plus the
 * whole-session timeline projection the browser calculator reads. The rest of
 * the plugin (cache-miss line, settings page, economics service) is
 * browser-only. */
import type { Context } from '@deepseek-ai/cordis'
import { registerCompactCard } from './host/compact-card'
import { registerEconomicsTool } from './host/economics'
import { registerTimelineProjection } from './host/projection'

export const name = 'dsh-cache-miss'

/** The host half registers into the global tool registry (`ctx.tools`); the
 * browser half declares its own inject list in `src/client/index.tsx`. */
export const inject = ['tools']

export function apply(ctx: Context): void {
  ctx.effect(() => registerEconomicsTool(ctx), 'cache-miss: session_economics tool')
  ctx.effect(() => registerCompactCard(ctx), 'cache-miss: compaction card kind')
  registerTimelineProjection(ctx)
}
