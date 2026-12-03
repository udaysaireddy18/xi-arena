import { BarChart3, FlaskConical, Image, LayoutGrid, ListChecks, MapPin, Play, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import { DATASET } from '../data'
import { useArena } from '../state/ArenaContext'
import type { Stage } from '../types'
import { cx } from '../lib/utils'

const STEPS: Array<{ id: Stage; label: string; icon: ReactNode }> = [
  { id: 'teams', label: 'Franchises', icon: <LayoutGrid size={14} /> },
  { id: 'squad', label: 'Squad', icon: <Users size={14} /> },
  { id: 'xi', label: 'Playing XI', icon: <ListChecks size={14} /> },
  { id: 'tactics', label: 'Tactics', icon: <MapPin size={14} /> },
  { id: 'analysis', label: 'Analysis', icon: <BarChart3 size={14} /> },
  { id: 'reveal', label: 'Stadium', icon: <Play size={14} /> },
  { id: 'poster', label: 'Poster', icon: <Image size={14} /> },
  { id: 'lab', label: 'Advanced Lab', icon: <FlaskConical size={14} /> },
]

export function TopBar() {
  const { stage, setStage, team, playerIds, validation, notify } = useArena()
  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.07] bg-[#05070b]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
        <button onClick={() => setStage('teams')} className="flex items-center gap-3 text-left" aria-label="XI ARENA home">
          <div className="relative grid h-10 w-10 place-items-center rounded-xl border border-cyan-300/30 bg-cyan-300/[0.06]">
            <span className="display text-lg font-black text-cyan-300">XI</span>
            <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-amber-300 shadow-[0_0_12px_#f5c451]" />
          </div>
          <div>
            <div className="display text-xl font-black leading-none tracking-wide text-white">XI <span className="text-cyan-300">ARENA</span></div>
            <div className="mono mt-1 text-[8px] tracking-[0.19em] text-slate-500">PICK · BUILD · RULE</div>
          </div>
        </button>

        <div className="ml-auto hidden items-center gap-2 lg:flex">
          {STEPS.map((step) => {
            const active = stage === step.id
            const locked = (step.id !== 'teams' && step.id !== 'lab' && !team) || (['reveal'].includes(step.id) && !validation.valid)
            return (
              <button
                key={step.id}
                onClick={() => {
                  if (!team && step.id !== 'teams' && step.id !== 'lab') { notify('Choose a franchise first to unlock this stage.', 'error'); setStage('teams'); return }
                  if (step.id === 'reveal' && !validation.valid) { notify(validation.issues[0] ?? 'Complete your XI first.', 'error'); return }
                  setStage(step.id)
                }}
                className={cx(
                  'flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[10px] font-bold uppercase tracking-[0.08em] transition',
                  active ? 'bg-cyan-300/10 text-cyan-200' : locked ? 'text-slate-600 hover:text-slate-300' : 'text-slate-400 hover:bg-white/5 hover:text-white',
                )}
                aria-current={active ? 'page' : undefined}
              >
                {step.icon}<span>{step.label}</span>
              </button>
            )
          })}
        </div>

        <div className="ml-auto flex items-center gap-2 lg:ml-0">
          {team && (
            <div className="hidden items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 sm:flex">
              <span className="h-2 w-2 rounded-full" style={{ background: team.colors.primary, boxShadow: `0 0 10px ${team.colors.primary}` }} />
              <span className="display text-sm font-bold text-white">{team.short}</span>
              <span className="mono text-[10px] text-slate-500">{playerIds.length}/11</span>
            </div>
          )}
          <div className="mono rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[9px] uppercase tracking-[0.14em] text-slate-400">{DATASET.season} · {DATASET.label}</div>
        </div>
      </div>

      <div className="flex gap-1 overflow-x-auto border-t border-white/[0.05] px-3 py-2 lg:hidden">
        {STEPS.map((step) => (
          <button
            key={step.id}
            onClick={() => {
              if (!team && step.id !== 'teams' && step.id !== 'lab') { notify('Choose a franchise first.', 'error'); setStage('teams'); return }
              setStage(step.id)
            }}
            className={cx('flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[10px] font-bold uppercase', stage === step.id ? 'bg-cyan-300/12 text-cyan-200' : 'text-slate-500')}
          >
            {step.icon}{step.label}
          </button>
        ))}
      </div>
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
