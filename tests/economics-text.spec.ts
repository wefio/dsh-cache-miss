/** The shared economics walk + renderer, exercised from synthetic raw logs. */
import { describe, expect, it } from 'vitest'
import {
  applyEconomicsEvent, createEconomicsFold, ECONOMICS_FOLD_INIT,
  renderEconomics, walkEconomics, type RawEvent,
} from '../src/economics-text'

/** One assistant/message with a priced usage record. */
const message = (usage: Record<string, unknown>, source?: unknown): RawEvent => ({
  type: 'assistant/message', seq: 1, time: 1000,
  data: { turn: 1, step: 1, usage, ...(source === undefined ? {} : { message: { source } }) },
})

describe('walkEconomics', () => {
  it('reads the disjoint counts, tracks the window and segments by model', () => {
    const walk = walkEconomics([
      { type: 'request/context', data: { provider: 'deepseek-official', model: 'deepseek-v4-flash', contextWindow: 300_000 } },
      message({ inputTokens: 1000, cacheReadTokens: 20_000, cacheWriteTokens: 500, outputTokens: 300 }),
      { type: 'request/context', data: { provider: 'deepseek-official', model: 'deepseek-v4-pro', contextWindow: 160_000 } },
      message({ inputTokens: 2000, cacheReadTokens: 2700, outputTokens: 100 }),
      message({ inputTokens: 2100, cacheReadTokens: 100, outputTokens: 50 }),
    ])
    expect(walk.requests).toEqual([
      { inputTokens: 21_500, missTokens: 1500, outputTokens: 300, provider: 'deepseek-official', model: 'deepseek-v4-flash', contextWindow: 300_000 },
      { inputTokens: 4700, missTokens: 2000, outputTokens: 100, provider: 'deepseek-official', model: 'deepseek-v4-pro', contextWindow: 160_000 },
      { inputTokens: 2200, missTokens: 2100, outputTokens: 50, provider: 'deepseek-official', model: 'deepseek-v4-pro', contextWindow: 160_000 },
    ])
    expect(walk.contextWindow).toBe(160_000)
    expect(walk.segments).toEqual([
      { provider: 'deepseek-official', model: 'deepseek-v4-flash', from: 0, to: 0, requests: 1 },
      { provider: 'deepseek-official', model: 'deepseek-v4-pro', from: 1, to: 2, requests: 2 },
    ])
    // Request 3 misses 2100/2200 ≥ 50% → a rebuild; requests 1–2 are appended.
    expect(walk.rebuilds).toEqual([2])
  })

  it('counts no-cache-field usage as full-price miss and marks it unconfirmed', () => {
    const walk = walkEconomics([
      message({ inputTokens: 1000, outputTokens: 10 }),
      message({ inputTokens: 10, cacheReadTokens: 990 }, { provider: 'p', model: 'm' }),
    ])
    expect(walk.requests).toHaveLength(2)
    expect(walk.requests[0]).toMatchObject({
      inputTokens: 1000, missTokens: 1000, outputTokens: 10, cacheUnconfirmed: true,
    })
    expect(walk.requests[1]).toMatchObject({ model: 'm', provider: 'p' })
    expect(walk.requests[1]?.cacheUnconfirmed).toBeUndefined()
    expect(walk.skipped).toBe(0)
  })

  it('skips usage without any prompt tokens and empty totals', () => {
    const walk = walkEconomics([
      message({ outputTokens: 10 }),
      message({ inputTokens: 0, cacheReadTokens: 0, outputTokens: 1 }),
    ])
    expect(walk.requests).toHaveLength(0)
    expect(walk.skipped).toBe(2)
  })

  it('handles an empty log', () => {
    expect(walkEconomics([])).toMatchObject({ requests: [], segments: [], rebuilds: [], contextWindow: null, skipped: 0 })
  })
})

describe('applyEconomicsEvent (the shared transition)', () => {
  const FIXTURE: readonly RawEvent[] = [
    { type: 'turn/start', data: { turn: 1 } },
    { type: 'request/context', data: { provider: 'p', model: 'm', contextWindow: 100_000 } },
    message({ inputTokens: 1000, cacheReadTokens: 20_000, cacheWriteTokens: 500, outputTokens: 300 }),
    { type: 'assistant/chunk', data: { chunk: { type: 'text-delta', text: 'x' } } },
    { type: 'request/context', data: { provider: 'p', model: 'm2', contextWindow: 100_000 } },
    message({ inputTokens: 10, cacheReadTokens: 990 }, { provider: 'q', model: 'm' }),
  ]

  it('folds incrementally to exactly what the batch walk produces', () => {
    let state = ECONOMICS_FOLD_INIT
    for (const event of FIXTURE) state = applyEconomicsEvent(state, event)
    const fold = createEconomicsFold()
    for (const event of FIXTURE) fold.apply(event)
    const batch = walkEconomics(FIXTURE)
    expect(state.requests).toEqual(batch.requests)
    expect(state.skipped).toBe(batch.skipped)
    expect(state.contextWindow).toBe(batch.contextWindow)
    expect(fold.result()).toEqual(batch)
  })

  it('returns the same reference for events that change nothing', () => {
    const state = ECONOMICS_FOLD_INIT
    expect(applyEconomicsEvent(state, { type: 'turn/start', data: { turn: 1 } })).toBe(state)
    expect(applyEconomicsEvent(state, 'junk')).toBe(state)
    const carried = applyEconomicsEvent(state, { type: 'request/context', data: { provider: 'p', model: 'm', contextWindow: 100_000 } })
    expect(applyEconomicsEvent(carried, { type: 'request/context', data: { provider: 'p', model: 'm', contextWindow: 100_000 } })).toBe(carried)
  })
})

describe('renderEconomics', () => {
  it('lists every request, the segment, the rebuild points and the totals', () => {
    const walk = walkEconomics([
      message({ inputTokens: 1000, cacheReadTokens: 0, outputTokens: 500 }, { provider: 'deepseek-official', model: 'deepseek-v4-flash' }),
      message({ inputTokens: 1000, cacheReadTokens: 1900, outputTokens: 300 }, { provider: 'deepseek-official', model: 'deepseek-v4-flash' }),
      message({ inputTokens: 100, cacheReadTokens: 100, outputTokens: 200 }, { provider: 'deepseek-official', model: 'deepseek-v4-flash' }),
    ])
    const text = renderEconomics({
      title: '测试会话', sessionId: 'a1b2c3d4e5f6', contextWindow: 300_000,
      requests: walk.requests, segments: walk.segments, rebuilds: walk.rebuilds, hasMore: false,
    })
    expect(text).toContain('《测试会话》')
    expect(text).toContain('a1b2c3d4')
    expect(text).toContain('L=300,000')
    expect(text).toContain('前缀重建 1 次')
    expect(text).toContain('#1-3 deepseek-v4-flash：3 次')
    expect(text).toContain('1 1,000/1,000/500 deepseek-v4-flash')
    expect(text).toContain('3 200/100/200 deepseek-v4-flash')
    expect(text).toContain('重建点（未命中 ≥ 输入 50% 的对话请求序号；事件分类阈值，不是精确周期边界）：3')
    expect(text).toContain('合计：ΣT=4,100，ΣU=2,100，ΣO=1,000')
    expect(text).toContain('请基于以上真实数据回答')
  })

  it('elides the middle beyond the line budget but keeps both ends', () => {
    const requests = Array.from({ length: 100 }, (_, index) => ({
      inputTokens: 1000 + index, missTokens: 10, outputTokens: 20, provider: 'p', model: 'm',
    }))
    const text = renderEconomics({
      title: 't', sessionId: 'abcdefgh01', contextWindow: null,
      requests, segments: [{ provider: 'p', model: 'm', from: 0, to: 99, requests: 100 }],
      rebuilds: [], hasMore: false,
    }, { maxLines: 20 })
    expect(text).toContain('1 1,000/10/20')
    expect(text).toContain('…（中间省略 80 行）…')
    expect(text).toContain('100 1,099/10/20')
  })

  it('accepts a custom question instead of the default', () => {
    const text = renderEconomics({
      title: 't', sessionId: 'abcdefgh01', contextWindow: null,
      requests: [{ inputTokens: 100, missTokens: 100, outputTokens: 10, provider: 'p', model: 'm' }],
      segments: [], rebuilds: [], hasMore: false,
    }, { question: '只回答一个问题：贵在哪？' })
    expect(text).toContain('只回答一个问题：贵在哪？')
    expect(text).not.toContain('请基于以上真实数据回答')
  })

  it('bills compaction summaries in the totals while keeping them out of conversation rows', () => {
    const summary: RawEvent = {
      type: 'compaction/summary', seq: 4, time: 2000,
      data: {
        provider: 'p', model: 'summarizer',
        usage: { inputTokens: 300, cacheReadTokens: 700, cacheWriteTokens: 0, outputTokens: 40 },
      },
    }
    const walk = walkEconomics([
      message({ inputTokens: 1000, cacheReadTokens: 0, outputTokens: 100 }, { provider: 'p', model: 'chat' }),
      summary,
      message({ inputTokens: 100, cacheReadTokens: 900, outputTokens: 20 }, { provider: 'p', model: 'chat' }),
    ])
    // The summary is a real billed call, but not a conversation step/model segment.
    expect(walk.requests).toHaveLength(2)
    expect(walk.compactions).toEqual([{
      inputTokens: 1000, missTokens: 300, outputTokens: 40, provider: 'p', model: 'summarizer',
    }])
    expect(walk.segments).toEqual([{ provider: 'p', model: 'chat', from: 0, to: 1, requests: 2 }])
    expect(walk.rebuilds).toEqual([])
    const text = renderEconomics({
      title: 't', sessionId: 'abcdefgh01', contextWindow: null,
      requests: walk.requests, compactions: walk.compactions, unmeteredCompactions: walk.unmeteredCompactions,
      segments: walk.segments, rebuilds: walk.rebuilds, hasMore: false,
    })
    expect(text).toContain('共 2 次对话请求，另有 1 次压缩摘要调用（均计费，token 已计入合计）')
    expect(text).toContain('摘要1 1,000/300/40 summarizer')
    expect(text).toContain('合计（含 1 次压缩摘要调用）：ΣT=3,000，ΣU=1,400，ΣO=160')
  })

  it('reports a summary without usable usage instead of inventing zero cost', () => {
    const walk = walkEconomics([
      { type: 'compaction/summary', seq: 1, time: 1, data: { provider: 'p', model: 's' } },
      { type: 'compaction/summary', seq: 2, time: 2, data: { provider: 'p', model: 's', usage: { inputTokens: 0, cacheReadTokens: 0 } } },
    ])
    expect(walk.compactions).toEqual([])
    expect(walk.unmeteredCompactions).toBe(2)
    expect(walk.skipped).toBe(0)
    const text = renderEconomics({
      title: 't', sessionId: 'abcdefgh01', contextWindow: null,
      requests: [], compactions: walk.compactions, unmeteredCompactions: walk.unmeteredCompactions,
      segments: [], rebuilds: [], hasMore: false,
    })
    expect(text).toContain('另有 2 次压缩摘要调用未上报 usage（未计入）')
  })
})

describe('applyEconomicsEvent compaction accounting', () => {
  it('folds a summary exactly like the batch walk', () => {
    const events: readonly RawEvent[] = [
      message({ inputTokens: 1000, outputTokens: 100 }, { provider: 'p', model: 'chat' }),
      { type: 'compaction/summary', data: { provider: 'p', model: 's', usage: { inputTokens: 200, cacheReadTokens: 800, outputTokens: 30 } } },
      { type: 'step/end', data: { turn: 1, step: 1 } },
    ]
    const fold = createEconomicsFold()
    for (const event of events) fold.apply(event)
    const batch = walkEconomics(events)
    expect(fold.result()).toEqual(batch)
    expect(batch.compactions).toHaveLength(1)
    expect(batch.stepStarts).toBe(0)
  })
})
