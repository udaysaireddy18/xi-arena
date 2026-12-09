/**
 * XI ARENA auction sound design.
 *
 * Every effect is synthesised live with the Web Audio API — there are no
 * bundled audio files, so nothing here needs a music licence. Sounds are
 * built from short tonal envelopes (gavel thumps, bell dings, register
 * clacks) and shaped noise (crowd swells, whooshes) with a small generated
 * reverb, which keeps the whole soundscape around a few kilobytes.
 *
 * Browser autoplay rules mean the AudioContext cannot start before the first
 * user gesture. Components call `sfx.unlock()` from click handlers, and the
 * header toggle installs a one-shot pointer/key listener as a fallback.
 */

import { useEffect, useState } from 'react'

export type SfxName =
  | 'tick'
  | 'bid'
  | 'outbid'
  | 'sold'
  | 'unsold'
  | 'lotOpen'
  | 'start'
  | 'end'
  | 'marquee'
  | 'goingOnce'
  | 'goingTwice'
  | 'join'
  | 'won'
  | 'error'

export interface SfxState {
  enabled: boolean
  volume: number
}

const STORAGE_KEY = 'xi-arena-sfx-v1'
const DEFAULT_STATE: SfxState = { enabled: true, volume: 0.72 }

function loadSettings(): SfxState {
  if (typeof window === 'undefined') return { ...DEFAULT_STATE }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_STATE }
    const parsed = JSON.parse(raw) as Partial<SfxState>
    return {
      enabled: parsed.enabled !== false,
      volume: typeof parsed.volume === 'number' ? Math.min(1, Math.max(0, parsed.volume)) : DEFAULT_STATE.volume,
    }
  } catch {
    return { ...DEFAULT_STATE }
  }
}

function saveSettings(state: SfxState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    /* Storage may be unavailable — sound still works for this session. */
  }
}

class AuctionSfx {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private reverb: ConvolverNode | null = null
  private noiseBuffer: AudioBuffer | null = null
  private settings = loadSettings()
  private readonly listeners = new Set<(state: SfxState) => void>()
  private readonly lastPlayed = new Map<string, number>()
  private ambienceWanted = false
  private ambienceSource: AudioBufferSourceNode | null = null
  private ambienceLfo: OscillatorNode | null = null

  getState = (): SfxState => this.settings

  subscribe = (listener: (state: SfxState) => void): (() => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  private emit(): void {
    for (const listener of this.listeners) listener(this.settings)
  }

  setEnabled = (enabled: boolean): void => {
    if (this.settings.enabled === enabled) return
    this.settings = { ...this.settings, enabled }
    saveSettings(this.settings)
    const ctx = this.ctx
    const master = this.master
    if (ctx && master) {
      master.gain.cancelScheduledValues(ctx.currentTime)
      master.gain.setTargetAtTime(enabled ? this.settings.volume : 0, ctx.currentTime, 0.04)
    }
    if (!enabled) {
      this.stopAmbience(true)
    } else if (this.ambienceWanted) {
      this.startAmbience()
    }
    this.emit()
  }

  setVolume = (volume: number): void => {
    const next = Math.min(1, Math.max(0, volume))
    this.settings = { ...this.settings, volume: next }
    saveSettings(this.settings)
    const ctx = this.ctx
    const master = this.master
    if (ctx && master) {
      master.gain.cancelScheduledValues(ctx.currentTime)
      master.gain.setTargetAtTime(next, ctx.currentTime, 0.05)
    }
    this.emit()
  }

  toggle = (): void => {
    this.unlock()
    this.setEnabled(!this.settings.enabled)
  }

  /** Resume (or create) the audio context from inside a user gesture. */
  unlock = (): void => {
    const ctx = this.ensure()
    if (!ctx) return
    if (ctx.state !== 'running') void ctx.resume().catch(() => { /* browser refused audio */ })
  }

  /**
   * Fire a one-shot effect. `delay` is in seconds and is scheduled on the audio
   * clock, so follow-up notes stay in time even if the main thread is busy.
   */
  play = (name: SfxName, options: { delay?: number; gain?: number } = {}): void => {
    if (!this.settings.enabled) return
    const now = Date.now()
    const gap = name === 'tick' ? 85 : name === 'bid' ? 55 : name === 'marquee' ? 900 : 0
    if (gap) {
      const last = this.lastPlayed.get(name) ?? 0
      if (now - last < gap) return
      this.lastPlayed.set(name, now)
    }
    const ctx = this.ensure()
    if (!ctx) return
    if (ctx.state === 'suspended') void ctx.resume().catch(() => { /* browser refused audio */ })
    const at = ctx.currentTime + Math.max(0, options.delay ?? 0)
    try {
      this.render(name, ctx, at, options.gain ?? 1)
    } catch {
      /* A failed effect must never break the auction. */
    }
  }

  startAmbience = (): void => {
    this.ambienceWanted = true
    if (!this.settings.enabled) return
    const ctx = this.ensure()
    if (!ctx || this.ambienceSource) return
    const master = this.master
    if (!master) return
    const buffer = this.noiseBuffer
    if (!buffer) return

    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = true

    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 380
    filter.Q.value = 0.45

    // Slow crowd breath: an LFO on a modulation stage, never on the fade
    // envelope, so fading out can't push the gain negative.
    const level = ctx.createGain()
    const mod = ctx.createGain()
    mod.gain.value = 1
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 0.09
    const depth = ctx.createGain()
    depth.gain.value = 0.28
    lfo.connect(depth).connect(mod.gain)

    source.connect(filter).connect(level).connect(mod).connect(master)
    const t = ctx.currentTime
    level.gain.setValueAtTime(0.0001, t)
    level.gain.exponentialRampToValueAtTime(0.028, t + 1.4)

    source.start(t)
    lfo.start(t)
    this.ambienceSource = source
    this.ambienceLfo = lfo
  }

  stopAmbience = (keepWanted = false): void => {
    if (!keepWanted) this.ambienceWanted = false
    const ctx = this.ctx
    const source = this.ambienceSource
    const lfo = this.ambienceLfo
    this.ambienceSource = null
    this.ambienceLfo = null
    if (!ctx || !source) return
    const t = ctx.currentTime
    try { source.stop(t + 0.9) } catch { /* already stopped */ }
    try { lfo?.stop(t + 0.9) } catch { /* already stopped */ }
  }

  // ---------------------------------------------------------------- internals

  private ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (this.ctx) return this.ctx
    const AudioCtor = window.AudioContext
      ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtor) return null
    const ctx = new AudioCtor()

    const master = ctx.createGain()
    master.gain.value = this.settings.volume

    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.value = -16
    compressor.knee.value = 22
    compressor.ratio.value = 3
    compressor.attack.value = 0.004
    compressor.release.value = 0.24
    master.connect(compressor).connect(ctx.destination)

    const reverb = ctx.createConvolver()
    reverb.buffer = this.makeImpulse(ctx, 1.7, 2.6)
    const reverbLevel = ctx.createGain()
    reverbLevel.gain.value = 0.34
    reverb.connect(reverbLevel).connect(master)

    const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1

    this.ctx = ctx
    this.master = master
    this.reverb = reverb
    this.noiseBuffer = noise
    return ctx
  }

  private makeImpulse(ctx: AudioContext, seconds: number, decay: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds))
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate)
    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel)
      for (let i = 0; i < length; i++) {
        const t = i / length
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay)
      }
    }
    return impulse
  }

  private route(ctx: AudioContext, node: AudioNode, send = 0.15): void {
    const master = this.master
    if (!master) return
    node.connect(master)
    if (send > 0 && this.reverb) {
      const wet = ctx.createGain()
      wet.gain.value = send
      node.connect(wet).connect(this.reverb)
    }
  }

  /** A pitched blip with an exponential decay — the backbone of every cue. */
  private tone(ctx: AudioContext, at: number, spec: {
    from: number
    to?: number
    dur: number
    gain: number
    type?: OscillatorType
    attack?: number
    send?: number
    detune?: number
  }): void {
    const osc = ctx.createOscillator()
    osc.type = spec.type ?? 'sine'
    osc.frequency.setValueAtTime(Math.max(20, spec.from), at)
    if (spec.to && spec.to !== spec.from) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, spec.to), at + spec.dur)
    }
    if (spec.detune) osc.detune.value = spec.detune

    const gain = ctx.createGain()
    const attack = Math.min(spec.attack ?? 0.005, spec.dur * 0.5)
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, spec.gain), at + attack)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + spec.dur)

    osc.connect(gain)
    this.route(ctx, gain, spec.send ?? 0.16)
    osc.start(at)
    osc.stop(at + spec.dur + 0.04)
  }

  /** A shaped burst of noise: clacks, whooshes, crowd swells. */
  private noise(ctx: AudioContext, at: number, spec: {
    dur: number
    gain: number
    freq: number
    freqTo?: number
    q?: number
    filter?: BiquadFilterType
    attack?: number
    send?: number
    loop?: boolean
  }): void {
    const buffer = this.noiseBuffer
    if (!buffer) return
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = spec.loop ?? false

    const filter = ctx.createBiquadFilter()
    filter.type = spec.filter ?? 'bandpass'
    filter.Q.value = spec.q ?? 1
    filter.frequency.setValueAtTime(Math.max(20, spec.freq), at)
    if (spec.freqTo && spec.freqTo !== spec.freq) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(20, spec.freqTo), at + spec.dur)
    }

    const gain = ctx.createGain()
    const attack = Math.min(spec.attack ?? 0.008, spec.dur * 0.5)
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, spec.gain), at + attack)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + spec.dur)

    source.connect(filter).connect(gain)
    this.route(ctx, gain, spec.send ?? 0.14)
    const offset = Math.random() * Math.max(0, buffer.duration - spec.dur - 0.1)
    source.start(at, offset, spec.dur + 0.04)
    if (spec.loop) source.stop(at + spec.dur + 0.04)
  }

  /** The wooden auction gavel: a sub thump plus a short crack. */
  private knock(ctx: AudioContext, at: number, strength = 1): void {
    this.tone(ctx, at, { from: 185, to: 54, dur: 0.3, gain: 0.2 * strength, send: 0.22 })
    this.tone(ctx, at, { from: 330, to: 150, dur: 0.08, gain: 0.075 * strength, type: 'triangle', send: 0.1 })
    this.noise(ctx, at, { dur: 0.055, gain: 0.17 * strength, freq: 1500, q: 0.9, send: 0.1 })
  }

  /** A bright room bell, used for the auctioneer's "going once/twice". */
  private bell(ctx: AudioContext, at: number, base: number, gain = 1): void {
    const partials = [1, 2.01, 2.98, 4.16]
    partials.forEach((ratio, i) => {
      this.tone(ctx, at, {
        from: base * ratio,
        dur: 0.62 / (i * 0.7 + 1),
        gain: (0.075 / (i + 1)) * gain,
        send: 0.34,
      })
    })
    this.noise(ctx, at, { dur: 0.05, gain: 0.02 * gain, freq: 3200, q: 1.4, send: 0.2 })
  }

  /** A crowd swell for a sold lot. */
  private cheer(ctx: AudioContext, at: number): void {
    const buffer = this.noiseBuffer
    if (!buffer) return
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = true

    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 1050
    filter.Q.value = 0.35

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(0.075, at + 0.14)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.2)
    source.connect(filter).connect(gain)
    this.route(ctx, gain, 0.3)
    source.start(at)
    source.stop(at + 1.25)

    this.noise(ctx, at + 0.08, { dur: 0.7, gain: 0.026, freq: 2600, q: 1.8, send: 0.4 })
  }

  /** A short major arpeggio for the winning bidder. */
  private fanfare(ctx: AudioContext, at: number, gain = 1): void {
    const notes = [523.25, 659.25, 783.99, 1046.5]
    notes.forEach((freq, i) => {
      this.tone(ctx, at + i * 0.085, {
        from: freq,
        dur: 0.55,
        gain: 0.05 * gain,
        type: 'triangle',
        send: 0.36,
      })
      this.tone(ctx, at + i * 0.085, {
        from: freq * 2,
        dur: 0.3,
        gain: 0.018 * gain,
        send: 0.3,
      })
    })
  }

  private render(name: SfxName, ctx: AudioContext, at: number, gain: number): void {
    switch (name) {
      case 'tick':
        this.noise(ctx, at, { dur: 0.02, gain: 0.045 * gain, freq: 3400, q: 1.6, send: 0.04 })
        this.tone(ctx, at, { from: 1550, to: 1380, dur: 0.035, gain: 0.05 * gain, type: 'triangle', send: 0.05 })
        break

      case 'bid':
        // Paddle clack + soft register chime.
        this.noise(ctx, at, { dur: 0.05, gain: 0.15 * gain, freq: 1850, q: 1.15, send: 0.12 })
        this.tone(ctx, at, { from: 920, to: 840, dur: 0.075, gain: 0.075 * gain, type: 'triangle', send: 0.14 })
        this.tone(ctx, at + 0.012, { from: 1380, dur: 0.09, gain: 0.035 * gain, type: 'sine', send: 0.26 })
        this.tone(ctx, at, { from: 480, to: 360, dur: 0.16, gain: 0.05 * gain, send: 0.1 })
        break

      case 'outbid':
        // A small descending sting: your lead was just taken.
        this.tone(ctx, at, { from: 760, to: 700, dur: 0.12, gain: 0.08 * gain, type: 'triangle', send: 0.2 })
        this.tone(ctx, at + 0.11, { from: 570, to: 500, dur: 0.2, gain: 0.07 * gain, type: 'triangle', send: 0.26 })
        this.noise(ctx, at + 0.11, { dur: 0.12, gain: 0.035 * gain, freq: 460, q: 0.8, send: 0.12 })
        break

      case 'sold':
        this.knock(ctx, at, 1.15)
        this.knock(ctx, at + 0.13, 0.7)
        this.cheer(ctx, at + 0.12)
        break

      case 'unsold':
        this.tone(ctx, at, { from: 392, to: 300, dur: 0.5, gain: 0.06 * gain, send: 0.28 })
        this.tone(ctx, at + 0.18, { from: 311, to: 233, dur: 0.6, gain: 0.05 * gain, send: 0.32 })
        this.noise(ctx, at, { dur: 0.18, gain: 0.025 * gain, freq: 520, q: 0.7, send: 0.16 })
        break

      case 'lotOpen':
        this.knock(ctx, at, 0.85)
        this.noise(ctx, at, {
          dur: 0.48, gain: 0.045 * gain, freq: 260, freqTo: 2800, q: 0.6,
          filter: 'bandpass', attack: 0.18, send: 0.24,
        })
        this.tone(ctx, at + 0.1, { from: 1174.7, dur: 0.26, gain: 0.035 * gain, send: 0.34 })
        break

      case 'start':
        this.knock(ctx, at, 1)
        this.knock(ctx, at + 0.16, 0.9)
        this.knock(ctx, at + 0.32, 1.05)
        this.tone(ctx, at + 0.45, { from: 392, dur: 0.6, gain: 0.035 * gain, type: 'triangle', send: 0.4 })
        this.tone(ctx, at + 0.45, { from: 587.33, dur: 0.6, gain: 0.028 * gain, type: 'triangle', send: 0.4 })
        break

      case 'end':
        this.tone(ctx, at, { from: 196, to: 98, dur: 1.1, gain: 0.085 * gain, send: 0.4 })
        this.tone(ctx, at, { from: 293.66, to: 146.83, dur: 0.9, gain: 0.035 * gain, type: 'triangle', send: 0.34 })
        this.noise(ctx, at, { dur: 0.5, gain: 0.025 * gain, freq: 420, q: 0.6, send: 0.2 })
        break

      case 'marquee': {
        // Cinematic riser into a shimmering major chord.
        this.tone(ctx, at, { from: 55, to: 110, dur: 1.25, gain: 0.1 * gain, attack: 0.35, send: 0.2 })
        this.noise(ctx, at, {
          dur: 1.3, gain: 0.07 * gain, freq: 180, freqTo: 4200, q: 0.7,
          filter: 'bandpass', attack: 0.5, send: 0.3,
        })
        const chord = [523.25, 659.25, 783.99, 1046.5]
        chord.forEach((freq, i) => {
          this.tone(ctx, at + 0.95, { from: freq, dur: 1.05, gain: 0.026 * gain, type: 'triangle', send: 0.45 })
          this.tone(ctx, at + 0.95, { from: freq * 2, dur: 0.7, gain: 0.01 * gain, send: 0.4, detune: i % 2 ? 4 : -4 })
        })
        this.noise(ctx, at + 0.9, { dur: 0.45, gain: 0.055 * gain, freq: 1600, q: 0.5, send: 0.34 })
        break
      }

      case 'goingOnce':
        this.bell(ctx, at, 1046.5, 0.9 * gain)
        break

      case 'goingTwice':
        this.bell(ctx, at, 1174.7, 0.95 * gain)
        this.bell(ctx, at + 0.24, 1174.7, 0.7 * gain)
        break

      case 'join':
        this.tone(ctx, at, { from: 659.25, dur: 0.14, gain: 0.045 * gain, send: 0.3 })
        this.tone(ctx, at + 0.1, { from: 987.77, dur: 0.24, gain: 0.04 * gain, send: 0.34 })
        break

      case 'won':
        this.fanfare(ctx, at, 1)
        this.cheer(ctx, at + 0.2)
        break

      case 'error':
        this.tone(ctx, at, { from: 233, to: 196, dur: 0.16, gain: 0.045 * gain, type: 'square', send: 0.08 })
        this.tone(ctx, at + 0.1, { from: 196, to: 164, dur: 0.2, gain: 0.04 * gain, type: 'square', send: 0.08 })
        break
    }
  }
}

export const sfx = new AuctionSfx()

/** Tiny React-friendly wrapper so the header toggle can re-render on change. */
export function useSfxState(): SfxState {
  const [state, setState] = useState<SfxState>(() => sfx.getState())
  useEffect(() => sfx.subscribe(setState), [])
  return state
}
