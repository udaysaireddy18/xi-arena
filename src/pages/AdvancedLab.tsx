import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowRightLeft, Database, Gavel, Save, Search, Trash2, Users } from 'lucide-react'
import { DATASET, FRANCHISES, getPlayer, getPlayers } from '../data'
import { useArena } from '../state/ArenaContext'
import { analyseXI } from '../lib/analysis'
import { countRoles, MAX_OVERSEAS } from '../lib/validation'
import { shareUrl } from '../lib/share'
import { compactNumber, cx, formatSalary } from '../lib/utils'
import type { CSSProperties, ReactNode } from 'react'
import type { Player } from '../types'
import { Breadcrumb } from '../components/Navigation'
import { EmptyState, Kicker, Meter, SectionHeader, StatTile } from '../components/ui'

type Tab = 'clash' | 'auction' | 'saved' | 'data'
const PURSE = 120

function priceOf(salary: string | null): number | null {
  if (!salary) return null
  const n = Number(salary.replace(/[^\d.]/g, '')) || 0
  return salary.includes('Cr') ? n : n / 100
}

export function AdvancedLab() {
  const { team, selectedPlayers, savedTeams, saveCurrentTeam, loadSavedTeam, deleteSavedTeam, teamName, notify, setStage } = useArena()
  const [tab, setTab] = useState<Tab>('clash')

  return (
    <div className="mx-auto max-w-[1500px] px-4 pb-20 pt-8 sm:px-6" style={{ '--team': team?.colors.primary ?? '#35e6ff', '--team-2': team?.colors.secondary ?? '#f5c451' } as CSSProperties}>
      <Breadcrumb current="Advanced lab" />
      <SectionHeader eyebrow="Phase 11 — Advanced features" title="The XI ARENA lab" />

      <div className="glass mb-5 flex flex-wrap gap-2 rounded-2xl p-3">
        {([
          ['clash', 'Dream XI vs Dream XI', <ArrowRightLeft size={13} />],
          ['auction', 'Auction simulator', <Gavel size={13} />],
          ['saved', 'Saved combinations', <Save size={13} />],
          ['data', 'Data management', <Database size={13} />],
        ] as Array<[Tab, string, ReactNode]>).map(([id, label, icon]) => (
          <button key={id} className={cx('btn btn-sm', tab === id && 'btn-primary')} onClick={() => setTab(id)}>{icon}{label}</button>
        ))}
      </div>

      {tab === 'clash' && <ClashLab savedTeams={savedTeams} currentPlayers={selectedPlayers} currentName={teamName} onSave={saveCurrentTeam} onBuild={() => setStage('xi')} />}
      {tab === 'auction' && <AuctionLab notify={notify} />}
      {tab === 'saved' && (
        <div className="glass rounded-2xl p-5">
          <Kicker>Locally saved teams</Kicker>
          {savedTeams.length === 0 ? (
            <EmptyState title="No saved combinations" message="Use Save XI in the Playing XI Builder or Poster page to store a combination in this browser." action={<button className="btn btn-sm" onClick={() => setStage('xi')}>Build an XI</button>} />
          ) : (
            <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {savedTeams.map((saved) => {
                const t = FRANCHISES.find((x) => x.code === saved.teamCode)
                return (
                  <div key={saved.id} className="rounded-xl border border-white/10 bg-white/[0.025] p-4">
                    <div className="mono text-[9px] uppercase tracking-[0.14em] text-slate-500">{t?.name ?? saved.teamCode}</div>
                    <div className="display mt-1 text-xl font-bold text-white">{saved.name}</div>
                    <div className="mono mt-2 text-[10px] text-slate-500">{saved.playerIds.length}/11 · C: {getPlayer(saved.captainId)?.name ?? '—'} · VC: {getPlayer(saved.viceCaptainId)?.name ?? '—'}</div>
                    <div className="mt-4 flex gap-2">
                      <button className="btn btn-sm" onClick={() => loadSavedTeam(saved)}>Load</button>
                      <button className="btn btn-sm" onClick={() => { void navigator.clipboard?.writeText(shareUrl(saved)); notify('Share link copied.', 'success') }}>Share</button>
                      <button className="btn btn-danger btn-sm" onClick={() => deleteSavedTeam(saved.id)}><Trash2 size={12} /></button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
      {tab === 'data' && <DataLab />}
    </div>
  )
}

function ClashLab({ savedTeams, currentPlayers, currentName, onSave, onBuild }: { savedTeams: ReturnType<typeof useArena>['savedTeams']; currentPlayers: ReturnType<typeof useArena>['selectedPlayers']; currentName: string; onSave: () => void; onBuild: () => void }) {
  const [aId, setAId] = useState<string>('')
  const [bId, setBId] = useState<string>('current')
  const options = [{ id: 'current', name: `${currentName} (current)`, teamCode: '' }, ...savedTeams.map((t) => ({ id: t.id, name: t.name, teamCode: t.teamCode }))]
  const teamA = aId ? getPlayers((savedTeams.find((t) => t.id === aId)?.playerIds ?? [])) : currentPlayers
  const teamB = bId === 'current' ? currentPlayers : getPlayers(savedTeams.find((t) => t.id === bId)?.playerIds ?? [])
  const metricsA = analyseXI(teamA).metrics
  const metricsB = analyseXI(teamB).metrics
  const chartData = metricsA.map((m, i) => ({ metric: m.label.split(' ')[0], A: m.score, B: metricsB[i]?.score ?? 0 }))

  return (
    <div className="space-y-5">
      <div className="glass rounded-2xl p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-[200px] flex-1">
            <span className="mono text-[10px] uppercase tracking-[0.14em] text-slate-500">Team A</span>
            <select className="input mt-2" value={aId} onChange={(e) => setAId(e.target.value)}>
              <option value="" className="bg-[#0d121b]">Current XI</option>
              {savedTeams.map((t) => <option key={t.id} value={t.id} className="bg-[#0d121b]">{t.name}</option>)}
            </select>
          </label>
          <ArrowRightLeft className="mb-3 text-slate-600" size={18} />
          <label className="min-w-[200px] flex-1">
            <span className="mono text-[10px] uppercase tracking-[0.14em] text-slate-500">Team B</span>
            <select className="input mt-2" value={bId} onChange={(e) => setBId(e.target.value)}>
              {options.map((o) => <option key={o.id} value={o.id} className="bg-[#0d121b]">{o.name}</option>)}
            </select>
          </label>
          <button className="btn btn-sm" onClick={onSave}><Save size={13} /> Save current to compare</button>
        </div>
        {teamA.length === 0 && teamB.length === 0 && <EmptyState title="Two teams needed" message="Build and save a second dream XI to compare combinations." action={<button className="btn btn-sm" onClick={onBuild}>Build XI</button>} />}
      </div>
      {chartData.length > 0 && (
        <div className="glass rounded-2xl p-5">
          <Kicker>Balance comparison</Kicker>
          <div className="mt-4 h-[340px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid stroke="#253444" strokeDasharray="3 3" />
                <XAxis dataKey="metric" tick={{ fill: '#9fb4c4', fontSize: 10 }} />
                <YAxis domain={[0, 100]} tick={{ fill: '#66798a', fontSize: 10 }} />
                <Tooltip contentStyle={{ background: '#0d121b', border: '1px solid rgba(150,190,210,0.2)', borderRadius: 10, fontSize: 11 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="A" fill="#35e6ff" radius={[4, 4, 0, 0]} />
                <Bar dataKey="B" fill="#f5c451" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mono mt-3 text-[9px] text-slate-600">Comparison is descriptive, based on role counts and recorded styles. It is not a match prediction.</p>
        </div>
      )}
    </div>
  )
}

function AuctionLab({ notify }: { notify: ReturnType<typeof useArena>['notify'] }) {
  const [filterTeam, setFilterTeam] = useState('ALL')
  const [query, setQuery] = useState('')
  const [owned, setOwned] = useState<string[]>([])
  const [captain, setCaptain] = useState<string | null>(null)
  const pool = useMemo(() => FRANCHISES.flatMap((t) => t.players.map((p) => ({ ...p, teamCode: t.code }))).filter((p) => !p.isWithdrawn && (filterTeam === 'ALL' || p.teamCode === filterTeam) && (!query || p.name.toLowerCase().includes(query.toLowerCase()))), [filterTeam, query])
  const bought = getPlayers(owned)
  const spent = bought.reduce((sum, p) => sum + (priceOf(p.salary) ?? 0), 0)
  const remaining = PURSE - spent
  const counts = countRoles(bought)

  function buy(p: Player & { teamCode?: string }) {
    if (owned.includes(p.id)) return
    if (bought.length >= 11) { notify('Auction squad is full (11 players).', 'error'); return }
    const price = priceOf(p.salary)
    if (price === null) { notify(`${p.name} has no published 2025 salary in this dataset and cannot be priced in the auction.`, 'error'); return }
    if (price > remaining) { notify(`Insufficient purse: ${p.name} costs ₹${price.toFixed(2)} Cr, remaining ₹${remaining.toFixed(2)} Cr.`, 'error'); return }
    if (p.isOverseas && counts.overseas >= MAX_OVERSEAS) { notify('Maximum four overseas players reached.', 'error'); return }
    setOwned((prev) => [...prev, p.id])
  }
  function sell(id: string) {
    setOwned((prev) => prev.filter((x) => x !== id))
    if (captain === id) setCaptain(null)
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="glass rounded-2xl p-5">
        <div className="flex flex-wrap gap-2">
          <label className="relative min-w-[200px] flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input className="input pl-9" placeholder="Search the auction pool…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <select className="input max-w-[200px]" value={filterTeam} onChange={(e) => setFilterTeam(e.target.value)}>
            <option value="ALL" className="bg-[#0d121b]">All franchises</option>
            {FRANCHISES.map((t) => <option key={t.code} value={t.code} className="bg-[#0d121b]">{t.short}</option>)}
          </select>
          <button className="btn btn-sm" onClick={() => { setOwned([]); setCaptain(null) }}>Clear auction</button>
        </div>
        <div className="mt-4 grid max-h-[620px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
          {pool.map((p) => {
            const price = priceOf(p.salary)
            const isOwned = owned.includes(p.id)
            return (
              <div key={p.id} className={cx('flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3', isOwned && 'opacity-40')}>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-semibold text-slate-100">{p.name}</div>
                  <div className="mono text-[9px] text-slate-500">{p.teamCode} · {p.role} · {p.isOverseas ? 'Overseas' : 'Indian'}</div>
                </div>
                <div className="text-right">
                  <div className="mono text-[11px] text-amber-300">{price === null ? 'Unpriced' : `₹${price.toFixed(2)} Cr`}</div>
                  <button className="btn btn-sm mt-1" disabled={isOwned || price === null} onClick={() => buy(p)}>{isOwned ? 'Bought' : 'Buy'}</button>
                </div>
              </div>
            )
          })}
        </div>
      </div>
      <div className="space-y-4">
        <div className="glass rounded-2xl p-5">
          <Kicker>Virtual purse</Kicker>
          <div className="display mt-3 text-5xl font-black text-white">₹{remaining.toFixed(2)}<span className="text-slate-600"> Cr</span></div>
          <div className="mono mt-1 text-[10px] text-slate-500">of ₹{PURSE} Cr · spent ₹{spent.toFixed(2)} Cr</div>
          <div className="mt-4"><Meter value={(spent / PURSE) * 100} /></div>
          <div className="mt-5 grid grid-cols-3 gap-2">
            <StatTile label="Players" value={`${counts.selected}/11`} />
            <StatTile label="Overseas" value={`${counts.overseas}/4`} />
            <StatTile label="Keepers" value={counts.wicketkeepers} />
          </div>
        </div>
        <div className="glass rounded-2xl p-5">
          <Kicker>Your auction squad</Kicker>
          {bought.length === 0 ? <p className="mt-3 text-[11px] text-slate-500">Buy players from the pool. Prices are the published 2025 salaries.</p> : (
            <div className="mt-3 space-y-2">
              {bought.map((p) => (
                <div key={p.id} className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.02] p-2">
                  <div className="min-w-0 flex-1 truncate text-[11px] text-slate-200">{p.name}</div>
                  <button className={cx('btn btn-sm', captain === p.id && 'btn-primary')} onClick={() => setCaptain(captain === p.id ? null : p.id)}>C</button>
                  <button className="btn btn-danger btn-sm" onClick={() => sell(p.id)}><Trash2 size={11} /></button>
                </div>
              ))}
            </div>
          )}
          <p className="mono mt-4 text-[9px] leading-relaxed text-slate-600">Auction uses published 2025 salary figures only. Unpriced players are excluded. This is a single-user draft simulation, not the official IPL auction.</p>
        </div>
      </div>
    </div>
  )
}

function DataLab() {
  return (
    <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
      <div className="glass rounded-2xl p-5">
        <Kicker>Dataset metadata</Kicker>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <MetaRow label="Season" value={DATASET.season} />
          <MetaRow label="Label" value={DATASET.label} />
          <MetaRow label="Retrieved" value={DATASET.retrievedOn} />
          <MetaRow label="Franchises" value={String(FRANCHISES.length)} />
          <MetaRow label="Player records" value={String(FRANCHISES.reduce((n, t) => n + t.players.length, 0))} />
          <MetaRow label="Photographs bundled" value="0 (labelled placeholders)" />
        </div>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-[11px]">
            <thead><tr className="mono text-[9px] uppercase tracking-[0.12em] text-slate-500"><th className="py-2">Team</th><th>Players</th><th>Overseas</th><th>With records</th></tr></thead>
            <tbody>
              {FRANCHISES.map((t) => (
                <tr key={t.code} className="border-t border-white/[0.06] text-slate-300">
                  <td className="py-2">{t.name}</td>
                  <td>{t.players.length}</td>
                  <td>{t.players.filter((p) => p.isOverseas).length}</td>
                  <td>{t.players.filter((p) => p.stats.runs !== undefined || p.stats.wickets !== undefined).length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="glass rounded-2xl p-5">
        <Kicker>Sources & update path</Kicker>
        <div className="mt-4 space-y-3">
          {DATASET.sources.map((s) => (
            <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="block rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 text-[11px] text-cyan-300 hover:border-cyan-300/30">{s.label}</a>
          ))}
        </div>
        <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.02] p-4 text-[11px] leading-relaxed text-slate-400">
          <Users size={14} className="mb-2 text-cyan-300" />
          To add a future season, replace <span className="mono text-cyan-300">src/data/ipl2025.json</span> with a new season file following the same schema and update the import in <span className="mono text-cyan-300">src/data/index.ts</span>. Never add player membership, photos or statistics without a verified source and season label.
        </div>
        <p className="mono mt-4 text-[9px] leading-relaxed text-slate-600">{DATASET.disclaimer}</p>
        <p className="mono mt-3 text-[9px] text-slate-600">Sample salary: {formatSalary(FRANCHISES[0].players[0].salary)} · Sample verified runs: {compactNumber(FRANCHISES[2].players.find((p) => p.stats.runs)?.stats.runs)}</p>
      </div>
    </div>
  )
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-3"><div className="mono text-[9px] uppercase tracking-[0.14em] text-slate-500">{label}</div><div className="mt-1 text-[12px] text-slate-200">{value}</div></div>
}
