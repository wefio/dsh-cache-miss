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
import type { Context } from '@deepseek-ai/cordis';
/**
 * Register the card kind for this plugin's lifetime.
 * @param ctx - host plugin context.
 * @returns the disposer that unregisters the kind.
 */
export declare function registerCompactCard(ctx: Context): () => void;
