import { describe, expect, it } from 'vitest'
import { ledgerRows } from '../src/panel-items'
import { compactCardBlock, parseCompactCardDetails } from '../src/compact-card'

const PRICE = { input: 0.15, cacheRead: 0.003 }

/** One priced request with the given prompt split. */
const request = (inputTokens: number, missTokens: number, model = 'deepseek-v4') =>
  ({ inputTokens, missTokens, outputTokens: 100, provider: 'deepseek', model })

describe('ledgerRows', () => {
  it('heads the list with the whole-session caliber', () => {
    const rows = ledgerRows(
      { requests: [request(1_000, 900), request(2_000, 200)], rebuilds: [0] },
      () => PRICE,
    )
    expect(rows[0]?.id).toBe('ledger')
    expect(rows[0]?.text).toContain('2 次请求')
    // 1 900 of 3 000 input tokens came from cache (900 + 200 were re-billed).
    expect(rows[0]?.text).toContain('命中 63.3%')
    expect(rows[0]?.details.usage?.tokens).toBe(3_000)
  })

  it('lists rebuilds newest first and prices them on the same basis', () => {
    const rows = ledgerRows(
      { requests: [request(1_000, 1_000), request(4_000, 400), request(6_000, 600)], rebuilds: [0, 2] },
      () => PRICE,
    )
    const rebuilds = rows.slice(1).map(row => row.text)
    expect(rebuilds).toHaveLength(2)
    expect(rebuilds[0]).toContain('#3')
    expect(rebuilds[1]).toContain('#1')
    // Row 3: 600 tokens uncached at 0.15/M plus 5 400 cached at 0.003/M.
    expect(rebuilds[0]).toContain('$0.0001')
  })

  it('omits amounts when no model resolves to a price', () => {
    const rows = ledgerRows({ requests: [request(1_000, 500)], rebuilds: [0] }, () => undefined)
    expect(rows[0]?.text).not.toContain('$')
    expect(rows[1]?.text).not.toContain('$')
    expect(rows[0]?.details.description?.[1]).toContain('没有可解析的价格')
  })

  it('reports nothing for a session without priced requests', () => {
    expect(ledgerRows({ requests: [], rebuilds: [] }, () => PRICE)).toEqual([])
  })
})

describe('compact card details', () => {
  it('accepts the numbers the tool fills and defaults the optional amounts', () => {
    const parsed = parseCompactCardDetails({ requests: 3, misses: 1, inputTokens: 9_000, missTokens: 700 })
    expect(parsed).toEqual({ requests: 3, misses: 1, inputTokens: 9_000, missTokens: 700, cost: null, saved: null })
  })

  it('rejects details missing a required count', () => {
    expect(parseCompactCardDetails({ requests: 3, misses: 1, inputTokens: 9_000 })).toBeNull()
    expect(parseCompactCardDetails({ requests: -1, misses: 1, inputTokens: 9_000, missTokens: 5 })).toBeNull()
    expect(parseCompactCardDetails('nope')).toBeNull()
  })

  it('renders one fenced block carrying the action and details', () => {
    const details = { requests: 1, misses: 0, inputTokens: 10, missTokens: 0, cost: null, saved: null }
    const block = compactCardBlock(details)
    const lines = block.split('\n')
    expect(lines[0]).toBe('```action-card')
    expect(lines[lines.length - 1]).toBe('```')
    expect(JSON.parse(lines[1] ?? '{}')).toMatchObject({ action: 'cache-miss-compact', details })
  })
})
