/**
 * Shared panel helpers: the compact fit summary shown under the trace chart.
 */
import type { ReactNode } from 'react'
import type { DerivedSession } from '../stats'
import { fitFromSession } from '../fit'

/** The one-line fit summary under the trace chart (session mode only). */
export function fitSummaryRows(session: DerivedSession): ReactNode {
  const fit = fitFromSession({
    sessionId: session.sessionId,
    title: session.title,
    requests: session.rows.map(row => ({
      inputTokens: row.input,
      missTokens: row.miss,
      outputTokens: row.output,
      turn: 0,
      step: 0,
      time: 0,
      provider: row.provider,
      model: row.model,
      ...(session.contextWindow === null ? {} : { contextWindow: session.contextWindow }),
    })),
    skipped: session.skipped,
    hasMore: session.hasMore,
    windowRequests: null,
    stepStarts: null,
    interrupted: null,
    segments: session.segments.map(segment => ({
      provider: segment.provider,
      model: segment.model,
      from: segment.from,
      to: segment.to,
      requests: segment.requests,
    })),
    rebuilds: session.rows.filter(row => row.rebuild).map(row => row.index),
  })
  if (fit === null) return null
  const families = fit.families.slice(0, 2).map(entry => entry.r2.toFixed(3)).join(' / ')
  const truncation = fit.series === null
    ? ''
    : ` · 截断 ${fit.series.order} 项（R² ${fit.series.r2.toFixed(3)}）`
  return (
    <div className="ce-note">
      按《{session.title}》拟合：B {Math.round(fit.cycleStart).toLocaleString('en-US')} · s {Math.round(fit.cycleStep).toLocaleString('en-US')}
      {' '}· p {Math.round(fit.cyclePrefix).toLocaleString('en-US')} · q {fit.cycles} · k {fit.k.toFixed(3)}
      {fit.curve === 'power' ? ` · α ${fit.alpha.toFixed(2)}` : ` · ${fit.curve === 'linear' ? '线性族' : '预设形状'}`}{truncation}
      {fit.families.length > 0 ? ` · 族对比 R² ${families}` : ''}
    </div>
  )
}
