import raw from './ipl2025.json'
import playerPhotosRaw from './playerPhotos.json'
import type { Franchise, Player } from '../types'

export interface PlayerPhoto {
  src: string
  title: string
  credit: string
  license: string
  licenseUrl: string
  sourceUrl: string
  year: string
}

export const PLAYER_PHOTOS = playerPhotosRaw as Record<string, PlayerPhoto>

export function getPlayerPhoto(playerId: string | null | undefined): PlayerPhoto | undefined {
  if (!playerId) return undefined
  return PLAYER_PHOTOS[playerId]
}

export interface DatasetMeta {
  season: string
  seasonYear: number
  label: string
  disclaimer: string
  sources: Array<{ label: string; url: string }>
  retrievedOn: string
}

const dataset = raw as unknown as {
  season: string
  seasonYear: number
  label: string
  disclaimer: string
  sources: Array<{ label: string; url: string }>
  retrievedOn: string
  teams: Franchise[]
}

export const DATASET: DatasetMeta = {
  season: dataset.season,
  seasonYear: dataset.seasonYear,
  label: dataset.label,
  disclaimer: dataset.disclaimer,
  sources: dataset.sources,
  retrievedOn: dataset.retrievedOn,
}

export const FRANCHISES: Franchise[] = dataset.teams.map((team) => ({
  ...team,
  players: team.players.map((p: Player) => ({ ...p, photoUrl: null })),
}))

export function getTeam(code: string | null | undefined): Franchise | undefined {
  if (!code) return undefined
  return FRANCHISES.find((t) => t.code === code)
}

export function getPlayer(id: string | null | undefined): Player | undefined {
  if (!id) return undefined
  for (const team of FRANCHISES) {
    const found = team.players.find((p) => p.id === id)
    if (found) return { ...found, teamCode: team.code } as Player & { teamCode: string }
  }
  return undefined
}

export function getPlayers(ids: string[]): Player[] {
  return ids.map((id) => getPlayer(id)).filter((p): p is Player => Boolean(p))
}

export const ROLE_COLORS: Record<string, string> = {
  Batter: '#4DD8FF',
  Bowler: '#FF7A6B',
  'All-rounder': '#F5C451',
  Wicketkeeper: '#A78BFA',
}
