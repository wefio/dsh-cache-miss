/**
 * Settings-page contribution: the left-nav entry plus its icon.
 *
 * Both registrations wait for `ui-settings` to declare the slots, and both use
 * the same id, so the icon belongs to this page and nothing else.
 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import { CalculatorPage } from './Calculator'

/** Navigation identity shared by the page and its icon. */
const SECTION_ID = 'cache-miss-economics'

/** Left-nav glyph: three ascending bars, matching the page's growth chart. */
function EconomicsIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <rect x="2" y="9" width="3" height="5" rx="0.6" />
      <rect x="6.5" y="6" width="3" height="8" rx="0.6" />
      <rect x="11" y="2" width="3" height="12" rx="0.6" />
    </svg>
  )
}

/**
 * Register the calculator page in the settings navigation.
 * @param ctx - client plugin context.
 * @returns a disposer removing both registrations.
 */
export function registerSettings(ctx: Context): () => void {
  const offPage = ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section',
    id: SECTION_ID,
    // After the built-in rows and before the beta features at 100.
    order: 60,
    label: () => '上下文费用计算器',
  }, (props: { close: () => void }) => <CalculatorPage ctx={ctx} close={props.close} />))
  const offIcon = ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
    name: 'settings.section.icon',
    id: SECTION_ID,
  }, EconomicsIcon))
  return () => {
    offPage()
    offIcon()
  }
}
