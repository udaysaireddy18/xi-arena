import type { Franchise, Player } from '../types'
import { initials } from './utils'

export const PORTRAIT_W = 640
export const PORTRAIT_H = 900

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, baseSize: number, minSize: number): void {
  let size = baseSize
  ctx.font = `900 ${size}px "Arial Narrow", Arial, sans-serif`
  while (ctx.measureText(text).width > maxWidth && size > minSize) {
    size -= 2
    ctx.font = `900 ${size}px "Arial Narrow", Arial, sans-serif`
  }
}

function drawCrown(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  ctx.beginPath()
  ctx.moveTo(-42, 24)
  ctx.lineTo(-50, -28)
  ctx.lineTo(-20, -6)
  ctx.lineTo(0, -40)
  ctx.lineTo(20, -6)
  ctx.lineTo(50, -28)
  ctx.lineTo(42, 24)
  ctx.closePath()
  ctx.fillStyle = '#f5c451'
  ctx.fill()
  ctx.strokeStyle = '#fff3b0'
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.restore()
}

/**
 * Draws a stylized, generated portrait artwork for a player.
 * This is deliberately not a photograph: the silhouette has no facial features
 * and the footer states that it is a placeholder.
 */
export function drawPortrait(canvas: HTMLCanvasElement, player: Player, team: Franchise, isCaptain = false): void {
  canvas.width = PORTRAIT_W
  canvas.height = PORTRAIT_H
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const w = PORTRAIT_W
  const h = PORTRAIT_H
  const primary = team.colors.primary
  const secondary = team.colors.secondary
  const glow = team.colors.glow

  const bg = ctx.createLinearGradient(0, 0, w, h)
  bg.addColorStop(0, '#101d2a')
  bg.addColorStop(0.48, '#070d14')
  bg.addColorStop(1, '#03060a')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  const halo = ctx.createRadialGradient(w / 2, 320, 20, w / 2, 320, 440)
  halo.addColorStop(0, `${primary}55`)
  halo.addColorStop(0.55, `${primary}18`)
  halo.addColorStop(1, 'transparent')
  ctx.fillStyle = halo
  ctx.fillRect(0, 0, w, 640)

  ctx.save()
  ctx.translate(w / 2, h / 2)
  ctx.rotate(-0.22)
  ctx.fillStyle = 'rgba(255,255,255,0.018)'
  for (let x = -h; x < h; x += 46) ctx.fillRect(x, -h, 18, h * 2)
  ctx.restore()

  ctx.fillStyle = 'rgba(255,255,255,0.022)'
  for (let y = 0; y < h; y += 8) ctx.fillRect(0, y, w, 1)

  ctx.textAlign = 'center'
  ctx.font = '900 250px "Arial Narrow", Arial, sans-serif'
  ctx.fillStyle = 'rgba(255,255,255,0.05)'
  ctx.fillText(initials(player.name), w / 2, 300)

  const shoulders = ctx.createLinearGradient(0, 500, 0, h)
  shoulders.addColorStop(0, `${primary}dd`)
  shoulders.addColorStop(0.45, '#142333')
  shoulders.addColorStop(1, '#080f17')
  ctx.beginPath()
  ctx.moveTo(56, h)
  ctx.bezierCurveTo(66, 660, 160, 558, 252, 540)
  ctx.lineTo(388, 540)
  ctx.bezierCurveTo(480, 558, 574, 660, 584, h)
  ctx.closePath()
  ctx.fillStyle = shoulders
  ctx.fill()
  ctx.strokeStyle = primary
  ctx.lineWidth = 4
  ctx.stroke()

  ctx.fillStyle = '#182634'
  ctx.fillRect(276, 470, 88, 92)

  const head = ctx.createLinearGradient(204, 240, 436, 530)
  head.addColorStop(0, '#203141')
  head.addColorStop(0.55, '#111c27')
  head.addColorStop(1, '#090f16')
  ctx.beginPath()
  ctx.ellipse(320, 380, 116, 150, 0, 0, Math.PI * 2)
  ctx.fillStyle = head
  ctx.fill()
  ctx.strokeStyle = secondary
  ctx.lineWidth = 3
  ctx.stroke()

  ctx.beginPath()
  ctx.ellipse(320, 330, 122, 88, 0, Math.PI, Math.PI * 2)
  ctx.strokeStyle = primary
  ctx.lineWidth = 15
  ctx.stroke()

  ctx.fillStyle = `${primary}44`
  ctx.fillRect(208, 356, 224, 12)

  ctx.beginPath()
  ctx.ellipse(320, 380, 116, 150, 0, -0.95, 0.28)
  ctx.strokeStyle = glow
  ctx.lineWidth = 7
  ctx.stroke()

  const panel = ctx.createLinearGradient(0, 620, 0, h)
  panel.addColorStop(0, 'rgba(4,8,13,0.15)')
  panel.addColorStop(0.35, 'rgba(4,8,13,0.86)')
  panel.addColorStop(1, 'rgba(3,6,10,0.99)')
  ctx.fillStyle = panel
  ctx.fillRect(0, 620, w, h - 620)
  ctx.fillStyle = primary
  ctx.fillRect(0, 620, w, 4)

  ctx.textAlign = 'left'
  ctx.font = `900 ${52}px "Arial Narrow", Arial, sans-serif`
  ctx.fillStyle = '#ffffff'
  fitText(ctx, player.name.toUpperCase(), w - 80, 52, 28)
  ctx.fillText(player.name.toUpperCase(), 40, 706)

  ctx.font = '700 24px Arial, sans-serif'
  ctx.fillStyle = secondary
  ctx.fillText(`${player.role.toUpperCase()}${player.isOverseas ? '  ·  OVERSEAS' : ''}`, 40, 748)

  ctx.font = '500 18px Arial, sans-serif'
  ctx.fillStyle = '#94a9ba'
  ctx.fillText(`${player.battingStyle} / ${player.bowlingStyle}`.slice(0, 58), 40, 782)

  if (player.squadNo > 0) {
    ctx.textAlign = 'right'
    ctx.font = '900 78px "Arial Narrow", Arial, sans-serif'
    ctx.fillStyle = `${primary}70`
    ctx.fillText(String(player.squadNo), w - 34, 784)
    ctx.textAlign = 'left'
  }

  if (isCaptain) {
    drawCrown(ctx, w - 112, 104, 1)
    ctx.textAlign = 'center'
    ctx.font = '900 20px Arial, sans-serif'
    ctx.fillStyle = '#0b0b0b'
    ctx.fillText('C', w - 74, 126)
    ctx.textAlign = 'left'
  }

  ctx.font = '500 12px "JetBrains Mono", monospace'
  ctx.fillStyle = '#64798a'
  ctx.fillText('STYLIZED PLACEHOLDER PORTRAIT · NO REAL PHOTOGRAPH', 40, h - 26)

  ctx.strokeStyle = primary
  ctx.lineWidth = 6
  ctx.strokeRect(3, 3, w - 6, h - 6)
}
