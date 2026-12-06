import { useEffect, useRef } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Crown, Shield, Sparkles, X } from 'lucide-react'
import { FRANCHISES, getPlayerPhoto } from '../data'
import { PortraitCanvas } from './PortraitCanvas'
import { Avatar, Kicker, StatTile } from './ui'
import { cx } from '../lib/utils'
import {
  AUCTION_MODE_BLURB,
  AUCTION_MODE_LABEL,
  basePriceOf,
  isMarqueePlayer,
  money,
} from '../lib/auctionRoom'
import type { AuctionMode, AuctionPlayer } from '../lib/auctionRoom'

export function AuctionModePicker({ value, onChange }: { value: AuctionMode; onChange: (mode: AuctionMode) => void }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Auction type">
      {(['mega', 'mini'] as const).map((mode) => {
        const active = value === mode
        const Icon = mode === 'mega' ? Crown : Shield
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
  const photo = getPlayerPhoto(player.id)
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
  const photo = getPlayerPhoto(player.id)
  const runs = player.stats.runs
  const wickets = player.stats.wickets
  const hasStats = runs !== undefined || wickets !== undefined
  return (
    <div className={cx('lot-hero', compact && 'is-compact')}>
      <div className="lot-portrait" style={{ '--team': accent } as CSSProperties}>
        {photo ? (
          <PlayerPhoto player={player} />
        ) : (
          <>
            {team
              ? <PortraitCanvas player={player} team={team} className="lot-portrait-canvas" />
              : <Avatar name={player.name} size={148} accent={accent} />}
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
          <div className="mono text-[9px] uppercase tracking-[0.16em] text-slate-500">IPL 2025 verified totals</div>
          {hasStats ? (
            <div className="mt-2 flex flex-wrap gap-4 text-[12px] text-slate-200">
              {runs !== undefined && <span><strong className="display text-xl text-white">{runs}</strong> runs</span>}
              {wickets !== undefined && <span><strong className="display text-xl text-white">{wickets}</strong> wickets</span>}
            </div>
          ) : (
            <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
              No season run or wicket total is published for this player in the bundled top-five dataset, so none is estimated here.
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
        const photo = getPlayerPhoto(player.id)
        const primary = team?.colors.primary ?? '#35e6ff'
        const secondary = team?.colors.secondary ?? '#f5c451'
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
                <span className="mono">IPL 2025 · {team?.short ?? player.teamCode}</span>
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
                  ) : team ? (
                    <PortraitCanvas player={player} team={team} className="marquee-portrait-canvas" />
                  ) : (
                    <Avatar name={player.name} size={260} accent={primary} />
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
                  </motion.div>

                  <motion.p
                    className="marquee-note"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.5 }}
                  >
                    {photo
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
