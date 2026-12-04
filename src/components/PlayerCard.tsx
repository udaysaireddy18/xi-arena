import { Check, Crown, Info, Star, UserRoundX } from 'lucide-react'
import type { Player } from '../types'
import { ROLE_COLORS } from '../data'
import { cx, formatSalary } from '../lib/utils'
import { PlayerThumb } from './ui'

interface Props {
  player: Player
  selected: boolean
  isCaptain?: boolean
  isViceCaptain?: boolean
  onToggle?: (player: Player) => void
  onProfile?: (player: Player) => void
  onCaptain?: (id: string) => void
  onViceCaptain?: (id: string) => void
  compact?: boolean
  draggable?: boolean
  onDragStart?: () => void
  onDragEnd?: () => void
}

export function PlayerCard({ player, selected, isCaptain, isViceCaptain, onToggle, onProfile, onCaptain, onViceCaptain, compact, draggable, onDragStart, onDragEnd }: Props) {
  const accent = ROLE_COLORS[player.role] ?? '#35e6ff'
  return (
    <article
      className={cx('player-card group', selected && 'is-selected', player.isWithdrawn && 'is-disabled')}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      style={{ borderColor: selected ? 'var(--team)' : undefined }}
      onClick={() => onProfile?.(player)}
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] opacity-70" style={{ background: `linear-gradient(90deg, ${accent}, transparent)` }} />
      <div className="flex items-start gap-3">
        <PlayerThumb player={player} size={compact ? 44 : 54} accent={accent} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-1">
            <h4 className="display truncate text-[17px] font-bold leading-tight text-white" title={player.name}>{player.name}</h4>
            {player.isOverseas && <span className="mono shrink-0 rounded border border-amber-300/25 bg-amber-300/10 px-1 py-0.5 text-[8px] font-bold text-amber-300">OS</span>}
          </div>
          <div className="mt-1 flex items-center gap-2">
            <span className="mono text-[10px] text-slate-400">{player.nationality}</span>
            <span className="text-slate-700">·</span>
            <span className="text-[10px] font-semibold" style={{ color: accent }}>{player.role}</span>
          </div>
          {player.roleDetail && <div className="mt-0.5 truncate text-[9px] text-slate-500">{player.roleDetail}</div>}
        </div>
      </div>

      {!compact && (
        <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px] text-slate-400">
          <div className="truncate" title={player.battingStyle}><span className="text-slate-600">BAT </span>{player.battingStyle}</div>
          <div className="truncate" title={player.bowlingStyle}><span className="text-slate-600">BOWL </span>{player.bowlingStyle}</div>
        </div>
      )}

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
        <div className="mono text-[9px] text-slate-500">
          {player.stats.runs !== undefined && <span className="mr-2 text-cyan-300">{player.stats.runs} runs</span>}
          {player.stats.wickets !== undefined && <span className="text-rose-300">{player.stats.wickets} wkts</span>}
          {player.stats.runs === undefined && player.stats.wickets === undefined && <span title="Only published top-five season totals are included">{formatSalary(player.salary)}</span>}
        </div>
        {onToggle && (
          <button
            onClick={(e) => { e.stopPropagation(); onToggle(player) }}
            disabled={player.isWithdrawn}
            className={cx('btn btn-icon btn-sm', selected ? 'btn-primary' : 'btn-ghost')}
            aria-label={selected ? `Remove ${player.name} from XI` : `Add ${player.name} to XI`}
            title={player.isWithdrawn ? 'Marked withdrawn in this season dataset' : selected ? 'Remove from XI' : 'Add to XI'}
          >
            {player.isWithdrawn ? <UserRoundX size={14} /> : selected ? <Check size={15} /> : '+'}
          </button>
        )}
      </div>

      {(selected || isCaptain || isViceCaptain) && (
        <div className="pointer-events-auto absolute right-2 top-2 flex gap-1" onClick={(e) => e.stopPropagation()}>
          {isCaptain && <span className="rounded-full bg-amber-300 px-1.5 py-0.5 text-[9px] font-black text-black" title="Captain"><Crown size={10} className="inline" /> C</span>}
          {isViceCaptain && <span className="rounded-full bg-cyan-300 px-1.5 py-0.5 text-[9px] font-black text-black" title="Vice-captain">VC</span>}
        </div>
      )}

      {selected && onCaptain && onViceCaptain && (
        <div className="pointer-events-auto absolute bottom-2 right-2 hidden gap-1 group-hover:flex" onClick={(e) => e.stopPropagation()}>
          <button className="btn btn-sm btn-icon" title="Set as captain" onClick={() => onCaptain(player.id)}><Crown size={12} /></button>
          <button className="btn btn-sm btn-icon" title="Set as vice-captain" onClick={() => onViceCaptain(player.id)}><Star size={12} /></button>
        </div>
      )}

      {player.isWithdrawn && (
        <span className="pointer-events-none absolute left-2 top-2 flex items-center gap-1 rounded-full bg-red-500/15 px-2 py-1 text-[8px] font-bold uppercase text-red-300"><Info size={9} /> Withdrawn</span>
      )}
    </article>
  )
}
