/**
 * The shared economics text: one renderer used by both halves.
 *
 * The host tool renders a session's real usage for the calling model, and the
 * client can hand the identical format to other plugins, so "reading the page"
 * and "asking a model" always see the same numbers. Requests are listed in log
 * order with the rebuild points spelled out, because the interesting question —
 * where did the cache stop hitting — lives in the sequence, not in the totals.
 */

/** One priced request as both halves see it. */
export interface EconomicsRequest {
  /** Full prompt tokens (cache hit + miss, including cache writes). */
  readonly inputTokens: number
  /** Uncached prompt tokens: re-billed input plus cache writes. */
  readonly missTokens: number
  readonly outputTokens: number
  readonly provider: string
  readonly model: string
  /** Context window this request ran under, when a `request/context` preceded it. */
  readonly contextWindow?: number
  /**
   * The provider reported no cache fields for this request: the input is
   * billed at full price (miss), but whether any of it was actually cached is
   * unknown. The UI notes these requests instead of folding them silently.
   */
  readonly cacheUnconfirmed?: true
}

/** One contiguous same-model run. */
export interface EconomicsSegment {
  readonly provider: string
  readonly model: string
  /** First request index (0-based). */
  readonly from: number
  /** Last request index (0-based). */
  readonly to: number
  readonly requests: number
}

/** The snapshot both halves render. */
export interface EconomicsSnapshot {
  readonly title: string
  readonly sessionId: string
  /** Context window the requests ran under, when the log recorded one. */
  readonly contextWindow: number | null
  readonly requests: ReadonlyArray<EconomicsRequest>
  /**
   * Billed compaction-summary calls in log order. They are real LLM calls with
   * their own provider-reported usage, but they are not conversation requests:
   * they do not enter model segments, rebuild detection, or cache cycles.
   */
  readonly compactions?: readonly EconomicsRequest[]
  /** Summary calls whose provider reported no usable usage. */
  readonly unmeteredCompactions?: number
  readonly segments: ReadonlyArray<EconomicsSegment>
  /** Request indexes (0-based) whose miss covered at least half the prompt. */
  readonly rebuilds: readonly number[]
  /** Whether the walk covered the whole log (client window mode only). */
  readonly hasMore: boolean
}

/** Renderer options. */
export interface EconomicsTextOptions {
  /** Final question block; the default analysis ask when omitted. */
  readonly question?: string
  /** Per-request lines kept verbatim before the middle is elided. */
  readonly maxLines?: number
}

/** Compact thousands separator for the data block. */
const num = (value: number): string => value.toLocaleString('en-US')

const DEFAULT_QUESTION = [
  '请基于以上真实数据回答：',
  '1. 未命中集中在哪几类请求？与重建点的关系是什么？',
  '2. 每次重建分别发生在什么操作之后？哪些操作触发的重建占了未命中的大头？',
  '3. 给出命中/未命中的费用占比，以及费用结构里占比最高、最值得注意的 1–3 处。',
].join('\n')

/**
 * Render one economics snapshot as the LLM-ready text.
 * @param snapshot - the aggregated session economics.
 * @param options - question and elision settings.
 * @returns the full prompt text.
 */
export function renderEconomics(snapshot: EconomicsSnapshot, options: EconomicsTextOptions = {}): string {
  const maxLines = Math.max(10, options.maxLines ?? 400)
  const lines: string[] = []
  const compactions = snapshot.compactions ?? []
  const sum = (rows: readonly EconomicsRequest[], field: 'inputTokens' | 'missTokens' | 'outputTokens'): number =>
    rows.reduce((total, request) => total + request[field], 0)
  const totalT = sum(snapshot.requests, 'inputTokens') + sum(compactions, 'inputTokens')
  const totalU = sum(snapshot.requests, 'missTokens') + sum(compactions, 'missTokens')
  const totalO = sum(snapshot.requests, 'outputTokens') + sum(compactions, 'outputTokens')
  const unmetered = snapshot.unmeteredCompactions ?? 0
  lines.push(`[cache-miss 会话经济数据] 《${snapshot.title}》（session ${snapshot.sessionId.slice(0, 8)}）`)
  lines.push(
    `共 ${snapshot.requests.length} 次对话请求`
    + (compactions.length > 0 ? `，另有 ${compactions.length} 次压缩摘要调用（均计费，token 已计入合计）` : '')
    + (unmetered > 0 ? `，另有 ${unmetered} 次压缩摘要调用未上报 usage（未计入）` : '')
    + `；前缀重建 ${snapshot.rebuilds.length} 次（阈值识别的事件分类，不是精确周期边界）；`
    + `口径：T=完整输入 token（命中+未命中），U=未命中（含缓存写入），O=输出 token。`
    + (snapshot.hasMore ? ' 注意：仅统计已载入的事件窗口，更早请求未计入。' : '')
    + (snapshot.contextWindow === null ? '' : ` 上下文窗口 L=${num(snapshot.contextWindow)}。`),
  )
  if (snapshot.segments.length > 0) {
    lines.push('模型段（连续同模型的请求算一段）：')
    for (const segment of snapshot.segments) {
      const slice = snapshot.requests.slice(segment.from, segment.to + 1)
      const sumT = slice.reduce((sum, request) => sum + request.inputTokens, 0)
      const sumU = slice.reduce((sum, request) => sum + request.missTokens, 0)
      const sumO = slice.reduce((sum, request) => sum + request.outputTokens, 0)
      const name = segment.model === '' ? segment.provider : segment.model
      lines.push(
        `- #${segment.from + 1}-${segment.to + 1} ${name}：${segment.requests} 次，`
        + `ΣT=${num(sumT)}，ΣU=${num(sumU)}，ΣO=${num(sumO)}`,
      )
    }
  }
  lines.push('每请求（序号 T/U/O 模型）：')
  const count = snapshot.requests.length
  const keep = count > maxLines ? maxLines / 2 : count
  const emit = (index: number): void => {
    const request = snapshot.requests[index]
    if (request === undefined) return
    const name = request.model === '' ? request.provider : request.model
    lines.push(`${index + 1} ${num(request.inputTokens)}/${num(request.missTokens)}/${num(request.outputTokens)} ${name}`)
  }
  for (let index = 0; index < keep; index += 1) emit(index)
  if (count > maxLines) {
    lines.push(`…（中间省略 ${num(count - maxLines)} 行）…`)
    for (let index = count - keep; index < count; index += 1) emit(index)
  }
  if (compactions.length > 0) {
    lines.push('压缩摘要调用（单独的计费调用，不进入对话模型段、重建点或缓存周期）：')
    compactions.forEach((call, index) => {
      const name = call.model === '' ? call.provider : call.model
      lines.push(`摘要${index + 1} ${num(call.inputTokens)}/${num(call.missTokens)}/${num(call.outputTokens)} ${name}`)
    })
  }
  if (snapshot.rebuilds.length > 0) {
    lines.push(`重建点（未命中 ≥ 输入 50% 的对话请求序号；事件分类阈值，不是精确周期边界）：${snapshot.rebuilds.map(index => index + 1).join(', ')}`)
  }
  lines.push(
    (compactions.length > 0 ? `合计（含 ${compactions.length} 次压缩摘要调用）：` : '合计：')
    + `ΣT=${num(totalT)}，ΣU=${num(totalU)}，ΣO=${num(totalO)}`,
  )
  lines.push('')
  lines.push(options.question ?? DEFAULT_QUESTION)
  return lines.join('\n')
}

/** Share of the prompt that must miss before a request counts as a rebuild. */
export const REBUILD_SHARE = 0.5

/** One raw session event, read structurally so neither half imports session types. */
export type RawEvent = unknown

/** Aggregated economics from a raw event walk. */
export interface WalkResult {
  readonly requests: readonly EconomicsRequest[]
  /** Billed compaction-summary calls in log order; outside `requests` by design. */
  readonly compactions: readonly EconomicsRequest[]
  /** Summary calls that reported no usable usage. */
  readonly unmeteredCompactions: number
  readonly segments: readonly EconomicsSegment[]
  readonly rebuilds: readonly number[]
  readonly contextWindow: number | null
  readonly skipped: number
  /** Model calls the log opened (`step/start`), including interrupted ones. */
  readonly stepStarts: number
  /** Steps that never produced a message with usage (interrupted or failed). */
  readonly interrupted: number
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const count = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined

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
export function walkEconomics(events: readonly RawEvent[]): WalkResult {
  const fold = createEconomicsFold()
  for (const event of events) fold.apply(event)
  return fold.result()
}

/** Mutable fold state: the walk result plus the two carry-over context fields. */
export interface EconomicsFoldState {
  readonly requests: readonly EconomicsRequest[]
  readonly compactions: readonly EconomicsRequest[]
  readonly unmeteredCompactions: number
  readonly provider: string
  readonly model: string
  readonly contextWindow: number | null
  readonly skipped: number
  /** Model calls the log opened (`step/start`), including interrupted ones. */
  readonly stepStarts: number
  /**
   * Steps that opened but never produced a message with usage: interrupted
   * calls or provider failures. Counted directly, not derived by subtraction.
   */
  readonly interrupted: number
}

/** The empty fold state for a log with no counted events yet. */
export const ECONOMICS_FOLD_INIT: EconomicsFoldState = {
  requests: [],
  compactions: [],
  unmeteredCompactions: 0,
  provider: '',
  model: '',
  contextWindow: null,
  skipped: 0,
  stepStarts: 0,
  interrupted: 0,
}

/**
 * The one transition every consumer shares: previous state + one committed
 * event → next state. An uninteresting event returns the same state reference,
 * so the session projection's drive can suppress no-op publication by `Object.is`.
 * @param state - the state covering all prior events.
 * @param event - the next committed session event.
 * @returns the next state (same reference when the event changes nothing).
 */
export function applyEconomicsEvent(state: EconomicsFoldState, event: RawEvent): EconomicsFoldState {
  if (!isRecord(event)) return state
  const type = event['type']
  const data = event['data']
  if (type === 'request/context' && isRecord(data)) {
    const recorded = count(data['contextWindow'])
    const contextWindow = recorded !== undefined && recorded > 0 ? recorded : state.contextWindow
    const provider = typeof data['provider'] === 'string' ? data['provider'] : state.provider
    const model = typeof data['model'] === 'string' ? data['model'] : state.model
    if (contextWindow === state.contextWindow && provider === state.provider && model === state.model) return state
    return { ...state, contextWindow, provider, model }
  }
  if (type === 'step/start') return { ...state, stepStarts: state.stepStarts + 1 }
  if (type === 'step/end' || type === 'turn/end') {
    // A step that closes without having produced a priced message this turn
    // segment was interrupted or failed. The walk does not track per-step
    // message ownership, so the interrupt count is carried by the projection
    // host (which owns event context); the plain batch walk reports 0 here.
    return state
  }
  if (type === 'compaction/summary') {
    // A compaction summary is a real, separately metered LLM call. It never
    // enters `requests`: its prompt is the summarizer's input, not a step of
    // the conversation's cached prefix, so segments/rebuilds/cycles stay on
    // conversation requests while billed totals include both lists.
    if (!isRecord(data)) return { ...state, unmeteredCompactions: state.unmeteredCompactions + 1 }
    const usage = isRecord(data['usage']) ? data['usage'] : undefined
    if (usage === undefined) return { ...state, unmeteredCompactions: state.unmeteredCompactions + 1 }
    const provider = typeof data['provider'] === 'string' ? data['provider'] : ''
    const model = typeof data['model'] === 'string' ? data['model'] : ''
    const unmetered: EconomicsFoldState = { ...state, unmeteredCompactions: state.unmeteredCompactions + 1 }
    const input = count(usage['inputTokens']) ?? 0
    const writes = count(usage['cacheWriteTokens']) ?? 0
    const outputTokens = count(usage['outputTokens']) ?? 0
    const cacheRead = count(usage['cacheReadTokens'])
    if (cacheRead === undefined) {
      if (input + writes <= 0) return unmetered
      return {
        ...state,
        compactions: [...state.compactions, {
          inputTokens: input,
          missTokens: input + writes,
          outputTokens,
          provider,
          model,
          cacheUnconfirmed: true,
        }],
      }
    }
    const total = input + cacheRead + writes
    if (total <= 0) return unmetered
    return {
      ...state,
      compactions: [...state.compactions, {
        inputTokens: total,
        missTokens: input + writes,
        outputTokens,
        provider,
        model,
      }],
    }
  }
  if (type !== 'assistant/message' || !isRecord(data)) return state
  const usage = isRecord(data['usage']) ? data['usage'] : undefined
  if (usage === undefined) return { ...state, skipped: state.skipped + 1 }
  const input = count(usage['inputTokens']) ?? 0
  const writes = count(usage['cacheWriteTokens']) ?? 0
  const outputTokens = count(usage['outputTokens']) ?? 0
  const cacheRead = count(usage['cacheReadTokens'])
  if (cacheRead === undefined) {
    // The provider reported no cache fields. The call still happened and its
    // input is billed in full, so count it as an all-miss request and mark the
    // unknown cache split instead of dropping the spend.
    if (input + writes <= 0) return { ...state, skipped: state.skipped + 1 }
    const source = isRecord(data['message']) ? data['message']['source'] : undefined
    const messageModel = isRecord(source) && typeof source['model'] === 'string' ? source['model'] : ''
    const messageProvider = isRecord(source) && typeof source['provider'] === 'string' ? source['provider'] : ''
    return {
      ...state,
      requests: [...state.requests, {
        inputTokens: input,
        missTokens: input + writes,
        outputTokens,
        provider: messageProvider === '' ? state.provider : messageProvider,
        model: messageModel === '' ? state.model : messageModel,
        ...(state.contextWindow === null ? {} : { contextWindow: state.contextWindow }),
        cacheUnconfirmed: true,
      }],
    }
  }
  const total = input + cacheRead + writes
  if (total <= 0) return { ...state, skipped: state.skipped + 1 }
  const source = isRecord(data['message']) ? data['message']['source'] : undefined
  const messageModel = isRecord(source) && typeof source['model'] === 'string' ? source['model'] : ''
  const messageProvider = isRecord(source) && typeof source['provider'] === 'string' ? source['provider'] : ''
  return {
    ...state,
    requests: [...state.requests, {
      inputTokens: total,
      missTokens: input + writes,
      outputTokens,
      provider: messageProvider === '' ? state.provider : messageProvider,
      model: messageModel === '' ? state.model : messageModel,
      ...(state.contextWindow === null ? {} : { contextWindow: state.contextWindow }),
    }],
  }
}

/** A fold that consumes session events one at a time. */
export interface EconomicsFold {
  /** Fold one event; an uninteresting event leaves the state untouched. */
  apply(event: RawEvent): void
  /** The aggregated snapshot inputs for everything applied so far. */
  result(): WalkResult
}

/**
 * The stateful form of {@link applyEconomicsEvent} for a plain loop.
 * @returns a fold whose `apply` advances the state and `result` reads it out.
 */
export function createEconomicsFold(): EconomicsFold {
  let state: EconomicsFoldState = ECONOMICS_FOLD_INIT
  return {
    apply(event) {
      state = applyEconomicsEvent(state, event)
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
        interrupted: state.interrupted,
      }
    },
  }
}

/**
 * Contiguous same-model runs of one request list, in order.
 * @param requests - priced requests in log order.
 */
export function economicsSegmentsOf(requests: readonly EconomicsRequest[]): EconomicsSegment[] {
  const segments: EconomicsSegment[] = []
  let current: { provider: string; model: string; from: number } | null = null
  const flush = (end: number): void => {
    if (current === null) return
    segments.push({ provider: current.provider, model: current.model, from: current.from, to: end, requests: end - current.from + 1 })
  }
  for (let index = 0; index < requests.length; index += 1) {
    const request = requests[index]
    if (request === undefined) continue
    const key = `${request.provider}/${request.model}`
    const currentKey = current === null ? null : `${current.provider}/${current.model}`
    if (current === null || currentKey !== key) {
      flush(index - 1)
      current = { provider: request.provider, model: request.model, from: index }
    }
  }
  flush(requests.length - 1)
  return segments
}

/**
 * Conversation-request indexes whose miss covered at least half the prompt, in
 * log order. This is a descriptive event-classification threshold, not an exact
 * mathematical boundary between cache periods.
 * @param requests - priced requests in log order.
 */
export function economicsRebuildsOf(requests: readonly EconomicsRequest[]): number[] {
  const rebuilds: number[] = []
  for (let index = 1; index < requests.length; index += 1) {
    const request = requests[index]
    if (request === undefined) continue
    if (request.inputTokens > 0 && request.missTokens / request.inputTokens >= REBUILD_SHARE) rebuilds.push(index)
  }
  return rebuilds
}
