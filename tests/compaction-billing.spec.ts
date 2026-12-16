/** Compaction summary calls are real billed LLM calls, kept outside conversation trajectory rows. */
import { describe, expect, it } from 'vitest'
import { deriveSession } from '../src/client/settings/stats'
import { scopeToWindow, type ImportedSession, type SessionRequest } from '../src/client/settings/session-import'
import type { Prices } from '../src/math'

const CHAT: Prices = { hit: 1, miss: 10, output: 100 }
const SUMMARY: Prices = { hit: 2, miss: 20, output: 200 }

const conversation: SessionRequest = {
  inputTokens: 1_000_000, missTokens: 200_000, outputTokens: 10_000, provider: 'p', model: 'chat',
}
const summary: SessionRequest = {
  inputTokens: 100_000, missTokens: 50_000, outputTokens: 100, provider: 'p', model: 'summarizer',
}

const imported = (compactions: SessionRequest[], extra: Partial<ImportedSession> = {}): ImportedSession => ({
  sessionId: 's', title: 't', requests: [conversation], skipped: 0, hasMore: false,
  segments: [], rebuilds: [], compactions, unmeteredCompactions: 0, ...extra,
})

describe('deriveSession compaction billing', () => {
  it('adds summary calls to billed tokens and costs without adding conversation rows', () => {
    const seenIndexes: number[] = []
    const derived = deriveSession(imported([summary]), (request, index) => {
      seenIndexes.push(index)
      return request.model === 'chat' ? CHAT : SUMMARY
    })
    expect(derived.rows).toHaveLength(1)
    expect(derived.compactions).toHaveLength(1)
    expect(derived.requestTotals).toEqual({ A: 1_000_000, U: 200_000, O: 10_000, H: 800_000 })
    expect(derived.totals).toEqual({ A: 1_100_000, U: 250_000, O: 10_100, H: 850_000 })
    expect(derived.costs?.hit).toBeCloseTo(0.9, 12)
    expect(derived.costs?.miss).toBeCloseTo(3, 12)
    expect(derived.costs?.out).toBeCloseTo(1.02, 12)
    expect(derived.costs?.total).toBeCloseTo(4.92, 12)
    // Conversation segment cost stays the conversation-only bill.
    expect(derived.segments[0]?.cost).toBeCloseTo(3.8, 12)
    // Summary calls are priced by their own model and are not part of an override segment.
    expect(seenIndexes).toEqual([0, -1])
  })

  it('an unpriced summary makes the real bill unknown instead of silently dropping its spend', () => {
    const derived = deriveSession(imported([summary]), request => request.model === 'chat' ? CHAT : undefined)
    expect(derived.compactions[0]?.cost).toBeNull()
    expect(derived.costs).toBeNull()
    // Token totals remain known and still include the summary.
    expect(derived.totals).toEqual({ A: 1_100_000, U: 250_000, O: 10_100, H: 850_000 })
  })

  it('counts summaries without usage so the UI can say they are missing', () => {
    const derived = deriveSession(imported([], { unmeteredCompactions: 3 }), () => CHAT)
    expect(derived.unmeteredCompactions).toBe(3)
    expect(derived.compactions).toEqual([])
  })

  it('a real session with no compactions keeps the legacy totals unchanged', () => {
    const derived = deriveSession(imported([]), () => CHAT)
    expect(derived.compactions).toEqual([])
    expect(derived.totals).toEqual(derived.requestTotals)
  })
})

describe('scopeToWindow with compaction calls', () => {
  it('keeps only the trailing summaries the loaded window covered', () => {
    const base = imported([summary, { ...summary, outputTokens: 101 }, { ...summary, outputTokens: 102 }], {
      compactions: [summary, { ...summary, outputTokens: 101 }, { ...summary, outputTokens: 102 }],
      windowRequests: 1,
      windowCompactions: 1,
    })
    const view = scopeToWindow({ ...base, requests: [conversation, conversation], windowRequests: 1, windowCompactions: 1 })
    expect(view.requests).toHaveLength(1)
    expect(view.compactions).toHaveLength(1)
    expect(view.compactions?.[0]?.outputTokens).toBe(102)
    expect(view.unmeteredCompactions).toBe(0)
  })
})
