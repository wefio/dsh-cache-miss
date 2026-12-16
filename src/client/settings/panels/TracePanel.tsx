/**
 * Trace panel: the run's growth as the core visualization.
 *
 * One chart, six switchable series on a unified request axis, with separate
 * marker families (rebuilds, model switches, cycle bounds), the context-window
 * reference and drag-zoom. Real data draws solid shapes; the model run draws
 * dashed cumulative lines and is tagged as simulation everywhere it appears.
 */
import { useEffect, useMemo } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import {
  deriveModelTrace, deriveSession, tracePointsOf, type DerivedSession,
} from '../stats'
import { TRACE_SERIES, TraceChart, type TraceSeries } from '../ui'
import type { ImportedSession } from '../session-import'
import type { Prices } from '../../../math'
import { fitSummaryRows } from './controls'

/** The trace panel's own state that must survive tab switches. */
export interface TraceState {
  readonly series: TraceSeries
  readonly range: readonly [number, number] | null
}

export function TracePanel(props: {
  ctx: Context
  imported: ImportedSession | null
  modelTraceLengths: readonly number[]
  window: number
  prices: Prices | undefined
  outputPerTurn: number
  modelId: string
  priceOf: (request: ImportedSession['requests'][number], index: number) => Prices | undefined
  state: TraceState
  onState: (state: TraceState) => void
}) {
  const real = useMemo<DerivedSession | null>(() => {
    if (props.imported === null) return null
    return deriveSession(props.imported, props.priceOf)
  }, [props.imported, props.priceOf])

  const points = useMemo(() => (
    real !== null
      ? tracePointsOf(real)
      : deriveModelTrace(props.modelTraceLengths, props.prices, props.outputPerTurn, props.modelId)
  ), [real, props.modelTraceLengths, props.prices, props.outputPerTurn, props.modelId])

  const realMode = real !== null
  const count = points.length
  const [start, end] = props.state.range ?? [0, count]

  // Clamp the stored range when the point count changes (session switched).
  useEffect(() => {
    if (props.state.range !== null && (props.state.range[1] > count || props.state.range[0] >= count)) {
      props.onState({ ...props.state, range: null })
    }
  }, [count, props])

  const rebuilds = realMode ? real.rows.filter(row => row.rebuild).map(row => row.index) : []
  const modelSwitches = realMode ? real.rows.filter(row => row.modelSwitch).map(row => row.index) : []
  const cycleBounds = realMode ? real.periods.map(period => period.from) : []
  const contextWindow = realMode ? real.contextWindow : props.window

  return (
    <>
      <div className="ce-section-h" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
        <span style={{ textTransform: 'none', letterSpacing: 0, opacity: 0.9, fontSize: 12.5, fontWeight: 600 }}>
          {realMode ? `运行轨迹 · ${real.title}` : '运行轨迹 · 模拟（当前参数）'}
        </span>
        <span style={{ fontSize: 11, opacity: 0.5 }}>
          {realMode ? `m=${count}${real.hasMore ? ' · 仅已载入窗口' : ' · 全会话'}` : `m=${count} · 模拟`}
        </span>
      </div>
      {realMode && real.compactions.length > 0 && (
        <div className="ce-note">
          轨迹只画 {real.rows.length} 次对话请求；{real.compactions.length} 次压缩摘要调用已计入总账单的 token 与费用，不计入本图的请求轴、重建点或周期。
        </div>
      )}
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        {TRACE_SERIES.map(entry => (
          <button
            key={entry.id}
            type="button"
            className="ce-btn"
            aria-pressed={props.state.series === entry.id}
            style={{ padding: '3px 9px', fontSize: 11.5 }}
            onClick={() => props.onState({ ...props.state, series: entry.id, range: props.state.range })}
          >
            {entry.label}
          </button>
        ))}
        <button
          type="button"
          className="ce-btn"
          style={{ padding: '3px 9px', fontSize: 11.5, marginLeft: 'auto' }}
          onClick={() => props.onState({ ...props.state, range: null })}
        >
          还原区间
        </button>
      </div>
      <TraceChart
        points={points}
        series={props.state.series}
        real={realMode}
        range={[Math.max(0, start), Math.min(count, Math.max(end, Math.max(0, start) + 1))]}
        onRange={range => props.onState({ ...props.state, range })}
        window={contextWindow}
        rebuilds={rebuilds}
        modelSwitches={modelSwitches}
        cycleBounds={cycleBounds}
      />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 18, alignItems: 'start' }}>
        {realMode && <DataTableSummary session={real} />}
      </div>
      {realMode && fitSummaryRows(real)}
    </>
  )
}

function DataTableSummary(props: { session: DerivedSession }) {
  const session = props.session
  return (
    <div className="ce-table">
      <div className="ce-tr ce-th" style={{ gridTemplateColumns: 'minmax(110px,1.3fr) 1fr' }}>
        <span className="ce-name">指标</span><span className="ce-num">值</span>
      </div>
      <div className="ce-tr" style={{ gridTemplateColumns: 'minmax(110px,1.3fr) 1fr' }}>
        <span className="ce-name">上下文窗口 L</span>
        <span className="ce-num">{session.contextWindow === null ? '日志未记录' : session.contextWindow.toLocaleString('en-US')}</span>
      </div>
      <div className="ce-tr" style={{ gridTemplateColumns: 'minmax(110px,1.3fr) 1fr' }}>
        <span className="ce-name">周期长度中位数</span>
        <span className="ce-num">{session.cycleLength === null ? '—' : `${session.cycleLength.toFixed(1)} 轮`}</span>
      </div>
      <div className="ce-tr" style={{ gridTemplateColumns: 'minmax(110px,1.3fr) 1fr' }}>
        <span className="ce-name">跳过（无 usage）</span>
        <span className="ce-num">{`${session.skipped} 条`}</span>
      </div>
    </div>
  )
}
