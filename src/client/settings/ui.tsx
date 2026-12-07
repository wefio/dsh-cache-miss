/**
 * Presentation primitives for the calculator page.
 *
 * The look is a quiet analytics sheet: no card chrome, labels in small dim type,
 * numbers set large, a hairline slider track, and a thin composition bar whose
 * legend carries the percentages. Charts are plain SVG with real ticks.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

/** Page-scoped styles; the prefix keeps every rule inside this page. */
export const STYLES = `
.ce-root{--ce-hit:#4a90ff;--ce-miss:#f0a03c;--ce-out:#3fb27f;
  --ce-line:rgba(127,140,160,.22);--ce-line-soft:rgba(127,140,160,.10);
  display:grid;gap:22px;font-size:13px;color:inherit;line-height:1.5;padding-bottom:10px;color-scheme:light dark}
.ce-head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px}
.ce-h1{margin:0;font-size:13.5px;font-weight:600;letter-spacing:.01em;opacity:.9}
.ce-sub{margin:3px 0 0;font-size:11.5px;opacity:.45}
.ce-section{display:grid;gap:10px;min-width:0}
.ce-section-h{display:flex;justify-content:space-between;align-items:baseline;gap:10px;
  font-size:11px;letter-spacing:.05em;text-transform:uppercase;opacity:.45}
.ce-section-h small{text-transform:none;letter-spacing:0;font-size:11px;opacity:.85}
.ce-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(132px,1fr));gap:12px 18px}
.ce-metric{display:grid;gap:1px;min-width:0}
.ce-metric-label{font-size:11px;opacity:.45}
.ce-metric-value{font-size:21px;font-weight:600;line-height:1.25;letter-spacing:-.01em;
  font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ce-field{display:grid;gap:7px}
.ce-field-top{display:flex;justify-content:space-between;align-items:baseline;gap:10px;font-size:12px}
.ce-field-top>span{opacity:.6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ce-entry{display:flex;align-items:baseline;gap:4px;flex:0 0 auto}
.ce-input{width:76px;padding:0;border:none;background:transparent;color:inherit;text-align:right;
  font-weight:600;font-size:13px;font-variant-numeric:tabular-nums;font-family:inherit}
.ce-input:focus{outline:none;box-shadow:inset 0 0 0 1px var(--ce-line);border-radius:4px}
.ce-unit{font-size:11px;opacity:.42;white-space:nowrap}
.ce-slider{-webkit-appearance:none;appearance:none;width:100%;height:2px;border-radius:2px;
  background:var(--ce-line);outline:none;margin:2px 0 1px}
.ce-slider::-webkit-slider-thumb{-webkit-appearance:none;width:9px;height:9px;border-radius:50%;
  background:var(--ce-hit);cursor:pointer}
.ce-note{font-size:11px;opacity:.45;font-variant-numeric:tabular-nums}
.ce-select{width:100%;padding:4px 6px;border:1px solid transparent;border-radius:5px;
  background:transparent;color:inherit;font-size:12px;font-family:inherit}
.ce-select:hover{border-color:var(--ce-line)}
.ce-select option{background:#ffffff;color:#1b1f27}
@media (prefers-color-scheme:dark){.ce-select option{background:#232730;color:#e9ecf1}}
.ce-btn{padding:4px 12px;border-radius:6px;border:1px solid var(--ce-line);
  background:transparent;color:inherit;font-size:12px;cursor:pointer;white-space:nowrap}
.ce-btn:disabled{opacity:.4;cursor:default}
.ce-btn[aria-pressed="true"]{border-color:var(--ce-hit);color:var(--ce-hit)}
.ce-tabs{display:flex;gap:2px;border-bottom:1px solid var(--ce-line)}
.ce-tab{padding:6px 12px 7px;border:none;border-bottom:2px solid transparent;border-radius:0;
  background:transparent;color:inherit;font-size:12.5px;font-family:inherit;cursor:pointer;opacity:.55}
.ce-tab[aria-selected="true"]{border-bottom-color:var(--ce-hit);opacity:1;font-weight:600}
.ce-panel{display:grid;gap:18px;min-width:0}
.ce-panel[hidden]{display:none}
.ce-tip{cursor:help;text-decoration:underline dotted rgba(127,140,160,.5);text-underline-offset:2px}
.ce-trace-wrap{position:relative;min-width:0}
.ce-trace-tip{position:absolute;pointer-events:none;z-index:5;max-width:320px;
  border:1px solid var(--ce-line);border-radius:6px;padding:7px 9px;
  background:rgba(20,22,28,.97);font-size:11px;line-height:1.5;font-variant-numeric:tabular-nums}
@media (prefers-color-scheme:light){.ce-trace-tip{background:rgba(255,255,255,.98)}}
.ce-trace-tip b{font-weight:600}
.ce-trace-tip .dim{opacity:.55}
.ce-legend-flags{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:11px;opacity:.75}
.ce-legend-flags i{display:inline-block;width:10px;height:2px;vertical-align:3px;margin-right:5px}
.ce-legend{display:grid;gap:5px;font-size:12px}
.ce-legend-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center}
.ce-legend-name{display:flex;align-items:center;gap:7px;opacity:.72;min-width:0}
.ce-legend-name i{flex:0 0 auto;width:7px;height:7px;border-radius:2px}
.ce-legend-value{font-variant-numeric:tabular-nums;opacity:.9}
.ce-bar{display:flex;height:10px;border-radius:2px;overflow:hidden;background:var(--ce-line-soft)}
.ce-seg{min-width:0;height:100%}
.ce-table{display:grid;font-size:12px;font-variant-numeric:tabular-nums;min-width:0}
.ce-tr{display:grid;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid var(--ce-line-soft)}
.ce-th{opacity:.42;font-size:11px;border-bottom:1px solid var(--ce-line);padding-bottom:5px}
.ce-total{border-bottom:none;padding-top:8px;font-weight:600}
.ce-num{text-align:right;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px}
.ce-name{opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ce-figure{width:100%;display:block;overflow:visible}
.ce-empty{opacity:.45;font-size:12px}
.ce-params{columns:2 230px;column-gap:28px}
.ce-params .ce-section{gap:14px;break-inside:avoid;margin-bottom:20px}
.ce-picker{position:relative}
.ce-picker-list{position:absolute;z-index:10;left:0;right:0;top:100%;margin-top:2px;max-height:240px;overflow-y:auto;
  border:1px solid var(--ce-line);border-radius:7px;background:inherit;padding:2px;
  background-color:rgba(20,22,28,.98)}
@media (prefers-color-scheme:light){.ce-picker-list{background-color:#fff}}
.ce-picker-item{display:block;width:100%;text-align:left;padding:6px 9px;border:none;border-radius:5px;
  background:transparent;color:inherit;font-size:12px;font-family:inherit;cursor:pointer;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ce-picker-item:hover{background:var(--ce-line-soft)}
.ce-picker-item[data-active="true"]{background:var(--ce-line-soft);outline:1px solid var(--ce-line)}
.ce-picker-input{width:100%;padding:5px 8px;border:1px solid var(--ce-line);border-radius:6px;
  background:transparent;color:inherit;font-size:12px;font-family:inherit}
.ce-picker-input:focus{outline:none;border-color:var(--ce-hit)}
`

/** A titled block without card chrome. */
export function Section(props: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="ce-section">
      <div className="ce-section-h">
        <span>{props.title}</span>
        {props.aside !== undefined ? <small>{props.aside}</small> : null}
      </div>
      {props.children}
    </section>
  )
}

/** Semantic semantic palette: one colour per fee type, used everywhere alike. */
export const FEE_COLORS = { hit: '#4a90ff', miss: '#f0a03c', out: '#3fb27f' } as const

/** Simulated/reference styling marker: dashed where real data is solid. */
export const REF_STROKE = 'rgba(176,124,245,.85)'

/**
 * Sixteen model colours, assigned by first appearance. Hues advance by the
 * golden angle so neighbouring models land far apart on the wheel; this palette
 * is independent of the fee-type colours and never mixed with them.
 */
export const MODEL_COLORS: readonly string[] = Array.from({ length: 16 }, (_, index) =>
  `hsl(${Math.round((212 + index * 137.5) % 360)} 68% 62%)`)

/** Tab row; every panel stays mounted, hidden panels keep their local state. */
export function Tabs(props: {
  tabs: ReadonlyArray<{ id: string; label: string }>
  active: string
  onChange: (id: string) => void
}) {
  return (
    <div className="ce-tabs" role="tablist">
      {props.tabs.map(tab => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          className="ce-tab"
          aria-selected={tab.id === props.active}
          onClick={() => props.onChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}

/** A panel wrapper; hidden panels stay mounted so zoom/hover state survives. */
export function Panel(props: { id: string; active: string; children: ReactNode }) {
  return (
    <div className="ce-panel" role="tabpanel" hidden={props.id !== props.active}>
      {props.children}
    </div>
  )
}

/** One headline number with its caption and optional metric documentation. */
export function Metric(props: { label: string; value: string; tip?: string | undefined }) {
  return (
    <div className="ce-metric">
      <div className="ce-metric-label">
        {props.tip === undefined ? props.label : <span className="ce-tip" title={props.tip}>{props.label}</span>}
      </div>
      <div className="ce-metric-value">{props.value}</div>
    </div>
  )
}

/** Compact count with the exact value on hover: 12.4K / 1.2M / 3.1B. */
export function Count(props: { value: number }) {
  const full = props.value.toLocaleString('en-US')
  const short = props.value >= 1e9
    ? `${(props.value / 1e9).toFixed(1)}B`
    : props.value >= 1e6
      ? `${(props.value / 1e6).toFixed(1)}M`
      : props.value >= 1e4
        ? `${(props.value / 1e3).toFixed(1)}K`
        : full
  return <span title={full}>{short}</span>
}

/**
 * A searchable model picker: a text input that filters a long list, opening the
 * matches in a scrollable dropdown. Built for catalogs with hundreds of models
 * where a native <select> is impossible to scan.
 */
export function ModelPicker(props: {
  value: string
  options: ReadonlyArray<{ id: string; label?: string }>
  placeholder?: string
  onPick: (id: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const selected = props.options.find(option => option.id === props.value)
  const needle = query.trim().toLowerCase()
  const matches = props.options
    .filter(option => option.id !== props.value)
    .filter(option => needle === '' || option.id.toLowerCase().includes(needle))
    .slice(0, 60)
  return (
    <div className="ce-picker">
      <input
        className="ce-picker-input"
        value={open ? query : (selected?.label ?? props.value)}
        placeholder={props.placeholder ?? '输入 id 过滤…'}
        onFocus={() => { setQuery(''); setOpen(true) }}
        onBlur={() => { setOpen(false) }}
        onChange={(event) => { setQuery(event.target.value); setOpen(true) }}
      />
      {open && (
        <div className="ce-picker-list">
          {matches.length === 0 && <div className="ce-picker-item" style={{ cursor: 'default', opacity: 0.5 }}>没有匹配的模型</div>}
          {matches.map(option => (
            <button
              key={option.id}
              type="button"
              className="ce-picker-item"
              onMouseDown={(event) => { event.preventDefault(); props.onPick(option.id); setOpen(false) }}
            >
              {option.label ?? option.id}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Label + editable number on top, hairline slider below. */
export function SliderField(props: {
  label: string
  unit?: string
  value: number
  min: number
  max: number
  step: number
  hint?: string
  onChange: (value: number) => void
}) {
  const clamp = (value: number): number => Math.min(props.max, Math.max(props.min, value))
  // The entry keeps its own text so a half-typed decimal survives until it parses.
  const [text, setText] = useState(String(props.value))
  useEffect(() => { setText(String(props.value)) }, [props.value])
  return (
    <div className="ce-field">
      <div className="ce-field-top">
        <span title={props.hint}>{props.label}</span>
        <div className="ce-entry">
          <input
            className="ce-input"
            inputMode="decimal"
            aria-label={props.label}
            value={text}
            onChange={(event) => {
              const next = event.target.value
              setText(next)
              const parsed = Number(next)
              if (next.trim() !== '' && Number.isFinite(parsed)) props.onChange(clamp(parsed))
            }}
            onBlur={() => setText(String(props.value))}
          />
          {props.unit !== undefined && <span className="ce-unit">{props.unit}</span>}
        </div>
      </div>
      <input
        className="ce-slider"
        type="range"
        aria-label={props.label}
        min={props.min}
        max={props.max}
        step={props.step}
        value={clamp(props.value)}
        onChange={(event) => props.onChange(clamp(Number(event.target.value)))}
      />
    </div>
  )
}

/** One legend row: swatch + name on the left, its share on the right. */
export function LegendRows(props: {
  items: ReadonlyArray<{ label: string; color: string; share: number | null }>
}) {
  return (
    <div className="ce-legend">
      {props.items.map(item => (
        <div className="ce-legend-row" key={item.label}>
          <span className="ce-legend-name"><i style={{ background: item.color }} />{item.label}</span>
          <span className="ce-legend-value">
            {item.share === null || !Number.isFinite(item.share) ? '—' : `${(item.share * 100).toFixed(3)}%`}
          </span>
        </div>
      ))}
    </div>
  )
}

/** Thin 100% stacked bar; the legend carries the numbers. */
export function CompositionBar(props: {
  segments: ReadonlyArray<{ label: string; value: number; color: string }>
}) {
  const total = props.segments.reduce((sum, segment) => sum + Math.max(segment.value, 0), 0)
  const usable = props.segments.filter(segment => segment.value > 0)
  if (!(total > 0)) return <div className="ce-empty">当前参数下没有可分摊的费用。</div>
  return (
    <div className="ce-bar">
      {usable.map(segment => (
        <div
          key={segment.label}
          className="ce-seg"
          style={{ flex: `${segment.value / total} 1 0`, background: segment.color }}
          title={`${segment.label} ${((segment.value / total) * 100).toFixed(3)}%`}
        />
      ))}
    </div>
  )
}

/** Numeric table with an optional total row. */
export function DataTable(props: {
  grid: string
  head: readonly string[]
  rows: ReadonlyArray<readonly ReactNode[]>
  total?: readonly ReactNode[]
}) {
  return (
    <div className="ce-table">
      <div className="ce-tr ce-th" style={{ gridTemplateColumns: props.grid }}>
        {props.head.map((cell, index) => (
          <span key={cell} className={index === 0 ? 'ce-name' : 'ce-num'}>{cell}</span>
        ))}
      </div>
      {props.rows.map((row, rowIndex) => (
        <div key={rowIndex} className="ce-tr" style={{ gridTemplateColumns: props.grid }}>
          {row.map((cell, cellIndex) => (
            <span key={cellIndex} className={cellIndex === 0 ? 'ce-name' : 'ce-num'}>{cell}</span>
          ))}
        </div>
      ))}
      {props.total !== undefined && (
        <div className="ce-tr ce-total" style={{ gridTemplateColumns: props.grid }}>
          {props.total.map((cell, index) => (
            <span key={index} className={index === 0 ? 'ce-name' : 'ce-num'}>{cell}</span>
          ))}
        </div>
      )}
    </div>
  )
}

const AXIS = 'rgba(127,140,160,.45)'
const TICK = 'rgba(127,140,160,.72)'

/** Compact token label: 12.4K / 1.2M. */
const shortTokens = (value: number): string => {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value >= 10_000_000 ? 0 : 1)}M`
  if (value >= 1_000) return `${Math.round(value / 1_000)}K`
  return String(Math.round(value))
}

/**
 * SVG path for a share curve that may carry unpriced holes: each run of known
 * values becomes its own sub-path, so `null` gaps break the line instead of
 * inventing a slope through them.
 */
function sharePath(
  curve: readonly (number | null)[],
  xOf: (index: number) => number,
  yOf: (value: number) => number,
): string {
  const segments: string[] = []
  let open = false
  curve.forEach((value, index) => {
    if (value === null) {
      open = false
      return
    }
    segments.push(`${open ? 'L' : 'M'}${xOf(index).toFixed(1)},${yOf(value).toFixed(1)}`)
    open = true
  })
  return segments.join(' ')
}

/** First 1-based fractional request index where the cumulative share curve
 * reaches the target. Null when the curve never gets there, or when it carries
 * an unpriced hole before the crossing: a share past an unpriced request is
 * unknown, so no later crossing can be claimed either.
 * @param curve - per-request cumulative share, 0..1, `null` = unpriced hole.
 * @param target - the share target, 0..1.
 */
export function shareCrossing(curve: readonly (number | null)[], target: number): number | null {
  if (curve.length === 0 || !(target > 0) || target > 1) return null
  if (curve[0] === null) return null
  if ((curve[0] ?? 0) >= target) return 1
  for (let index = 1; index < curve.length; index += 1) {
    const current = curve[index]
    if (current === null || current === undefined) return null
    const previous = curve[index - 1] ?? 0
    if (current >= target) {
      const rise = current - previous
      const fraction = rise > 0 ? (target - previous) / rise : 0
      return index + Math.max(0, Math.min(1, fraction))
    }
  }
  return null
}

/** Growth bars with the window line, drawn from the discrete trajectory only. */
export function GrowthFigure(props: {
  lengths: readonly number[]
  window: number
  width?: number
  /** Vertical marks over selected requests: cache rebuilds or model switches. */
  markers?: ReadonlyArray<{ index: number; color: string }>
  /** Per-bar fill, so a run answered by different models shows that directly. */
  colors?: readonly string[]
  /** 1-based request index where the hit-spend share target is reached. */
  critical?: number | null
  /** Per-request cumulative share of input spend going to hits (real mode). */
  shareCurve?: readonly (number | null)[]
  /** The share target, drawn as a horizontal line when a curve is present. */
  shareTarget?: number | null
}) {
  const width = props.width ?? 720
  const height = 180
  const padLeft = 34
  const padRight = 10
  const padTop = 8
  const padBottom = 20
  const peak = Math.max(props.window, props.lengths[props.lengths.length - 1] ?? 1, 1)
  const count = props.lengths.length
  const plotWidth = width - padLeft - padRight
  const barWidth = count > 0 ? plotWidth / count : 0
  const y = (value: number): number => height - padBottom - (value / peak) * (height - padBottom - padTop)
  const yShare = (value: number): number => padTop + (1 - Math.max(0, Math.min(1, value))) * (height - padBottom - padTop)
  const last = props.lengths[count - 1] ?? 0
  const curve = props.shareCurve
  const target = props.shareTarget ?? null
  const hasCurve = curve !== undefined && curve.length > 1
  const crossing = hasCurve && target !== null ? shareCrossing(curve, target) : null
  return (
    <svg className="ce-figure" viewBox={`0 0 ${width} ${height}`} height={height} role="img" aria-label="增长轨迹">
      {[0, peak / 2, peak].map(tick => (
        <g key={tick}>
          <line x1={padLeft} x2={width - padRight} y1={y(tick)} y2={y(tick)} stroke={AXIS} strokeDasharray={tick === 0 ? '' : '2 4'} />
          <text x={padLeft - 5} y={y(tick) + 3} fontSize="9.5" textAnchor="end" fill={TICK}>{shortTokens(tick)}</text>
        </g>
      ))}
      {(props.markers ?? []).map(marker => (
        <line
          key={`mark-${marker.index}`}
          x1={padLeft + marker.index * barWidth}
          x2={padLeft + marker.index * barWidth}
          y1={padTop}
          y2={height - padBottom}
          stroke={marker.color}
          strokeWidth="1"
          strokeDasharray="2 2"
        />
      ))}
      {props.lengths.map((length, index) => (
        <rect
          key={index}
          x={padLeft + index * barWidth}
          y={y(length)}
          width={Math.max(barWidth - 0.5, 0.5)}
          height={Math.max(height - padBottom - y(length), 0.5)}
          fill={props.colors?.[index] ?? 'rgba(74,144,255,.75)'}
        />
      ))}
      {hasCurve && target !== null && (
        <g>
          <line
            x1={padLeft} x2={width - padRight} y1={yShare(target)} y2={yShare(target)}
            stroke="rgba(176,124,245,.6)" strokeWidth="1.2" strokeDasharray="5 3"
          />
          <text x={width - padRight} y={yShare(target) - 3} fontSize="9" textAnchor="end" fill="rgba(176,124,245,.9)">
            目标 {(target * 100).toFixed(0)}%
          </text>
          <path
            d={sharePath(curve, (index) => padLeft + (index + 0.5) * barWidth, yShare)}
            fill="none" stroke="rgba(140,150,165,.85)" strokeWidth="1.1"
          />
        </g>
      )}
      {(() => {
        const position = crossing ?? (props.critical ?? null)
        if (position === null || position < 1 || position > count) return null
        return (
          <g>
            <line
              x1={padLeft + (position - 1) * barWidth}
              x2={padLeft + (position - 1) * barWidth}
              y1={padTop}
              y2={height - padBottom}
              stroke="rgba(176,124,245,.9)"
              strokeWidth="1.4"
              strokeDasharray="5 2"
            />
            <text
              x={padLeft + (position - 1) * barWidth + 4}
              y={padTop + 9}
              fontSize="9.5"
              fill="rgba(176,124,245,.95)"
            >
              m_crit {position.toFixed(1)}
            </text>
          </g>
        )
      })()}
      <line
        x1={padLeft} x2={width - padRight} y1={y(props.window)} y2={y(props.window)}
        stroke="rgba(240,160,60,.9)" strokeDasharray="3 3"
      />
      <text x={width - padRight} y={y(props.window) - 4} fontSize="9.5" textAnchor="end" fill="rgba(240,160,60,.95)">
        L {shortTokens(props.window)}
      </text>
      <text x={width - padRight} y={height - 5} fontSize="9.5" textAnchor="end" fill={TICK}>
        m = {count} · N = {shortTokens(last)}
      </text>
      <text x={padLeft} y={height - 5} fontSize="9.5" fill={TICK}>1</text>
    </svg>
  )
}

/** Average cost against cycle length, with the analytic reference marked. */
export function CostCurveFigure(props: {
  points: ReadonlyArray<{ m: number; average: number }>
  reference: number | null
  current: number | null
  /** What the blue dot means, drawn beside it in the curve's colour. */
  currentLabel?: string | null
  width?: number
  height?: number
}) {
  const width = props.width ?? 720
  const height = props.height ?? 200
  const padLeft = 44
  const padRight = 12
  const padTop = 10
  const padBottom = 22
  if (props.points.length < 2) return <div className="ce-empty">容量范围内没有足够的采样点来画这条曲线。</div>
  const maxM = props.points[props.points.length - 1]?.m ?? 1
  const maxCost = Math.max(...props.points.map(point => point.average), Number.MIN_VALUE)
  const minCost = Math.min(...props.points.map(point => point.average))
  const x = (m: number): number => padLeft + (m / maxM) * (width - padLeft - padRight)
  const y = (cost: number): number => height - padBottom - (cost / maxCost) * (height - padBottom - padTop)
  const path = props.points.map((point, index) => `${index === 0 ? 'M' : 'L'}${x(point.m).toFixed(1)},${y(point.average).toFixed(1)}`).join(' ')
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(fraction => maxCost * fraction)
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map(fraction => Math.round(maxM * fraction))
  const minimum = props.points.reduce((best, point) => (point.average <= best.average ? point : best), props.points[0] as { m: number; average: number })
  const referenceText = props.reference === null ? '' : props.reference < 20 ? props.reference.toFixed(1) : props.reference.toFixed(0)
  return (
    <svg className="ce-figure" viewBox={`0 0 ${width} ${height}`} height={height} role="img" aria-label="窗口长度与平均成本">
      {ticks.map(tick => (
        <g key={tick}>
          <line x1={padLeft} x2={width - padRight} y1={y(tick)} y2={y(tick)} stroke={AXIS} strokeDasharray={tick === 0 ? '' : '2 4'} />
          <text x={padLeft - 6} y={y(tick) + 3} fontSize="9.5" textAnchor="end" fill={TICK}>{tick.toFixed(2)}</text>
        </g>
      ))}
      {xTicks.map(tick => (
        <text key={tick} x={x(tick)} y={height - 6} fontSize="9.5" textAnchor="middle" fill={TICK}>{shortTokens(tick)}</text>
      ))}
      <path d={path} fill="none" stroke="#4a90ff" strokeWidth="1.8" />
      <text x={width - padRight} y={padTop + 4} fontSize="9.5" textAnchor="end" fill="#4a90ff">平均每轮费用</text>
      {props.reference !== null && props.reference <= maxM && (
        <g>
          <line
            x1={x(props.reference)} x2={x(props.reference)} y1={y(minCost)} y2={height - padBottom}
            stroke="rgba(240,160,60,.85)" strokeDasharray="3 3"
          />
          <circle cx={x(minimum.m)} cy={y(minimum.average)} r="3" fill="rgba(240,160,60,.95)" />
          <text x={x(props.reference) + 4} y={y(minCost) - 6} fontSize="9.5" fill="rgba(240,160,60,.95)">
            最低点 {referenceText} 轮 · 模拟
          </text>
        </g>
      )}
      {props.current !== null && props.current <= maxM && (() => {
        const dotX = x(props.current)
        const dotY = y(props.points[Math.min(props.points.length - 1, Math.round((props.current / maxM) * (props.points.length - 1)))]?.average ?? 0)
        const nearRight = dotX > width - padRight - 110
        return (
          <g>
            <circle cx={dotX} cy={dotY} r="3.5" fill="#4a90ff" />
            {props.currentLabel !== undefined && props.currentLabel !== null && (
              <text
                x={nearRight ? dotX - 7 : dotX + 7}
                y={dotY - 7}
                fontSize="9.5"
                textAnchor={nearRight ? 'end' : 'start'}
                fill="#4a90ff"
              >
                {props.currentLabel} {shortTokens(Math.round(props.current))}
              </text>
            )}
          </g>
        )
      })()}
    </svg>
  )
}

/** The Trace view's switchable series. */
export type TraceSeries = 'input' | 'hitmiss' | 'cumInput' | 'cumMiss' | 'cost' | 'cumCost'

export const TRACE_SERIES: ReadonlyArray<{ id: TraceSeries; label: string; unit: string }> = [
  { id: 'input', label: '单轮输入', unit: 'token' },
  { id: 'hitmiss', label: '单轮命中/未命中', unit: 'token' },
  { id: 'cumInput', label: '累计输入', unit: 'token' },
  { id: 'cumMiss', label: '累计未命中', unit: 'token' },
  { id: 'cost', label: '单轮费用', unit: 'USD' },
  { id: 'cumCost', label: '累计费用', unit: 'USD' },
]

/** One traced request; shape mirrors `stats.ts`. `null` costs = unpriced. */
export interface TraceChartPoint {
  readonly index: number
  readonly input: number
  readonly hit: number
  readonly miss: number
  readonly output: number
  readonly cost: number | null
  readonly cumInput: number
  readonly cumMiss: number
  readonly cumCost: number | null
  readonly provider: string
  readonly model: string
}

const countLabel = (value: number): string => {
  if (value >= 1e9) return `${(value / 1e9).toFixed(1)}B`
  if (value >= 1e6) return `${(value / 1e6).toFixed(1)}M`
  if (value >= 1e3) return `${Math.round(value / 1e3)}K`
  return String(Math.round(value))
}

const moneyLabel = (value: number | null): string =>
  value === null ? '—' : `$${value >= 1 ? value.toFixed(2) : value.toFixed(4)}`

/** One axis-aligned rect as a path subpath: `M x y h w v h z` (SVG rect syntax). */
function barPath(x: number, y: number, width: number, height: number): string {
  return `M${x.toFixed(2)},${y.toFixed(2)}h${width.toFixed(2)}v${height.toFixed(2)}h${(-width).toFixed(2)}z`
}

/**
 * The core trace visualization: one bar or line per request, hoverable, with
 * zoom-by-drag. Real data draws solid/实心 shapes; the model run draws dashed
 * cumulative lines. Marker families stay separate: rebuilds, model switches
 * and cycle bounds are different concepts and never merged into one line.
 */
export function TraceChart(props: {
  points: readonly TraceChartPoint[]
  series: TraceSeries
  real: boolean
  height?: number
  range: readonly [number, number]
  onRange: (range: readonly [number, number] | null) => void
  window?: number | null
  rebuilds: readonly number[]
  modelSwitches: readonly number[]
  cycleBounds: readonly number[]
}) {
  const width = 720
  const height = props.height ?? 260
  const padLeft = 44
  const padRight = 12
  const padTop = 12
  const padBottom = 22
  const [hover, setHover] = useState<{ index: number; x: number } | null>(null)
  const dragAnchor = useRef<number | null>(null)
  const [dragPreview, setDragPreview] = useState<readonly [number, number] | null>(null)

  const [start, end] = props.range
  const points = props.points.slice(start, end)
  const count = points.length
  if (count === 0) return <div className="ce-empty">当前区间没有请求数据；双击或点「还原区间」回到全部。</div>
  // A cost series is only drawable where every point carries a price; a hole
  // anywhere in the window makes the money axis a guess, so refuse it.
  const costSeries = props.series === 'cost' || props.series === 'cumCost'
  const unpriced = props.points.some(point => point.cost === null)
  if (costSeries && unpriced) {
    return <div className="ce-empty">费用序列不适用（无价格）：会话里有模型不在价目表中；token 序列仍可用，或到「概览 · 分段与周期」给计费段手动选价目。</div>
  }
  const plotWidth = width - padLeft - padRight
  const barWidth = plotWidth / count
  const plotHeight = height - padTop - padBottom

  const colorByModel = new Map<string, string>()
  for (const point of props.points) {
    const key = `${point.provider}/${point.model}`
    if (!colorByModel.has(key)) colorByModel.set(key, MODEL_COLORS[colorByModel.size % MODEL_COLORS.length] ?? FEE_COLORS.hit)
  }

  const valueOf = (point: TraceChartPoint): number => {
    switch (props.series) {
      case 'input': return point.input
      case 'hitmiss': return point.hit + point.miss
      case 'cumInput': return point.cumInput
      case 'cumMiss': return point.cumMiss
      // Unpriced points are excluded above for cost series, so `?? 0` is dead.
      case 'cost': return point.cost ?? 0
      case 'cumCost': return point.cumCost ?? 0
    }
  }
  const unit = TRACE_SERIES.find(entry => entry.id === props.series)?.unit ?? ''
  const peak = Math.max(...points.map(point => valueOf(point)), Number.MIN_VALUE)
  const y = (value: number): number => height - padBottom - (value / peak) * plotHeight

  const lineSeries = props.series === 'cumInput' || props.series === 'cumMiss' || props.series === 'cumCost'
  const lineColor = props.series === 'cumInput' ? FEE_COLORS.hit : props.series === 'cumMiss' ? FEE_COLORS.miss : '#8b93a3'
  const lineDash = props.real ? undefined : '5 3'
  const valueLabel = (value: number): string => unit === 'USD' ? moneyLabel(value) : countLabel(value)

  const path = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${(padLeft + (index + 0.5) * barWidth).toFixed(1)},${y(valueOf(point)).toFixed(1)}`).join(' ')

  /**
   * Bar bodies as layered paths: one `d` string per fill color, each rect a
   * `M x y h w v-h z` subpath, so the bars are one DOM node per color instead
   * of one per request. Hover reads bars through the transparent overlay by
   * coordinate math, which the interaction code already does.
   */
  const barPaths = useMemo(() => {
    const byColor = new Map<string, string[]>()
    const byModelStack = new Map<string, string[]>()
    if (props.series === 'hitmiss') {
      let hitParts: string[] | undefined
      let missParts: string[] | undefined
      for (let index = 0; index < count; index += 1) {
        const point = points[index]
        if (point === undefined) continue
        const x = padLeft + index * barWidth
        const hitHeight = Math.max((point.hit / peak) * plotHeight, point.hit > 0 ? 0.5 : 0)
        const missHeight = Math.max((point.miss / peak) * plotHeight, point.miss > 0 ? 0.5 : 0)
        const barWidthPx = Math.max(barWidth - 0.4, 0.4)
        ;(hitParts ??= []).push(barPath(x, height - padBottom - hitHeight, barWidthPx, hitHeight))
        ;(missParts ??= []).push(barPath(x, height - padBottom - hitHeight - missHeight, barWidthPx, missHeight))
      }
      hitParts ??= []
      missParts ??= []
      byColor.set(FEE_COLORS.hit, hitParts)
      byColor.set(FEE_COLORS.miss, missParts)
      return byColor
    }
    for (let index = 0; index < count; index += 1) {
      const point = points[index]
      if (point === undefined) continue
      const x = padLeft + index * barWidth
      const barWidthPx = Math.max(barWidth - 0.4, 0.4)
      const top = y(valueOf(point))
      const barHeight = Math.max(height - padBottom - top, 0.5)
      const color = colorByModel.get(`${point.provider}/${point.model}`) ?? FEE_COLORS.hit
      ;(byColor.get(color) ?? byColor.set(color, []).get(color) as string[]).push(barPath(x, top, barWidthPx, barHeight))
      // The stacked-hover variant needs per-bar model identity; keep a parallel
      // per-model list so the hover outline can find the bar's model.
      ;(byModelStack.get(`${point.provider}/${point.model}`) ?? byModelStack.set(`${point.provider}/${point.model}`, []).get(`${point.provider}/${point.model}`) as string[]).push(`${point.provider}/${point.model}`)
    }
    return byColor
  }, [points, props.series, barWidth, peak, plotHeight, colorByModel, start, end])

  const markers: Array<{ index: number; color: string; dash: string; label?: string; labelColor: string }> = []
  for (const index of props.rebuilds) {
    if (index >= start && index < end) markers.push({ index, color: FEE_COLORS.miss, dash: '3 2', labelColor: FEE_COLORS.miss })
  }
  for (const index of props.modelSwitches) {
    if (index >= start && index < end) {
      const point = props.points[index]
      if (point === undefined) continue
      const name = point.model === '' ? point.provider : point.model
      markers.push({ index, color: '#9aa4b2', dash: '2 3', label: name, labelColor: '#9aa4b2' })
    }
  }
  for (let cycle = 1; cycle < props.cycleBounds.length; cycle += 1) {
    const index: number = props.cycleBounds[cycle] ?? 0
    if (index >= start && index < end) {
      markers.push({ index, color: FEE_COLORS.out, dash: '2 4', label: `周期${cycle + 1}`, labelColor: FEE_COLORS.out })
    }
  }

  const localIndex = (event: React.MouseEvent): number => {
    const offsetX = (event.nativeEvent as MouseEvent).offsetX
    return start + Math.max(0, Math.min(count - 1, Math.floor((offsetX - padLeft) / barWidth)))
  }
  const hovered = hover === null ? null : (props.points[hover.index] ?? null)

  return (
    <div className="ce-trace-wrap">
      <svg
        className="ce-figure"
        viewBox={`0 0 ${width} ${height}`}
        height={height}
        role="img"
        aria-label="运行轨迹"
        onMouseMove={(event) => {
          const target = event.target as Element
          if (target.tagName !== 'rect' || target.getAttribute('data-overlay') !== 'true') return
          setHover({ index: localIndex(event), x: (event.nativeEvent as MouseEvent).offsetX })
          if (dragAnchor.current !== null) {
            const current = localIndex(event)
            if (Math.abs(current - dragAnchor.current) >= 1) {
              setDragPreview([Math.min(dragAnchor.current, current), Math.max(dragAnchor.current, current) + 1])
            }
          }
        }}
        onMouseLeave={() => { setHover(null); setDragPreview(null); dragAnchor.current = null }}
        onMouseDown={(event) => {
          const target = event.target as Element
          if (target.getAttribute('data-overlay') !== 'true') return
          dragAnchor.current = localIndex(event)
        }}
        onMouseUp={(event) => {
          if (dragAnchor.current === null) return
          const release = localIndex(event)
          const anchor = dragAnchor.current
          dragAnchor.current = null
          if (Math.abs(release - anchor) >= 1) {
            props.onRange([Math.min(anchor, release), Math.max(anchor, release) + 1])
            setDragPreview(null)
          }
        }}
        onDoubleClick={() => props.onRange(null)}
      >
        {[0, 0.5, 1].map(fraction => (
          <g key={fraction}>
            <line
              x1={padLeft} x2={width - padRight}
              y1={padTop + fraction * plotHeight} y2={padTop + fraction * plotHeight}
              stroke={AXIS} strokeDasharray={fraction === 0 ? '' : '2 5'}
            />
            <text
              x={padLeft - 6} y={padTop + (1 - fraction) * plotHeight + 3}
              fontSize="9.5" textAnchor="end" fill={TICK}
            >
              {valueLabel(peak * fraction)}
            </text>
          </g>
        ))}
        {[...barPaths.entries()].map(([color, parts]) => (
          <path
            key={color}
            d={parts.join('')}
            fill={color}
            opacity={dragPreview !== null ? 1 : 0.85}
          />
        ))}
        {lineSeries && count > 1 && (
          <path d={path} fill="none" stroke={lineColor} strokeWidth="1.8" strokeDasharray={lineDash} />
        )}
        {lineSeries && count === 1 && (
          <circle cx={padLeft + 0.5 * barWidth} cy={y(valueOf(points[0] as TraceChartPoint))} r="3" fill={lineColor} />
        )}
        {props.series === 'input' && props.window !== null && props.window !== undefined && props.window <= peak && (
          <g>
            <line x1={padLeft} x2={width - padRight} y1={y(props.window)} y2={y(props.window)} stroke={FEE_COLORS.miss} strokeDasharray="4 3" opacity={0.9} />
            <text x={width - padRight} y={y(props.window) - 4} fontSize="9.5" textAnchor="end" fill={FEE_COLORS.miss}>
              窗口 {countLabel(props.window)}
            </text>
          </g>
        )}
        {markers.map((marker, markerIndex) => {
          const x = padLeft + (marker.index - start + 0.5) * barWidth
          // Labels need room; on a dense axis the lines still mark the spot and
          // the legend below carries the family.
          const labeled = barWidth >= 14 && (marker.label !== undefined || markerIndex < 12)
          return (
            <g key={`${marker.color}-${marker.index}`}>
              <line x1={x} x2={x} y1={padTop} y2={height - padBottom} stroke={marker.color} strokeWidth="1" strokeDasharray={marker.dash} opacity={0.8} />
              {labeled && marker.label !== undefined && (
                <text x={x + 3} y={padTop + 8 + (markerIndex % 3) * 10} fontSize="8.5" fill={marker.labelColor}>{marker.label}</text>
              )}
            </g>
          )
        })}
        <rect
          data-overlay="true"
          x={padLeft} y={padTop} width={plotWidth} height={plotHeight}
          fill="transparent"
        />
      </svg>
      {hovered !== null && hover !== null && (
        <div className="ce-trace-tip" style={{ left: Math.min(Math.max(hover.x, 8), width - 210), top: 6 }}>
          <b>请求 #{hovered.index + 1}</b>
          <span className="dim"> · {hovered.model === '' ? hovered.provider : hovered.model}</span>
          <div>输入 <b>{hovered.input.toLocaleString('en-US')}</b> = 命中 <b>{hovered.hit.toLocaleString('en-US')}</b> + 未命中 <b>{hovered.miss.toLocaleString('en-US')}</b></div>
          <div>输出 <b>{hovered.output.toLocaleString('en-US')}</b> · 本轮费用 <b>{moneyLabel(hovered.cost)}</b></div>
          <div className="dim">累计输入 {hovered.cumInput.toLocaleString('en-US')} · 累计未命中 {hovered.cumMiss.toLocaleString('en-US')} · 累计费用 {moneyLabel(hovered.cumCost)}</div>
        </div>
      )}
      <div className="ce-legend-flags">
        {(props.series === 'input' || props.series === 'cost') && [...colorByModel.entries()].map(([key, color]) => {
          const slash = key.indexOf('/')
          const provider = key.slice(0, slash)
          const model = key.slice(slash + 1)
          const name = model === '' ? provider : model
          const uses = props.points.filter(point => `${point.provider}/${point.model}` === key).length
          return <span key={key}><i style={{ background: color }} />{name} · {uses} 次</span>
        })}
        {props.series === 'hitmiss' && (
          <>
            <span><i style={{ background: FEE_COLORS.hit }} />命中</span>
            <span><i style={{ background: FEE_COLORS.miss }} />未命中</span>
          </>
        )}
        {props.series === 'cumInput' && <span><i style={{ background: FEE_COLORS.hit, height: 2 }} />累计输入{props.real ? '' : '（模拟 · 虚线）'}</span>}
        {props.series === 'cumMiss' && <span><i style={{ background: FEE_COLORS.miss, height: 2 }} />累计未命中{props.real ? '' : '（模拟 · 虚线）'}</span>}
        {props.series === 'cumCost' && <span><i style={{ background: '#8b93a3', height: 2 }} />累计费用{props.real ? '' : '（模拟 · 虚线）'}</span>}
        {props.rebuilds.length > 0 && <span><i style={{ background: FEE_COLORS.miss }} />重建（橙虚线）</span>}
        {props.cycleBounds.length > 1 && <span><i style={{ background: FEE_COLORS.out }} />周期边界（绿点线）</span>}
        {props.modelSwitches.length > 0 && <span><i style={{ background: '#9aa4b2' }} />模型切换（灰点线）</span>}
        <span className="dim">拖选区间放大 · 双击还原</span>
      </div>
    </div>
  )
}
