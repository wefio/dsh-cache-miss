import type { Context } from '@deepseek-ai/cordis';
/**
 * Register the card body for this plugin's lifetime.
 * @param ctx - client plugin context.
 * @returns the disposer that unregisters the body.
 */
export declare function registerCompactCardBody(ctx: Context): () => void;
