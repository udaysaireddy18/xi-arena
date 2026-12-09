import { useEffect } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import { useArena } from '../state/ArenaContext'
import { ROLE_COLORS, getPlayerPhotoFor } from '../data'
import { cx, initials } from '../lib/utils'

export function Panel({ children, className, style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return <div className={cx('glass panel', className)} style={style}>{children}</div>
}

export function Kicker({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('kicker', className)}>{children}</div>
}

export function SectionHeader({ eyebrow, title, right }: { eyebrow: string; title: string; right?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <Kicker>{eyebrow}</Kicker>
        <h2 className="title-lg mt-2 text-white">{title}</h2>
      </div>
      {right}
    </div>
  )
}

export function StatTile({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: string; tone?: string }) {
  return (
    <div className="stat-tile">
      <div className="mono text-[9px] uppercase tracking-[0.18em] text-slate-400">{label}</div>
      <div className="stat-value mt-2" style={{ color: tone ?? 'var(--team)' }}>{value}</div>
      {sub && <div className="mt-1 text-[10px] text-slate-500">{sub}</div>}
    </div>
  )
}

export function Meter({ value, color }: { value: number; color?: string }) {
  return (
    <div className="meter">
      <span style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: color }} />
    </div>
  )
}

export function RoleBadge({ role }: { role: string }) {
  const color = ROLE_COLORS[role] ?? '#9fb4c4'
  return (
    <span className="chip" style={{ color, borderColor: `${color}55`, background: `${color}12` }}>
      {role}
    </span>
  )
}

export function Avatar({ name, size = 56, accent, className }: { name: string; size?: number; accent?: string; className?: string }) {
  return (
    <div
      className={cx('avatar shrink-0', className)}
      style={{ width: size, height: size, fontSize: size * 0.32, borderColor: `${accent ?? 'var(--team)'}55` }}
      aria-label={`${name} — initials placeholder, no photograph bundled`}
    >
      <span style={{ position: 'relative', zIndex: 1 }}>{initials(name)}</span>
    </div>
  )
}

/**
 * Small player image used across squad lists, XI, tactics and results. Falls
 * back to initials when no freely licensed photo is bundled. The © badge is a
 * visible attribution link; the full author/license is in the tooltip and on
 * the player profile.
 */
export function PlayerThumb({ player, size = 56, accent, className, eager }: {
  player: { id: string; name: string }
  size?: number
  accent?: string
  className?: string
  eager?: boolean
}) {
  const photo = getPlayerPhotoFor(player)
  if (!photo) return <Avatar name={player.name} size={size} accent={accent} className={className} />
  return (
    <span
      className={cx('player-thumb shrink-0', className)}
      style={{ width: size, height: size, borderColor: `${accent ?? 'var(--team)'}55` }}
      title={`${photo.credit} · ${photo.license} · Wikimedia Commons`}
    >
      <img src={photo.src} alt={player.name} loading={eager ? 'eager' : 'lazy'} />
      <a
        className="player-thumb-credit"
        href={photo.sourceUrl}
        target="_blank"
        rel="noreferrer"
        onClick={(event) => event.stopPropagation()}
        aria-label={`Photo: ${photo.credit}, ${photo.license}. Open source on Wikimedia Commons.`}
      >©</a>
    </span>
  )
}

export function TeamMark({ code, monogram, colors, size = 64 }: { code: string; monogram: string; colors: { primary: string; secondary: string }; size?: number }) {
  return (
    <div
      className="relative grid shrink-0 place-items-center overflow-hidden rounded-2xl border"
      style={{
        width: size, height: size,
        borderColor: `${colors.primary}66`,
        background: `radial-gradient(circle at 35% 25%, ${colors.primary}33, transparent 60%), linear-gradient(145deg, #141d28, #080c12)`,
      }}
      aria-label={`${code} text monogram — not an official logo`}
    >
      <span className="monogram" style={{ fontSize: size * (monogram.length > 3 ? 0.27 : 0.34) }}>{monogram}</span>
      <span className="absolute bottom-1 left-0 right-0 h-[2px]" style={{ background: `linear-gradient(90deg, ${colors.primary}, ${colors.secondary})` }} />
    </div>
  )
}

export function Modal({ open, onClose, children, title, wide }: { open: boolean; onClose: () => void; children: ReactNode; title?: string; wide?: boolean }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            className={cx('glass-strong modal-shell', wide && 'max-w-[980px]')}
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 280, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={title}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-white/10 bg-[#0b1017]/95 px-5 py-4 backdrop-blur">
              <h3 className="display text-lg font-bold text-white">{title}</h3>
              <button className="btn btn-icon btn-ghost" onClick={onClose} aria-label="Close"><X size={16} /></button>
            </div>
            <div className="p-5">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function Toasts() {
  const { toasts, dismissToast } = useArena()
  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-[120] flex w-[min(360px,calc(100vw-32px))] flex-col gap-2">
      <AnimatePresence>
        {toasts.map((toast) => {
          const Icon = toast.tone === 'error' ? AlertTriangle : toast.tone === 'success' ? CheckCircle2 : Info
          const color = toast.tone === 'error' ? '#ff8178' : toast.tone === 'success' ? '#61e6b1' : '#35e6ff'
          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, x: 40, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 30, scale: 0.96 }}
              className="glass-strong pointer-events-auto flex gap-3 rounded-xl p-3 text-[12px] leading-relaxed text-slate-200"
              style={{ borderColor: `${color}55` }}
            >
              <Icon size={17} className="mt-0.5 shrink-0" style={{ color }} />
              <span className="flex-1">{toast.message}</span>
              <button onClick={() => dismissToast(toast.id)} aria-label="Dismiss notification" className="text-slate-500 hover:text-white"><X size={14} /></button>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}

export function EmptyState({ icon, title, message, action }: { icon?: ReactNode; title: string; message: string; action?: ReactNode }) {
  return (
    <div className="glass panel flex min-h-[260px] flex-col items-center justify-center gap-3 p-8 text-center">
      <div className="grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-white/[0.03] text-[var(--team)]">{icon ?? <Info size={22} />}</div>
      <h3 className="display text-xl font-bold text-white">{title}</h3>
      <p className="max-w-md text-sm leading-relaxed text-slate-400">{message}</p>
      {action}
    </div>
  )
}

export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="glass panel flex min-h-[200px] flex-col items-center justify-center gap-3 border-red-400/20 p-8 text-center">
      <AlertTriangle className="text-red-400" size={26} />
      <h3 className="display text-lg font-bold text-white">Something went wrong</h3>
      <p className="max-w-lg text-sm text-slate-400">{message}</p>
      {retry && <button className="btn btn-sm" onClick={retry}>Try again</button>}
    </div>
  )
}

export function SourceNote({ children }: { children: ReactNode }) {
  return <p className="mt-3 flex items-start gap-2 text-[10px] leading-relaxed text-slate-500"><Info size={12} className="mt-0.5 shrink-0" />{children}</p>
}
