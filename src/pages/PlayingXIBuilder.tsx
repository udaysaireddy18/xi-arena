import { useMemo, useState } from 'react'
import { ArrowRight, Check, Crown, RotateCcw, Save, Search, ShieldAlert, Star, Undo2, UserMinus } from 'lucide-react'
import { DATASET } from '../data'
import { useArena } from '../state/ArenaContext'
import type { Player, Role } from '../types'
import { XI_SIZE } from '../lib/validation'
import { Breadcrumb } from '../components/Navigation'
import { PlayerCard } from '../components/PlayerCard'
import { PlayerProfileModal } from '../components/PlayerProfileModal'
import { EmptyState, Kicker, Meter, PlayerThumb, SectionHeader, StatTile } from '../components/ui'
import { cx } from '../lib/utils'
import type { CSSProperties } from 'react'

const FILTERS: Array<'All' | Role> = ['All', 'Batter', 'Bowler', 'All-rounder', 'Wicketkeeper']

export function PlayingXIBuilder() {
  const arena = useArena()
  const { team, playerIds, captainId, viceCaptainId, togglePlayer, removePlayer, setCaptain, setViceCaptain, undo, reset, setTeamName, saveCurrentTeam, setStage, validation } = arena
  const [roleFilter, setRoleFilter] = useState<'All' | Role>('All')
  const [query, setQuery] = useState('')
  const [profile, setProfile] = useState<Player | null>(null)

  const squad = useMemo(() => {
    if (!team) return []
    return team.players.filter((p) => {
      if (roleFilter !== 'All' && p.role !== roleFilter) return false
      return !query.trim() || p.name.toLowerCase().includes(query.trim().toLowerCase())
    })
  }, [team, roleFilter, query])

  if (!team) return <EmptyState title="No franchise selected" message="Choose a franchise before building your XI." />

  const selectedSet = new Set(playerIds)
  const counts = validation.counts

  return (
    <div className="mx-auto max-w-[1500px] px-4 pb-20 pt-8 sm:px-6" style={{ '--team': team.colors.primary, '--team-2': team.colors.secondary } as CSSProperties}>
      <Breadcrumb current="Playing XI" />
      <SectionHeader
        eyebrow="Step 03 — Playing XI builder"
        title="Build your eleven"
        right={
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-sm" onClick={undo}><Undo2 size={13} /> Undo</button>
            <button className="btn btn-danger btn-sm" onClick={reset}><RotateCcw size={13} /> Reset</button>
            <button className="btn btn-sm" onClick={saveCurrentTeam}><Save size={13} /> Save team</button>
            <button className="btn btn-primary btn-sm" onClick={() => setStage('tactics')}>Tactical Builder <ArrowRight size={13} /></button>
          </div>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <div className="glass rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <Kicker>Team identity</Kicker>
                <input className="input mt-2 text-lg! font-bold!" value={arena.teamName} onChange={(e) => setTeamName(e.target.value)} maxLength={42} aria-label="Team name" />
              </div>
              <div className="text-right">
                <div className="display text-4xl font-black text-white">{playerIds.length}<span className="text-slate-600">/{XI_SIZE}</span></div>
                <div className="mono text-[9px] uppercase tracking-[0.16em] text-slate-500">Players selected</div>
              </div>
            </div>
            <div className="mt-4"><Meter value={(playerIds.length / XI_SIZE) * 100} /></div>
          </div>

          <div className="glass rounded-2xl p-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <StatTile label="Remaining" value={XI_SIZE - playerIds.length} />
              <StatTile label="Overseas" value={`${counts.overseas}/4`} tone={counts.overseas > 4 ? '#ff8178' : '#f5c451'} />
              <StatTile label="Batters" value={counts.batters} />
              <StatTile label="Bowlers" value={counts.bowlers} />
              <StatTile label="All-rounders" value={counts.allRounders} />
              <StatTile label="Keepers" value={counts.wicketkeepers} />
            </div>
          </div>

          <div className="glass rounded-2xl p-5">
            <div className="flex items-center justify-between gap-3">
              <Kicker>Your playing XI · drag-free editing</Kicker>
              <span className="mono text-[10px] text-slate-500">C / VC assigned from XI only</span>
            </div>
            <div className="mt-4 grid gap-2">
              {Array.from({ length: XI_SIZE }, (_, i) => {
                const player = arena.selectedPlayers[i]
                if (!player) return (
                  <div key={`empty-${i}`} className="flex items-center gap-3 rounded-xl border border-dashed border-white/10 px-4 py-2.5">
                    <span className="mono w-6 text-[10px] text-slate-600">{String(i + 1).padStart(2, '0')}</span>
                    <span className="text-[12px] text-slate-600">Open slot — pick from the squad</span>
                  </div>
                )
                return (
                  <div key={player.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
                    <span className="mono w-6 text-[10px] text-slate-600">{String(i + 1).padStart(2, '0')}</span>
                    <PlayerThumb player={player} size={32} accent={team.colors.primary} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12px] font-semibold text-slate-100">{player.name}</div>
                      <div className="mono text-[9px] text-slate-500">{player.role}{player.isOverseas ? ' · Overseas' : ''}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button className={cx('btn btn-icon btn-sm', captainId === player.id && 'btn-primary')} title="Set captain" onClick={() => setCaptain(player.id)}><Crown size={13} /></button>
                      <button className={cx('btn btn-icon btn-sm', viceCaptainId === player.id && 'btn-primary')} title="Set vice-captain" onClick={() => setViceCaptain(player.id)}><Star size={13} /></button>
                      <button className="btn btn-icon btn-sm btn-danger" title="Remove player" onClick={() => removePlayer(player.id)}><UserMinus size={13} /></button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div className={cx('glass rounded-2xl p-5', validation.valid ? 'border-emerald-300/20' : 'border-amber-300/20')}>
            <div className="flex items-center gap-2">
              {validation.valid ? <Check className="text-emerald-300" size={17} /> : <ShieldAlert className="text-amber-300" size={17} />}
              <h3 className="display text-lg font-bold text-white">{validation.valid ? 'XI is selection-legal' : 'Rules to fix before the reveal'}</h3>
            </div>
            {validation.issues.length > 0 && (
              <ul className="mt-3 space-y-2">
                {validation.issues.map((issue) => <li key={issue} className="flex gap-2 text-[12px] text-amber-200/90"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300" />{issue}</li>)}
              </ul>
            )}
            {validation.warnings.length > 0 && (
              <ul className="mt-3 space-y-2 border-t border-white/10 pt-3">
                {validation.warnings.map((w) => <li key={w} className="flex gap-2 text-[11px] text-slate-400"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-500" />{w}</li>)}
              </ul>
            )}
            {validation.valid && <p className="mt-2 text-[12px] text-slate-400">All constraints satisfied. Continue to arrange your batting order and field zones.</p>}
          </div>
        </div>

        <div className="glass rounded-2xl p-5">
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative min-w-[180px] flex-1">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input className="input pl-9" placeholder="Find a player…" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {FILTERS.map((r) => <button key={r} className={cx('chip', roleFilter === r && 'chip-active')} onClick={() => setRoleFilter(r)}>{r}</button>)}
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 2xl:grid-cols-2">
            {squad.map((p) => (
              <PlayerCard
                key={p.id}
                player={p}
                compact
                selected={selectedSet.has(p.id)}
                isCaptain={captainId === p.id}
                isViceCaptain={viceCaptainId === p.id}
                onToggle={togglePlayer}
                onProfile={setProfile}
                onCaptain={setCaptain}
                onViceCaptain={setViceCaptain}
              />
            ))}
          </div>
          {squad.length === 0 && <p className="py-10 text-center text-sm text-slate-500">No players match this filter.</p>}
        </div>
      </div>

      <p className="mono mt-8 text-[10px] text-slate-600">
        Rules enforced: exactly 11 players · maximum 4 overseas · at least one wicketkeeper · at least 3 bowlers · at least 3 batters (keepers count) · at least one all-rounder · captain and vice-captain from the XI and distinct. Dataset: {DATASET.season}.
      </p>
      <PlayerProfileModal player={profile} open={Boolean(profile)} onClose={() => setProfile(null)} />
    </div>
  )
}
