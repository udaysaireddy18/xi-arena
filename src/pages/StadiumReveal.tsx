import { useEffect, useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowRight, Check, Crown, Monitor, Play, RotateCcw, SkipForward, Sparkles, Volume2, VolumeX } from 'lucide-react'
import { DATASET, ROLE_COLORS } from '../data'
import { useArena } from '../state/ArenaContext'
import type { CSSProperties } from 'react'
import type { Franchise } from '../types'
import { Breadcrumb } from '../components/Navigation'
import { EmptyState, Kicker, PlayerThumb } from '../components/ui'
import { PortraitCanvas } from '../components/PortraitCanvas'
import { cx, clamp } from '../lib/utils'
import { StadiumScene } from '../three/StadiumScene'

function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

export function StadiumReveal() {
  const { team, selectedPlayers, captainId, viceCaptainId, validation, setStage } = useArena()
  const [progress, setProgress] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [mode2D, setMode2D] = useState(() => !supportsWebGL() || window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [sound, setSound] = useState(false)
  const proxy = useRef({ value: 0 })
  const timeline = useRef<gsap.core.Tween | null>(null)
  const audioRef = useRef<{ ctx: AudioContext; nodes: AudioScheduledSourceNode[] } | null>(null)

  useEffect(() => {
    timeline.current = gsap.to(proxy.current, {
      value: 1,
      duration: 32,
      ease: 'none',
      onUpdate: () => setProgress(proxy.current.value),
      onComplete: () => setPlaying(false),
    })
    return () => { timeline.current?.kill(); stopAudio() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [team?.code])

  useEffect(() => {
    if (playing) timeline.current?.play()
    else timeline.current?.pause()
  }, [playing])

  function skip() {
    timeline.current?.progress(1)
    setProgress(1)
    setPlaying(false)
  }
  function replay() {
    proxy.current.value = 0
    setProgress(0)
    timeline.current?.restart()
    setPlaying(true)
  }
  function toggleSound() {
    if (sound) { stopAudio(); setSound(false); return }
    try {
      const ctx = new AudioContext()
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
      const data = buffer.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.24
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.loop = true
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 420
      const gain = ctx.createGain()
      gain.gain.value = 0.12
      source.connect(filter).connect(gain).connect(ctx.destination)
      source.start()
      audioRef.current = { ctx, nodes: [source] }
      setSound(true)
    } catch {
      setSound(false)
    }
  }
  function stopAudio() {
    audioRef.current?.nodes.forEach((n) => { try { n.stop() } catch { /* already stopped */ } })
    void audioRef.current?.ctx.close().catch(() => {})
    audioRef.current = null
  }

  const introIndex = Math.min(10, Math.max(0, Math.floor((progress - 0.415) / 0.0315)))
  const currentPlayer = selectedPlayers[introIndex]
  const isCaptainMoment = currentPlayer?.id === captainId
  const formationVisible = progress > 0.8
  const finale = progress > 0.9
  const lowPower = useMemo(() => (navigator.hardwareConcurrency ?? 4) <= 4, [])

  if (!team) return <EmptyState title="No franchise selected" message="Choose a franchise first." />
  if (selectedPlayers.length === 0) return <EmptyState title="No players in your XI" message="Build your playing XI before entering the stadium." action={<button className="btn btn-primary btn-sm" onClick={() => setStage('xi')}>Go to XI Builder</button>} />
  if (!validation.valid) return (
    <EmptyState
      title="XI rules incomplete"
      message={validation.issues[0] ?? 'Complete your playing XI first.'}
      action={<button className="btn btn-primary btn-sm" onClick={() => setStage('xi')}>Fix my XI</button>}
    />
  )

  return (
    <div className="mx-auto max-w-[1500px] px-4 pb-16 pt-8 sm:px-6" style={{ '--team': team.colors.primary, '--team-2': team.colors.secondary } as CSSProperties}>
      <Breadcrumb current="Stadium reveal" />
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <Kicker>Step 06 — Cinematic reveal</Kicker>
          <h2 className="title-lg mt-2 text-white">{team.name} · Dream XI</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-sm" onClick={() => setMode2D((v) => !v)}><Monitor size={13} /> {mode2D ? 'Use 3D stadium' : 'Use 2D fallback'}</button>
          <button className="btn btn-sm" onClick={toggleSound}>{sound ? <Volume2 size={13} /> : <VolumeX size={13} />} {sound ? 'Ambience on' : 'Ambience'}</button>
          <button className="btn btn-sm" onClick={() => setPlaying((v) => !v)}>{playing ? 'Pause' : <><Play size={13} /> Play</>}</button>
          <button className="btn btn-sm" onClick={skip}><SkipForward size={13} /> Skip</button>
          <button className="btn btn-sm" onClick={replay}><RotateCcw size={13} /> Replay</button>
        </div>
      </div>

      <div className="relative h-[min(72vh,720px)] min-h-[480px] overflow-hidden rounded-2xl border border-white/10 bg-black">
        {mode2D ? (
          <FlatStadium progress={progress} team={team} players={selectedPlayers} captainId={captainId} introIndex={introIndex} formation={formationVisible} />
        ) : (
          <StadiumScene team={team} players={selectedPlayers} captainId={captainId} progress={progress} activeIndex={introIndex} lowPower={lowPower} />
        )}
        <div className="cinema-vignette" />
        <div className="letterbox top" />
        <div className="letterbox bottom" />

        {progress >= 0.415 && progress < 0.82 && (
          <motion.div
            key={`sweep-${introIndex}`}
            className="pointer-events-none absolute inset-y-0 left-0 z-[12] w-1/3 bg-gradient-to-r from-transparent via-white/[0.08] to-transparent"
            initial={{ x: '-120%' }}
            animate={{ x: '330%' }}
            transition={{ duration: 1.15, ease: 'easeInOut' }}
          />
        )}
        {isCaptainMoment && progress >= 0.415 && progress < 0.82 && currentPlayer && (
          <motion.div
            key={`flash-${currentPlayer.id}`}
            className="pointer-events-none absolute inset-0 z-[13] bg-amber-200/20"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0.85, 0] }}
            transition={{ duration: 0.55, ease: 'easeOut' }}
          />
        )}

        <motion.div className="pointer-events-none absolute inset-0 bg-black" animate={{ opacity: clamp(1 - progress / 0.055) }} transition={{ duration: 0.2 }} />

        <div className="pointer-events-none absolute inset-x-0 top-[10%] z-10 flex flex-col items-center px-4 text-center">
          <AnimatePresence mode="wait">
            {progress < 0.2 && (
              <motion.div key="lights" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <Kicker>Initialising stadium systems</Kicker>
                <div className="reveal-title mt-3 text-2xl text-slate-200 sm:text-4xl">Floodlights coming online</div>
              </motion.div>
            )}
            {progress >= 0.2 && progress < 0.34 && (
              <motion.div key="flyover" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <Kicker>Camera flyover</Kicker>
                <div className="reveal-title mt-3 text-2xl text-white sm:text-4xl">Welcome to the arena</div>
              </motion.div>
            )}
            {progress >= 0.34 && progress < 0.415 && (
              <motion.div key="identity" initial={{ opacity: 0, scale: 0.86 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.1 }}>
                <div className="mono text-[10px] tracking-[0.4em] text-amber-300">{DATASET.season} · FRANCHISE IDENTITY</div>
                <div className="reveal-letter mt-2 text-5xl font-black sm:text-7xl" style={{ color: team.colors.primary }}>{team.monogram}</div>
                <div className="reveal-title mt-2 text-2xl text-white sm:text-4xl">{team.name}</div>
                <div className="mono mt-2 text-[10px] tracking-[0.2em] text-slate-400">{team.tagline}</div>
              </motion.div>
            )}
            {progress >= 0.415 && progress < 0.82 && currentPlayer && (
              <motion.div
                key={currentPlayer.id}
                initial={{ opacity: 0, y: 28 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="flex max-w-2xl flex-col items-center gap-4 sm:flex-row sm:text-left"
              >
                <motion.div
                  className="hidden w-[108px] shrink-0 sm:block lg:w-[126px]"
                  initial={{ opacity: 0, rotateY: -38, x: -34, scale: 0.82 }}
                  animate={{ opacity: 1, rotateY: 0, x: 0, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 170, damping: 18, delay: 0.08 }}
                >
                  <PortraitCanvas
                    player={currentPlayer}
                    team={team}
                    captain={isCaptainMoment}
                    className="w-full rounded-xl shadow-[0_24px_70px_rgba(0,0,0,0.85)]"
                    style={{ transform: 'perspective(700px)' }}
                  />
                </motion.div>
                <div>
                  <div className="mono text-[10px] tracking-[0.28em]" style={{ color: team.colors.secondary }}>
                    {isCaptainMoment ? 'CAPTAIN ENTERS THE ARENA' : `PLAYER ${introIndex + 1} OF 11`}
                  </div>
                  <div className={cx('reveal-title mt-2', isCaptainMoment ? 'text-5xl sm:text-7xl' : 'text-3xl sm:text-5xl')} style={{ color: isCaptainMoment ? '#f5c451' : '#fff' }}>
                    {currentPlayer.name}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                    <span className="chip">{currentPlayer.role}</span>
                    {currentPlayer.isOverseas && <span className="chip">Overseas</span>}
                    {currentPlayer.id === viceCaptainId && <span className="chip">Vice-captain</span>}
                    {isCaptainMoment && <span className="chip chip-active"><Crown size={11} /> Captain</span>}
                  </div>
                  <div className="mono mt-3 text-[10px] text-slate-400">{currentPlayer.battingStyle} · {currentPlayer.bowlingStyle}</div>
                </div>
              </motion.div>
            )}
            {finale && (
              <motion.div key="finale" initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }}>
                <Kicker>Final playing XI</Kicker>
                <div className="reveal-title mt-2 text-3xl text-white sm:text-5xl">{team.short} · {DATASET.season}</div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <AnimatePresence>
          {formationVisible && (
            <motion.div
              initial={{ opacity: 0, y: 60 }}
              animate={{ opacity: 1, y: 0 }}
              className="absolute inset-x-3 bottom-[10%] z-10 mx-auto max-w-4xl rounded-2xl border border-white/10 bg-black/65 p-4 backdrop-blur-xl"
            >
              <div className="mono mb-3 text-[9px] uppercase tracking-[0.2em] text-slate-400">Batting order · captain {selectedPlayers.find((p) => p.id === captainId)?.name ?? '—'}</div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                {selectedPlayers.map((p, i) => (
                  <div key={p.id} className={cx('flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] p-2', p.id === captainId && 'border-amber-300/40')}>
                    <span className="mono text-[9px] text-slate-500">{String(i + 1).padStart(2, '0')}</span>
                    <PlayerThumb player={p} size={28} accent={ROLE_COLORS[p.role]} />
                    <div className="min-w-0">
                      <div className="truncate text-[10px] font-semibold text-slate-100">{p.name}</div>
                      <div className="mono text-[8px] text-slate-500">{p.role}</div>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {finale && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="pointer-events-none absolute inset-0 z-[15] grid place-items-center bg-gradient-to-t from-black/75 via-transparent to-black/40">
            <div className="flex flex-col items-center gap-3 text-center">
              <Sparkles className="animate-pulse text-amber-300" size={28} />
              <div className="reveal-title text-2xl text-white sm:text-4xl">Your XI is ready</div>
              <div className="mono text-[10px] tracking-[0.2em] text-slate-400">EXPORT A POSTER · SHARE YOUR CONFIGURATION</div>
            </div>
          </motion.div>
        )}

        <div className="absolute bottom-3 left-4 z-30 flex items-center gap-2">
          <div className="h-1 w-24 overflow-hidden rounded-full bg-white/15 sm:w-44"><div className="h-full bg-amber-300 transition-[width] duration-100" style={{ width: `${progress * 100}%` }} /></div>
          <span className="mono text-[9px] text-slate-400">{Math.round(progress * 100)}%</span>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-[11px] leading-relaxed text-slate-500">
          This reveal is generated from your actual selected players, captain and vice-captain. The stadium canvas uses stylized, procedurally generated portraits with visible labelling; credited photos in the selected XI list are separate Wikimedia Commons images, not generated, and may not be from IPL 2025. The 2D fallback renders the same animated portraits without WebGL.
        </p>
        <button className="btn btn-primary btn-sm" onClick={() => setStage('poster')}><Check size={13} /> Generate poster <ArrowRight size={13} /></button>
      </div>
    </div>
  )
}

function FlatStadium({ progress, team, players, captainId, introIndex, formation }: { progress: number; team: Franchise; players: ReturnType<typeof useArena>['selectedPlayers']; captainId: string | null; introIndex: number; formation: boolean }) {
  const light = clamp(progress / 0.2)
  const teamColor = team.colors.primary
  const current = players[introIndex]
  const captainMoment = current?.id === captainId
  const inPlayerPhase = progress >= 0.415 && progress < 0.82

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#04070b]">
      <div className="absolute inset-0 transition-opacity duration-1000" style={{ background: `radial-gradient(ellipse at 50% 30%, ${teamColor}22, transparent 60%)`, opacity: light }} />
      <div className="absolute left-[8%] top-[12%] h-2 w-2 rounded-full bg-white" style={{ boxShadow: `0 0 ${30 * light}px ${12 * light}px #fff`, opacity: light }} />
      <div className="absolute right-[8%] top-[12%] h-2 w-2 rounded-full bg-white" style={{ boxShadow: `0 0 ${30 * light}px ${12 * light}px #fff`, opacity: light }} />
      <div className="absolute left-[8%] bottom-[18%] h-2 w-2 rounded-full bg-white" style={{ boxShadow: `0 0 ${30 * light}px ${12 * light}px #fff`, opacity: light }} />
      <div className="absolute right-[8%] bottom-[18%] h-2 w-2 rounded-full bg-white" style={{ boxShadow: `0 0 ${30 * light}px ${12 * light}px #fff`, opacity: light }} />
      <div className="absolute left-1/2 top-1/2 h-[52%] w-[78%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border-2 border-emerald-200/30" style={{ background: 'radial-gradient(ellipse, #174632, #071a14)', opacity: 0.4 + light * 0.6 }} />
      <div className="absolute left-1/2 top-1/2 h-[9%] w-[34%] -translate-x-1/2 -translate-y-1/2 rounded-sm border border-amber-100/30 bg-amber-100/10" />

      {inPlayerPhase && (
        <motion.div
          className="pointer-events-none absolute left-1/2 top-0 z-[2] h-[72%] w-[42%] -translate-x-1/2"
          style={{ background: `linear-gradient(180deg, ${captainMoment ? '#ffe6a8' : teamColor}44, transparent)` }}
          initial={{ opacity: 0 }}
          animate={{ opacity: [0.3, 0.8, 0.45], scaleX: [0.85, 1.1, 0.95] }}
          transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}

      <AnimatePresence mode="wait">
        {inPlayerPhase && current && (
          <motion.div
            key={current.id}
            className="absolute left-1/2 top-[16%] z-10 w-[132px] -translate-x-1/2 sm:w-[176px]"
            initial={{ opacity: 0, y: 80, scale: 0.65, rotateX: 28, rotateZ: current.id === captainId ? -4 : 4 }}
            animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0, rotateZ: 0 }}
            exit={{ opacity: 0, y: -50, scale: 0.88 }}
            transition={{ type: 'spring', stiffness: 165, damping: 17, mass: 0.9 }}
          >
            <PortraitCanvas player={current} team={team} captain={captainMoment} className="w-full rounded-xl" />
            <motion.div
              className="mt-2 text-center text-[11px] font-bold text-white sm:text-[13px]"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.22 }}
            >
              {current.name}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="absolute inset-x-2 bottom-[11%] z-10 flex justify-center gap-1.5 overflow-hidden px-2">
        {players.map((p, i) => (
          <motion.div
            key={p.id}
            className="w-8 shrink-0 sm:w-11"
            animate={{
              opacity: progress > 0.415 + i * 0.0315 ? (i === introIndex ? 1 : 0.42) : 0.1,
              scale: i === introIndex && inPlayerPhase ? 1.18 : 1,
              y: i === introIndex && inPlayerPhase ? -8 : 0,
            }}
            transition={{ type: 'spring', stiffness: 220, damping: 20 }}
          >
            <PortraitCanvas player={p} team={team} captain={p.id === captainId} className="w-full rounded-md opacity-90" />
          </motion.div>
        ))}
      </div>

      {progress > 0.88 && (
        <div className="absolute inset-0">
          {Array.from({ length: 18 }, (_, i) => (
            <motion.div
              key={i}
              className="absolute h-1 w-1 rounded-full bg-amber-200"
              style={{ left: `${5 + ((i * 37) % 90)}%`, top: `${10 + ((i * 23) % 45)}%` }}
              animate={{ opacity: [0, 1, 0], scale: [0.5, 2.4, 3.6], y: [0, -36, -74], rotate: [0, 180, 360] }}
              transition={{ duration: 2.2, repeat: Infinity, delay: i * 0.13 }}
            />
          ))}
        </div>
      )}
      {!formation && introIndex >= 0 && <div className="absolute bottom-[16%] left-1/2 -translate-x-1/2 text-[10px] text-slate-500">2D accessible mode · stylized placeholder portraits · same reveal sequence</div>}
    </div>
  )
}
