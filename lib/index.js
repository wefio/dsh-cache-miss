import { AgentToolRegistry } from "@deepseek-ai/dsh-tools/pipeline";
import { createUserMessage } from "@deepseek-ai/dsh-llm";
import { defineTool } from "@deepseek-ai/dsh-tools";
//#region src/host/activation.ts
/** Tool this plugin adds on demand. */
const ECONOMICS_TOOL = "session_economics";
/**
* Add the tool to one Agent. The Agent still owns its own set: other Agents,
* including its descendants, keep whatever they had.
* @param registry - the registry holding the registered tool.
* @param agent - the Agent whose next request should declare it.
*/
function offerEconomicsTool(registry, agent) {
	try {
		registry.set(agent, [ECONOMICS_TOOL]);
	} catch (error) {
		console.warn("[dsh-cache-miss] could not add session_economics to an Agent", error);
	}
}
/** Text blocks of a user message, in order. */
function textOfContent(content) {
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";
	const parts = [];
	for (const block of content) {
		if (typeof block !== "object" || block === null) continue;
		const record = block;
		if (record.type === "text" && typeof record.text === "string") parts.push(record.text);
	}
	return parts.join("\n");
}
/**
* Readable text of one `session/event` payload.
* @param event - the event the listener received.
* @returns the message text, or an empty string for any other event.
*/
function userMessageText(event) {
	if (typeof event !== "object" || event === null) return "";
	const record = event;
	if (record.type !== "user/message") return "";
	if (typeof record.data !== "object" || record.data === null) return "";
	return textOfContent(record.data.content);
}
/**
* Whether a message asks for the tool by name.
* @param text - user message text.
* @returns whether the name appears as a standalone word.
*/
function mentionsTool(text) {
	return new RegExp(`(^|[^A-Za-z0-9_])${ECONOMICS_TOOL}($|[^A-Za-z0-9_])`).test(text);
}
/**
* Whether a recorded request header already declares the tool, which is how a
* resumed or forked Agent keeps it without repeating the request.
* @param header - `session.requestHeader()`, possibly undefined.
* @returns whether the declaration is present.
*/
function headerDeclares(header) {
	if (typeof header !== "object" || header === null) return false;
	const tools = header.tools;
	if (!Array.isArray(tools)) return false;
	return tools.some((tool) => {
		if (typeof tool !== "object" || tool === null) return false;
		return tool.name === ECONOMICS_TOOL;
	});
}
/** Session id of the `session/event` payload, when it carries one. */
function sessionIdOf$1(session) {
	if (typeof session !== "object" || session === null) return void 0;
	const id = session.id;
	return typeof id === "string" ? id : void 0;
}
/**
* Add the tool to an Agent as soon as a message names it.
* @param ctx - host plugin context.
* @param registry - the registry holding the registered tool.
*/
function activateOnDemand(ctx, registry) {
	const agents = ctx.get("agents");
	if (agents === void 0) {
		console.warn("[dsh-cache-miss] agents service absent; session_economics stays unregistered for every Agent");
		return;
	}
	const events = ctx;
	const add = (agent) => {
		offerEconomicsTool(registry, agent);
	};
	events.on("session/event", (...args) => {
		const [session, event] = args;
		if (!mentionsTool(userMessageText(event))) return;
		const id = sessionIdOf$1(session);
		if (id === void 0) return;
		const agent = agents.get(id);
		if (agent !== void 0) add(agent);
	});
	events.on("agent/created", (...args) => {
		const agent = args[0]?.agent;
		if (agent !== void 0 && headerDeclares(agent.session?.requestHeader?.())) add(agent);
	});
	for (const candidate of agents.list()) {
		const agent = candidate;
		if (headerDeclares(agent.session?.requestHeader?.())) add(agent);
	}
}
//#endregion
//#region src/activation-prompt.ts
/**
* The one-shot line a reader sends to load `session_economics` into a session.
* It is also the line `/economics` submits, so the calculator page's copy
* button and the slash command ask for exactly the same thing.
*/
const ACTIVATION_PROMPT = "用 session_economics 工具读取本会话的真实缓存经济数据，把返回的统计复述一遍即可，不用额外分析。";
//#endregion
//#region src/host/command.ts
/** Slash command name, without the leading slash. */
const ECONOMICS_COMMAND = "economics";
/** Models the tool and the prompt, ready for the next step of this Agent. */
function submitEconomicsRequest(registry, agent) {
	offerEconomicsTool(registry, agent);
	agent.steer(createUserMessage({
		content: [{
			type: "text",
			text: ACTIVATION_PROMPT
		}],
		source: { kind: "user" }
	}));
}
/**
* Register `/economics` when the composition provides a command registry.
* @param ctx - host plugin context.
* @param registry - the registry holding `session_economics`.
*/
function registerEconomicsCommand(ctx, registry) {
	ctx.inject(["commands"], (commandCtx) => {
		const commands = commandCtx.commands;
		if (commands === void 0) return;
		commands.register({
			name: ECONOMICS_COMMAND,
			description: "让 agent 用 session_economics 读取本会话的缓存经济数据",
			handler: ({ agent }) => {
				submitEconomicsRequest(registry, agent);
				return {
					kind: "success",
					text: `已把 ${ECONOMICS_TOOL} 加给本会话，并让 agent 读取缓存经济数据。`
				};
			}
		});
	});
}
//#endregion
//#region src/compact-card.ts
/**
* Shared model of the "simulate before compacting" action card.
*
* The Host half registers the card kind and the browser half renders its body,
* so both sides parse `details` with this one function: the card the model
* offered and the card the frame renders therefore agree on every field. The
* numbers come from the same whole-session timeline the calculator and the
* `session_economics` tool read.
*/
/** Value of the card's `action` field, matched by both halves. */
const COMPACT_CARD_ACTION = "cache-miss-compact";
/** The recorded phase after the reader accepts the card. */
const COMPACT_CARD_CONFIRMED = "confirmed";
/** A non-negative finite count, or undefined. */
function countOf$1(value) {
	return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : void 0;
}
/**
* Parse one card's `details`.
* @param value - the card's `details` as the log carried them.
* @returns the validated details, or null when a required count is missing.
*/
function parseCompactCardDetails(value) {
	if (typeof value !== "object" || value === null) return null;
	const record = value;
	const requests = countOf$1(record["requests"]);
	const misses = countOf$1(record["misses"]);
	const inputTokens = countOf$1(record["inputTokens"]);
	const missTokens = countOf$1(record["missTokens"]);
	if (requests === void 0 || misses === void 0 || inputTokens === void 0 || missTokens === void 0) return null;
	const cost = countOf$1(record["cost"]) ?? null;
	const saved = countOf$1(record["saved"]) ?? null;
	const note = typeof record["note"] === "string" && record["note"] !== "" ? record["note"] : void 0;
	return {
		requests,
		misses,
		inputTokens,
		missTokens,
		cost,
		saved,
		...note === void 0 ? {} : { note }
	};
}
/**
* Render the fenced block that offers the card.
* @param details - numbers the offer carries.
* @param title - card title.
* @param brief - one sentence describing what accepting does.
* @returns the block, ready to append to an answer.
*/
function compactCardBlock(details, title = "先模拟再压缩", brief = "接受后把「压缩前先算这笔账」记进会话；不执行任何压缩动作。") {
	return [
		"```action-card",
		JSON.stringify({
			action: COMPACT_CARD_ACTION,
			title,
			brief,
			details
		}),
		"```"
	].join("\n");
}
//#endregion
//#region src/when-service.ts
/**
* Register into one service, present or future.
* @param ctx - plugin context owning the registration.
* @param name - exact service key.
* @param register - builds the contribution; returns its disposer.
* @returns a disposer that cancels the registration or the wait.
*/
function whenService(ctx, name, register) {
	const present = ctx.get(name);
	if (present !== void 0) return ctx.effect(() => register(present), `cache-miss: ${name}`);
	const injectable = ctx;
	if (typeof injectable.inject !== "function") {
		console.warn(`[dsh-cache-miss] service "${name}" is absent and cannot be awaited; that half stays disabled`);
		return () => {};
	}
	try {
		injectable.inject([name], (scope) => {
			const service = scope.get(name);
			if (service === void 0) return;
			scope.effect(() => register(service), `cache-miss: ${name}`);
		});
	} catch (error) {
		console.warn(`[dsh-cache-miss] failed to wait for service "${name}"`, error);
		return () => {};
	}
	return () => {};
}
//#endregion
//#region src/host/compact-card.ts
/** Card fields the status notice replays to the model. */
const STATUS_FIELDS = [
	"requests",
	"misses",
	"missTokens",
	"cost",
	"saved"
];
/**
* Register the card kind for this plugin's lifetime.
* @param ctx - host plugin context.
* @returns the disposer that unregisters the kind.
*/
function registerCompactCard(ctx) {
	return whenService(ctx, "actionCards", (service) => {
		const kind = {
			action: COMPACT_CARD_ACTION,
			details: { safeParse(value) {
				const data = parseCompactCardDetails(value);
				return data === null ? { success: false } : {
					success: true,
					data
				};
			} },
			verbs: { confirm: {} },
			openPhases: ["offered"],
			statusGuidance: "The user accepted the cache-miss compaction card: treat it as permission to compact, not as a completed compaction, and state the numbers they saw.",
			statusFields: STATUS_FIELDS,
			/**
			* Record the reader's acceptance. Nothing else runs: compaction stays the
			* reader's own `/compact`, and the card exists to make the numbers visible
			* before that decision.
			*/
			async act(agent, proposal, verb) {
				if (verb !== "confirm") return {
					status: "refused",
					reason: "unavailable"
				};
				const decision = {
					cardId: proposal.cardId,
					action: COMPACT_CARD_ACTION,
					phase: COMPACT_CARD_CONFIRMED,
					data: proposal.details
				};
				service.record(agent, decision);
				return {
					status: "settled",
					decision
				};
			}
		};
		try {
			return service.register(kind);
		} catch (error) {
			console.warn("[dsh-cache-miss] failed to register the compaction card kind", error);
			return () => {};
		}
	});
}
//#endregion
//#region src/economics-text.ts
/** Compact thousands separator for the data block. */
const num = (value) => value.toLocaleString("en-US");
const DEFAULT_QUESTION = [
	"请基于以上真实数据回答：",
	"1. 未命中集中在哪几类请求？与重建点的关系是什么？",
	"2. 每次重建分别发生在什么操作之后？哪些操作触发的重建占了未命中的大头？",
	"3. 给出命中/未命中的费用占比，以及费用结构里占比最高、最值得注意的 1–3 处。"
].join("\n");
/**
* Render one economics snapshot as the LLM-ready text.
* @param snapshot - the aggregated session economics.
* @param options - question and elision settings.
* @returns the full prompt text.
*/
function renderEconomics(snapshot, options = {}) {
	const maxLines = Math.max(10, options.maxLines ?? 400);
	const lines = [];
	const compactions = snapshot.compactions ?? [];
	const sum = (rows, field) => rows.reduce((total, request) => total + request[field], 0);
	const totalT = sum(snapshot.requests, "inputTokens") + sum(compactions, "inputTokens");
	const totalU = sum(snapshot.requests, "missTokens") + sum(compactions, "missTokens");
	const totalO = sum(snapshot.requests, "outputTokens") + sum(compactions, "outputTokens");
	const unmetered = snapshot.unmeteredCompactions ?? 0;
	lines.push(`[cache-miss 会话经济数据] 《${snapshot.title}》（session ${snapshot.sessionId.slice(0, 8)}）`);
	lines.push(`共 ${snapshot.requests.length} 次对话请求` + (compactions.length > 0 ? `，另有 ${compactions.length} 次压缩摘要调用（均计费，token 已计入合计）` : "") + (unmetered > 0 ? `，另有 ${unmetered} 次压缩摘要调用未上报 usage（未计入）` : "") + `；前缀重建 ${snapshot.rebuilds.length} 次（阈值识别的事件分类，不是精确周期边界）；口径：T=完整输入 token（命中+未命中），U=未命中（含缓存写入），O=输出 token。` + (snapshot.hasMore ? " 注意：仅统计已载入的事件窗口，更早请求未计入。" : "") + (snapshot.contextWindow === null ? "" : ` 上下文窗口 L=${num(snapshot.contextWindow)}。`));
	if (snapshot.segments.length > 0) {
		lines.push("模型段（连续同模型的请求算一段）：");
		for (const segment of snapshot.segments) {
			const slice = snapshot.requests.slice(segment.from, segment.to + 1);
			const sumT = slice.reduce((sum, request) => sum + request.inputTokens, 0);
			const sumU = slice.reduce((sum, request) => sum + request.missTokens, 0);
			const sumO = slice.reduce((sum, request) => sum + request.outputTokens, 0);
			const name = segment.model === "" ? segment.provider : segment.model;
			lines.push(`- #${segment.from + 1}-${segment.to + 1} ${name}：${segment.requests} 次，ΣT=${num(sumT)}，ΣU=${num(sumU)}，ΣO=${num(sumO)}`);
		}
	}
	lines.push("每请求（序号 T/U/O 模型）：");
	const count = snapshot.requests.length;
	const keep = count > maxLines ? maxLines / 2 : count;
	const emit = (index) => {
		const request = snapshot.requests[index];
		if (request === void 0) return;
		const name = request.model === "" ? request.provider : request.model;
		lines.push(`${index + 1} ${num(request.inputTokens)}/${num(request.missTokens)}/${num(request.outputTokens)} ${name}`);
	};
	for (let index = 0; index < keep; index += 1) emit(index);
	if (count > maxLines) {
		lines.push(`…（中间省略 ${num(count - maxLines)} 行）…`);
		for (let index = count - keep; index < count; index += 1) emit(index);
	}
	if (compactions.length > 0) {
		lines.push("压缩摘要调用（单独的计费调用，不进入对话模型段、重建点或缓存周期）：");
		compactions.forEach((call, index) => {
			const name = call.model === "" ? call.provider : call.model;
			lines.push(`摘要${index + 1} ${num(call.inputTokens)}/${num(call.missTokens)}/${num(call.outputTokens)} ${name}`);
		});
	}
	if (snapshot.rebuilds.length > 0) lines.push(`重建点（未命中 ≥ 输入 50% 的对话请求序号；事件分类阈值，不是精确周期边界）：${snapshot.rebuilds.map((index) => index + 1).join(", ")}`);
	lines.push((compactions.length > 0 ? `合计（含 ${compactions.length} 次压缩摘要调用）：` : "合计：") + `ΣT=${num(totalT)}，ΣU=${num(totalU)}，ΣO=${num(totalO)}`);
	lines.push("");
	lines.push(options.question ?? DEFAULT_QUESTION);
	return lines.join("\n");
}
const isRecord$1 = (value) => typeof value === "object" && value !== null;
const count = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : void 0;
/**
* Walk raw session events into the economics snapshot inputs.
*
* Works on both halves' event dialects: an `assistant/message` with a cache
* price counts, its model comes from the preceding `request/context` (falling
* back to the message's own source), and a request whose usage lacks a cache
* read count is skipped rather than guessed.
*
* The walk is the batch form of {@link createEconomicsFold}: one transition
* shared by the client's window read and the host's whole-session projection,
* so both calibers aggregate by one rule.
* @param events - raw session events in log order.
* @returns the aggregated requests, segments, rebuilds and window.
*/
function walkEconomics(events) {
	const fold = createEconomicsFold();
	for (const event of events) fold.apply(event);
	return fold.result();
}
/** The empty fold state for a log with no counted events yet. */
const ECONOMICS_FOLD_INIT = {
	requests: [],
	compactions: [],
	unmeteredCompactions: 0,
	provider: "",
	model: "",
	contextWindow: null,
	skipped: 0,
	stepStarts: 0,
	interrupted: 0
};
/**
* The one transition every consumer shares: previous state + one committed
* event → next state. An uninteresting event returns the same state reference,
* so the session projection's drive can suppress no-op publication by `Object.is`.
* @param state - the state covering all prior events.
* @param event - the next committed session event.
* @returns the next state (same reference when the event changes nothing).
*/
function applyEconomicsEvent(state, event) {
	if (!isRecord$1(event)) return state;
	const type = event["type"];
	const data = event["data"];
	if (type === "request/context" && isRecord$1(data)) {
		const recorded = count(data["contextWindow"]);
		const contextWindow = recorded !== void 0 && recorded > 0 ? recorded : state.contextWindow;
		const provider = typeof data["provider"] === "string" ? data["provider"] : state.provider;
		const model = typeof data["model"] === "string" ? data["model"] : state.model;
		if (contextWindow === state.contextWindow && provider === state.provider && model === state.model) return state;
		return {
			...state,
			contextWindow,
			provider,
			model
		};
	}
	if (type === "step/start") return {
		...state,
		stepStarts: state.stepStarts + 1
	};
	if (type === "step/end" || type === "turn/end") return state;
	if (type === "compaction/summary") {
		if (!isRecord$1(data)) return {
			...state,
			unmeteredCompactions: state.unmeteredCompactions + 1
		};
		const usage = isRecord$1(data["usage"]) ? data["usage"] : void 0;
		if (usage === void 0) return {
			...state,
			unmeteredCompactions: state.unmeteredCompactions + 1
		};
		const provider = typeof data["provider"] === "string" ? data["provider"] : "";
		const model = typeof data["model"] === "string" ? data["model"] : "";
		const unmetered = {
			...state,
			unmeteredCompactions: state.unmeteredCompactions + 1
		};
		const input = count(usage["inputTokens"]) ?? 0;
		const writes = count(usage["cacheWriteTokens"]) ?? 0;
		const outputTokens = count(usage["outputTokens"]) ?? 0;
		const cacheRead = count(usage["cacheReadTokens"]);
		if (cacheRead === void 0) {
			if (input + writes <= 0) return unmetered;
			return {
				...state,
				compactions: [...state.compactions, {
					inputTokens: input,
					missTokens: input + writes,
					outputTokens,
					provider,
					model,
					cacheUnconfirmed: true
				}]
			};
		}
		const total = input + cacheRead + writes;
		if (total <= 0) return unmetered;
		return {
			...state,
			compactions: [...state.compactions, {
				inputTokens: total,
				missTokens: input + writes,
				outputTokens,
				provider,
				model
			}]
		};
	}
	if (type !== "assistant/message" || !isRecord$1(data)) return state;
	const usage = isRecord$1(data["usage"]) ? data["usage"] : void 0;
	if (usage === void 0) return {
		...state,
		skipped: state.skipped + 1
	};
	const input = count(usage["inputTokens"]) ?? 0;
	const writes = count(usage["cacheWriteTokens"]) ?? 0;
	const outputTokens = count(usage["outputTokens"]) ?? 0;
	const cacheRead = count(usage["cacheReadTokens"]);
	if (cacheRead === void 0) {
		if (input + writes <= 0) return {
			...state,
			skipped: state.skipped + 1
		};
		const source = isRecord$1(data["message"]) ? data["message"]["source"] : void 0;
		const messageModel = isRecord$1(source) && typeof source["model"] === "string" ? source["model"] : "";
		const messageProvider = isRecord$1(source) && typeof source["provider"] === "string" ? source["provider"] : "";
		return {
			...state,
			requests: [...state.requests, {
				inputTokens: input,
				missTokens: input + writes,
				outputTokens,
				provider: messageProvider === "" ? state.provider : messageProvider,
				model: messageModel === "" ? state.model : messageModel,
				...state.contextWindow === null ? {} : { contextWindow: state.contextWindow },
				cacheUnconfirmed: true
			}]
		};
	}
	const total = input + cacheRead + writes;
	if (total <= 0) return {
		...state,
		skipped: state.skipped + 1
	};
	const source = isRecord$1(data["message"]) ? data["message"]["source"] : void 0;
	const messageModel = isRecord$1(source) && typeof source["model"] === "string" ? source["model"] : "";
	const messageProvider = isRecord$1(source) && typeof source["provider"] === "string" ? source["provider"] : "";
	return {
		...state,
		requests: [...state.requests, {
			inputTokens: total,
			missTokens: input + writes,
			outputTokens,
			provider: messageProvider === "" ? state.provider : messageProvider,
			model: messageModel === "" ? state.model : messageModel,
			...state.contextWindow === null ? {} : { contextWindow: state.contextWindow }
		}]
	};
}
/**
* The stateful form of {@link applyEconomicsEvent} for a plain loop.
* @returns a fold whose `apply` advances the state and `result` reads it out.
*/
function createEconomicsFold() {
	let state = ECONOMICS_FOLD_INIT;
	return {
		apply(event) {
			state = applyEconomicsEvent(state, event);
		},
		result() {
			return {
				requests: state.requests,
				compactions: state.compactions,
				unmeteredCompactions: state.unmeteredCompactions,
				segments: economicsSegmentsOf(state.requests),
				rebuilds: economicsRebuildsOf(state.requests),
				contextWindow: state.contextWindow,
				skipped: state.skipped,
				stepStarts: state.stepStarts,
				interrupted: state.interrupted
			};
		}
	};
}
/**
* Contiguous same-model runs of one request list, in order.
* @param requests - priced requests in log order.
*/
function economicsSegmentsOf(requests) {
	const segments = [];
	let current = null;
	const flush = (end) => {
		if (current === null) return;
		segments.push({
			provider: current.provider,
			model: current.model,
			from: current.from,
			to: end,
			requests: end - current.from + 1
		});
	};
	for (let index = 0; index < requests.length; index += 1) {
		const request = requests[index];
		if (request === void 0) continue;
		const key = `${request.provider}/${request.model}`;
		const currentKey = current === null ? null : `${current.provider}/${current.model}`;
		if (current === null || currentKey !== key) {
			flush(index - 1);
			current = {
				provider: request.provider,
				model: request.model,
				from: index
			};
		}
	}
	flush(requests.length - 1);
	return segments;
}
/**
* Conversation-request indexes whose miss covered at least half the prompt, in
* log order. This is a descriptive event-classification threshold, not an exact
* mathematical boundary between cache periods.
* @param requests - priced requests in log order.
*/
function economicsRebuildsOf(requests) {
	const rebuilds = [];
	for (let index = 1; index < requests.length; index += 1) {
		const request = requests[index];
		if (request === void 0) continue;
		if (request.inputTokens > 0 && request.missTokens / request.inputTokens >= .5) rebuilds.push(index);
	}
	return rebuilds;
}
//#endregion
//#region src/host/projection.ts
/** The projection key the client reads the timeline under. */
const TIMELINE_KEY = "cache-miss.timeline";
const isRecord = (value) => typeof value === "object" && value !== null;
const countOf = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : void 0;
/** A step or turn boundary closing the current step's span. */
const isStepBoundary = (event) => {
	if (!isRecord(event)) return false;
	return event["type"] === "step/end" || event["type"] === "turn/end";
};
/**
* Count one interrupted step when the step that just closed produced no
* priced request since the previous boundary. The fold state cannot carry
* per-step bookkeeping (the shared transition is context-free), so the count
* derives from the step ledger kept in the host wrapper's own registry.
*/
const interruptedOf = (state, event) => {
	const boundary = isRecord(event) && isRecord(event["data"]) ? event["data"] : {};
	const turn = typeof boundary["turn"] === "number" ? boundary["turn"] : null;
	const step = typeof boundary["step"] === "number" ? boundary["step"] : null;
	const key = turn === null ? "turn" : `t${turn}s${step}`;
	const opened = stepRequests.get(key);
	stepRequests.delete(key);
	return opened !== void 0 && opened === state.requests.length ? state.interrupted + 1 : state.interrupted;
};
/** Per-step request-count ledger, filled at step/start, read at step/end. */
const stepRequests = /* @__PURE__ */ new Map();
/** Record the request count when a step opens, for the interrupted check. */
function noteStepOpen(state, event) {
	const data = isRecord(event) && isRecord(event["data"]) ? event["data"] : {};
	const turn = typeof data["turn"] === "number" ? data["turn"] : null;
	const step = typeof data["step"] === "number" ? data["step"] : null;
	const key = turn === null ? "turn" : `t${turn}s${step}`;
	stepRequests.set(key, state.requests.length);
	return state;
}
/** Parse one persisted request row; a mismatch throws so the cache row is discarded. */
function parseRequest(value) {
	if (!isRecord(value)) throw new Error("cache-miss timeline state: request row is not an object");
	const inputTokens = countOf(value["inputTokens"]);
	const missTokens = countOf(value["missTokens"]);
	const outputTokens = countOf(value["outputTokens"]);
	if (inputTokens === void 0 || missTokens === void 0 || outputTokens === void 0) throw new Error("cache-miss timeline state: request row misses token counts");
	const provider = typeof value["provider"] === "string" ? value["provider"] : "";
	const model = typeof value["model"] === "string" ? value["model"] : "";
	const contextWindow = countOf(value["contextWindow"]);
	return {
		inputTokens,
		missTokens,
		outputTokens,
		provider,
		model,
		...contextWindow === void 0 ? {} : { contextWindow },
		...value["cacheUnconfirmed"] === true ? { cacheUnconfirmed: true } : {}
	};
}
/** Parse the persisted fold state; a mismatch throws so the fold restarts at seq 0. */
function parseState(value) {
	if (!isRecord(value) || !Array.isArray(value["requests"])) throw new Error("cache-miss timeline state: not a fold state");
	return {
		requests: value["requests"].map(parseRequest),
		compactions: Array.isArray(value["compactions"]) ? value["compactions"].map(parseRequest) : [],
		unmeteredCompactions: countOf(value["unmeteredCompactions"]) ?? 0,
		provider: typeof value["provider"] === "string" ? value["provider"] : "",
		model: typeof value["model"] === "string" ? value["model"] : "",
		contextWindow: countOf(value["contextWindow"]) ?? null,
		skipped: countOf(value["skipped"]) ?? 0,
		stepStarts: countOf(value["stepStarts"]) ?? 0,
		interrupted: countOf(value["interrupted"]) ?? 0
	};
}
/** Parse one client timeline value; a mismatch throws so the read fails loud. */
function parseTimeline(value) {
	if (!isRecord(value) || !Array.isArray(value["requests"])) throw new Error("cache-miss timeline value: not a timeline");
	return {
		requests: value["requests"].map(parseRequest),
		compactions: Array.isArray(value["compactions"]) ? value["compactions"].map(parseRequest) : [],
		unmeteredCompactions: countOf(value["unmeteredCompactions"]) ?? 0,
		skipped: countOf(value["skipped"]) ?? 0,
		stepStarts: countOf(value["stepStarts"]) ?? 0,
		interrupted: countOf(value["interrupted"]) ?? 0
	};
}
/**
* Register the timeline projection under the plugin fiber.
* @param ctx - host plugin context carrying `sessionProjections` (optional read).
* @returns the disposer the registration effect owns.
*/
function registerTimelineProjection(ctx) {
	const registry = ctx.get("sessionProjections");
	if (registry === void 0) {
		console.warn("[dsh-cache-miss] sessionProjections absent; the calculator keeps its window walk only");
		return () => {};
	}
	let handle;
	let released = false;
	const ready = registry.register({
		key: TIMELINE_KEY,
		stateVersion: 5,
		stateSchema: { parse: parseState },
		init: () => ECONOMICS_FOLD_INIT,
		apply: (state, event) => {
			if (isRecord(event) && event["type"] === "step/start") return { ...applyEconomicsEvent(noteStepOpen(state, event), event) };
			if (isStepBoundary(event)) {
				const next = applyEconomicsEvent(state, event);
				const counted = interruptedOf(next, event);
				return counted === next.interrupted ? next : {
					...next,
					interrupted: counted
				};
			}
			return applyEconomicsEvent(state, event);
		},
		wire: {
			viewSchema: { parse: parseTimeline },
			view: (state) => ({
				requests: state.requests,
				compactions: state.compactions,
				unmeteredCompactions: state.unmeteredCompactions,
				skipped: state.skipped,
				stepStarts: state.stepStarts,
				interrupted: state.interrupted
			}),
			summary: false
		}
	});
	ready.then((registration) => {
		if (released) registration.dispose();
		else handle = registration;
	}, (error) => {
		console.warn("[dsh-cache-miss] timeline projection registration failed", error);
	});
	ctx.effect(() => () => {
		released = true;
		if (handle !== void 0) handle.dispose();
	}, "cache-miss: timeline projection");
	timelineReady = ready;
	return () => {};
}
/** The awaited timeline registration, set by registerTimelineProjection. */
let timelineReady;
/**
* Read one session's whole-log economics through the timeline projection —
* the same value the client calculator reads over the wire, so the tool's
* numbers and the page's agree by construction.
* @param ctx - host plugin context.
* @param session - the live session to read.
* @returns the timeline value, or null when the projection is not registered.
*/
async function readTimeline(ctx, session) {
	if (timelineReady === void 0) return null;
	return (await timelineReady).stateOf(session);
}
//#endregion
//#region src/host/economics.ts
/**
* Host half: the `session_economics` tool.
*
* The model calls it when the user asks about context cost or cache efficiency,
* and it reads the whole-log timeline projection — the same value the client
* calculator reads over the wire, computed with the identical fold, so the
* tool's numbers and the page's agree by construction. The legacy
* `sessionQuery` walk remains as the fallback when the projection is absent.
*/
/** The calling agent's session id, or undefined outside an agent run. */
function sessionIdOf(exec) {
	return exec.agent?.session?.id;
}
/**
* Register the model-facing economics tool.
* @param ctx - host plugin context.
* @param registry - the Agent tool registry that holds it; Agents see it only
*   once `activation.ts` adds it to them.
* @returns the disposer that unregisters the tool.
*/
function registerEconomicsTool(ctx, registry) {
	const tool = defineTool({
		name: "session_economics",
		description: "Read this session's real cache economics from the session log: per-request input/miss/output tokens, cache-rebuild points (requests whose prompt missed ≥50%), per-model segments, totals, and the context window. Call it when the user asks about context cost, cache efficiency, token billing, or before/after a compaction decision. Defaults to the current session; pass sessionId to compare another one.",
		parameters: { sessionId: {
			type: "string",
			description: "Session to analyze; defaults to the calling session."
		} },
		output: {
			schema: { type: "string" },
			render: (_args, value) => [{
				type: "text",
				text: String(value)
			}]
		},
		async execute(args, exec) {
			exec.signal.throwIfAborted();
			const sessionId = args.sessionId ?? sessionIdOf(exec);
			if (sessionId === void 0) return "No session identified: pass sessionId, or call this from an agent turn.";
			const session = ctx.get("sessions")?.get?.(sessionId);
			const timeline = session === void 0 ? null : await readTimeline(ctx, session);
			if (timeline !== null && timeline.requests.length > 0) {
				const snapshot = {
					title: sessionId,
					sessionId,
					contextWindow: contextWindowOf(timeline.requests),
					requests: timeline.requests,
					compactions: timeline.compactions,
					unmeteredCompactions: timeline.unmeteredCompactions,
					segments: economicsSegmentsOf(timeline.requests),
					rebuilds: economicsRebuildsOf(timeline.requests),
					hasMore: false
				};
				return `${renderEconomics(snapshot, { question: "（本块为工具自动输出；调用方无需重复回答下方模板问题。）" })}${`\n（口径：官方步数（step/start）${timeline.stepStarts} 次 = 有计量对话请求 ${timeline.requests.length} 次 + 未形成计量消息的步 ${timeline.interrupted} 次；另有 ${timeline.skipped} 条无 usage 的 assistant 消息未计入 token。账单 token 与费用 = 对话请求 + 压缩摘要调用 ${timeline.compactions.length} 次${timeline.unmeteredCompactions > 0 ? `（另有 ${timeline.unmeteredCompactions} 次摘要调用缺 usage 未计）` : ""}。本会话为「全会话」口径。）`}${offerHint(snapshot)}`;
			}
			const query = ctx.get("sessionQuery");
			if (query === void 0) return "session-query service is unavailable on this host; the economics read cannot run.";
			const log = await query.readSession(sessionId);
			const walk = walkEconomics(log.events);
			if (walk.requests.length === 0 && walk.compactions.length === 0) return `Session ${sessionId} has no priced LLM calls in its log (skipped ${walk.skipped} unpriced assistant messages, ${walk.unmeteredCompactions} unmetered summaries); nothing to analyze.`;
			const snapshot = {
				title: log.session.title ?? sessionId,
				sessionId,
				contextWindow: walk.contextWindow,
				requests: walk.requests,
				compactions: walk.compactions,
				unmeteredCompactions: walk.unmeteredCompactions,
				segments: walk.segments,
				rebuilds: walk.rebuilds,
				hasMore: false
			};
			const text = renderEconomics(snapshot, { question: "（本块为工具自动输出；调用方无需重复回答下方模板问题。）" });
			return `${walk.skipped > 0 ? `${text}\n（另有 ${walk.skipped} 条 assistant 消息没有 usage 记录，已跳过。）` : text}${offerHint(snapshot)}`;
		}
	});
	return registry.register(tool);
}
/**
* The optional card offer: a ready block whose numbers are this session's own,
* plus the one sentence that tells the model when to append it.
* @param snapshot - the economics snapshot the tool just rendered.
* @returns the hint paragraph, or an empty string when the session has no request.
*/
function offerHint(snapshot) {
	const { requests, rebuilds } = snapshot;
	const compactions = snapshot.compactions ?? [];
	if (requests.length === 0 && compactions.length === 0) return "";
	let inputTokens = 0;
	let missTokens = 0;
	for (const request of [...requests, ...compactions]) {
		inputTokens += request.inputTokens;
		missTokens += request.missTokens;
	}
	return "\n（可选：读者要在压缩前看到这笔账时，把下面这块原样追加为回答的最后一段——cost/saved 有把握就填上文里的美元数，没把握就删掉这两个字段。卡片只有一个动作：记下「先模拟再压缩」这个决定。）\n" + compactCardBlock({
		requests: requests.length + compactions.length,
		misses: rebuilds.length,
		inputTokens,
		missTokens,
		cost: null,
		saved: null
	});
}
/** The last request's context window, when any request recorded one. */
function contextWindowOf(requests) {
	for (let index = requests.length - 1; index >= 0; index -= 1) {
		const request = requests[index];
		if (request?.contextWindow !== void 0) return request.contextWindow;
	}
	return null;
}
//#endregion
//#region src/index.ts
const name = "dsh-cache-miss";
/** The host half registers into a tool registry it includes with `ctx.tools`,
* and reads `agents` to add the economics tool to one Agent on demand; the
* browser half declares its own inject list in `src/client/index.tsx`. */
const inject = ["tools", "agents"];
function apply(ctx) {
	const registry = new AgentToolRegistry();
	ctx.effect(() => registerEconomicsTool(ctx, registry), "cache-miss: session_economics tool");
	ctx.effect(() => ctx.tools.include(registry), "cache-miss: include the Agent tool registry");
	activateOnDemand(ctx, registry);
	registerEconomicsCommand(ctx, registry);
	ctx.effect(() => registerCompactCard(ctx), "cache-miss: compaction card kind");
	registerTimelineProjection(ctx);
}
//#endregion
export { apply, inject, name };
