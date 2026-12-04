import { useRef, useState } from 'react'
import { ArrowDown, ArrowRight, ArrowUp, Crown, GripVertical, RotateCcw, Target } from 'lucide-react'
import { useArena } from '../state/ArenaContext'
import type { Phase } from '../types'
import { phaseLabel } from '../lib/validation'
import { Breadcrumb } from '../components/Navigation'
import { EmptyState, Kicker, PlayerThumb, SectionHeader } from '../components/ui'
import { ROLE_COLORS } from '../data'
import { clamp, cx } from '../lib/utils'
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'

const PHASES: Array<{ id: Phase; label: string; hint: string }> = [
  { id: 'powerplay', label: 'Powerplay', hint: 'Overs 1–6 · attacking fields, perimeter control' },
  { id: 'middle', label: 'Middle overs', hint: 'Overs 7–15 · spin-friendly, gap control' },
  { id: 'death', label: 'Death overs', hint: 'Overs 16–20 · boundary protection, yorker lengths' },
]

const DEFAULT_POSITIONS: Record<Phase, Array<[number, number]>> = {
  powerplay: [[50, 74], [50, 74], [22, 34], [78, 34], [34, 20], [66, 20], [12, 58], [88, 58], [40, 46], [60, 46], [50, 12]],
  middle: [[50, 74], [42, 44], [22, 30], [78, 30], [34, 18], [66, 18], [12, 56], [88, 56], [44, 38], [56, 38], [50, 10]],
  death: [[50, 74], [18, 20], [82, 20], [30, 12], [70, 12], [12, 44], [88, 44], [22, 62], [78, 62], [50, 6], [50, 28]],
}

export function TacticalBuilder() {
  const { team, selectedPlayers, battingOrder, setBattingOrder, moveInOrder, fieldPositions, setFieldPosition, phase, setPhase, resetField, captainId, setStage } = useArena()
  const [dragId, setDragId] = useState<string | null>(null)
  const fieldRef = useRef<HTMLDivElement>(null)
  const draggingMarker = useRef<string | null>(null)

  if (!team) return <EmptyState title="No franchise selected" message="Choose a franchise first." />

  const order = battingOrder.length ? battingOrder : selectedPlayers.map((p) => p.id)
  const orderedPlayers = order.map((id) => selectedPlayers.find((p) => p.id === id)).filter((p) => Boolean(p)) as typeof selectedPlayers
  const bowlers = selectedPlayers.filter((p) => p.role === 'Bowler' || p.role === 'All-rounder')

  function reorder(targetId: string) {
    if (!dragId || dragId === targetId) return
    const next = [...order]
    const from = next.indexOf(dragId)
    const to = next.indexOf(targetId)
    if (from < 0 || to < 0) return
    next.splice(from, 1)
    next.splice(to, 0, dragId)
    setBattingOrder(next)
    setDragId(null)
  }

  function onMarkerDown(e: ReactPointerEvent<HTMLButtonElement>, id: string) {
    e.preventDefault()
    draggingMarker.current = id
    const target = e.currentTarget
    target.setPointerCapture(e.pointerId)
  }

  function onMarkerMove(e: ReactPointerEvent<HTMLButtonElement>) {
    const id = draggingMarker.current
    if (!id || !fieldRef.current) return
    const rect = fieldRef.current.getBoundingClientRect()
    setFieldPosition(id, { x: clamp((e.clientX - rect.left) / rect.width, 0.04, 0.96), y: clamp((e.clientY - rect.top) / rect.height, 0.06, 0.94) })
  }

  function onMarkerUp() { draggingMarker.current = null }

  return (
    <div className="mx-auto max-w-[1500px] px-4 pb-20 pt-8 sm:px-6" style={{ '--team': team.colors.primary, '--team-2': team.colors.secondary } as CSSProperties}>
      <Breadcrumb current="Tactics" />
      <SectionHeader
        eyebrow="Step 04 — Tactical builder"
        title="Order the innings. Place the field."
        right={<button className="btn btn-primary btn-sm" onClick={() => setStage('analysis')}>Team Analysis <ArrowRight size={13} /></button>}
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="space-y-5">
          <div className="glass rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <Kicker>Batting order · drag or use arrows</Kicker>
              <span className="mono text-[10px] text-slate-500">{orderedPlayers.length}/11</span>
            </div>
            {orderedPlayers.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">Select players in the XI Builder first.</p>
            ) : (
              <div className="mt-4 space-y-2">
                {orderedPlayers.map((p, i) => (
                  <div
                    key={p.id}
                    draggable
                    onDragStart={() => setDragId(p.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => reorder(p.id)}
                    className={cx('flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.025] p-2.5', dragId === p.id && 'opacity-50')}
                  >
                    <GripVertical size={14} className="cursor-grab text-slate-600" />
                    <span className="mono w-6 text-[11px] text-cyan-300">{String(i + 1).padStart(2, '0')}</span>
                    <PlayerThumb player={p} size={34} accent={ROLE_COLORS[p.role]} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 truncate text-[12px] font-semibold text-slate-100">
                        {p.name}
                        {captainId === p.id && <Crown size={11} className="text-amber-300" />}
                      </div>
                      <div className="mono text-[9px] text-slate-500">{phaseLabel(i)} · {p.role}</div>
                    </div>
                    <div className="flex gap-1">
                      <button className="btn btn-icon btn-sm" disabled={i === 0} onClick={() => moveInOrder(p.id, -1)} aria-label={`Move ${p.name} up`}><ArrowUp size={12} /></button>
                      <button className="btn btn-icon btn-sm" disabled={i === orderedPlayers.length - 1} onClick={() => moveInOrder(p.id, 1)} aria-label={`Move ${p.name} down`}><ArrowDown size={12} /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass rounded-2xl p-5">
            <Kicker>Innings phases</Kicker>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {[
                { label: 'Opening pair', range: '1–2', ids: order.slice(0, 2) },
                { label: 'Middle order', range: '3–7', ids: order.slice(2, 7) },
                { label: 'Finishers', range: '8–11', ids: order.slice(7, 11) },
              ].map((group) => (
                <div key={group.label} className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                  <div className="mono text-[9px] uppercase tracking-[0.14em] text-slate-500">{group.label} · {group.range}</div>
                  <div className="mt-2 space-y-1">
                    {group.ids.length ? group.ids.map((id) => <div key={id} className="truncate text-[11px] text-slate-300">• {selectedPlayers.find((p) => p.id === id)?.name}</div>) : <div className="text-[10px] text-slate-600">No players assigned</div>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="glass rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Kicker>Interactive field placement</Kicker>
            <button className="btn btn-sm" onClick={resetField}><RotateCcw size={13} /> Reset field</button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {PHASES.map((p) => <button key={p.id} className={cx('chip', phase === p.id && 'chip-active')} onClick={() => setPhase(p.id)}>{p.label}</button>)}
          </div>
          <p className="mono mt-2 text-[10px] text-slate-500">{PHASES.find((p) => p.id === phase)?.hint}</p>

          <div className="field-surface mt-4" ref={fieldRef}>
            <div className="pointer-events-none absolute inset-[12%] rounded-[50%] border border-emerald-200/25" />
            <div className="pointer-events-none absolute left-1/2 top-[74%] h-[18%] w-[8%] -translate-x-1/2 rounded-sm border border-emerald-100/40 bg-emerald-100/5" />
            <div className="pointer-events-none absolute left-1/2 top-1/2 h-[1px] w-full -translate-y-1/2 bg-emerald-100/10" />
            <div className="pointer-events-none absolute left-1/2 top-[8%] rounded-full border border-emerald-100/20 px-2 py-1 text-[9px] text-emerald-200/60">BOUNDARY</div>
            {selectedPlayers.map((p, i) => {
              const saved = fieldPositions[phase]?.[p.id]
              const fallback = DEFAULT_POSITIONS[phase][i % DEFAULT_POSITIONS[phase].length]
              const pos = saved ?? { x: fallback[0] / 100, y: fallback[1] / 100 }
              return (
                <button
                  key={p.id}
                  className={cx('field-marker', captainId === p.id && 'is-captain')}
                  style={{ left: `${pos.x * 100}%`, top: `${pos.y * 100}%` }}
                  onPointerDown={(e) => onMarkerDown(e, p.id)}
                  onPointerMove={onMarkerMove}
                  onPointerUp={onMarkerUp}
                  onPointerCancel={onMarkerUp}
                  title={`${p.name} — drag to reposition (${p.role})`}
                >
                  {p.name.split(' ').map((x) => x[0]).slice(0, 2).join('')}
                </button>
              )
            })}
            {selectedPlayers.length === 0 && <div className="absolute inset-0 grid place-items-center text-sm text-slate-500">Select your XI to place fielders</div>}
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-slate-500">Drag each marker to a fielding position. Positions are stored separately for powerplay, middle overs and death overs, and persist in this browser.</p>

          <div className="mt-5">
            <Kicker>Bowling options · recorded styles</Kicker>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {bowlers.length ? bowlers.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                  <div>
                    <div className="text-[12px] font-semibold text-slate-200">{p.name}</div>
                    <div className="mono text-[9px] text-slate-500">{p.bowlingStyle}</div>
                  </div>
                  <span className="chip" style={{ color: p.bowlingType === 'Spin' ? '#a78bfa' : '#ff8f7a' }}>{p.bowlingType || 'Bowler'}</span>
                </div>
              )) : <p className="text-[12px] text-slate-500">No bowlers selected.</p>}
            </div>
          </div>

          <div className="mt-5 flex items-center gap-2 rounded-xl border border-cyan-300/15 bg-cyan-300/[0.04] p-3 text-[11px] text-slate-400">
            <Target size={15} className="shrink-0 text-cyan-300" /> Field placements are a tactical visualisation, not a prediction of where a player will actually field.
          </div>
        </div>
      </div>
    </div>
  )
}
