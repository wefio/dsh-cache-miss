/** Lab presets: what is remembered, and what a corrupted or foreign blob degrades to. */
import { describe, expect, it } from 'vitest'
import { LAB_DEFAULTS, LAB_STATE_KEY, readLabState, writeLabState, type StorageLike } from '../src/client/settings/lab-state'

const fake = (initial: Record<string, string> = {}): StorageLike & { readonly data: Record<string, string> } => {
  const data: Record<string, string> = { ...initial }
  return {
    data,
    getItem: key => data[key] ?? null,
    setItem: (key, value) => { data[key] = value },
  }
}

describe('lab presets', () => {
  it('opens on the defaults when nothing was stored', () => {
    expect(readLabState(fake())).toEqual(LAB_DEFAULTS)
  })

  it('round-trips every knob', () => {
    const storage = fake()
    writeLabState({ ...LAB_DEFAULTS, window: 500_000, requests: 40, curve: 'power', cycles: 3, modelId: 'deepseek-v4-pro' }, storage)
    expect(readLabState(storage)).toEqual({
      ...LAB_DEFAULTS, window: 500_000, requests: 40, curve: 'power', cycles: 3, modelId: 'deepseek-v4-pro',
    })
    expect(JSON.parse(storage.data[LAB_STATE_KEY] ?? '{}')).not.toHaveProperty('prices')
  })

  it('falls back field by field instead of discarding the whole preset', () => {
    const storage = fake({ [LAB_STATE_KEY]: JSON.stringify({ window: 123, requests: 'many', curve: 'zigzag', cycles: 500 }) })
    const state = readLabState(storage)
    expect(state.window).toBe(8_000)
    expect(state.requests).toBe(LAB_DEFAULTS.requests)
    expect(state.curve).toBe('linear')
    expect(state.cycles).toBe(100)
  })

  it('treats unreadable storage or garbage JSON as defaults', () => {
    expect(readLabState(fake({ [LAB_STATE_KEY]: '{not json' }))).toEqual(LAB_DEFAULTS)
    expect(readLabState(null)).toEqual(LAB_DEFAULTS)
    const hostile: StorageLike = {
      getItem: () => { throw new Error('denied') },
      setItem: () => { throw new Error('denied') },
    }
    expect(readLabState(hostile)).toEqual(LAB_DEFAULTS)
    expect(() => writeLabState(LAB_DEFAULTS, hostile)).not.toThrow()
  })
})
