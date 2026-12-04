import type { Franchise, Player } from '../types'
import { DATASET } from '../data'
import { initials } from './utils'

const W = 1080
const H = 1620

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, baseSize: number, minSize = 20): number {
  let size = baseSize
  ctx.font = `800 ${size}px "Arial Narrow", Arial, sans-serif`
  while (ctx.measureText(text).width > maxWidth && size > minSize) {
    size -= 2
    ctx.font = `800 ${size}px "Arial Narrow", Arial, sans-serif`
  }
  return size
}

export function drawPoster(
  canvas: HTMLCanvasElement,
  team: Franchise,
  players: Player[],
  captainId: string | null,
  viceCaptainId: string | null,
  teamName: string,
): void {
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  const primary = team.colors.primary
  const secondary = team.colors.secondary

  const bg = ctx.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, '#0b1119')
  bg.addColorStop(0.45, '#060a10')
  bg.addColorStop(1, '#04070b')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  const halo = ctx.createRadialGradient(W * 0.78, 160, 20, W * 0.78, 160, 620)
  halo.addColorStop(0, `${primary}44`)
  halo.addColorStop(1, 'transparent')
  ctx.fillStyle = halo
  ctx.fillRect(0, 0, W, 900)

  ctx.strokeStyle = 'rgba(150,200,225,0.045)'
  ctx.lineWidth = 1
  for (let x = 0; x < W; x += 54) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke() }
  for (let y = 0; y < H; y += 54) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke() }

  ctx.fillStyle = primary
  ctx.fillRect(0, 0, W, 10)
  ctx.fillStyle = secondary
  ctx.fillRect(0, 10, W, 4)

  ctx.font = '900 30px "Arial Narrow", Arial, sans-serif'
  ctx.fillStyle = '#eaf7ff'
  ctx.fillText('XI ARENA', 66, 82)
  ctx.font = '500 16px Arial, sans-serif'
  ctx.fillStyle = '#8ba3b5'
  ctx.fillText('PICK YOUR SQUAD. BUILD YOUR XI. RULE THE ARENA.', 66, 112)
  ctx.textAlign = 'right'
  ctx.font = '700 17px Arial, sans-serif'
  ctx.fillStyle = secondary
  ctx.fillText(DATASET.season.toUpperCase(), W - 66, 82)
  ctx.textAlign = 'left'

  ctx.font = `900 190px "Arial Narrow", Arial, sans-serif`
  ctx.fillStyle = `${primary}22`
  ctx.fillText(team.monogram, 56, 340)
  ctx.font = `900 58px "Arial Narrow", Arial, sans-serif`
  ctx.fillStyle = '#ffffff'
  fitText(ctx, team.name.toUpperCase(), W - 140, 62)
  ctx.fillText(team.name.toUpperCase(), 66, 268)
  ctx.font = '600 22px Arial, sans-serif'
  ctx.fillStyle = '#9fb4c4'
  ctx.fillText(`${teamName || 'My Dream XI'}  ·  ${DATASET.season}`, 66, 314)

  const captain = players.find((p) => p.id === captainId)
  const others = players.filter((p) => p.id !== captainId)

  let y = 372
  if (captain) {
    drawPlayerCard(ctx, 66, y, W - 132, 126, captain, 'CAPTAIN', primary, secondary)
    y += 142
  }
  const cols = 2
  const cardW = (W - 132 - 18) / cols
  const cardH = 124
  others.forEach((p, i) => {
    const col = i % cols
    const row = Math.floor(i / cols)
    drawPlayerCard(ctx, 66 + col * (cardW + 18), y + row * (cardH + 14), cardW, cardH, p, p.id === viceCaptainId ? 'VICE-CAPTAIN' : `${String(i + 2).padStart(2, '0')}`, primary, secondary)
  })

  const footerY = H - 92
  ctx.fillStyle = `${primary}22`
  ctx.fillRect(66, footerY - 18, W - 132, 2)
  ctx.font = '600 17px Arial, sans-serif'
  ctx.fillStyle = '#8ba3b5'
  ctx.fillText(`${DATASET.season} verified dataset · ${DATASET.label} · Retrieved ${DATASET.retrievedOn}`, 66, footerY + 14)
  ctx.fillStyle = '#5f7384'
  ctx.font = '500 14px Arial, sans-serif'
  ctx.fillText('Poster portraits use generated initials. No photographs or statistics are invented.', 66, footerY + 42)
  ctx.fillText('Sources: Wikipedia 2025 squad tables & ESPNcricinfo archived squads.', 66, footerY + 64)
}

function drawPlayerCard(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, player: Player, badge: string, primary: string, secondary: string) {
  roundRect(ctx, x, y, w, h, 14)
  ctx.fillStyle = 'rgba(255,255,255,0.035)'
  ctx.fill()
  ctx.strokeStyle = badge === 'CAPTAIN' ? `${secondary}aa` : 'rgba(150,190,210,0.16)'
  ctx.lineWidth = badge === 'CAPTAIN' ? 3 : 1.5
  ctx.stroke()

  roundRect(ctx, x + 12, y + 14, 84, 84, 12)
  ctx.fillStyle = `${primary}26`
  ctx.fill()
  ctx.strokeStyle = `${primary}66`
  ctx.stroke()
  ctx.font = '900 34px "Arial Narrow", Arial, sans-serif'
  ctx.fillStyle = '#dff6ff'
  ctx.textAlign = 'center'
  ctx.fillText(initials(player.name), x + 54, y + 66)
  ctx.textAlign = 'left'

  const textX = x + 112
  const maxTextW = w - 130
  ctx.font = '800 32px "Arial Narrow", Arial, sans-serif'
  ctx.fillStyle = '#ffffff'
  fitText(ctx, player.name.toUpperCase(), maxTextW, 32, 20)
  ctx.fillText(player.name.toUpperCase(), textX, y + 48)

  ctx.font = '700 18px Arial, sans-serif'
  ctx.fillStyle = secondary
  ctx.fillText(`${player.role.toUpperCase()}${player.isOverseas ? '  ·  OVERSEAS' : ''}`, textX, y + 76)

  ctx.font = '500 15px Arial, sans-serif'
  ctx.fillStyle = '#7f96a7'
  const style = `${player.battingStyle} / ${player.bowlingStyle}`.slice(0, 52)
  ctx.fillText(style, textX, y + 101)

  ctx.textAlign = 'right'
  ctx.font = '900 15px Arial, sans-serif'
  ctx.fillStyle = badge === 'CAPTAIN' ? secondary : badge === 'VICE-CAPTAIN' ? primary : '#5c7282'
  ctx.fillText(badge, x + w - 14, y + 24)
  ctx.textAlign = 'left'
}

export function downloadCanvas(canvas: HTMLCanvasElement, filename: string): void {
  canvas.toBlob((blob) => {
    if (!blob) return
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }, 'image/png')
}
