import { ExternalLink } from 'lucide-react'
import { DATASET, getPlayerPhotoFor } from '../data'
import type { Player } from '../types'
import { compactNumber, formatSalary } from '../lib/utils'
import { Avatar, Modal, RoleBadge, SourceNote } from './ui'

export function PlayerProfileModal({ player, open, onClose }: { player: Player | null; open: boolean; onClose: () => void }) {
  const photo = player ? getPlayerPhotoFor(player) : undefined
  return (
    <Modal open={open} onClose={onClose} title="Player profile">
      {player && (
        <div className="grid gap-6 sm:grid-cols-[190px_1fr]">
          <div className="flex flex-col items-center gap-3 text-center">
            {photo ? (
              <figure className="profile-photo">
                <img src={photo.src} alt={`${player.name} — Wikimedia Commons photo`} />
                <figcaption>
                  Photo: <a href={photo.sourceUrl} target="_blank" rel="noreferrer">{photo.credit}</a>
                  {' · '}
                  <a href={photo.licenseUrl} target="_blank" rel="noreferrer">{photo.license}</a>
                  {' · Wikimedia Commons'}
                  {photo.year ? ` · ${photo.year}` : ''}. May not be from IPL 2025.
                </figcaption>
              </figure>
            ) : (
              <Avatar name={player.name} size={148} />
            )}
            <div>
              <h3 className="display text-2xl font-bold text-white">{player.name}</h3>
              <p className="mono mt-1 text-[10px] text-slate-500">SQUAD #{player.squadNo || '—'} · {player.nationality}</p>
            </div>
            <RoleBadge role={player.role} />
            <p className="text-[9px] leading-relaxed text-slate-600">
              {photo
                ? 'Freely licensed photo from Wikimedia Commons. It is illustrative and may be from a different match or year than IPL 2025.'
                : 'Initial avatar is a labelled placeholder. No freely licensed photograph of this player is bundled.'}
            </p>
          </div>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <Field label="Batting style" value={player.battingStyle} />
              <Field label="Bowling style" value={player.bowlingStyle} />
              <Field label="Role detail" value={player.roleDetail || 'Not listed'} />
              <Field label="Bowling type" value={player.bowlingType || 'Not listed'} />
              <Field label="Salary (2025)" value={formatSalary(player.salary)} />
              <Field label="Availability" value={player.isWithdrawn ? 'Withdrawn' : player.isReplacement ? 'Replacement signing' : 'Listed in squad'} />
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.025] p-4">
              <div className="mono text-[10px] uppercase tracking-[0.16em] text-cyan-300">{DATASET.season} statistics</div>
              <div className="mt-3 grid grid-cols-3 gap-3">
                <div>
                  <div className="stat-value text-cyan-300">{player.stats.runs !== undefined ? compactNumber(player.stats.runs) : '—'}</div>
                  <div className="mono mt-1 text-[9px] uppercase text-slate-500">Runs</div>
                </div>
                <div>
                  <div className="stat-value text-rose-300">{player.stats.wickets !== undefined ? compactNumber(player.stats.wickets) : '—'}</div>
                  <div className="mono mt-1 text-[9px] uppercase text-slate-500">Wickets</div>
                </div>
                <div>
                  <div className="stat-value text-slate-500">—</div>
                  <div className="mono mt-1 text-[9px] uppercase text-slate-500">Strike rate</div>
                </div>
              </div>
              <SourceNote>
                Only the published top-five run and wicket totals for {DATASET.season} are bundled. A dash means no verified figure is included — it is not an estimate. Source: <a className="inline-flex items-center gap-1 text-cyan-300 hover:underline" href={DATASET.sources[2].url} target="_blank" rel="noreferrer">Wikipedia season statistics <ExternalLink size={10} /></a>
              </SourceNote>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.025] p-4">
              <div className="mono text-[10px] uppercase tracking-[0.16em] text-amber-300">Data provenance</div>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-400">{player.roleSource}</p>
              <SourceNote>Squad membership and styles: 2025 franchise season squad tables citing ESPNcricinfo. Dataset retrieved {DATASET.retrievedOn}.</SourceNote>
            </div>
          </div>
        </div>
      )}
    </Modal>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-3">
      <div className="mono text-[9px] uppercase tracking-[0.14em] text-slate-500">{label}</div>
      <div className="mt-1.5 text-[12px] font-medium text-slate-200">{value}</div>
    </div>
  )
}
