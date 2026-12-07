/**
 * Calculator panel: parameters and results side by side.
 *
 * Left rail = the adjustable parameters (prices, window, growth shape, cycle,
 * spend-share target). Right rail = everything the math core returns for the
 * current parameter set: the window cost curve with its minimum, the
 * multi-cycle accumulation, and the shape/critical summary. Results update as
 * parameters move; every derived number is deterministic and tagged 模拟.
 */
import { useMemo } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import {
  billShares, capacityLimit, criticalHitRate, cumulativeCriticalTurn, curveDeltas,
  cycleArea, cycleAverageCost, cycleCost, cycleMiss, growthFacts, missToHitRatio,
  referenceCycle, referenceTriggerLength, shapeFactorBounds, singleTurnBoundary,
  type GrowthCurve, type Prices,
} from '../../../math'
import { CURRENCY, formatCost, seenModelCounts } from '../../prices'
import { rankedModelOptions } from '../pricing-adapter'
import { PRICE_UNIT_LABEL } from './labels'
import { ModelPicker, Section, SliderField, FEE_COLORS, CompositionBar, LegendRows, DataTable, CostCurveFigure, Metric, shareCrossing } from '../ui'
import type { ImportedSession } from '../session-import'

const money = (value: number | null | undefined): string =>
  value === null || value === undefined || !Number.isFinite(value) ? '不适用（无价格）' : `${CURRENCY}${formatCost(value)}`
const pct = (value: number | null | undefined): string =>
  value === null || value === undefined || !Number.isFinite(value) ? '不适用' : `${(value * 100).toFixed(3)}%`
const num = (value: number): string =>
  Number.isFinite(value) ? value.toLocaleString('en-US', { maximumFractionDigits: 0 }) : '—'

/** The calculator panel's bound state, owned by the shell so tabs preserve it. */
export interface CalculatorState {
  readonly hitShare: number
  readonly cycles: number
}

export function CalculatorPanel(props: {
  ctx: Context
  modelId: string
  onModelId: (id: string) => void
  /** `undefined` = the model is not in any price catalog; money outputs then
   * read 不适用 until a price is entered in the 价格 section. */
  prices: Prices | undefined
  onPrices: (prices: Prices) => void
  window: number
  onWindow: (value: number) => void
  finalLength: number
  onFinalLength: (value: number) => void
  requests: number
  onRequests: (value: number) => void
  curve: GrowthCurve
  onCurve: (value: GrowthCurve) => void
  alpha: number
  onAlpha: (value: number) => void
  outputPerTurn: number
  onOutputPerTurn: (value: number) => void
  cycleStart: number
  onCycleStart: (value: number) => void
  cycleStep: number
  onCycleStep: (value: number) => void
  cyclePrefix: number
  onCyclePrefix: (value: number) => void
  boundaryCost: number
  onBoundaryCost: (value: number) => void
  state: CalculatorState
  onState: (state: CalculatorState) => void
  imported: ImportedSession | null
  priceEditsCount: number
}) {
  void props.ctx

  // Picker ranking inputs: session usage counts, then the live price cache.
  const usedCounts: Record<string, number> = {}
  for (const request of props.imported?.requests ?? []) {
    if (request.model !== '') usedCounts[request.model] = (usedCounts[request.model] ?? 0) + 1
  }


  const lab = useMemo(() => {
    const deltas = curveDeltas(Math.max(1, Math.round(props.requests)), props.finalLength, props.curve, props.alpha, true)
    const facts = deltas === null ? null : growthFacts(deltas)
    if (facts === null) return null
    const totals = { A: facts.A, U: facts.U, O: props.outputPerTurn * facts.m, H: facts.H }
    const prices = props.prices
    if (prices === undefined) {
      // Token facts stay available; every money-shaped value reads unknown.
      return {
        facts,
        totals,
        shares: null,
        r: null,
        mCrit: null,
        hCrit: null,
        boundary: null,
        kBounds: shapeFactorBounds(facts.m, facts.N),
        crossing: null,
        unpriced: true as const,
      }
    }
    const r = missToHitRatio(prices)
    return {
      facts,
      totals,
      shares: billShares(totals, prices),
      r,
      mCrit: cumulativeCriticalTurn(facts.k, r, props.state.hitShare),
      hCrit: criticalHitRate(r, props.state.hitShare),
      boundary: singleTurnBoundary(props.window, r),
      kBounds: shapeFactorBounds(facts.m, facts.N),
      crossing: shareCrossing(facts.lengths.map(length => length / Math.max(1, facts.N)), props.state.hitShare),
      unpriced: false as const,
    }
  }, [props.requests, props.finalLength, props.curve, props.alpha, props.outputPerTurn, props.prices, props.window, props.state.hitShare])

  const cycle = useMemo(() => {
    const params = {
      startLength: props.cycleStart,
      step: props.cycleStep,
      reusablePrefix: props.cyclePrefix,
      boundaryCost: props.boundaryCost,
      outputPerRequest: props.outputPerTurn,
    }
    const prices = props.prices
    const capacity = capacityLimit(props.window, props.cycleStart, props.cycleStep)
    const points: Array<{ m: number; average: number }> = []
    if (prices !== undefined && capacity !== null && capacity >= 2) {
      for (let index = 1; index <= 64; index += 1) {
        const m = Math.max(2, Math.round((capacity * index) / 64))
        const average = cycleAverageCost(params, prices, m)
        if (average !== null) points.push({ m, average })
      }
    }
    const reference = prices === undefined ? null : referenceCycle(params, prices)
    const atReference = prices === undefined || reference === null
      ? null
      : cycleCost(params, prices, Math.max(2, Math.round(reference)))
    const m = Math.max(2, Math.round(props.requests))
    const q = Math.max(1, Math.round(props.state.cycles))
    const area = cycleArea(params, m)
    const miss = cycleMiss(params, m)
    const cost = prices === undefined ? null : cycleCost(params, prices, m)
    if (area === null || miss === null || cost === null || prices === undefined) {
      return {
        params,
        capacity,
        points,
        reference,
        trigger: prices === undefined ? null : referenceTriggerLength(params, prices),
        atReference,
        run: null,
      }
    }
    const turns = q * m
    const total = q * cost
    return {
      params,
      capacity,
      points,
      reference,
      trigger: referenceTriggerLength(params, prices),
      atReference,
      run: {
        m, q, turns,
        area: q * area,
        miss: q * miss,
        output: q * props.outputPerTurn * m,
        total,
        perTurn: total / turns,
        perThousand: (1000 * total) / turns,
        hitRate: area > 0 ? (q * area - q * miss) / (q * area) : null,
      },
    }
  }, [props.cycleStart, props.cycleStep, props.cyclePrefix, props.boundaryCost, props.outputPerTurn, props.prices, props.window, props.requests, props.state.cycles])

  const shares = lab?.shares ?? null
  const totals = lab?.totals
  const run = cycle.run

  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(255px, 1fr))', gap: 18, alignItems: 'start' }}>
      <div className="ce-col" style={{ display: 'grid', gap: 18, minWidth: 0 }}>
        <Section title="价格" aside={props.modelId}>
          <ModelPicker
            value={props.modelId}
            options={rankedModelOptions(usedCounts, seenModelCounts())}
            onPick={id => {
              props.onModelId(id)
            }}
          />
          {props.prices === undefined && (
            <div className="ce-note">目录里没有这个模型的价格；拖动下面任一滑杆即临时设定单价，费用结果随之恢复。</div>
          )}
          <SliderField
            label="缓存命中 P_hit" unit={PRICE_UNIT_LABEL}
            value={props.prices?.hit ?? 0} min={0} max={1} step={0.001}
            onChange={hit => props.onPrices({ hit, miss: props.prices?.miss ?? 0, output: props.prices?.output ?? 0 })}
          />
          <SliderField
            label="缓存未命中 P_miss" unit={PRICE_UNIT_LABEL}
            value={props.prices?.miss ?? 0} min={0} max={3} step={0.01}
            onChange={miss => props.onPrices({ hit: props.prices?.hit ?? 0, miss, output: props.prices?.output ?? 0 })}
          />
          <SliderField
            label="输出 P_out" unit={PRICE_UNIT_LABEL}
            value={props.prices?.output ?? 0} min={0} max={8} step={0.01}
            onChange={output => props.onPrices({ hit: props.prices?.hit ?? 0, miss: props.prices?.miss ?? 0, output })}
          />
          <div className="ce-note">价格比 r = {lab?.r === null || lab?.r === undefined ? '不适用' : lab.r.toFixed(2)}{props.priceEditsCount > 0 ? ` · ${props.priceEditsCount} 处临时改动` : props.prices === undefined ? ' · 无价格' : ' · 目录价'}</div>
        </Section>

        <Section title="增长假设" aside="离散序列">
          <SliderField label="上下文窗口上限" unit="token" value={props.window} min={8_000} max={2_000_000} step={1_000} onChange={props.onWindow} />
          <SliderField label="会话最终长度" unit="token" value={props.finalLength} min={1_000} max={2_000_000} step={1_000} onChange={props.onFinalLength} />
          <SliderField label="请求次数 m" unit="次" value={props.requests} min={2} max={2_000} step={1} onChange={value => props.onRequests(Math.round(value))} />
          <select className="ce-select" value={props.curve} onChange={(event) => props.onCurve(event.target.value as GrowthCurve)}>
            <option value="accelerating">后期加速 x²（κ = 1/3）</option>
            <option value="linear">等速增长 x（κ = 1/2）</option>
            <option value="decelerating">前期增长快 2x−x²（κ = 2/3）</option>
            <option value="power">幂函数 x^α</option>
          </select>
          {props.curve === 'power' && (
            <SliderField label="增长指数 α" value={props.alpha} min={0.2} max={4} step={0.1} onChange={props.onAlpha} />
          )}
          <SliderField label="平均输出 o" unit="token/轮" value={props.outputPerTurn} min={0} max={4_000} step={50} onChange={props.onOutputPerTurn} />
        </Section>

        <Section title="窗口周期" aside="等长增长">
          <SliderField label="压缩后起始长度（B）" unit="token" value={props.cycleStart} min={0} max={200_000} step={1_000} onChange={props.onCycleStart} />
          <SliderField label="每轮新增 s" unit="token" value={props.cycleStep} min={100} max={200_000} step={100} onChange={props.onCycleStep} />
          <SliderField label="压缩后仍命中的前缀（p）" unit="token" value={props.cyclePrefix} min={0} max={200_000} step={1_000} onChange={props.onCyclePrefix} />
          <SliderField label="每次压缩的费用（K）" unit={CURRENCY} value={props.boundaryCost} min={0} max={0.2} step={0.001} onChange={props.onBoundaryCost} />
          <SliderField label="压缩次数" unit="次" value={props.state.cycles} min={1} max={100} step={1} onChange={value => props.onState({ ...props.state, cycles: Math.round(value) })} />
        </Section>

        <Section title="命中花费占比目标" aside="衡量尺">
          <SliderField
            label="目标 θ" unit="%"
            value={Math.round(props.state.hitShare * 100)}
            min={5} max={95} step={1}
            onChange={value => props.onState({ ...props.state, hitShare: value / 100 })}
            hint="输入花费中你愿意放在命中上的比例；相关指标跟着它变"
          />
        </Section>
      </div>

      <div className="ce-col" style={{ display: 'grid', gap: 18, minWidth: 0 }}>
        <Section title="多周期累计" aside={run === null ? undefined : `${run.q} 次压缩 × ${run.m} 轮`}>
          {run === null
            ? <div className="ce-empty">当前参数无法构成一个周期。</div>
            : (
              <DataTable
                grid="minmax(120px,1.5fr) 1fr"
                head={['指标', '累计']}
                rows={[
                  ['压缩次数', `${run.q}`],
                  ['总轮数', num(run.turns)],
                  ['累计输入 token', num(run.area)],
                  ['累计未命中 token', num(run.miss)],
                  ['累计输出 token', num(run.output)],
                  ['总费用（含每次压缩费 K）', money(run.total)],
                  ['平均每轮', money(run.perTurn)],
                  ['摊到每千轮', money(run.perThousand)],
                ]}
              />
            )}
        </Section>

        <Section title="形状与临界" aside="模拟 · 单调增长假设">
          {lab === null
            ? <div className="ce-empty">当前参数无法构成一条增长轨迹（检查 N 与 m）。</div>
            : (
              <>
                <div className="ce-metrics">
                  <Metric label="命中花费占比达标轮次" value={lab.mCrit === null ? '不适用' : `${lab.mCrit.toFixed(1)} 轮`} />
                  <Metric label="达标线" value={pct(lab.hCrit)} />
                  <Metric label="单轮临界长度" value={lab.boundary === null ? '不适用' : num(lab.boundary)} />
                </div>
                <DataTable
                  grid="minmax(120px,1.4fr) 1fr"
                  head={['指标', '值']}
                  rows={[
                    ['增长形状 k', lab.facts.k === null ? '不适用' : lab.facts.k.toFixed(4)],
                    ['同长度下 k 的范围', lab.kBounds === null ? '不适用' : `${lab.kBounds.min.toFixed(3)} … ${lab.kBounds.max.toFixed(3)}`],
                    ['累计输入 token', num(lab.facts.A)],
                    ['累计输出 token', num(totals?.O ?? 0)],
                  ]}
                />
                <div className="ce-note">
                  达标线/轮次：累计命中率超过 h_crit（即过了 m_crit 轮）时，命中部分占总输入花费超过 θ（默认 50% 即两类费用持平）。
                  单调增长假设下的解析值；真实轨迹请看「指标」的实际统计。
                </div>
              </>
            )}
        </Section>

        <Section title="费用构成（模拟，单轮序列口径）" aside={`单价 ${CURRENCY}/M`}>
          {shares === null ? (
            <div className="ce-note">当前模型无价格，费用构成不适用；在「价格」里手动填单价后恢复。</div>
          ) : (
            <>
              <CompositionBar
                segments={[
                  { label: '缓存命中', value: shares.costHit, color: FEE_COLORS.hit },
                  { label: '原价输入（未命中）', value: shares.costMiss, color: FEE_COLORS.miss },
                  { label: '输出', value: shares.costOutput, color: FEE_COLORS.out },
                ]}
              />
              <LegendRows
                items={[
                  { label: '缓存命中', color: FEE_COLORS.hit, share: shares.hitShare },
                  { label: '原价输入（未命中）', color: FEE_COLORS.miss, share: shares.missShare },
                  { label: '输出', color: FEE_COLORS.out, share: shares.outputShare },
                ]}
              />
            </>
          )}
          <div className="ce-note">占比为总费用口径（含输出）；输入内口径见「指标」。</div>
        </Section>
      </div>
    </div>

    <Section title="窗口长度与平均成本" aside="模拟">
      {props.prices === undefined ? (
        <div className="ce-note">当前模型无价格，费用曲线不适用；在「价格」里手动填单价后恢复。</div>
      ) : (
        <CostCurveFigure
          points={cycle.points}
          reference={cycle.reference}
          current={cycle.capacity}
          currentLabel="不压缩轮数"
          height={240}
        />
      )}
      <DataTable
        grid="repeat(auto-fit, minmax(150px, 1fr))"
        head={['平均费用最低的压缩间隔（m_ref）', '间隔末端的上下文长度（T_ref）', '该间隔的每周期费用', '不压缩能撑的轮数']}
        rows={[[cycle.reference === null ? '不适用' : `${cycle.reference.toFixed(1)} 轮`, cycle.trigger === null ? '不适用' : num(cycle.trigger), money(cycle.atReference), cycle.capacity === null ? '不适用' : num(cycle.capacity)]]}
      />
      <div className="ce-note">模拟费用函数的极小值位置，不是实际策略建议；参数移动时曲线与极小值实时更新。</div>
    </Section>
    </>
  )
}
