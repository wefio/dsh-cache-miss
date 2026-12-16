/**
 * Browser half: the `cache-miss` activity in the Session panel.
 *
 * The section lists this session's cache ledger — one head row and one row per
 * cache rebuild — read through the same import the calculator bills, so the
 * panel and the calculator cannot disagree. Data follows the open session: the
 * panel subscribes to the session's retained event source and re-reads after a
 * short debounce, which keeps a streaming turn from issuing one read per event.
 *
 * Both the activity service and the sessions service are read structurally and
 * best-effort: a core without them shows no section and keeps everything else.
 */
import type { Context } from '@deepseek-ai/cordis';
/**
 * Register the ledger section for this plugin's lifetime.
 * @param ctx - client plugin context.
 * @returns the disposer that unregisters the activity.
 */
export declare function registerPanelActivity(ctx: Context): () => void;
