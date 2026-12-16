/**
 * Register into a service that may mount before or after this plugin.
 *
 * Loader entry order decides which of two sibling plugins applies first, so a
 * service this plugin contributes to can be absent at `apply()` time and appear
 * a moment later. Reading it once would then silently disable the contribution;
 * this helper registers now when the service is already there and otherwise
 * waits for it, exactly as a declared injection would.
 */
import type { Context } from '@deepseek-ai/cordis';
/**
 * Register into one service, present or future.
 * @param ctx - plugin context owning the registration.
 * @param name - exact service key.
 * @param register - builds the contribution; returns its disposer.
 * @returns a disposer that cancels the registration or the wait.
 */
export declare function whenService<T>(ctx: Context, name: string, register: (service: T) => () => void): () => void;
