import type { Context } from '@deepseek-ai/cordis';
/**
 * Services required by the cache-miss browser half.
 *
 * Only `slots` is a hard dependency (always present on the web surface). The
 * conversation-node registry — where a node Definition is registered — is
 * core-owned and its service key has changed across core versions (this core
 * exposes `ctx.uiConversation.events`; legacy `ctx.conversationEvents` still
 * exists on other cores). It is resolved structurally with `ctx.get` instead
 * of being injected or read as a property: a loader entry is a sibling of the
 * core entry that provides the service, so property access without `inject`
 * throws `cannot get property "<name>" without inject` and would fail apply —
 * not degrade. `ctx.get` reads the global service store and returns
 * `undefined` when absent, so a missing or renamed registry disables only the
 * cache-miss lines, never pending or boot failure.
 */
export declare const inject: string[];
/** Register the cache-miss Definition (best-effort) and its keyed chat-node renderer. */
export declare function apply(ctx: Context): void;
