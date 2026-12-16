/**
 * Host half: the optional `/economics` slash command.
 *
 * DSH lists commands in the composer without putting their descriptors in a
 * model request, so the command itself costs no prompt tokens. Running it adds
 * `session_economics` to the receiving Agent through the same registry gate
 * the pasted activation line uses, then submits that line as an ordinary user
 * message so the agent reads the ledger in its next step.
 */
import type { Context } from '@deepseek-ai/cordis';
import { type AgentToolSet } from './activation';
/** Slash command name, without the leading slash. */
export declare const ECONOMICS_COMMAND = "economics";
/** What the command handler returns to the composer. */
export interface CommandResultFace {
    readonly kind: 'success' | 'error';
    readonly text?: string;
}
/** The Agent slice the command handler uses. */
export interface CommandAgent {
    steer(message: unknown): void;
}
/** One command registration as the handler sees it. */
export interface CommandDefinitionFace {
    readonly name: string;
    readonly description: string;
    readonly handler: (invocation: {
        readonly agent: CommandAgent;
    }) => CommandResultFace;
}
/** The command registry slice this module uses. */
export interface CommandsFace {
    register(definition: CommandDefinitionFace): () => void;
}
/** Models the tool and the prompt, ready for the next step of this Agent. */
export declare function submitEconomicsRequest(registry: AgentToolSet, agent: CommandAgent): void;
/**
 * Register `/economics` when the composition provides a command registry.
 * @param ctx - host plugin context.
 * @param registry - the registry holding `session_economics`.
 */
export declare function registerEconomicsCommand(ctx: Context, registry: AgentToolSet): void;
