/**
 * Browser half: the body of the `cache-miss-compact` action card.
 *
 * The frame supplies the title, the folded brief and Not now; this body adds the
 * numbers the offer carries and the one decision the Host records. Every
 * accepted or dismissed state comes back from the card's own decision, so a
 * reopened session renders the same card the reader left.
 */
import { useState, type ReactElement, type ReactNode } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import { COMPACT_CARD_ACTION, COMPACT_CARD_CONFIRMED, parseCompactCardDetails } from '../compact-card'
import { whenService } from '../when-service'

/** Text the body renders, in the plugin's own two languages. */
const COPY = {
  requests: '请求',
  misses: '重建',
  input: '输入',
  miss: '其中未命中',
  cost: '提示词成本',
  saved: '压缩后下一请求省下',
  confirm: '就这样压',
  dismiss: '先不压',
  confirmed: '已记下：压缩前先看这笔账。下一轮会带上这张收据。',
  dismissed: '已收起：本次不压。',
  working: '记录中…',
  failed: '没能记下这次选择，稍后再试。',
} as const

/**
 * Small ghost control. The frame's own button component is not reachable from
 * a plugin bundle, so the body reproduces its measurements on a native button.
 */
const BUTTON = {
  height: '28px',
  padding: '0 10px',
  borderRadius: '6px',
  border: '0.5px solid var(--dsw-alias-border-l2)',
  background: 'transparent',
  color: 'inherit',
  font: 'inherit',
  fontSize: '12px',
  cursor: 'pointer',
} as const

/** Card fields the body reads. */
interface BodyProposal {
  readonly details: Readonly<Record<string, unknown>>
}

/** The latest recorded decision of this card. */
interface BodyDecision {
  readonly phase: string
}

/** Frame-supplied props this body uses. */
interface BodyProps {
  readonly proposal: BodyProposal
  readonly decision: BodyDecision | undefined
  readonly summary: ReactNode
  readonly fallback: ReactNode
  readonly act: (verb: string, payload?: Readonly<Record<string, unknown>>) => Promise<unknown>
}

/** USD amount at the precision the calculator uses. */
function usd(value: number): string {
  return `$${value < 0.01 ? value.toFixed(4) : value.toFixed(2)}`
}

/** A count with thousands separators. */
function tokens(value: number): string {
  return value.toLocaleString('en-US')
}

/** One label/value row. */
function Row(props: { readonly label: string; readonly value: string }): ReactElement {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', lineHeight: '20px' }}>
      <span style={{ color: 'var(--dsw-alias-label-secondary)' }}>{props.label}</span>
      <span style={{ fontVariantNumeric: 'tabular-nums' }}>{props.value}</span>
    </div>
  )
}

/** The card's controls and numbers. */
function CompactCardBody(props: BodyProps): ReactElement {
  const details = parseCompactCardDetails(props.proposal.details)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  // The frame re-renders with the recorded decision; a local echo keeps the
  // button state honest between the click and the projection update.
  const [echo, setEcho] = useState<string | null>(null)
  const phase = props.decision?.phase ?? echo
  if (details === null) return <>{props.fallback}</>
  const send = (verb: string): void => {
    setBusy(true)
    setFailure(null)
    void props.act(verb).then((result) => {
      const outcome = result as { status?: string } | undefined
      if (outcome?.status === 'settled') setEcho(verb === 'dismiss' ? 'dismissed' : COMPACT_CARD_CONFIRMED)
      else if (outcome?.status !== 'accepted') setFailure(COPY.failed)
    }, () => { setFailure(COPY.failed) }).finally(() => { setBusy(false) })
  }
  const settled = phase === COMPACT_CARD_CONFIRMED || phase === 'dismissed'
  return (
    // The frame's section carries only the border and background; its own body
    // supplies the inset, so a kind body that skips this padding renders flush
    // against the card edge. The values mirror Card.module.css `.body`.
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
      padding: '12px 20px 20px',
      fontSize: '13px',
      lineHeight: '1.7',
    }}>
      {props.summary}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
        <Row label={COPY.requests} value={String(details.requests)} />
        <Row label={COPY.misses} value={String(details.misses)} />
        <Row label={COPY.input} value={`${tokens(details.inputTokens)} tok`} />
        <Row label={COPY.miss} value={`${tokens(details.missTokens)} tok`} />
        {details.cost === null ? null : <Row label={COPY.cost} value={usd(details.cost)} />}
        {details.saved === null ? null : <Row label={COPY.saved} value={usd(details.saved)} />}
      </div>
      {details.note === undefined
        ? null
        : <div style={{ color: 'var(--dsw-alias-label-secondary)' }}>{details.note}</div>}
      {settled
        ? (
          <div style={{ color: 'var(--dsw-alias-label-secondary)' }}>
            {phase === COMPACT_CARD_CONFIRMED ? COPY.confirmed : COPY.dismissed}
          </div>
        )
        : (
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center', justifyContent: 'flex-end', marginTop: '4px' }}>
            <button type="button" disabled={busy} onClick={() => { send('confirm') }} style={BUTTON}>
              {busy ? COPY.working : COPY.confirm}
            </button>
            <button type="button" disabled={busy} onClick={() => { send('dismiss') }} style={BUTTON}>
              {COPY.dismiss}
            </button>
            {failure === null ? null : <span style={{ color: 'var(--dsw-alias-label-secondary)' }}>{failure}</span>}
          </div>
        )}
    </div>
  )
}

/** The `actionCards` browser service slice this plugin uses. */
interface CardBodies {
  register(descriptor: { readonly action: string; readonly locale: string; readonly Body: unknown }): () => void
}

/**
 * Register the card body for this plugin's lifetime.
 * @param ctx - client plugin context.
 * @returns the disposer that unregisters the body.
 */
export function registerCompactCardBody(ctx: Context): () => void {
  return whenService<CardBodies>(ctx, 'actionCards', bodies => bodies.register({
    action: COMPACT_CARD_ACTION,
    locale: 'cache-miss',
    Body: CompactCardBody,
  }))
}
