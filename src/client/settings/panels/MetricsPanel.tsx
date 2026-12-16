/**
 * Metrics panel: every documented metric with its current value, grouped by
 * data source (实际统计 / 理论值 / 模拟值). Values read the same derivation
 * the other panels use; definitions come from the shared registry, expanded
 * inline so the meaning is checkable without leaving the page.
 */
import { useState, type ReactNode } from 'react'
import type { DerivedSession } from '../stats'
import { METRIC_DEFS, tooltipOf, type MetricDef } from '../metrics'
import { shareCrossing } from '../ui'
import { cumulativeCriticalTurn, criticalHitRate, shapeFactorBounds, singleTurnBoundary, missToHitRatio, type Prices } from '../../../math'
import { CURRENCY, formatCost } from '../../prices'

/** Non-throwing registry read; a missing key is a programming error and names itself. */
function requireDef(key: string): MetricDef {
  const def = METRIC_DEFS[key]
  if (def === undefined) return { key, name: key, symbol: key, definition: '(registry missing)', unit: '', formula: '', source: 'theory', applies: '' }
  return def
}
const pct = (value: number | null | undefined): string =>
  value === null || value === undefined || !Number.isFinite(value) ? '不适用' : `${(value * 100).toFixed(3)}%`
const money = (value: number | null): string =>
  value === null ? '不适用（无价格）' : `${CURRENCY}${formatCost(value)}`

/** One metric row: name (with symbol) + value + an expandable definition. */
function Row(props: { def: MetricDef; value: ReactNode; note?: string | undefined }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <div className="ce-tr" style={{ gridTemplateColumns: 'minmax(150px,1.4fr) 1fr auto' }}>
        <span className="ce-name">
          <span className="ce-tip" title={tooltipOf(props.def.key)}>{props.def.name}（{props.def.symbol}）</span>
        </span>
        <span className="ce-num">{props.value}</span>
        <button
          type="button"
          className="ce-btn"
          style={{ padding: '1px 8px', fontSize: 11 }}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? '收起' : '说明'}
        </button>
      </div>
      {open && (
        <div className="ce-note" style={{ paddingLeft: 4, lineHeight: 1.6 }}>
          定义：{props.def.definition}<br />
          公式：{props.def.formula}<br />
          单位：{props.def.unit} · 口径：{props.def.applies}
          {props.note !== undefined && <><br />注意：{props.note}</>}
        </div>
      )}
    </>
  )
}

export function MetricsPanel(props: {
  session: DerivedSession | null
  prices: Prices | undefined
  window: number
  hitShare: number
  simulated: {
    total: number | null
    input: number
    requests: number
    hitRate: number | null
    k: number | null
    reference: number | null
    trigger: number | null
    capacity: number | null
    boundary: number | null
  } | null
}) {
  const session = props.session
  const r = props.prices === undefined ? null : missToHitRatio(props.prices)
  const realMode = session !== null
  const shareInput = realMode && session.costs !== null && session.costs.hit + session.costs.miss > 0
    ? session.costs.hit / (session.costs.hit + session.costs.miss)
    : null
  const shareTotal = realMode && session.costs !== null && session.costs.total > 0
    ? session.costs.hit / session.costs.total
    : null
  const crossing = realMode ? shareCrossing(session.shareCurve, props.hitShare) : null
  const sim = props.simulated

  return (
    <>
      <div className="ce-note">
        每行可展开查看定义、公式、单位与适用条件；数值随当前数据源（真实会话或模拟）变化。悬停指标名也有同样提示。
      </div>

      <section className="ce-section">
        <div className="ce-section-h"><span>实际统计（真实会话账单）</span><small>{realMode ? session.title : '未载入会话'}</small></div>
        <div className="ce-table">
          {realMode ? (
            <>
              <Row def={requireDef('cost')} value={money(session.costs === null ? null : session.costs.total)} />
              <Row def={requireDef('hitRateToken')} value={pct(session.totals.A > 0 ? session.totals.H / session.totals.A : null)} />
              <Row def={requireDef('hitShareInput')} value={pct(shareInput)} />
              <Row def={requireDef('hitShareTotal')} value={pct(shareTotal)} />
              <Row
                def={requireDef('shapeK')}
                value={session.k === null ? '不适用' : session.k.toFixed(4)}
                note={session.nonMonotonic ? '轨迹存在回落，本值仅描述面积比例，不满足单调性质。' : undefined}
              />
              <Row def={requireDef('rebuildCount')} value={`${session.rebuildCount} 次`} />
              <Row def={requireDef('cycles')} value={`${session.periods.length} 个`} />
              <Row def={requireDef('meanContext')} value={session.rows.length > 0 ? `${Math.round(session.requestTotals.A / session.rows.length).toLocaleString('en-US')} token` : '不适用'} />
              <Row def={requireDef('meanCostPerRound')} value={session.rows.length === 0 || session.costs === null ? money(null) : money(session.costs.total / session.rows.length)} />
              <Row def={requireDef('criticalTurn')} value={crossing !== null ? `${crossing.toFixed(1)} 轮（实际累计）` : '未达到（已载入窗口内，或存在无价格请求）'} />
            </>
          ) : (
            <div className="ce-empty">未载入会话；在顶部数据源选择一个会话并代入后，这里显示真实统计。</div>
          )}
        </div>
      </section>

      <section className="ce-section">
        <div className="ce-section-h"><span>理论值（当前单价与窗口参数下）</span><small>解析推导</small></div>
        {r === null && (
          <div className="ce-note">当前模型不在价目表中；理论值里的费用相关项不适用。可在「计算器 · 价格」手动填单价后恢复。</div>
        )}
        <div className="ce-table">
          <Row def={requireDef('hitShareTarget')} value={pct(props.hitShare)} />
          <Row def={requireDef('criticalHitRate')} value={r === null ? '不适用（无价格）' : pct(criticalHitRate(r, props.hitShare))} />
          {realMode
            ? (
              <Row
                def={requireDef('criticalTurn')}
                value={(() => {
                  const crossing = shareCrossing(session.shareCurve, props.hitShare)
                  if (crossing !== null) return `${crossing.toFixed(1)} 轮（实际累计优先）`
                  if (r === null) return '不适用（无价格）'
                  const m = cumulativeCriticalTurn(session.k, r, props.hitShare)
                  return m === null || session.nonMonotonic ? '不适用（回落轨迹）' : `${m.toFixed(1)} 轮（外推）`
                })()}
              />
            )
            : (
              <Row
                def={requireDef('criticalTurn')}
                value={(() => {
                  if (r === null) return '不适用（无价格）'
                  const m = sim === null ? null : cumulativeCriticalTurn(sim.k, r, props.hitShare)
                  return m === null ? '不适用' : `${m.toFixed(1)} 轮`
                })()}
              />
            )}
          <Row def={requireDef('singleTurnBoundary')} value={(() => {
            if (r === null) return '不适用（无价格）'
            const boundary = singleTurnBoundary(props.window, r)
            return boundary === null ? '不适用' : `${Math.round(boundary).toLocaleString('en-US')} token`
          })()} />
          {realMode && session.k !== null && session.rows.length >= 2 && (
            <Row def={requireDef('shapeKBounds')} value={(() => {
              const bounds = shapeFactorBounds(session.rows.length, session.rows[session.rows.length - 1]?.input ?? 1)
              return bounds === null ? '不适用' : `${bounds.min.toFixed(3)} … ${bounds.max.toFixed(3)}`
            })()} note={session.nonMonotonic ? '回落轨迹不满足单调假设，此范围仅供参考。' : undefined} />
          )}
        </div>
      </section>

      <section className="ce-section">
        <div className="ce-section-h"><span>模拟值（窗口周期参数）</span><small>等长增长假设</small></div>
        <div className="ce-table">
          {sim === null
            ? <div className="ce-empty">当前周期参数无法构成模拟。</div>
            : (
              <>
                <Row def={requireDef('referenceInterval')} value={sim.reference === null ? '不适用' : `${sim.reference.toFixed(1)} 轮`} />
                <Row def={requireDef('referenceTrigger')} value={sim.trigger === null ? '不适用' : `${Math.round(sim.trigger).toLocaleString('en-US')} token`} />
                <Row def={requireDef('capacityTurns')} value={sim.capacity === null ? '不适用' : `${sim.capacity} 轮`} />
                <Row def={requireDef('cost')} value={money(sim.total)} />
              </>
            )}
        </div>
      </section>
    </>
  )
}
