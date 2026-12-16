/**
 * Settings-page contribution: the left-nav entry plus its icon.
 *
 * Both registrations wait for `ui-settings` to declare the slots, and both use
 * the same id, so the icon belongs to this page and nothing else.
 */
import type { Context } from '@deepseek-ai/cordis';
/**
 * Register the calculator page in the settings navigation.
 * @param ctx - client plugin context.
 * @returns a disposer removing both registrations.
 */
export declare function registerSettings(ctx: Context): () => void;
