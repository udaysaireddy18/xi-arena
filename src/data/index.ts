import raw from './ipl2025.json'
import playerPhotosRaw from './playerPhotos.json'
import playerPhotosByNameRaw from './playerPhotosByName.json'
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

function normalizePlayerName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ')
}

/**
 * The bundled photo manifest is keyed by IPL 2025 ids. Other seasons (for
 * example the IPL 2027 shortlist) reuse the same freely licensed portrait when
 * the player's name matches a 2025 record, instead of showing a blank card.
 */
const PLAYER_PHOTOS_BY_NAME = new Map<string, PlayerPhoto>()
for (const franchise of FRANCHISES) {
  for (const player of franchise.players) {
    const photo = PLAYER_PHOTOS[player.id]
    if (photo) PLAYER_PHOTOS_BY_NAME.set(normalizePlayerName(player.name), photo)
  }
}

/**
 * The IPL 2027 retention/shortlist dataset is keyed by `i27-*` ids, so it has
 * its own name-keyed manifest of freely licensed portraits. The 2025 photos are
 * merged last, which keeps the wider 2027 set authoritative when both exist.
 */
for (const [name, photo] of Object.entries(playerPhotosByNameRaw as Record<string, PlayerPhoto>)) {
  PLAYER_PHOTOS_BY_NAME.set(normalizePlayerName((photo as PlayerPhoto & { name?: string }).name ?? name), photo)
}

export function getPlayerPhotoFor(player: { id: string; name: string } | null | undefined): PlayerPhoto | undefined {
  if (!player) return undefined
  return PLAYER_PHOTOS[player.id] ?? PLAYER_PHOTOS_BY_NAME.get(normalizePlayerName(player.name))
}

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
