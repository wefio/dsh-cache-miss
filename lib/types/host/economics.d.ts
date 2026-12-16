import type { Context } from '@deepseek-ai/cordis';
/**
 * Register the model-facing economics tool.
 * @param ctx - host plugin context.
 * @param registry - the Agent tool registry that holds it; Agents see it only
 *   once `activation.ts` adds it to them.
 * @returns the disposer that unregisters the tool.
 */
export declare function registerEconomicsTool(ctx: Context, registry: {
    register(tool: unknown): () => void;
}): () => void;
