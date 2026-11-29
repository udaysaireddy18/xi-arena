import { useMemo } from 'react'
import { ArrowRight, BrainCircuit, CheckCircle2, Crown, Lightbulb, TriangleAlert } from 'lucide-react'
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip } from 'recharts'
import { analyseXI } from '../lib/analysis'
import { countRoles } from '../lib/validation'
import { useArena } from '../state/ArenaContext'
import type { CSSProperties } from 'react'
import { Breadcrumb } from '../components/Navigation'
import { EmptyState, Kicker, Meter, SectionHeader, StatTile } from '../components/ui'
import { compactNumber, cx } from '../lib/utils'

export function TeamAnalyzer() {
  const { team, selectedPlayers, captainId, setCaptain, setStage } = useArena()
  const { metrics, recommendations } = useMemo(() => analyseXI(selectedPlayers), [selectedPlayers])
  const counts = countRoles(selectedPlayers)

  const captainCandidates = useMemo(() => [...selectedPlayers]
    .map((p) => ({
      player: p,
      score: Math.round((p.stats.runs ?? 0) * 0.012 + (p.stats.wickets ?? 0) * 3.2 + (p.role === 'All-rounder' ? 18 : 0) + (p.isCaptain ? 12 : 0) + (p.role === 'Wicketkeeper' ? 6 : 0)),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3), [selectedPlayers])

  if (!team) return <EmptyState title="No franchise selected" message="Pick a franchise to analyse a team." />

  const average = metrics.length ? Math.round(metrics.reduce((sum, m) => sum + m.score, 0) / metrics.length) : 0

  return (
    <div className="mx-auto max-w-[1500px] px-4 pb-20 pt-8 sm:px-6" style={{ '--team': team.colors.primary, '--team-2': team.colors.secondary } as CSSProperties}>
      <Breadcrumb current="Analysis" />
      <SectionHeader
        eyebrow="Step 05 — Team analysis"
        title="Balance report"
        right={<button className="btn btn-primary btn-sm" onClick={() => setStage('reveal')}>Cinematic Reveal <ArrowRight size={13} /></button>}
      />

      <div className="glass mb-5 flex flex-wrap items-center gap-6 rounded-2xl p-5">
        <div>
          <Kicker>Balance index</Kicker>
          <div className="display mt-2 text-6xl font-black text-white">{average}<span className="text-slate-600">/100</span></div>
        </div>
        <div className="min-w-[220px] flex-1">
          <Meter value={average} />
          <p className="mt-3 max-w-xl text-[12px] leading-relaxed text-slate-400">
            A transparent rule-based score over seven dimensions. It describes your selected roles and recorded styles; it does not predict match results.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          <StatTile label="Batters" value={counts.batters} />
          <StatTile label="Bowlers" value={counts.bowlers} />
          <StatTile label="All-rounders" value={counts.allRounders} />
          <StatTile label="Keepers" value={counts.wicketkeepers} />
          <StatTile label="Overseas" value={counts.overseas} />
          <StatTile label="Players" value={counts.selected} />
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        <div className="glass rounded-2xl p-5">
          <div className="flex items-center gap-2">
            <BrainCircuit size={17} className="text-cyan-300" />
            <Kicker>Team balance radar</Kicker>
          </div>
          {selectedPlayers.length ? (
            <div className="mt-2 h-[340px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={metrics} outerRadius="72%">
                  <PolarGrid stroke="#2a3a4a" />
                  <PolarAngleAxis dataKey="label" tick={{ fill: '#9fb4c4', fontSize: 10 }} />
                  <PolarRadiusAxis domain={[0, 100]} tick={{ fill: '#5a6b7a', fontSize: 9 }} axisLine={false} />
                  <Radar name="Balance" dataKey="score" stroke={team.colors.primary} fill={team.colors.primary} fillOpacity={0.28} />
                  <Tooltip
                    contentStyle={{ background: '#0d121b', border: '1px solid rgba(150,190,210,0.2)', borderRadius: 10, fontSize: 11 }}
                    formatter={(value) => [`${value}/100`, 'Score']}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          ) : <EmptyState title="Nothing to plot yet" message="Select players in the XI Builder to generate the radar." />}
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {metrics.map((m) => (
              <div key={m.key} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-200">{m.label}</span>
                  <span className="mono text-[11px]" style={{ color: m.score >= 75 ? '#61e6b1' : m.score >= 45 ? '#f5c451' : '#ff8178' }}>{m.score}</span>
                </div>
                <div className="mt-2"><Meter value={m.score} /></div>
                <p className="mono mt-2 text-[9px] text-slate-500">{m.detail}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-5">
          <div className="glass rounded-2xl p-5">
            <div className="flex items-center gap-2">
              <Lightbulb size={17} className="text-amber-300" />
              <Kicker>Recommendations with reasoning</Kicker>
            </div>
            <div className="mt-4 space-y-3">
              {recommendations.length ? recommendations.map((rec) => (
                <div key={rec.title} className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
                  <div className="flex items-center gap-2">
                    {rec.tone === 'good' ? <CheckCircle2 size={14} className="text-emerald-300" /> : rec.tone === 'watch' ? <TriangleAlert size={14} className="text-amber-300" /> : <Lightbulb size={14} className="text-cyan-300" />}
                    <h4 className="text-[12px] font-bold text-white">{rec.title}</h4>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-slate-400">{rec.reason}</p>
                </div>
              )) : <p className="text-[12px] text-slate-500">Select a full XI to generate recommendations.</p>}
            </div>
          </div>

          <div className="glass rounded-2xl p-5">
            <div className="flex items-center gap-2">
              <Crown size={17} className="text-amber-300" />
              <Kicker>Captain recommendations</Kicker>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-500">Score = published 2025 runs × 0.012 + wickets × 3.2 + all-rounder bonus 18 + season-captain bonus 12 + wicketkeeper bonus 6. A transparent heuristic, not a guarantee.</p>
            <div className="mt-4 space-y-2">
              {captainCandidates.map(({ player, score }) => (
                <div key={player.id} className={cx('flex items-center gap-3 rounded-xl border p-3', captainId === player.id ? 'border-amber-300/40 bg-amber-300/[0.06]' : 'border-white/[0.08] bg-white/[0.02]')}>
                  <div className="mono grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-amber-300/10 text-[11px] font-bold text-amber-300">{score}</div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-semibold text-slate-100">{player.name}</div>
                    <div className="mono text-[9px] text-slate-500">
                      {player.stats.runs !== undefined ? `${compactNumber(player.stats.runs)} runs` : 'no bundled runs figure'}
                      {player.stats.wickets !== undefined ? ` · ${player.stats.wickets} wkts` : ''} · {player.role}
                    </div>
                  </div>
                  <button className={cx('btn btn-sm', captainId === player.id ? 'btn-primary' : '')} onClick={() => setCaptain(player.id)}>{captainId === player.id ? 'Captain' : 'Set C'}</button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <p className="mono mt-8 text-[10px] leading-relaxed text-slate-600">
        Disclaimer: analysis is a deterministic, rule-based description of selected roles and published 2025 attributes. It is not an AI prediction, does not guarantee outcomes, and uses only the bundled verified dataset.
      </p>
    </div>
  )
}
