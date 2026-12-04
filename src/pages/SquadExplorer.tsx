import { useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { ArrowRight, GitCompareArrows, Search, SlidersHorizontal, Undo2 } from 'lucide-react'
import { DATASET } from '../data'
import { useArena } from '../state/ArenaContext'
import type { Player, Role } from '../types'
import { Breadcrumb } from '../components/Navigation'
import { PlayerCard } from '../components/PlayerCard'
import { PlayerProfileModal } from '../components/PlayerProfileModal'
import { ComparisonDashboard } from '../components/ComparisonDashboard'
import { EmptyState, Kicker, SectionHeader, StatTile, TeamMark } from '../components/ui'
import { cx } from '../lib/utils'

type RoleFilter = 'All' | Role
type OriginFilter = 'All' | 'Indian' | 'Overseas'
type SortKey = 'squad' | 'name' | 'role' | 'salary' | 'runs' | 'wickets'

const ROLE_FILTERS: RoleFilter[] = ['All', 'Batter', 'Bowler', 'All-rounder', 'Wicketkeeper']
const SORTS: Array<{ id: SortKey; label: string }> = [
  { id: 'squad', label: 'Squad number' },
  { id: 'name', label: 'Name A–Z' },
  { id: 'role', label: 'Role' },
  { id: 'salary', label: 'Salary' },
  { id: 'runs', label: '2025 runs' },
  { id: 'wickets', label: '2025 wickets' },
]

function salaryValue(s: string | null): number {
  if (!s) return 0
  const n = Number(s.replace(/[^\d.]/g, '')) || 0
  return s.includes('Cr') ? n * 100 : n
}

export function SquadExplorer() {
  const { team, playerIds, captainId, viceCaptainId, togglePlayer, setStage, undo } = useArena()
  const [query, setQuery] = useState('')
  const [role, setRole] = useState<RoleFilter>('All')
  const [origin, setOrigin] = useState<OriginFilter>('All')
  const [sort, setSort] = useState<SortKey>('squad')
  const [profile, setProfile] = useState<Player | null>(null)
  const [compareOpen, setCompareOpen] = useState(false)

  const players = useMemo(() => {
    if (!team) return []
    const q = query.trim().toLowerCase()
    const list = team.players.filter((p) => {
      if (role !== 'All' && p.role !== role) return false
      if (origin === 'Indian' && p.isOverseas) return false
      if (origin === 'Overseas' && !p.isOverseas) return false
      if (q && ![p.name, p.nationality, p.role, p.battingStyle, p.bowlingStyle, p.roleDetail].some((v) => v.toLowerCase().includes(q))) return false
      return true
    })
    return list.sort((a, b) => {
      switch (sort) {
        case 'name': return a.name.localeCompare(b.name)
        case 'role': return a.role.localeCompare(b.role) || a.name.localeCompare(b.name)
        case 'salary': return salaryValue(b.salary) - salaryValue(a.salary)
        case 'runs': return (b.stats.runs ?? -1) - (a.stats.runs ?? -1)
        case 'wickets': return (b.stats.wickets ?? -1) - (a.stats.wickets ?? -1)
        default: return a.squadNo - b.squadNo || a.name.localeCompare(b.name)
      }
    })
  }, [team, query, role, origin, sort])

  if (!team) return <EmptyState title="No franchise selected" message="Pick a franchise first to explore its squad." />

  return (
    <div className="mx-auto max-w-[1500px] px-4 pb-20 pt-8 sm:px-6" style={{ '--team': team.colors.primary, '--team-2': team.colors.secondary } as CSSProperties}>
      <Breadcrumb current="Squad" />

      <div className="glass mb-7 flex flex-wrap items-center gap-5 rounded-2xl p-5">
        <TeamMark code={team.code} monogram={team.monogram} colors={team.colors} size={76} />
        <div className="min-w-[200px] flex-1">
          <Kicker>{DATASET.season} · {team.short} squad</Kicker>
          <h1 className="title-lg mt-1 text-white">{team.name}</h1>
          <p className="mono mt-2 text-[10px] text-slate-500">{team.ground} · Official season captain: {team.officialCaptain}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatTile label="Squad size" value={team.players.length} />
          <StatTile label="Overseas" value={team.players.filter((p) => p.isOverseas).length} tone={team.colors.secondary} />
          <StatTile label="In your XI" value={`${playerIds.length}/11`} />
        </div>
      </div>

      <SectionHeader
        eyebrow="Step 02 — Complete squad"
        title="Explore every player"
        right={
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn btn-sm" onClick={undo}><Undo2 size={13} /> Undo</button>
            <button className="btn btn-sm" onClick={() => setCompareOpen(true)}><GitCompareArrows size={13} /> Compare</button>
            <button className="btn btn-primary btn-sm" onClick={() => setStage('xi')}>Open XI Builder <ArrowRight size={13} /></button>
          </div>
        }
      />

      <div className="glass mb-5 rounded-2xl p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
          <label className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input className="input pl-9" placeholder="Search by name, nationality, style, role…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <div className="flex items-center gap-2">
            <SlidersHorizontal size={14} className="text-slate-500" />
            <select className="input max-w-[190px]" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Sort players">
              {SORTS.map((s) => <option key={s.id} value={s.id} className="bg-[#0d121b]">Sort: {s.label}</option>)}
            </select>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {ROLE_FILTERS.map((r) => <button key={r} onClick={() => setRole(r)} className={cx('chip', role === r && 'chip-active')}>{r}</button>)}
          <span className="mx-1 w-px bg-white/10" />
          {(['All', 'Indian', 'Overseas'] as OriginFilter[]).map((o) => <button key={o} onClick={() => setOrigin(o)} className={cx('chip', origin === o && 'chip-active')}>{o}</button>)}
          <span className="mono ml-auto self-center text-[10px] text-slate-500">Showing {players.length} of {team.players.length}</span>
        </div>
      </div>

      {players.length === 0 ? (
        <EmptyState title="No players match" message="Try a different search term or clear the filters." action={<button className="btn btn-sm" onClick={() => { setQuery(''); setRole('All'); setOrigin('All') }}>Clear filters</button>} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {players.map((p) => (
            <PlayerCard
              key={p.id}
              player={p}
              selected={playerIds.includes(p.id)}
              isCaptain={captainId === p.id}
              isViceCaptain={viceCaptainId === p.id}
              onToggle={togglePlayer}
              onProfile={setProfile}
            />
          ))}
        </div>
      )}

      <p className="mono mt-8 text-[10px] leading-relaxed text-slate-600">
        {DATASET.season} squad data · {DATASET.label} · Freely licensed photos are credited on each image and on the player profile; players without one use initials. Salary and styles are season-specific published values.
      </p>

      <PlayerProfileModal player={profile} open={Boolean(profile)} onClose={() => setProfile(null)} />
      <ComparisonDashboard players={team.players} open={compareOpen} onClose={() => setCompareOpen(false)} initialA={profile} />
    </div>
  )
}
