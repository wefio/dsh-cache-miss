/**
 * Host half: the `cache-miss-compact` action kind.
 *
 * The card offers the one decision this plugin can record — "simulate first,
 * then compact" — and nothing else: accepting it writes a decision into the
 * session log, which the next request reports back to the model. The card
 * itself never compacts; compaction stays the reader's own `/compact`.
 *
 * The `actionCards` service is read structurally and best-effort: a core
 * without it simply has no cards, and the rest of the plugin is unaffected.
 */
import type { Context } from '@deepseek-ai/cordis'
import { COMPACT_CARD_ACTION, COMPACT_CARD_CONFIRMED, parseCompactCardDetails } from '../compact-card'
import { whenService } from '../when-service'

/** A card proposal as the service passes it to the kind. */
interface Proposal {
  readonly cardId: string
  readonly action: string
  readonly details: Readonly<Record<string, unknown>>
}

/** A recorded decision; the service reports it on the next request. */
interface Decision {
  readonly cardId: string
  readonly action: string
  readonly phase: string
  readonly data?: Readonly<Record<string, unknown>>
}

/** What a kind handler answers. */
type Result =
  | { readonly status: 'accepted' }
  | { readonly status: 'settled'; readonly decision: Decision }
  | { readonly status: 'refused'; readonly reason: string }

/** The slice of the service this kind uses. */
interface CardService {
  register(kind: unknown): () => void
  record(agent: unknown, decision: Decision): void
}

/** Card fields the status notice replays to the model. */
const STATUS_FIELDS = ['requests', 'misses', 'missTokens', 'cost', 'saved'] as const

/**
 * Register the card kind for this plugin's lifetime.
 * @param ctx - host plugin context.
 * @returns the disposer that unregisters the kind.
 */
export function registerCompactCard(ctx: Context): () => void {
  return whenService<CardService>(ctx, 'actionCards', service => {
    const kind = {
    action: COMPACT_CARD_ACTION,
    // The service validates details with `safeParse` before every action; the
    // parsed value is what the handler receives.
    details: {
      safeParse(value: unknown):
        | { success: true; data: NonNullable<ReturnType<typeof parseCompactCardDetails>> }
        | { success: false } {
        const data = parseCompactCardDetails(value)
        return data === null ? { success: false } : { success: true, data }
      },
    },
    verbs: { confirm: {} },
    openPhases: ['offered'],
    statusGuidance:
      'The user accepted the cache-miss compaction card: treat it as permission to compact, not as a completed '
      + 'compaction, and state the numbers they saw.',
    statusFields: STATUS_FIELDS,
    /**
     * Record the reader's acceptance. Nothing else runs: compaction stays the
     * reader's own `/compact`, and the card exists to make the numbers visible
     * before that decision.
     */
    async act(agent: unknown, proposal: Proposal, verb: string): Promise<Result> {
      if (verb !== 'confirm') return { status: 'refused', reason: 'unavailable' }
      const decision: Decision = {
        cardId: proposal.cardId,
        action: COMPACT_CARD_ACTION,
        phase: COMPACT_CARD_CONFIRMED,
        data: proposal.details,
      }
      service.record(agent, decision)
      return { status: 'settled', decision }
    },
    }
    try {
      return service.register(kind)
    } catch (error) {
      console.warn('[dsh-cache-miss] failed to register the compaction card kind', error)
      return () => {}
    }
  })
}
