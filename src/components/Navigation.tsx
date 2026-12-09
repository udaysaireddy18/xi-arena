import { BarChart3, FlaskConical, Gavel, Image, LayoutGrid, ListChecks, MapPin, Play, Users, Volume2, VolumeX } from 'lucide-react'
import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { DATASET } from '../data'
import { useArena } from '../state/ArenaContext'
import type { Stage } from '../types'
import { cx } from '../lib/utils'
import { sfx, useSfxState } from '../lib/sfx'

const PRIMARY: Array<{ id: Stage; label: string; icon: ReactNode }> = [
  { id: 'teams', label: 'Franchises', icon: <LayoutGrid size={14} /> },
  { id: 'auction', label: 'Auction', icon: <Gavel size={14} /> },
]

const TOOLS: Array<{ id: Stage; label: string; icon: ReactNode; needsTeam: boolean }> = [
  { id: 'squad', label: 'Squad', icon: <Users size={13} />, needsTeam: true },
  { id: 'xi', label: 'Playing XI', icon: <ListChecks size={13} />, needsTeam: true },
  { id: 'tactics', label: 'Tactics', icon: <MapPin size={13} />, needsTeam: true },
  { id: 'analysis', label: 'Analysis', icon: <BarChart3 size={13} />, needsTeam: true },
  { id: 'reveal', label: 'Stadium', icon: <Play size={13} />, needsTeam: true },
  { id: 'poster', label: 'Poster', icon: <Image size={13} />, needsTeam: true },
  { id: 'lab', label: 'Advanced Lab', icon: <FlaskConical size={13} />, needsTeam: false },
]

/** Global sound switch: persisted, unlocked on first gesture. */
function SoundToggle() {
  const { enabled, volume } = useSfxState()

  useEffect(() => {
    const unlock = () => sfx.unlock()
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])

  return (
    <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] py-1 pl-1 pr-1.5">
      <button
        onClick={sfx.toggle}
        className={cx(
          'grid h-7 w-7 place-items-center rounded-md transition',
          enabled ? 'text-cyan-200 hover:bg-cyan-300/10' : 'text-slate-500 hover:bg-white/10 hover:text-white',
        )}
        aria-label={enabled ? 'Mute auction sound effects' : 'Enable auction sound effects'}
        aria-pressed={enabled}
        title={enabled ? 'Auction sound effects on' : 'Auction sound effects off'}
      >
        {enabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
      </button>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={volume}
        onChange={(event) => sfx.setVolume(Number(event.target.value))}
        className={cx('hidden w-16 cursor-pointer accent-cyan-300 xl:block', !enabled && 'pointer-events-none opacity-30')}
        aria-label="Sound effect volume"
        disabled={!enabled}
        title={`Volume ${Math.round(volume * 100)}%`}
      />
    </div>
  )
}

export function TopBar() {
  const { stage, setStage, team, playerIds, validation, notify } = useArena()

  function openTool(tool: { id: Stage; label: string; needsTeam: boolean }) {
    if (tool.needsTeam && !team) {
      notify('Pick a franchise first to unlock its tools.', 'error')
      setStage('teams')
      return
    }
    if (tool.id === 'reveal' && !validation.valid) {
      notify(validation.issues[0] ?? 'Complete your XI first.', 'error')
      return
    }
    setStage(tool.id)
  }

  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.07] bg-[#05070b]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1500px] items-center gap-2 px-4 py-3 sm:gap-3 sm:px-6">
        <button onClick={() => setStage('teams')} className="flex shrink-0 items-center gap-2 text-left sm:gap-3" aria-label="XI ARENA home">
          <div className="relative grid h-10 w-10 place-items-center rounded-xl border border-cyan-300/30 bg-cyan-300/[0.06]">
            <span className="display text-lg font-black text-cyan-300">XI</span>
            <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-amber-300 shadow-[0_0_12px_#f5c451]" />
          </div>
          <div className="hidden sm:block">
            <div className="display text-xl font-black leading-none tracking-wide text-white">XI <span className="text-cyan-300">ARENA</span></div>
            <div className="mono mt-1 text-[8px] tracking-[0.19em] text-slate-500">PICK · BUILD · RULE</div>
          </div>
        </button>

        <nav className="flex items-center gap-1">
          {PRIMARY.map((step) => {
            const active = step.id === 'teams' ? stage !== 'auction' : stage === step.id
            return (
              <button
                key={step.id}
                onClick={() => setStage(step.id)}
                className={cx(
                  'flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[10px] font-bold uppercase tracking-[0.08em] transition sm:px-3',
                  active ? 'bg-cyan-300/10 text-cyan-200' : 'text-slate-400 hover:bg-white/5 hover:text-white',
                )}
                aria-current={active ? 'page' : undefined}
              >
                {step.icon}<span>{step.label}</span>
              </button>
            )
          })}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {team && (
            <div className="hidden items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 md:flex">
              <span className="h-2 w-2 rounded-full" style={{ background: team.colors.primary, boxShadow: `0 0 10px ${team.colors.primary}` }} />
              <span className="display text-sm font-bold text-white">{team.short}</span>
              <span className="mono text-[10px] text-slate-500">{playerIds.length}/11</span>
            </div>
          )}
          <div className="mono hidden rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[9px] uppercase tracking-[0.14em] text-slate-400 sm:block">{DATASET.season} · {DATASET.label}</div>
          <SoundToggle />
        </div>
      </div>

      {stage !== 'auction' && (
        <div className="border-t border-white/[0.05]">
          <div className="mx-auto flex max-w-[1500px] items-center gap-1 overflow-x-auto px-3 py-2 sm:px-6">
            <span className="mono mr-2 hidden shrink-0 text-[8px] uppercase tracking-[0.16em] text-slate-600 md:inline">
              {team ? `${team.short} · franchise tools` : 'Franchise tools'}
            </span>
            {TOOLS.map((tool) => {
              const locked = tool.needsTeam && !team
              const active = stage === tool.id
              return (
                <button
                  key={tool.id}
                  onClick={() => openTool(tool)}
                  className={cx(
                    'flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.04em] transition',
                    active ? 'bg-cyan-300/12 text-cyan-200' : locked ? 'text-slate-600 hover:text-slate-400' : 'text-slate-500 hover:text-white',
                  )}
                  aria-current={active ? 'page' : undefined}
                >
                  {tool.icon}{tool.label}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </header>
  )
}

export function Breadcrumb({ current }: { current: string }) {
  const { team, setStage } = useArena()
  return (
    <div className="mono mb-4 flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-[0.14em] text-slate-500">
      <button onClick={() => setStage('teams')} className="hover:text-cyan-300">Arena</button>
      <span>/</span>
      {team && <><button onClick={() => setStage('squad')} className="hover:text-cyan-300">{team.short}</button><span>/</span></>}
      <span className="text-slate-300">{current}</span>
    </div>
  )
}
