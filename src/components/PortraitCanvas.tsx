import { useEffect, useRef } from 'react'
import type { CSSProperties } from 'react'
import { PORTRAIT_H, PORTRAIT_W, drawPortrait } from '../lib/portrait'
import type { Franchise, Player } from '../types'
import { cx } from '../lib/utils'

interface Props {
  player: Player
  team: Franchise
  captain?: boolean
  className?: string
  style?: CSSProperties
}

export function PortraitCanvas({ player, team, captain = false, className, style }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (ref.current) drawPortrait(ref.current, player, team, captain)
  }, [player, team, captain])
  return (
    <canvas
      ref={ref}
      width={PORTRAIT_W}
      height={PORTRAIT_H}
      className={cx('portrait-frame', className)}
      style={style}
      role="img"
      aria-label={`Stylized placeholder portrait for ${player.name}. This is generated artwork, not a photograph of the real player.`}
    />
  )
}
