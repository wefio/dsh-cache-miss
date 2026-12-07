/** Server-render smoke test: every tab panel must produce real markup. */
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Context } from '@deepseek-ai/cordis'
import { CalculatorPage } from '../src/client/settings/Calculator'

/** A context with no services: the page must degrade instead of crashing. */
const bare = { get: () => undefined } as unknown as Context

describe('calculator page', () => {
  const html = renderToStaticMarkup(<CalculatorPage ctx={bare} close={() => {}} />)

  it('renders the four tab panels with their core content', () => {
    for (const title of ['上下文费用计算器', '概览', '轨迹', '计算器', '指标', '数据源']) {
      expect(html).toContain(title)
    }
    // Overview: headline metrics (defaults = simulated run, always tagged).
    expect(html).toContain('累计费用（模拟）')
    expect(html).toContain('费用结构（模拟）')
    expect(html).toContain('以上全部为参数化模拟口径')
    // Trace: the six series and the marker legend.
    expect(html).toContain('单轮命中/未命中')
    expect(html).toContain('拖选区间放大')
    // Calculator: parameters and results coexist.
    expect(html).toContain('缓存命中 P_hit')
    expect(html).toContain('压缩后起始长度（B）')
    expect(html).toContain('窗口长度与平均成本')
    expect(html).toContain('多周期累计')
    expect(html).toContain('10 次压缩 × 120 轮')
    expect(html).toContain('总轮数')
    // Metrics: the grouped registry with expandable rows.
    expect(html).toContain('实际统计（真实会话账单）')
    expect(html).toContain('理论值（当前单价与窗口参数下）')
    expect(html).toContain('模拟值（窗口周期参数）')
    // Simulation is always tagged as such.
    expect(html).toContain('以上全部为参数化模拟口径')
  })

  it('keeps the model run computable at the defaults', () => {
    // Integer allocation at m = 120 nudges k just under the continuous 1/2.
    expect(html).toMatch(/增长形状 k<\/span><span class="ce-num">0\.49\d\d/)
    // The single-turn boundary for L = 300k and r = 50 is 300000·50/51.
    expect(html).toContain('294,118')
  })
})
