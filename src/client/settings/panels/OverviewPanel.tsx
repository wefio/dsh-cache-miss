/**
 * Overview panel: the session's headline numbers plus the two structure bars,
 * so the difference between token hit rate and hit-cost share is directly
 * visible. Real data and the simulated model run follow one layout; every
 * simulated number is tagged.
 */
import { useState } from 'react'
import type { DerivedSession } from '../stats'
import { rankedModelOptions } from '../pricing-adapter'
import { seenModelCounts } from '../../prices'
import { tooltipOf } from '../metrics'
import { CompositionBar, LegendRows, Metric, FEE_COLORS, Count, ModelPicker } from '../ui'
import { CURRENCY, formatCost } from '../../prices'

/** One-shot prompt the user pastes into any session to add the tool to it; the
 * plugin adds the declaration on the next step, and it then stays available for
 * the rest of that session. */
const ACTIVATION_PROMPT = '用 session_economics 工具读取本会话的真实缓存经济数据，把返回的统计复述一遍即可，不用额外分析。'

/** Copy-to-clipboard row for the activation prompt; a failed copy keeps the text selectable. */
function ActivationPromptRow() {
  const [copied, setCopied] = useState(false)
  return (
    <div className="ce-note" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <span>
        本插件的 session_economics 工具按需加载（不占提示词）：在会话里发一次下面这句，工具从
        <strong>下一轮</strong>
        起加入该会话，此后可随时调用。激活提示词：
      </span>
      <code style={{ fontSize: 11.5 }}>{ACTIVATION_PROMPT}</code>
      <button
        type="button"
        className="ce-btn"
        style={{ padding: '2px 10px', fontSize: 11.5 }}
        onClick={() => {
          void navigator.clipboard?.writeText(ACTIVATION_PROMPT)
            .then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) })
            .catch(() => { /* selection fallback: the code element stays selectable */ })
        }}
      >
        {copied ? '已复制' : '复制'}
      </button>
    </div>
  )
}

const money = (value: number | null | undefined): string =>
  value === null || value === undefined || !Number.isFinite(value) ? '不适用（无价格）' : `${CURRENCY}${formatCost(value)}`
const pct = (value: number | null | undefined): string =>
  value === null || value === undefined || !Number.isFinite(value) ? '不适用' : `${(value * 100).toFixed(3)}%`

export function OverviewPanel(props: {
  session: DerivedSession | null
  simulated: {
    total: number | null
    input: number
    output: number
    miss: number
    hitRate: number | null
    requests: number
    meanCost: number | null
    meanContext: number | null
  } | null
  /** Segment index → the model whose prices replace that segment's own. */
  priceOverrides: Readonly<Record<number, string>>
  onPriceOverride: (segmentIndex: number, modelId: string) => void
  onFocusModel: (modelId: string) => void
}) {
  const session = props.session
  const seen = seenModelCounts()
  if (session !== null) {
    const costs = session.costs
    const unconfirmed = session.rows.filter(row => row.cacheUnconfirmed).length
    const shareHitInput = costs !== null && costs.hit + costs.miss > 0
      ? costs.hit / (costs.hit + costs.miss)
      : null
    const hitShareTotal = costs !== null && costs.total > 0 ? costs.hit / costs.total : null
    const meanContext = session.rows.length > 0 ? session.totals.A / session.rows.length : null
    const meanCost = costs !== null && session.rows.length > 0 ? costs.total / session.rows.length : null
    const tokenTotal = session.totals.A + session.totals.O
    return (
      <>
        <div className="ce-metrics">
          <Metric label="累计费用" value={money(costs?.total ?? null)} tip={tooltipOf('cost')} />
          <Metric label="累计 token（输入+输出）" tip={`输入（命中+未命中）+ 输出，截至代入时刻；不含之后新增调用。与「Token 用量」卡片首行同口径（卡片可能另含少量请求头等非 assistant 计量）。`} value={`${Math.round(tokenTotal).toLocaleString('en-US')}`} />
          <Metric label="累计输入 token" value={`${Math.round(session.totals.A).toLocaleString('en-US')}`} tip={tooltipOf('hitRateToken')} />
          <Metric label="累计输出 token" value={`${Math.round(session.totals.O).toLocaleString('en-US')}`} />
          <Metric label="缓存命中率（token）" value={pct(session.totals.A > 0 ? session.totals.H / session.totals.A : null)} tip={tooltipOf('hitRateToken')} />
          <Metric label="累计未命中 token" value={`${Math.round(session.totals.U).toLocaleString('en-US')}`} tip={tooltipOf('rebuildCount')} />
          <Metric label="请求次数" tip={`有计量账单的请求（计费分母），截至代入时刻。${session.stepStarts === null ? '' : `官方步数 ${session.stepStarts} = 本值 + 中断 ${session.interrupted ?? '?'} + 无 usage 消息 ${session.skipped} 条。`}`} value={`${session.rows.length}`} />
          {session.stepStarts !== null && (
            <Metric label="官方步数（日志 step/start）" tip={`与会话统计「步」同口径：日志 step/start 事件计数，截至代入时刻；不含代入后新增的调用。其中中断等没有 usage 落地的步 ${session.interrupted ?? '?'} 次和无 usage 消息 ${session.skipped} 条不计入 token。`} value={`${session.stepStarts}`} />
          )}
          <Metric label="平均每轮费用" value={money(meanCost)} tip={tooltipOf('meanCostPerRound')} />
          <Metric label="平均上下文长度" value={meanContext === null ? '不适用' : `${Math.round(meanContext).toLocaleString('en-US')}`} tip={tooltipOf('meanContext')} />
          <Metric label="模型数 / 计费段" value={`${session.modelCount} / ${session.segmentCount}`} />
          <Metric label="缓存周期数" value={`${session.periods.length}`} tip={tooltipOf('cycles')} />
        </div>
        <div className="ce-note">
          真实数据{session.hasMore ? ' · 仅已载入窗口' : ' · 全会话'}{session.skipped > 0 ? ` · 跳过 ${session.skipped} 条无 usage 消息` : ''}
          {unconfirmed > 0 ? ` · ${unconfirmed} 条未上报缓存字段（按全价未命中计）` : ''}
          {costs === null ? ' · 有模型不在价目表中，费用类指标不适用' : ''}
          {session.readNote !== undefined ? ` · ${session.readNote}` : ''}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 18, alignItems: 'start' }}>
          <section className="ce-section">
            <div className="ce-section-h"><span>Token 结构</span></div>
            <CompositionBar
              segments={[
                { label: '缓存命中', value: session.totals.H, color: FEE_COLORS.hit },
                { label: '原价输入（未命中）', value: session.totals.U, color: FEE_COLORS.miss },
                { label: '输出', value: session.totals.O, color: FEE_COLORS.out },
              ]}
            />
            <LegendRows
              items={[
                { label: '缓存命中', color: FEE_COLORS.hit, share: tokenTotal > 0 ? session.totals.H / tokenTotal : null },
                { label: '原价输入（未命中）', color: FEE_COLORS.miss, share: tokenTotal > 0 ? session.totals.U / tokenTotal : null },
                { label: '输出', color: FEE_COLORS.out, share: tokenTotal > 0 ? session.totals.O / tokenTotal : null },
              ]}
            />
            <div className="ce-note">token 口径：命中 {Math.round(session.totals.H).toLocaleString('en-US')} · 未命中 {Math.round(session.totals.U).toLocaleString('en-US')} · 输出 {Math.round(session.totals.O).toLocaleString('en-US')}</div>
          </section>
          <section className="ce-section">
            <div className="ce-section-h"><span>费用结构</span><small>总账单口径</small></div>
            {costs === null ? (
              <div className="ce-note">会话里有模型不在价目表中，费用结构不适用；token 结构不受影响。可在下方「分段与周期」给计费段手动选价目，选完即恢复。</div>
            ) : (
              <>
                <CompositionBar
                  segments={[
                    { label: '缓存命中', value: costs.hit, color: FEE_COLORS.hit },
                    { label: '原价输入（未命中）', value: costs.miss, color: FEE_COLORS.miss },
                    { label: '输出', value: costs.out, color: FEE_COLORS.out },
                  ]}
                />
                <LegendRows
                  items={[
                    { label: '缓存命中', color: FEE_COLORS.hit, share: hitShareTotal },
                    { label: '原价输入（未命中）', color: FEE_COLORS.miss, share: costs.total > 0 ? costs.miss / costs.total : null },
                    { label: '输出', color: FEE_COLORS.out, share: costs.total > 0 ? costs.out / costs.total : null },
                  ]}
                />
                <div className="ce-note">
                  缓存命中费占输入账单 {pct(shareHitInput)}（输入内口径，见「指标」），占总账单 {pct(hitShareTotal)}；命中率是 token 口径，两者不同并不矛盾。
                </div>
              </>
            )}
          </section>
        </div>
        <ActivationPromptRow />
        <section className="ce-section">
          <div className="ce-section-h"><span>分段与周期</span><small>点计费段可换价目表</small></div>
          <div className="ce-table">
            <div className="ce-tr ce-th" style={{ gridTemplateColumns: 'minmax(140px,1.3fr) .7fr 1fr .9fr' }}>
              <span className="ce-name">计费段（模型切换切分）</span><span className="ce-num">请求数</span><span className="ce-num">未命中</span><span className="ce-num">费用</span>
            </div>
            {session.segments.map((segment, index) => {
              const original = segment.model === '' ? segment.provider : segment.model
              const override = props.priceOverrides[index] ?? ''
              const pickerValue = override === '' ? original : override
              return (
                <div key={`${segment.model}-${index}`} className="ce-tr" style={{ gridTemplateColumns: 'minmax(140px,1.3fr) .7fr 1fr .9fr' }}>
                  <span className="ce-name" style={{ color: override === '' ? undefined : 'var(--ce-hit)' }}>
                    <ModelPicker
                      value={pickerValue}
                      options={[
                        { id: pickerValue, label: override === '' ? `${original}（原始价）` : `${override} 的价目` },
                        ...rankedModelOptions({}, seen).filter(option => option.id !== pickerValue),
                      ]}
                      onPick={id => props.onPriceOverride(index, id)}
                    />
                  </span>
                  <span className="ce-num">{segment.requests}</span>
                  <span className="ce-num"><Count value={segment.miss} /></span>
                  <span className="ce-num">{money(segment.cost)}</span>
                </div>
              )
            })}
            <div className="ce-tr ce-total" style={{ gridTemplateColumns: 'minmax(140px,1.3fr) .7fr 1fr .9fr' }}>
              <span className="ce-name">缓存周期（重建切分）</span><span className="ce-num">{session.periods.length}</span>
              <span className="ce-num"><Count value={session.totals.U} /></span>
              <span className="ce-num">{money(costs === null ? null : costs.total)}</span>
            </div>
          </div>
          <div className="ce-note">换价目表只改计价，token 量不变；被替换的段名变蓝。选中模型可在「计算器 · 价格」里临时改单价。</div>
        </section>
      </>
    )
  }
  if (props.simulated === null) return <div className="ce-empty">当前参数无法构成模拟；请到「计算器」检查参数。</div>
  const sim = props.simulated
  return (
    <>
      <div className="ce-metrics">
        <Metric label="累计费用（模拟）" value={money(sim.total)} tip={tooltipOf('cost')} />
        <Metric label="累计输入 token（模拟）" value={`${Math.round(sim.input).toLocaleString('en-US')}`} />
        <Metric label="累计输出 token（模拟）" value={`${Math.round(sim.output).toLocaleString('en-US')}`} />
        <Metric label="预计缓存命中率" value={pct(sim.hitRate)} tip={tooltipOf('hitRateToken')} />
        <Metric label="累计未命中（模拟）" value={`${Math.round(sim.miss).toLocaleString('en-US')}`} />
        <Metric label="请求次数" value={`${sim.requests}`} />
        <Metric label="平均每轮费用" value={money(sim.meanCost)} />
        <Metric label="平均上下文长度" value={sim.meanContext === null ? '不适用' : `${Math.round(sim.meanContext).toLocaleString('en-US')}`} />
      </div>
      <div className="ce-note">以上全部为参数化模拟口径，不是任何真实会话的观测值。</div>
      <section className="ce-section">
        <div className="ce-section-h"><span>费用结构（模拟）</span></div>
        <div className="ce-note">
          模拟口径下输出费用单独计价，这里不按比例条展示；完整构成与费用曲线见「计算器」面板。
        </div>
      </section>
    </>
  )
}
