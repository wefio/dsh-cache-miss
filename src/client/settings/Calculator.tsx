/**
 * 上下文费用计算器 — the settings page shell.
 *
 * Four tab panels share one data layer (`stats.ts`) and one metric registry
 * (`metrics.ts`); the shell owns source selection, persisted lab parameters and
 * cross-panel state. Every panel stays mounted when tabs switch (hidden with
 * `display:none`), so trace zoom and hover survive a tab round-trip.
 *
 * Principles enforced here: real observations, theoretical derivations and
 * parameterized simulation are always tagged as such, and nothing recommends a
 * strategy.
 */
import { useEffect, useMemo, useState } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import {
  capacityLimit, curveDeltas, missToHitRatio, referenceCycle, referenceTriggerLength,
  singleTurnBoundary, type GrowthCurve, type Prices,
} from '../../math'
import { ensurePriceModel, livePriceDate, resolveModelPrice, subscribePrices } from '../prices'
import { importSession, listSessions, scopeToWindow, type ImportedSession } from './session-import'
import { deriveSession, deriveModelTrace, type DerivedSession } from './stats'
import { readLabState, writeLabState } from './lab-state'
import { fitFromSession, type FitResult } from './fit'
import { PRICE_SNAPSHOT as BUNDLED_SNAPSHOT } from './pricing-adapter'
import { STYLES, Tabs, Panel } from './ui'
import { OverviewPanel } from './panels/OverviewPanel'
import { TracePanel, type TraceState } from './panels/TracePanel'
import { CalculatorPanel } from './panels/CalculatorPanel'
import { MetricsPanel } from './panels/MetricsPanel'

/** Storage switch remembering the active tab. */
const TAB_FLAG = 'dsh-cache-miss:tab'

/** Storage switch remembering the real-data caliber: whole log or loaded window. */
const SCOPE_FLAG = 'dsh-cache-miss:scope'

/** The two real-data calibers the page can show. */
export type DataScope = 'full' | 'window'

function readTab(): string {
  try {
    return globalThis.localStorage?.getItem(TAB_FLAG) ?? 'overview'
  } catch {
    return 'overview'
  }
}

function writeTab(tab: string): void {
  try {
    globalThis.localStorage?.setItem(TAB_FLAG, tab)
  } catch {
    // Storage unavailable: the tab still switches for this view.
  }
}

function readScope(): DataScope {
  try {
    return globalThis.localStorage?.getItem(SCOPE_FLAG) === 'window' ? 'window' : 'full'
  } catch {
    return 'full'
  }
}

function writeScope(scope: DataScope): void {
  try {
    globalThis.localStorage?.setItem(SCOPE_FLAG, scope)
  } catch {
    // Storage unavailable: the caliber still switches for this view.
  }
}

export function CalculatorPage({ ctx }: { ctx: Context; close: () => void }) {
  // Lab presets survive a reload; prices always come back from the catalog.
  const remembered = useMemo(() => readLabState(), [])
  const [tab, setTab] = useState(readTab)
  const [scope, setScope] = useState<DataScope>(readScope)
  const [modelId, setModelId] = useState(remembered.modelId)
  // Edited prices live only in this page; nothing is written back or persisted.
  const [priceEdits, setPriceEdits] = useState<Readonly<Record<string, Prices>>>({})
  // Per-segment price-source overrides: segment index → model id.
  const [priceOverrides, setPriceOverrides] = useState<Readonly<Record<number, string>>>({})
  const [catalogVersion, bumpCatalog] = useState(0)
  // Provenance follows the data in force: the live refresh date when present,
  // the bundled snapshot date otherwise.
  const priceSourceLabel = useMemo(
    () => livePriceDate() === null
      ? `models.dev 打包快照 ${BUNDLED_SNAPSHOT}`
      : `models.dev 实时缓存 · 刷新于 ${livePriceDate()}`,
    [catalogVersion],
  )

  const [window, setWindow] = useState(remembered.window)
  const [finalLength, setFinalLength] = useState(remembered.finalLength)
  const [requests, setRequests] = useState(remembered.requests)
  const [curve, setCurve] = useState<GrowthCurve>(remembered.curve)
  const [alpha, setAlpha] = useState(remembered.alpha)
  const [outputPerTurn, setOutputPerTurn] = useState(remembered.outputPerTurn)
  const [cycleStart, setCycleStart] = useState(remembered.cycleStart)
  const [cycleStep, setCycleStep] = useState(remembered.cycleStep)
  const [cyclePrefix, setCyclePrefix] = useState(remembered.cyclePrefix)
  const [boundaryCost, setBoundaryCost] = useState(remembered.boundaryCost)
  const [hitShare, setHitShare] = useState(remembered.hitShare)
  const [cycles, setCycles] = useState(remembered.cycles)

  const [sessions, setSessions] = useState<ReadonlyArray<{ id: string; title: string }>>([])
  const [sessionId, setSessionId] = useState('')
  const [imported, setImported] = useState<ImportedSession | null>(null)
  const [importing, setImporting] = useState(false)
  const [trace, setTrace] = useState<TraceState>({ series: 'input', range: null })

  /**
   * A model's live price: the edited triple if any, otherwise the catalog one.
   * `undefined` = no price in force: real cost metrics then read 不适用, and
   * the simulation leaves its money columns empty until a price is entered.
   */
  const effectivePrices = (id: string): Prices | undefined => {
    const edited = priceEdits[id]
    if (edited !== undefined) return edited
    const resolved = resolveModelPrice(id)
    return resolved === undefined ? undefined : { hit: resolved.cacheRead, miss: resolved.input, output: resolved.output }
  }
  const prices = effectivePrices(modelId)

  // Persist only the knobs; a manual price edit is not a preset.
  useEffect(() => {
    writeLabState({
      modelId, window, finalLength, requests, curve, alpha, outputPerTurn,
      cycleStart, cycleStep, cyclePrefix, boundaryCost, hitShare, cycles,
    })
  }, [modelId, window, finalLength, requests, curve, alpha, outputPerTurn, cycleStart, cycleStep, cyclePrefix, boundaryCost, hitShare, cycles])

  // The client owns the session catalogue; read it once the panel mounts.
  useEffect(() => { setSessions(listSessions(ctx)) }, [ctx])

  useEffect(() => {
    // Models the session ran on go through the same ensure path the notice
    // line uses: already-priced is a no-op, otherwise one deduplicated refresh.
    if (imported !== null) {
      for (const id of new Set(imported.requests.map(request => request.model).filter(id => id !== ''))) {
        ensurePriceModel(id)
      }
    }
    return subscribePrices(() => bumpCatalog(version => version + 1))
  }, [imported])

  /** Price one request by its own model, with the segment override applied.
   * `undefined` marks the request unpriced, which keeps its tokens but marks
   * every money aggregate unknown. Segment indexes follow the scoped view. */
  const priceOf = (request: ImportedSession['requests'][number], index: number): Prices | undefined => {
    const segments = scopedImported?.segments ?? []
    const segmentIndex = segments.findIndex(segment => index >= segment.from && index <= segment.to)
    const override = segmentIndex < 0 ? undefined : priceOverrides[segmentIndex]
    if (override !== undefined) return effectivePrices(override)
    const model = request.model === '' ? modelId : request.model
    return effectivePrices(model)
  }

  /** The imported session under the selected real-data caliber. */
  const scopedImported = useMemo(() => (
    imported === null ? null : scope === 'window' ? scopeToWindow(imported) : imported
  ), [imported, scope])

  const real: DerivedSession | null = useMemo(() => (
    scopedImported === null ? null : deriveSession(scopedImported, priceOf)
  ), [scopedImported, priceOf])

  /** Whether the two calibers actually differ for this import. */
  const hasWindowScope = imported !== null
    && imported.windowRequests !== null
    && imported.windowRequests < imported.requests.length

  // The model-run trace for panels when no session is loaded.
  const modelLengths = useMemo(() => {
    const deltas = curveDeltas(Math.max(1, Math.round(requests)), finalLength, curve, alpha, true)
    if (deltas === null) return []
    const lengths: number[] = []
    let previous = 0
    for (const delta of deltas) {
      previous += delta
      lengths.push(previous)
    }
    return lengths
  }, [requests, finalLength, curve, alpha])

  const modelSimulated = useMemo(() => {
    if (modelLengths.length === 0) return null
    const trace = deriveModelTrace(modelLengths, prices, outputPerTurn, modelId)
    const last = trace[trace.length - 1]
    if (last === undefined) return null
    // Money-shaped outputs need a price; token-shaped ones never do.
    const r = prices === undefined ? null : missToHitRatio(prices)
    const k = requests >= 2 && last.input > 0
      ? (last.cumInput - last.input) / ((requests - 1) * last.input)
      : null
    return {
      total: last.cumCost,
      input: last.cumInput,
      output: outputPerTurn * requests,
      miss: last.cumMiss,
      hitRate: last.cumInput > 0 ? (last.cumInput - last.cumMiss) / last.cumInput : null,
      requests,
      meanCost: last.cumCost === null ? null : last.cumCost / requests,
      meanContext: last.cumInput / requests,
      k,
      reference: prices === undefined
        ? null
        : referenceCycle(
          { startLength: cycleStart, step: cycleStep, reusablePrefix: cyclePrefix, boundaryCost, outputPerRequest: outputPerTurn },
          prices,
        ),
      trigger: prices === undefined
        ? null
        : referenceTriggerLength(
          { startLength: cycleStart, step: cycleStep, reusablePrefix: cyclePrefix, boundaryCost, outputPerRequest: outputPerTurn },
          prices,
        ),
      capacity: capacityLimit(window, cycleStart, cycleStep),
      boundary: r === null || window <= 0 ? null : singleTurnBoundary(window, r),
    }
  }, [modelLengths, prices, outputPerTurn, modelId, requests, cycleStart, cycleStep, cyclePrefix, boundaryCost, window])

  /** Write fitted session statistics back into the Lab controls. */
  const applyFit = (fit: FitResult): void => {
    const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value))
    if (fit.window !== null) setWindow(clamp(fit.window, 8_000, 2_000_000))
    setFinalLength(Math.round(clamp(fit.finalLength, 1_000, 2_000_000)))
    setRequests(Math.round(clamp(fit.requests, 2, 2_000)))
    setCurve(fit.curve)
    setAlpha(Math.round(clamp(fit.alpha, 0.2, 4) * 100) / 100)
    setOutputPerTurn(Math.round(clamp(fit.outputPerTurn, 0, 4_000)))
    setCycleStart(Math.round(clamp(fit.cycleStart, 0, 2_000_000)))
    setCycleStep(Math.round(clamp(fit.cycleStep, 100, 200_000)))
    setCyclePrefix(Math.round(clamp(fit.cyclePrefix, 0, 2_000_000)))
    setBoundaryCost(clamp(fit.boundaryCost, 0, 0.2))
    setCycles(Math.round(clamp(fit.cycles, 1, 100)))
  }

  const priceEditsCount = Object.keys(priceEdits).length

  return (
    <>
      <style>{STYLES}</style>
      <div className="ce-root">
        <header className="ce-head">
          <div>
            <h1 className="ce-h1">上下文费用计算器</h1>
            <p className="ce-sub">{priceSourceLabel} · 真实观测 / 理论推导 / 参数化模拟分开标注 · 不含策略建议</p>
          </div>
        </header>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="ce-note" style={{ flex: '0 0 auto' }}>数据源</span>
          <select
            className="ce-select"
            style={{ flex: '1 1 220px' }}
            value={sessionId}
            onChange={(event) => setSessionId(event.target.value)}
          >
            <option value="">— 模型模拟（当前参数）—</option>
            {sessions.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}
          </select>
          <button
            className="ce-btn"
            type="button"
            disabled={sessionId === '' || importing}
            onClick={() => {
              if (sessionId === '') return
              setImporting(true)
              void importSession(ctx, sessionId)
                .then((result) => {
                  setImported(result)
                  setPriceOverrides({})
                  if (result !== null) {
                    const fit = fitFromSession(result)
                    if (fit !== null) applyFit(fit)
                  }
                })
                .finally(() => setImporting(false))
            }}
          >
            {importing ? '读取中…' : '代入'}
          </button>
          {imported !== null && (
            <button className="ce-btn" type="button" onClick={() => { setImported(null); setSessionId(''); setPriceOverrides({}) }}>
              还原模拟
            </button>
          )}
          {hasWindowScope && (
            <span style={{ display: 'flex', gap: 0, marginLeft: 'auto' }} role="group" aria-label="统计口径">
              <button
                className="ce-btn"
                type="button"
                aria-pressed={scope === 'full'}
                style={{ padding: '3px 10px', fontSize: 11.5, borderRadius: '6px 0 0 6px', opacity: scope === 'full' ? 1 : 0.7 }}
                onClick={() => { setScope('full'); writeScope('full') }}
              >
                全会话
              </button>
              <button
                className="ce-btn"
                type="button"
                aria-pressed={scope === 'window'}
                style={{ padding: '3px 10px', fontSize: 11.5, borderRadius: '0 6px 6px 0', opacity: scope === 'window' ? 1 : 0.7 }}
                onClick={() => { setScope('window'); writeScope('window') }}
              >
                仅已载入窗口
              </button>
            </span>
          )}
        </div>

        <Tabs
          tabs={[
            { id: 'overview', label: '概览' },
            { id: 'trace', label: '轨迹' },
            { id: 'calculator', label: '计算器' },
            { id: 'metrics', label: '指标' },
          ]}
          active={tab}
          onChange={(next) => { setTab(next); writeTab(next) }}
        />

        <Panel id="overview" active={tab}>
          <OverviewPanel
            session={real}
            simulated={modelSimulated}
            priceOverrides={priceOverrides}
            onPriceOverride={(segmentIndex, modelId) => {
              setPriceOverrides(previous => {
                const copy = { ...previous }
                if (modelId === '') delete copy[segmentIndex]
                else copy[segmentIndex] = modelId
                return copy
              })
              if (modelId !== '') setModelId(modelId)
            }}
            onFocusModel={setModelId}
          />
        </Panel>

        <Panel id="trace" active={tab}>
          <TracePanel
            ctx={ctx}
            imported={scopedImported}
            modelTraceLengths={modelLengths}
            window={window}
            prices={prices}
            outputPerTurn={outputPerTurn}
            modelId={modelId}
            priceOf={priceOf}
            state={trace}
            onState={setTrace}
          />
        </Panel>

        <Panel id="calculator" active={tab}>
          <CalculatorPanel
            ctx={ctx}
            modelId={modelId}
            onModelId={setModelId}
            prices={prices}
            onPrices={(next) => setPriceEdits(previous => ({ ...previous, [modelId]: next }))}
            window={window}
            onWindow={setWindow}
            finalLength={finalLength}
            onFinalLength={setFinalLength}
            requests={requests}
            onRequests={setRequests}
            curve={curve}
            onCurve={setCurve}
            alpha={alpha}
            onAlpha={setAlpha}
            outputPerTurn={outputPerTurn}
            onOutputPerTurn={setOutputPerTurn}
            cycleStart={cycleStart}
            onCycleStart={setCycleStart}
            cycleStep={cycleStep}
            onCycleStep={setCycleStep}
            cyclePrefix={cyclePrefix}
            onCyclePrefix={setCyclePrefix}
            boundaryCost={boundaryCost}
            onBoundaryCost={setBoundaryCost}
            state={{ hitShare, cycles }}
            onState={(next) => { setHitShare(next.hitShare); setCycles(next.cycles) }}
            imported={scopedImported}
            priceEditsCount={priceEditsCount}
          />
        </Panel>

        <Panel id="metrics" active={tab}>
          <MetricsPanel
            session={real}
            prices={prices}
            window={window}
            hitShare={hitShare}
            simulated={modelSimulated}
          />
        </Panel>
      </div>
    </>
  )
}
