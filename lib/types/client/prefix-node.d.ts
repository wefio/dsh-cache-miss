import type { ConversationNodeDefinition, ConversationPromptSnapshot, RequestPromptInspection, SystemPromptState } from '@deepseek-ai/dsh-client-ui-conversation/client';
import type { SessionEvent } from '@deepseek-ai/dsh-session/types';
import { type PrefixChange, type ToolMove } from './prefix';
/** What the notice line knows about one Step's request before it renders. */
export interface StepPrefix {
    /** Reader-facing words for what the prefix moved, when it moved at all. */
    readonly change: PrefixChange | undefined;
    /** Catalog transition behind a tool-caused change, when this core exposes one. */
    readonly move: ToolMove | undefined;
    /** Whether the core logged its own tool-registry message for this Step. */
    readonly announced: boolean;
}
/**
 * Read one Step's prefix facts, when any Definition recorded them.
 *
 * @param turn - Turn the Step belongs to.
 * @param step - Step inside that Turn.
 */
export declare function readStepPrefix(turn: number, step: number): StepPrefix | undefined;
/** Canonical prompt interpretation supplied by the uiConversation service. */
export type PromptInspector = (previous: ConversationPromptSnapshot | undefined, event: SessionEvent<'request/header'>, system: unknown) => RequestPromptInspection;
/** System-prompt interpretation supplied by the uiConversation service. */
export type SystemInspector = (previous: SystemPromptState | undefined, event: SessionEvent) => SystemPromptState;
/** Retained request-header state: the canonical prompt this request sent. */
interface HeaderState {
    /** Canonical prompt in force for this request. */
    readonly prompt: ConversationPromptSnapshot;
}
/**
 * Definition retaining the effective system prompt.
 *
 * The header inspector needs the system prompt in force to tell a system change
 * from a tool change, and the core hands out `inspectSystemPrompt` for exactly
 * that interpretation — so this Definition stores the core's own answer rather
 * than rebuilding prompt semantics from raw messages.
 *
 * @param inspect - `uiConversation.inspectSystemPrompt`.
 */
export declare function createSystemPromptDefinition(inspect: SystemInspector): ConversationNodeDefinition<SystemPromptState>;
/**
 * Definition that records how each request changed the prompt prefix.
 *
 * Only the core's classification is kept as words, plus its own catalog diff by
 * name. Naming individual tools is deliberately limited to what no other surface
 * shows: see {@link toolMoveDetail} for the display rule.
 *
 * @param inspect - `uiConversation.inspectRequestPrompt`.
 */
export declare function createPrefixDefinition(inspect: PromptInspector): ConversationNodeDefinition<HeaderState>;
/** One Step a tool-registry message belongs to. */
interface ToolRegistryState {
    readonly turn: number;
    readonly step: number;
}
/**
 * Definition that marks the Steps whose tool catalog change the chat already
 * shows on its own.
 *
 * Cores log a `developer/message` with `source.kind === 'tool-registry'`
 * whenever the catalog's membership changes, and the chat renders it as a
 * "Tool added: …" row. The notice line reads this mark to avoid repeating names
 * that are already one row above — a schema change under an unchanged name emits
 * no such message, which is exactly why it stays the line's own job.
 *
 * The match is keyed by the event's own `turn`/`step` fields rather than by a
 * resolved location: a developer message that arrived outside the loaded window
 * still identifies its Step, and the mark must survive that.
 */
export declare function createToolRegistryDefinition(): ConversationNodeDefinition<ToolRegistryState>;
export {};
