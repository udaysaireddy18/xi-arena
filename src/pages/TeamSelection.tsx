import type { CSSProperties } from 'react'
import { motion } from 'framer-motion'
import { ArrowRight, Database, ExternalLink, ShieldCheck, Users } from 'lucide-react'
import { DATASET, FRANCHISES } from '../data'
import { useArena } from '../state/ArenaContext'
import { TeamMark, Kicker } from '../components/ui'
import { Breadcrumb } from '../components/Navigation'

export function TeamSelection() {
  const { selectTeam, savedTeams, loadSavedTeam } = useArena()

  return (
    <div className="mx-auto max-w-[1500px] px-4 pb-20 pt-8 sm:px-6">
      <Breadcrumb current="Franchises" />

      <section className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-gradient-to-br from-[#101b27] via-[#080d14] to-[#070a0f] p-7 sm:p-12">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-cyan-400/10 blur-[90px]" />
        <div className="pointer-events-none absolute bottom-0 right-1/3 h-40 w-40 rounded-full bg-amber-300/[0.06] blur-[70px]" />
        <div className="relative grid gap-8 lg:grid-cols-[1.3fr_0.7fr] lg:items-end">
          <div>
            <Kicker>IPL {String(DATASET.seasonYear).slice(-2)} · Franchise command centre</Kicker>
            <h1 className="title-xl mt-4 text-white">
              Pick Your Squad.<br />
              <span className="text-cyan-300">Build Your XI.</span><br />
              <span className="text-amber-300">Rule The Arena.</span>
            </h1>
            <p className="mt-6 max-w-xl text-sm leading-relaxed text-slate-400">
              Ten franchises. One dream XI each. Explore the complete {DATASET.season} squad, enforce real selection rules, build your tactics, and watch your team arrive inside a cinematic night stadium.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <span className="chip chip-active"><ShieldCheck size={12} /> {DATASET.label}</span>
              <span className="chip"><Database size={12} /> {FRANCHISES.reduce((n, t) => n + t.players.length, 0)} verified player records</span>
              <span className="chip">{DATASET.season}</span>
            </div>
          </div>
          <div className="glass rounded-2xl p-5">
            <div className="mono text-[10px] uppercase tracking-[0.18em] text-slate-500">How it works</div>
            <ol className="mt-4 space-y-3 text-[12px] text-slate-300">
              {['Choose a franchise', 'Explore & filter its squad', 'Pick exactly 11 with valid rules', 'Set batting order & field zones', 'Analyse, reveal, export poster'].map((step, i) => (
                <li key={step} className="flex items-start gap-3">
                  <span className="mono grid h-6 w-6 shrink-0 place-items-center rounded-md border border-cyan-300/25 bg-cyan-300/[0.06] text-[10px] text-cyan-300">0{i + 1}</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <div className="mt-12 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Kicker>Step 01 — Team selection</Kicker>
          <h2 className="title-lg mt-2 text-white">Choose your franchise</h2>
        </div>
        <p className="mono text-[10px] uppercase tracking-[0.14em] text-slate-500">10 franchises · {DATASET.season} squads</p>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {FRANCHISES.map((team, index) => (
          <motion.button
            key={team.code}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.045, duration: 0.45 }}
            onClick={() => selectTeam(team.code)}
            className="team-card text-left"
            style={{ '--team': team.colors.primary, '--team-2': team.colors.secondary, '--team-soft': `${team.colors.primary}22` } as CSSProperties}
            aria-label={`Explore ${team.name} squad`}
          >
            <div className="relative flex items-start justify-between">
              <TeamMark code={team.code} monogram={team.monogram} colors={team.colors} size={66} />
              <span className="mono rounded border border-white/10 px-2 py-1 text-[9px] text-slate-500">{team.code}</span>
            </div>
            <h3 className="display mt-5 text-[22px] font-bold leading-none text-white">{team.name}</h3>
            <p className="mono mt-2 text-[10px] text-slate-500">{team.city}</p>
            <div className="mt-5 flex items-center justify-between border-t border-white/[0.07] pt-3">
              <span className="flex items-center gap-1.5 text-[11px] text-slate-300"><Users size={12} style={{ color: team.colors.primary }} /> {team.players.length} players</span>
              <span className="text-[11px] font-bold" style={{ color: team.colors.primary }}>Explore <ArrowRight size={12} className="inline" /></span>
            </div>
            <p className="mt-2 truncate text-[9px] text-slate-600" title={team.ground}>{team.tagline}</p>
          </motion.button>
        ))}
      </div>

      {savedTeams.length > 0 && (
        <section className="mt-10">
          <Kicker>Continue where you left off</Kicker>
          <div className="mt-4 flex flex-wrap gap-3">
            {savedTeams.slice(0, 6).map((saved) => {
              const team = FRANCHISES.find((t) => t.code === saved.teamCode)
              return (
                <button key={saved.id} onClick={() => loadSavedTeam(saved)} className="glass flex items-center gap-3 rounded-xl px-4 py-3 text-left transition hover:border-cyan-300/40">
                  <span className="h-8 w-1 rounded-full" style={{ background: team?.colors.primary ?? '#35e6ff' }} />
                  <span>
                    <span className="block text-[12px] font-semibold text-slate-200">{saved.name}</span>
                    <span className="mono block text-[9px] text-slate-500">{saved.teamCode} · {saved.playerIds.length}/11 players</span>
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      )}

      <section className="glass mt-12 rounded-2xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Kicker>Data integrity</Kicker>
            <h3 className="display mt-2 text-xl font-bold text-white">Verified season data, transparently labelled</h3>
            <p className="mt-3 max-w-3xl text-[12px] leading-relaxed text-slate-400">{DATASET.disclaimer}</p>
          </div>
          <div className="flex flex-col gap-2">
            {DATASET.sources.map((source) => (
              <a key={source.url} href={source.url} target="_blank" rel="noreferrer" className="flex max-w-md items-center gap-2 text-[10px] text-cyan-300/80 hover:text-cyan-200 hover:underline">
                <ExternalLink size={11} className="shrink-0" /><span className="truncate">{source.label}</span>
              </a>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
