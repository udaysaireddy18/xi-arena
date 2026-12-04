import { useEffect, useMemo, useRef, useState } from 'react'
import { Copy, Download, ImageDown, Link2, Save, Share2 } from 'lucide-react'
import { DATASET } from '../data'
import { useArena } from '../state/ArenaContext'
import { makeSavedTeam } from '../lib/storage'
import { encodeTeam, shareUrl } from '../lib/share'
import { drawPoster, downloadCanvas } from '../lib/poster'
import type { CSSProperties } from 'react'
import { Breadcrumb } from '../components/Navigation'
import { EmptyState, Kicker, SectionHeader } from '../components/ui'

export function PosterGenerator() {
  const { team, selectedPlayers, captainId, viceCaptainId, teamName, setTeamName, saveCurrentTeam, savedTeams, loadSavedTeam, notify } = useArena()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [shared, setShared] = useState('')

  useEffect(() => {
    if (!team || !canvasRef.current) return
    drawPoster(canvasRef.current, team, selectedPlayers, captainId, viceCaptainId, teamName)
  }, [team, selectedPlayers, captainId, viceCaptainId, teamName])

  const current = useMemo(() => makeSavedTeam({
    teamCode: team?.code ?? '',
    playerIds: selectedPlayers.map((p) => p.id),
    captainId, viceCaptainId, battingOrder: [], fieldPositions: { powerplay: {}, middle: {}, death: {} },
    phase: 'powerplay', teamName, savedTeams, history: [],
  }), [team, selectedPlayers, captainId, viceCaptainId, teamName, savedTeams])

  if (!team || selectedPlayers.length === 0) {
    return <EmptyState title="No XI to export" message="Build your playing XI first, then generate a poster." />
  }

  function handleShare() {
    if (!current) return
    const url = shareUrl(current)
    setShared(url)
    if (navigator.share) {
      navigator.share({ title: `${team?.name} Dream XI — XI ARENA`, text: `${teamName} · ${DATASET.season}`, url }).catch(() => {})
    } else {
      void navigator.clipboard?.writeText(url).then(() => notify('Share link copied to clipboard.', 'success')).catch(() => notify('Copy the link shown below to share this team.', 'info'))
    }
  }

  return (
    <div className="mx-auto max-w-[1500px] px-4 pb-20 pt-8 sm:px-6" style={{ '--team': team.colors.primary, '--team-2': team.colors.secondary } as CSSProperties}>
      <Breadcrumb current="Poster" />
      <SectionHeader
        eyebrow="Step 07 — Poster generator"
        title="Take your XI to the big screen"
        right={
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-sm" onClick={saveCurrentTeam}><Save size={13} /> Save XI</button>
            <button className="btn btn-sm" onClick={handleShare}><Share2 size={13} /> Share</button>
            <button className="btn btn-primary btn-sm" onClick={() => { if (canvasRef.current) { downloadCanvas(canvasRef.current, `${team.code}-dream-xi-${DATASET.seasonYear}.png`); notify('Poster downloaded as PNG.', 'success') } }}>
              <Download size={13} /> Download PNG
            </button>
          </div>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="glass flex items-center justify-center rounded-2xl p-5">
          <canvas ref={canvasRef} className="w-full max-w-[540px] rounded-xl shadow-2xl" aria-label={`Generated poster for ${team.name} dream XI`} />
        </div>
        <div className="space-y-4">
          <div className="glass rounded-2xl p-5">
            <Kicker>Poster details</Kicker>
            <label className="mt-4 block text-[10px] uppercase tracking-[0.14em] text-slate-500">
              Your team name
              <input className="input mt-2 normal-case tracking-normal" value={teamName} onChange={(e) => setTeamName(e.target.value)} maxLength={42} />
            </label>
            <div className="mt-4 space-y-2 text-[11px] text-slate-400">
              <div className="flex justify-between"><span>Franchise</span><span className="text-slate-200">{team.name}</span></div>
              <div className="flex justify-between"><span>Season</span><span className="text-slate-200">{DATASET.season}</span></div>
              <div className="flex justify-between"><span>Players</span><span className="text-slate-200">{selectedPlayers.length}/11</span></div>
              <div className="flex justify-between"><span>Captain</span><span className="text-amber-300">{selectedPlayers.find((p) => p.id === captainId)?.name ?? '—'}</span></div>
              <div className="flex justify-between"><span>Vice-captain</span><span className="text-cyan-300">{selectedPlayers.find((p) => p.id === viceCaptainId)?.name ?? '—'}</span></div>
            </div>
            <p className="mono mt-4 text-[9px] leading-relaxed text-slate-600">Exported at 1080 × 1620 px PNG. Typography, roles and badges are rendered directly from your saved XI.</p>
          </div>

          <div className="glass rounded-2xl p-5">
            <Kicker>Shareable configuration</Kicker>
            <p className="mt-3 text-[11px] leading-relaxed text-slate-400">Share a link that imports your team into another browser. It contains only team and player IDs — no personal data.</p>
            {shared && (
              <div className="mt-3 flex gap-2">
                <input className="input text-[10px]!" readOnly value={shared} onFocus={(e) => e.target.select()} />
                <button className="btn btn-icon btn-sm" title="Copy link" onClick={() => { void navigator.clipboard?.writeText(shared); notify('Link copied.', 'success') }}><Copy size={13} /></button>
              </div>
            )}
            <div className="mono mt-3 break-all text-[9px] text-slate-600">{current ? `${encodeTeam(current).slice(0, 48)}…` : ''}</div>
          </div>

          <div className="glass rounded-2xl p-5">
            <Kicker>Saved combinations</Kicker>
            {savedTeams.length === 0 ? (
              <p className="mt-3 text-[11px] text-slate-500">No saved teams yet. Use “Save XI” to store this combination locally.</p>
            ) : (
              <div className="mt-3 space-y-2">
                {savedTeams.map((saved) => (
                  <button key={saved.id} onClick={() => loadSavedTeam(saved)} className="flex w-full items-center gap-2 rounded-lg border border-white/10 bg-white/[0.02] p-2.5 text-left hover:border-cyan-300/30">
                    <Link2 size={13} className="text-cyan-300" />
                    <span className="min-w-0 flex-1 truncate text-[11px] text-slate-200">{saved.name}</span>
                    <span className="mono text-[9px] text-slate-500">{saved.teamCode}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] p-3 text-[10px] text-slate-500">
            <ImageDown size={14} className="shrink-0 text-amber-300" /> The exported poster uses generated initials, not photographs. In-app player cards, profiles and auction lots show credited Wikimedia Commons photos where available.
          </div>
        </div>
      </div>
    </div>
  )
}
