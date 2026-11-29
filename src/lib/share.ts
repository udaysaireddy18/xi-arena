import type { SavedTeam } from '../types'

export function encodeTeam(team: SavedTeam): string {
  const json = JSON.stringify({
    t: team.teamCode,
    n: team.name,
    p: team.playerIds,
    c: team.captainId,
    v: team.viceCaptainId,
    o: team.battingOrder,
  })
  return btoa(unescape(encodeURIComponent(json))).replace(/=+$/, '')
}

export function decodeTeam(hash: string): Omit<SavedTeam, 'id' | 'createdAt'> | null {
  try {
    const clean = hash.replace(/^#?team=/, '').trim()
    if (!clean) return null
    const json = decodeURIComponent(escape(atob(clean)))
    const data = JSON.parse(json) as { t: string; n: string; p: string[]; c: string | null; v: string | null; o: string[] }
    if (!data.t || !Array.isArray(data.p)) return null
    return { teamCode: data.t, name: data.n || 'Shared XI', playerIds: data.p, captainId: data.c, viceCaptainId: data.v, battingOrder: data.o || [] }
  } catch {
    return null
  }
}

export function shareUrl(team: SavedTeam): string {
  return `${window.location.origin}${window.location.pathname}#team=${encodeTeam(team)}`
}
