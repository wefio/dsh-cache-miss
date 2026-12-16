/**
 * Host half: making `session_economics` available only after the reader asks.
 *
 * The tool is registered into an `AgentToolRegistry`, which every Agent starts
 * without. Naming the tool in a message adds it to that Agent; the agent loop
 * then records a `tool-addition`, so the tool is declared from that point on and
 * costs nothing in sessions that never ask. Request headers restore the
 * declaration on resume and fork, and Agents created before this plugin loaded
 * are restored once at apply time.
 *
 * `deferLoading` is deliberately not used: it only reaches a model through a
 * route that forwards deferred definitions to its provider, and a pi-ai route
 * drops declarations still waiting for one.
 */
import type { Context } from '@deepseek-ai/cordis';
/** Tool this plugin adds on demand. */
export declare const ECONOMICS_TOOL = "session_economics";
/** The registry slice this module uses. */
export interface AgentToolSet {
    set(agent: unknown, names: readonly string[]): void;
}
/** An Agent as this module reads it. */
export interface AgentLike {
    readonly session?: {
        readonly id?: string;
        readonly requestHeader?: () => unknown;
    };
}
/** The `agents` service slice this module uses. */
export interface AgentsFace {
    list(): Iterable<unknown>;
    get(id: string): unknown;
}
/**
 * Add the tool to one Agent. The Agent still owns its own set: other Agents,
 * including its descendants, keep whatever they had.
 * @param registry - the registry holding the registered tool.
 * @param agent - the Agent whose next request should declare it.
 */
export declare function offerEconomicsTool(registry: AgentToolSet, agent: unknown): void;
/**
 * Readable text of one `session/event` payload.
 * @param event - the event the listener received.
 * @returns the message text, or an empty string for any other event.
 */
export declare function userMessageText(event: unknown): string;
/**
 * Whether a message asks for the tool by name.
 * @param text - user message text.
 * @returns whether the name appears as a standalone word.
 */
export declare function mentionsTool(text: string): boolean;
/**
 * Whether a recorded request header already declares the tool, which is how a
 * resumed or forked Agent keeps it without repeating the request.
 * @param header - `session.requestHeader()`, possibly undefined.
 * @returns whether the declaration is present.
 */
export declare function headerDeclares(header: unknown): boolean;
/**
 * Add the tool to an Agent as soon as a message names it.
 * @param ctx - host plugin context.
 * @param registry - the registry holding the registered tool.
 */
export declare function activateOnDemand(ctx: Context, registry: AgentToolSet): void;
