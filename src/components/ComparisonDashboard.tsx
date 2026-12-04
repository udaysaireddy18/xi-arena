import { useState } from 'react'
import { ArrowLeftRight } from 'lucide-react'
import type { Player } from '../types'
import { compactNumber, formatSalary } from '../lib/utils'
import { Modal, PlayerThumb, SourceNote } from './ui'

export function ComparisonDashboard({ players, open, onClose, initialA }: { players: Player[]; open: boolean; onClose: () => void; initialA?: Player | null }) {
  const [a, setA] = useState<string>(initialA?.id ?? players[0]?.id ?? '')
  const [b, setB] = useState<string>(players.find((p) => p.id !== (initialA?.id ?? players[0]?.id))?.id ?? '')
  const pa = players.find((p) => p.id === a)
  const pb = players.find((p) => p.id === b)

  return (
    <Modal open={open} onClose={onClose} title="Player comparison" wide>
      <div className="grid gap-4 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
        <PlayerSelect label="Player A" value={a} onChange={setA} players={players} exclude={b} />
        <div className="mx-auto grid h-10 w-10 place-items-center rounded-full border border-cyan-300/20 bg-cyan-300/[0.06] text-cyan-300"><ArrowLeftRight size={16} /></div>
        <PlayerSelect label="Player B" value={b} onChange={setB} players={players} exclude={a} />
      </div>
      {pa && pb ? (
        <div className="mt-6 space-y-2">
          <CompareRow label="Role" a={pa.role} b={pb.role} />
          <CompareRow label="Role detail" a={pa.roleDetail || 'Not listed'} b={pb.roleDetail || 'Not listed'} />
          <CompareRow label="Nationality" a={`${pa.nationality}${pa.isOverseas ? ' (overseas)' : ''}`} b={`${pb.nationality}${pb.isOverseas ? ' (overseas)' : ''}`} />
          <CompareRow label="Batting style" a={pa.battingStyle} b={pb.battingStyle} />
          <CompareRow label="Bowling style" a={pa.bowlingStyle} b={pb.bowlingStyle} />
          <CompareRow label="Bowling type" a={pa.bowlingType || '—'} b={pb.bowlingType || '—'} />
          <CompareRow label="2025 salary" a={formatSalary(pa.salary)} b={formatSalary(pb.salary)} />
          <CompareRow label="2025 runs" a={pa.stats.runs !== undefined ? compactNumber(pa.stats.runs) : '—'} b={pb.stats.runs !== undefined ? compactNumber(pb.stats.runs) : '—'} highlight />
          <CompareRow label="2025 wickets" a={pa.stats.wickets !== undefined ? compactNumber(pa.stats.wickets) : '—'} b={pb.stats.wickets !== undefined ? compactNumber(pb.stats.wickets) : '—'} highlight />
        </div>
      ) : (
        <p className="mt-6 text-sm text-slate-400">Choose two players from this squad to compare published attributes.</p>
      )}
      <SourceNote>Comparison uses only published squad attributes and bundled top-five season totals. A dash means no verified figure is available — no values are estimated.</SourceNote>
    </Modal>
  )
}

function PlayerSelect({ label, value, onChange, players, exclude }: { label: string; value: string; onChange: (v: string) => void; players: Player[]; exclude: string }) {
  const selected = players.find((p) => p.id === value)
  return (
    <label className="block">
      <span className="mono text-[10px] uppercase tracking-[0.16em] text-slate-500">{label}</span>
      <div className="mt-2 flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.025] p-3">
        {selected && <PlayerThumb player={selected} size={44} />}
        <div className="min-w-0 flex-1">
          <select className="input bg-transparent! border-0! p-0! text-[13px] font-semibold" value={value} onChange={(e) => onChange(e.target.value)}>
            {players.filter((p) => p.id !== exclude).map((p) => <option key={p.id} value={p.id} className="bg-[#0d121b]">{p.name}</option>)}
          </select>
          <div className="mono mt-1 text-[9px] text-slate-500">{selected?.role ?? '—'}</div>
        </div>
      </div>
    </label>
  )
}

function CompareRow({ label, a, b, highlight }: { label: string; a: string; b: string; highlight?: boolean }) {
  return (
    <div className="grid grid-cols-[100px_1fr_1fr] items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[12px]">
      <span className="mono text-[9px] uppercase tracking-[0.1em] text-slate-500">{label}</span>
      <span className={highlight ? 'font-bold text-cyan-300' : 'text-slate-200'}>{a}</span>
      <span className={highlight ? 'font-bold text-amber-300' : 'text-slate-200'}>{b}</span>
    </div>
  )
}
