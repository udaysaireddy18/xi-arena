import { useEffect, useRef } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CalendarClock, Crown, Shield, Sparkles, X } from 'lucide-react'
import { FRANCHISES, getPlayerPhotoFor } from '../data'
import type { Franchise } from '../types'
import { IPL2027_META, IPL2027_SHORTLIST, setLabel2027 } from '../data/ipl2027'
import { PortraitCanvas } from './PortraitCanvas'
import { Kicker, PlayerThumb, StatTile } from './ui'
import { cx } from '../lib/utils'
import {
  AUCTION_MODE_BLURB,
  AUCTION_MODE_LABEL,
  basePriceOf,
  getAuctionPlayer,
  isMarqueePlayer,
  money,
  purseFor,
  retentionFor,
} from '../lib/auctionRoom'
import type { AuctionMode, AuctionPlayer } from '../lib/auctionRoom'

const MODE_ICON = { mega: Crown, mini: Shield, mini2026: CalendarClock } as const

/**
 * Shortlist players who are not attached to a franchise still need generated
 * artwork. This neutral palette keeps every lot visual without inventing a team.
 */
const NEUTRAL_TEAM: Franchise = {
  code: 'IPL',
  name: 'IPL auction',
  short: 'IPL',
  city: '',
  colors: { primary: '#35e6ff', secondary: '#f5c451', glow: '#35e6ff' },
  ground: '',
  officialCaptain: '',
  monogram: 'IPL',
  tagline: '',
  players: [],
}

export function AuctionModePicker({ value, onChange }: { value: AuctionMode; onChange: (mode: AuctionMode) => void }) {
  return (
    <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Auction type">
      {(['mega', 'mini', 'mini2026'] as const).map((mode) => {
        const active = value === mode
        const Icon = MODE_ICON[mode]
        return (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(mode)}
            className={cx(
              'auction-mode-card text-left',
              active ? 'is-active' : '',
            )}
          >
            <span className="flex items-center gap-2">
              <span className="auction-mode-icon"><Icon size={15} /></span>
              <span className="display text-[15px] font-bold uppercase tracking-[0.04em] text-white">{AUCTION_MODE_LABEL[mode]}</span>
              {active && <span className="chip chip-active ml-auto">Selected</span>}
            </span>
            <span className="mt-2 block text-[10px] leading-relaxed text-slate-400">{AUCTION_MODE_BLURB[mode]}</span>
          </button>
        )
      })}
    </div>
  )
}

/**
 * The real retained squad for a franchise, exactly as published for IPL 2027.
 * This is shown before the auction starts, and doubles as the source label so
 * the user never has to guess where a name or salary came from.
 */
export function RetentionPreview({ franchiseCode, mode, title = 'Retained squad' }: { franchiseCode: string; mode: AuctionMode; title?: string }) {
  const franchise = FRANCHISES.find((candidate) => candidate.code === franchiseCode)
  const entries = retentionFor(franchiseCode, mode)
    .map((entry) => ({ player: getAuctionPlayer(entry.playerId), price: entry.price }))
    .filter((entry): entry is { player: AuctionPlayer; price: number } => Boolean(entry.player))
  const spent = entries.reduce((total, entry) => total + entry.price, 0)
  const purse = purseFor(mode)
  const is2026 = mode === 'mini2026'

  if (entries.length === 0) return null

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="mono text-[9px] uppercase tracking-[0.16em] text-slate-500">{title}</div>
          <div className="display mt-1 text-lg font-bold text-white">
            {franchise?.short ?? franchiseCode} · {entries.length} players
          </div>
        </div>
        <span className="chip" style={franchise ? { color: franchise.colors.primary, borderColor: `${franchise.colors.primary}55` } : undefined}>
          {is2026 ? 'IPL 2027 · published' : '2025 app rule'}
        </span>
      </div>

      <div className="mt-3 max-h-[240px] space-y-1.5 overflow-y-auto pr-1">
        {entries.map(({ player, price }) => (
          <div key={player.id} className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
            <PlayerThumb player={player} size={30} accent={franchise?.colors.primary} />
            <span className="min-w-0 flex-1 truncate text-[11px] text-slate-200">{player.name}</span>
            <span className="mono hidden text-[9px] text-slate-500 sm:inline">{player.role}{player.isOverseas ? ' · OS' : ''}</span>
            <span className="mono text-[10px] text-amber-300">{money(price)}</span>
          </div>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <StatTile label="Retained" value={entries.length} />
        <StatTile label="Salaries" value={money(Number(spent.toFixed(2)))} />
        <StatTile label="Purse left" value={money(Number((purse - spent).toFixed(2)))} />
      </div>

      {is2026 && (
        <p className="mono mt-3 text-[9px] leading-relaxed text-slate-500">
          Source: Wikipedia 2027 IPL personnel changes (retrieved {IPL2027_META.retrievedOn}). Salaries are the published retention amounts; this is a fan simulator, not the official auction.
        </p>
      )}
    </div>
  )
}

/**
 * Published IPL 2027 context and source links for Mini Auction 2026. Counts come
 * from the bundled dataset, never from prose in the UI.
 */
export function MiniAuction2026Sources() {
  const overseas = IPL2027_SHORTLIST.filter((player) => player.isOverseas).length
  const auctionDate = new Date(`${IPL2027_META.auctionDate}T00:00:00`).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
  })
  return (
    <div className="rounded-2xl border border-cyan-300/15 bg-cyan-300/[0.04] p-4">
      <div className="mono text-[9px] uppercase tracking-[0.16em] text-cyan-200">Mini Auction 2026 · source-labelled</div>
      <p className="mt-2 text-[11px] leading-relaxed text-slate-300">
        {auctionDate} · {IPL2027_META.auctionVenue} · ₹{IPL2027_META.purse} Cr team purse ·{' '}
        <strong className="text-white">{IPL2027_META.retentionCount}</strong> retained players ·{' '}
        <strong className="text-white">{IPL2027_META.shortlistCount}</strong> shortlisted ({IPL2027_META.shortlistCount - overseas} Indian, {overseas} overseas).
      </p>
      <div className="mt-3 space-y-1.5">
        {IPL2027_META.sources.map((source) => (
          <a
            key={source.url}
            href={source.url}
            target="_blank"
            rel="noreferrer"
            className="block text-[10px] leading-relaxed text-cyan-300/90 underline decoration-cyan-300/30 underline-offset-2 hover:text-cyan-200"
          >
            {source.label}
          </a>
        ))}
      </div>
      <p className="mono mt-3 text-[9px] leading-relaxed text-slate-500">{IPL2027_META.disclaimer}</p>
    </div>
  )
}

interface LotHeroProps {
  player: AuctionPlayer
  accent?: string
  tiles: Array<{ label: string; value: ReactNode; tone?: string }>
  right?: ReactNode
  compact?: boolean
}

/**
 * Real, freely licensed player photo when one is bundled. The image is
 * explicitly credited and linked; it is not presented as IPL 2025 action.
 */
export function PlayerPhoto({ player, className, eager }: { player: AuctionPlayer; className?: string; eager?: boolean }) {
  const photo = getPlayerPhotoFor(player)
  if (!photo) return null
  return (
    <figure className={cx('player-photo', className)} onClick={(event) => event.stopPropagation()}>
      <img
        src={photo.src}
        alt={`${player.name} — Wikimedia Commons photo`}
        className="player-photo-img"
        loading={eager ? 'eager' : 'lazy'}
      />
      <figcaption className="player-photo-credit">
        <a href={photo.sourceUrl} target="_blank" rel="noreferrer" title={photo.title}>{photo.credit}</a>
        <span aria-hidden="true"> · </span>
        <a href={photo.licenseUrl} target="_blank" rel="noreferrer">{photo.license}</a>
        {photo.year && <><span aria-hidden="true"> · </span><span>{photo.year}</span></>}
      </figcaption>
    </figure>
  )
}

/**
 * Auction lot header with a real licensed photo when available, otherwise a
 * generated stylized portrait. Stats always come from the verified dataset.
 */
export function LotHero({ player, accent = '#35e6ff', tiles, right, compact }: LotHeroProps) {
  const team = FRANCHISES.find((franchise) => franchise.code === player.teamCode)
  const artworkTeam = team ?? NEUTRAL_TEAM
  const photo = getPlayerPhotoFor(player)
  const runs = player.stats.runs
  const wickets = player.stats.wickets
  const hasStats = runs !== undefined || wickets !== undefined
  const is2027 = player.id.startsWith('i27-')
  const setCode = (player as AuctionPlayer & { setCode?: string }).setCode
  const setNo = (player as AuctionPlayer & { setNo?: number }).setNo
  const setLabel = is2027 ? setLabel2027(setNo, setCode) : null
  const base = (player as AuctionPlayer & { basePrice?: number }).basePrice
  return (
    <div className={cx('lot-hero', compact && 'is-compact')}>
      <div className="lot-portrait" style={{ '--team': accent } as CSSProperties}>
        {photo ? (
          <PlayerPhoto player={player} />
        ) : (
          <>
            <PortraitCanvas player={player} team={artworkTeam} className="lot-portrait-canvas" />
            <span className="lot-portrait-tag">Generated artwork · not a photograph</span>
          </>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <Kicker>On the block</Kicker>
            <h3 className="display mt-1 text-3xl font-black leading-none text-white sm:text-4xl">{player.name}</h3>
            <div className="mono mt-2 text-[10px] text-slate-500">
              {player.teamCode} · {player.role}{player.isOverseas ? ' · Overseas' : ''} · {player.nationality}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <span className="chip" style={{ color: accent, borderColor: `${accent}55`, background: `${accent}12` }}>{player.role}</span>
              {player.isOverseas && <span className="chip">Overseas</span>}
              {player.squadNo > 0 && <span className="chip">Squad #{player.squadNo}</span>}
              {is2027 && setLabel && <span className="chip">{setLabel}</span>}
              {isMarqueePlayer(player.id) && <span className="chip chip-active"><Sparkles size={10} /> Marquee</span>}
            </div>
          </div>
          {right}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {tiles.map((tile) => <StatTile key={tile.label} label={tile.label} value={tile.value} tone={tile.tone} />)}
        </div>

        <div className="mt-3 grid gap-2 text-[10px] leading-relaxed text-slate-400 sm:grid-cols-2">
          <p><span className="mono text-slate-600">BAT</span> {player.battingStyle}</p>
          <p><span className="mono text-slate-600">BOWL</span> {player.bowlingStyle}</p>
        </div>

        <div className="mt-3 rounded-xl border border-white/[0.07] bg-black/20 p-3">
          <div className="mono text-[9px] uppercase tracking-[0.16em] text-slate-500">
            {is2027 ? 'IPL 2027 pre-auction' : 'IPL 2025 verified totals'}
          </div>
          {hasStats ? (
            <div className="mt-2 flex flex-wrap gap-4 text-[12px] text-slate-200">
              {runs !== undefined && <span><strong className="display text-xl text-white">{runs}</strong> runs</span>}
              {wickets !== undefined && <span><strong className="display text-xl text-white">{wickets}</strong> wickets</span>}
            </div>
          ) : (
            <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
              {is2027
                ? `No 2027 match statistics exist yet because the season has not been played. ${base ? `Published reserve price ${money(base)}.` : ''}`.trim()
                : 'No season run or wicket total is published for this player in the bundled top-five dataset, so none is estimated here.'}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

interface MarqueeRevealProps {
  player: AuctionPlayer | null
  onDone: () => void
}

/**
 * Cinematic spotlight for marquee lots. Motion graphics are generated; when a
 * freely licensed photo is bundled it is shown with credit, never as real
 * broadcast footage.
 */
export function MarqueeReveal({ player, onDone }: MarqueeRevealProps) {
  const doneRef = useRef(onDone)
  doneRef.current = onDone

  useEffect(() => {
    if (!player) return
    const timer = window.setTimeout(() => doneRef.current(), 3600)
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') doneRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onKey)
    }
  }, [player])

  return (
    <AnimatePresence>
      {player && (() => {
        const team = FRANCHISES.find((franchise) => franchise.code === player.teamCode)
        const artworkTeam = team ?? NEUTRAL_TEAM
        const photo = getPlayerPhotoFor(player)
        const primary = team?.colors.primary ?? '#35e6ff'
        const secondary = team?.colors.secondary ?? '#f5c451'
        const is2027 = player.id.startsWith('i27-')
        const setCode = (player as AuctionPlayer & { setCode?: string }).setCode
        const setNo = (player as AuctionPlayer & { setNo?: number }).setNo
        const setLabel = is2027 ? setLabel2027(setNo, setCode) : null
        return (
          <motion.div
            className="marquee-reveal"
            style={{ '--team': primary, '--team-2': secondary } as CSSProperties}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => doneRef.current()}
            role="dialog"
            aria-modal="true"
            aria-label={`Marquee lot: ${player.name}`}
          >
            <div className="marquee-rays" />
            <div className="marquee-grid" />
            <div className="marquee-beam" />
            <div className="marquee-particles">
              {Array.from({ length: 18 }, (_, i) => (
                <span
                  key={i}
                  style={{
                    left: `${(i * 37) % 100}%`,
                    top: `${(i * 53) % 100}%`,
                    animationDelay: `${(i % 9) * 0.18}s`,
                    animationDuration: `${2.2 + (i % 5) * 0.35}s`,
                  }}
                />
              ))}
            </div>

            <motion.div
              className="marquee-card"
              initial={{ opacity: 0, scale: 0.9, y: 28 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ type: 'spring', stiffness: 220, damping: 24 }}
            >
              <div className="marquee-topline">
                <span><Sparkles size={12} /> Marquee lot</span>
                <span className="mono">{is2027 ? 'IPL 2027 · Mini Auction 2026' : `IPL 2025 · ${team?.short ?? player.teamCode}`}</span>
              </div>

              <div className="marquee-stage">
                <motion.div
                  className="marquee-portrait"
                  initial={{ opacity: 0, x: -30, rotate: -2 }}
                  animate={{ opacity: 1, x: 0, rotate: 0 }}
                  transition={{ delay: 0.12, type: 'spring', stiffness: 170, damping: 20 }}
                >
                  {photo ? (
                    <PlayerPhoto player={player} eager />
                  ) : (
                    <PortraitCanvas player={player} team={artworkTeam} className="marquee-portrait-canvas" />
                  )}
                  <div className="marquee-portrait-glow" />
                </motion.div>

                <div className="marquee-copy">
                  <motion.div
                    initial={{ opacity: 0, x: 24 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.16 }}
                  >
                    <div className="mono text-[10px] uppercase tracking-[0.34em]" style={{ color: primary }}>The arena stops</div>
                    <h2 className="marquee-name">{player.name}</h2>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <span className="chip" style={{ color: primary, borderColor: `${primary}66`, background: `${primary}14` }}>{player.role}</span>
                      {player.isOverseas && <span className="chip">Overseas</span>}
                      <span className="chip">{player.teamCode}</span>
                    </div>
                  </motion.div>

                  <motion.div
                    className="marquee-stats"
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.34 }}
                  >
                    {is2027 ? (
                      <>
                        <div>
                          <span className="mono">Reserve price</span>
                          <strong>{money(basePriceOf(player))}</strong>
                        </div>
                        <div>
                          <span className="mono">Auction set</span>
                          <strong>{setLabel ?? setCode ?? '—'}</strong>
                        </div>
                        <div>
                          <span className="mono">Status</span>
                          <strong>{player.isOverseas ? 'Overseas' : 'Indian'}</strong>
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <span className="mono">IPL 2025 runs</span>
                          <strong>{player.stats.runs ?? '—'}</strong>
                        </div>
                        <div>
                          <span className="mono">IPL 2025 wickets</span>
                          <strong>{player.stats.wickets ?? '—'}</strong>
                        </div>
                        <div>
                          <span className="mono">Base price</span>
                          <strong>{money(basePriceOf(player))}</strong>
                        </div>
                      </>
                    )}
                  </motion.div>

                  <motion.p
                    className="marquee-note"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.5 }}
                  >
                    {is2027
                      ? 'Published IPL 2027 auction shortlist · not official broadcast footage. The 2027 season has not been played, so no 2027 match statistics are shown. Generated artwork is used when no freely licensed photo is bundled.'
                      : photo
                        ? 'Licensed photo via Wikimedia Commons with credit shown on the image. It may be from a different match or year than IPL 2025 and is not official broadcast footage. Only verified top-five season totals are shown; unavailable stats stay blank.'
                        : 'Generated spotlight reel · not real footage. Only verified top-five season totals are shown; unavailable stats stay blank.'}
                  </motion.p>
                </div>
              </div>

              <button className="marquee-skip" onClick={(event) => { event.stopPropagation(); doneRef.current() }}>
                <X size={13} /> Skip spotlight
              </button>
            </motion.div>
          </motion.div>
        )
      })()}
    </AnimatePresence>
  )
}
