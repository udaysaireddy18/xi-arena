import type { Player, Role } from '../types'
import { FRANCHISES } from '../data'
import {
  IPL2027_MARQUEE_IDS,
  IPL2027_PURSE,
  IPL2027_RETAINED_BY_TEAM,
  IPL2027_SHORTLIST,
} from '../data/ipl2027'

export type AuctionPlayer = Player & { teamCode: string }

export type AuctionMode = 'mega' | 'mini' | 'mini2026'

export const AUCTION_MODE_LABEL: Record<AuctionMode, string> = {
  mega: 'Mega auction',
  mini: 'Mini auction',
  mini2026: 'Mini Auction 2026',
}

export const AUCTION_MODE_BLURB: Record<AuctionMode, string> = {
  mega: 'Full reset. Every team starts with 0 players and bids from the complete IPL 2025 priced pool.',
  mini: 'Legacy 2025 room. Each team keeps its four highest-priced players, then bids on everyone else.',
  mini2026: 'Real IPL 2027 retained squads, then the 282-player shortlist in its published set-wise order.',
}

/**
 * Room protocol version. Bumped to 3 when Mini Auction 2026 introduced a new
 * mode and purse, so stale rooms from the old protocol are ignored.
 */
export const ROOM_VERSION = 3
export const ROOM_PURSE = 120
export const ROOM_PURSE_2026 = IPL2027_PURSE

/** Starting purse for a room. Mini Auction 2026 uses the published ₹130 Cr team purse. */
export function purseFor(mode: AuctionMode): number {
  return mode === 'mini2026' ? ROOM_PURSE_2026 : ROOM_PURSE
}
export const ROOM_MIN_SQUAD = 11
export const ROOM_MAX_SQUAD = 25
export const ROOM_MAX_OVERSEAS = 8
export const ROOM_MIN_PRICE = 0.3
export const ROOM_MAX_BASE_PRICE = 2
export const ROOM_MAX_TEAMS = 10
export const ROOM_MIN_TEAMS = 2
export const ROOM_LOT_MS = 12000
export const ROOM_MARQUEE_LOT_MS = 16000
export const ROOM_MINI_RETENTIONS = 4
export const ROOM_MAX_NAME = 22
export const ROOM_CODE_LENGTH = 6

/**
 * Presentation-only star list for the cinematic lot reveal.
 * This is not a claim about the official IPL auction order or player rankings.
 */
export const ROOM_MARQUEE_IDS = new Set<string>([
  'rcb-virat-kohli',
  'mi-rohit-sharma',
  'csk-dhoni',
  'mi-jasprit-bumrah',
  'mi-hardik-pandya',
  'mi-suryakumar-yadav',
  'gt-shubman-gill',
  'gt-jos-buttler',
  'gt-rashid-khan',
  'srh-travis-head',
  'srh-heinrich-klaasen',
  'srh-pat-cummins',
  'dc-mitchell-starc',
  'rr-yashasvi-jaiswal',
  'csk-ruturaj-gaikwad',
  'lsg-rishabh-pant',
  'dc-axar-patel',
  'rr-sanju-samson',
  'pbks-shreyas-iyer',
])

export function isMarqueePlayer(playerId: string): boolean {
  return ROOM_MARQUEE_IDS.has(playerId) || IPL2027_MARQUEE_IDS.has(playerId)
}

const PLAYER_INDEX = new Map<string, AuctionPlayer>()
for (const franchise of FRANCHISES) {
  for (const player of franchise.players) {
    PLAYER_INDEX.set(player.id, { ...player, teamCode: franchise.code })
  }
}
// Real IPL 2027 retained players and the published 282-player shortlist.
for (const player of IPL2027_SHORTLIST) PLAYER_INDEX.set(player.id, player)
for (const [teamCode, players] of Object.entries(IPL2027_RETAINED_BY_TEAM)) {
  for (const player of players) PLAYER_INDEX.set(player.id, { ...player, teamCode })
}

export function getAuctionPlayer(id: string): AuctionPlayer | undefined {
  return PLAYER_INDEX.get(id)
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100
}

export function priceOf(salary: string | null): number | null {
  if (!salary) return null
  const value = Number(salary.replace(/[^\d.]/g, '')) || 0
  return salary.includes('Cr') ? value : value / 100
}

export function money(value: number): string {
  return `₹${value.toFixed(2)} Cr`
}

export function incrementBid(bid: number): number {
  if (bid < 1) return 0.05
  if (bid < 5) return 0.1
  if (bid < 10) return 0.2
  return 0.25
}

export function nextBid(bid: number): number {
  return round2(bid + incrementBid(bid))
}

export function currentBidOf(lot: RoomLot): number {
  return lot.leader ? nextBid(lot.current) : lot.base
}

export function seededShuffle<T>(items: T[], seed: number): T[] {
  const copy = [...items]
  let state = seed >>> 0
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const temp = copy[i]
    copy[i] = copy[j]
    copy[j] = temp
  }
  return copy
}

/**
 * The priced active pool for a room. Mini Auction 2026 keeps the published
 * set-wise shortlist order; Mega and legacy Mini open the star lots first.
 */
export function makeAuctionPool(seed: number, mode: AuctionMode = 'mega', excludedIds: Set<string> = new Set()): AuctionPlayer[] {
  if (mode === 'mini2026') {
    // Published 282-player Mini Auction 2026 shortlist, in its real order: set
    // by set (BA1, AL1, WK1, FA1, SP1, ... USP3) and list order inside each set.
    // No price-tier grouping or shuffle, so the room bids set-wise like the real auction.
    return IPL2027_SHORTLIST
      .filter((player) => !excludedIds.has(player.id))
      .sort((a, b) => a.setNo - b.setNo || a.listNo - b.listNo)
  }
  const active = [...PLAYER_INDEX.values()].filter(
    (player) => !player.id.startsWith('i27-')
      && !player.isWithdrawn
      && priceOf(player.salary) !== null
      && !excludedIds.has(player.id),
  )
  const stars = active.filter((player) => (priceOf(player.salary) ?? 0) >= 8)
  const rest = active.filter((player) => (priceOf(player.salary) ?? 0) < 8)
  if (mode === 'mini') {
    // Retained players are already in the room; the rest are ordered like a short auction.
    return [...seededShuffle(stars, seed + 31), ...seededShuffle(rest, seed + 47)]
  }
  return [...seededShuffle(stars, seed), ...seededShuffle(rest, seed + 17)]
}

/**
 * Published salary used as the player's market value. This drives AI
 * valuations and mini-auction retention, and is intentionally not capped.
 */
export function marketPriceOf(player: AuctionPlayer): number {
  return Math.max(ROOM_MIN_PRICE, round2(priceOf(player.salary) ?? ROOM_MIN_PRICE))
}

/**
 * Opening bid for a lot. IPL auction base prices top out at ₹2 Cr, so the
 * salary-derived value is capped here even when a player earns much more.
 * Mini Auction 2026 lots use the published reserve price from the shortlist.
 */
export function basePriceOf(player: AuctionPlayer): number {
  const published = (player as AuctionPlayer & { basePrice?: number }).basePrice
  if (typeof published === 'number' && published > 0) {
    return Math.min(ROOM_MAX_BASE_PRICE, round2(published))
  }
  return Math.min(ROOM_MAX_BASE_PRICE, marketPriceOf(player))
}

export function lotDurationOf(playerId: string): number {
  return isMarqueePlayer(playerId) ? ROOM_MARQUEE_LOT_MS : ROOM_LOT_MS
}

/**
 * Retention rule for each room mode.
 *
 * - `mini2026` uses the real, published IPL 2027 retention lists: every player a
 *   franchise actually retained is added to that franchise at the published
 *   salary. This is not an app-invented shortlist.
 * - `mini` is the legacy 2025 rule: each franchise keeps its four highest-priced
 *   active players from the bundled IPL 2025 squad.
 */
export function retentionFor(franchiseCode: string, mode: AuctionMode): RoomSquadEntry[] {
  if (mode === 'mini2026') {
    return (IPL2027_RETAINED_BY_TEAM[franchiseCode] ?? []).map((player) => ({
      playerId: player.id,
      price: marketPriceOf(player),
    }))
  }
  if (mode !== 'mini') return []
  const franchise = FRANCHISES.find((candidate) => candidate.code === franchiseCode)
  if (!franchise) return []
  const active = franchise.players
    .filter((player) => !player.isWithdrawn && priceOf(player.salary) !== null)
    .map((player): AuctionPlayer => ({ ...player, teamCode: franchise.code }))
    .sort((a, b) => marketPriceOf(b) - marketPriceOf(a) || a.name.localeCompare(b.name))
  return active.slice(0, ROOM_MINI_RETENTIONS).map((player) => ({
    playerId: player.id,
    price: marketPriceOf(player),
  }))
}

/** Number of players a franchise brings into the auction, for UI copy. */
export function retainedCountFor(franchiseCode: string, mode: AuctionMode): number {
  return retentionFor(franchiseCode, mode).length
}

export function retainedIdsFor(state: RoomState): Set<string> {
  const ids = new Set<string>()
  for (const team of state.teams) {
    for (const entry of retentionFor(team.franchise, state.mode)) ids.add(entry.playerId)
  }
  return ids
}


export type RoomPhase = 'lobby' | 'live' | 'result' | 'finished'

export interface RoomSquadEntry {
  playerId: string
  price: number
}

export interface RoomTeam {
  id: string
  name: string
  franchise: string
  purse: number
  squad: RoomSquadEntry[]
}

export interface RoomLot {
  playerId: string
  base: number
  current: number
  leader: string | null
  openedAt: number
  endsAt: number
}

export interface RoomResult {
  playerId: string
  teamId: string | null
  amount: number
}

export interface RoomState {
  v: typeof ROOM_VERSION
  code: string
  hostId: string
  phase: RoomPhase
  seq: number
  seed: number
  mode: AuctionMode
  teams: RoomTeam[]
  index: number
  lot: RoomLot | null
  lastResult: RoomResult | null
  log: RoomResult[]
  sentAt: number
}

export type RoomCommand =
  | { type: 'join'; teamId: string; secret: string; name: string; franchise: string }
  | { type: 'bid'; teamId: string; secret?: string; amount: number }
  | { type: 'start'; teamId: string }
  | { type: 'sell'; teamId: string }
  | { type: 'next'; teamId: string }
  | { type: 'end'; teamId: string }
  | { type: 'leave'; teamId: string; by: string; secret?: string }

export interface RoomEvent {
  to?: string
  message: string
  tone: 'info' | 'error' | 'success'
  close?: boolean
}

export interface RoomCommandResult {
  state: RoomState
  events: RoomEvent[]
  changed: boolean
}

function touch(state: RoomState, now: number): RoomState {
  return { ...state, seq: state.seq + 1, sentAt: now }
}

function failResult(state: RoomState, to: string | undefined, message: string): RoomCommandResult {
  return { state, events: [{ to, message, tone: 'error' }], changed: false }
}

export function createRoomState(
  code: string,
  hostId: string,
  hostName: string,
  franchise: string,
  mode: AuctionMode = 'mega',
  now = Date.now(),
): RoomState {
  return {
    v: ROOM_VERSION,
    code,
    hostId,
    phase: 'lobby',
    seq: 1,
    seed: 0,
    mode,
    teams: [{
      id: hostId,
      name: hostName.trim().slice(0, ROOM_MAX_NAME) || 'Host',
      franchise,
      purse: purseFor(mode),
      squad: [],
    }],
    index: 0,
    lot: null,
    lastResult: null,
    log: [],
    sentAt: now,
  }
}

export function teamOverseas(team: RoomTeam): number {
  return team.squad.reduce((count, entry) => {
    const player = getAuctionPlayer(entry.playerId)
    return count + (player?.isOverseas ? 1 : 0)
  }, 0)
}

export function teamRoleCount(team: RoomTeam, role: Role): number {
  return team.squad.reduce((count, entry) => {
    const player = getAuctionPlayer(entry.playerId)
    return count + (player?.role === role ? 1 : 0)
  }, 0)
}

export function teamPlayers(team: RoomTeam): AuctionPlayer[] {
  return team.squad
    .map((entry) => getAuctionPlayer(entry.playerId))
    .filter((player): player is AuctionPlayer => Boolean(player))
}

export function bidProblem(state: RoomState, teamId: string, amount: number, now = Date.now()): string | null {
  if (state.phase !== 'live' || !state.lot) return 'Bidding is closed.'
  if (now >= state.lot.endsAt) return 'The hammer has fallen on this lot.'
  const team = state.teams.find((candidate) => candidate.id === teamId)
  if (!team) return 'Your team is not in this room.'
  if (state.lot.leader === teamId) return 'You already hold the highest bid.'
  if (amount !== currentBidOf(state.lot)) return 'The bid changed. Try again.'
  const player = getAuctionPlayer(state.lot.playerId)
  if (!player) return 'This player is not in the current dataset.'
  if (team.squad.length >= ROOM_MAX_SQUAD) return `Your squad is full (${ROOM_MAX_SQUAD} players).`
  if (player.isOverseas && teamOverseas(team) >= ROOM_MAX_OVERSEAS) {
    return `Maximum ${ROOM_MAX_OVERSEAS} overseas players in a squad.`
  }
  const reserve = Math.max(0, ROOM_MIN_SQUAD - team.squad.length - 1) * ROOM_MIN_PRICE
  if (amount > round2(team.purse - reserve)) {
    return `Not enough purse. Keep ${money(reserve)} to complete a legal ${ROOM_MIN_SQUAD}-player squad.`
  }
  return null
}

export function makeLot(player: AuctionPlayer, now: number): RoomLot {
  const base = basePriceOf(player)
  return {
    playerId: player.id,
    base,
    current: base,
    leader: null,
    openedAt: now,
    endsAt: now + lotDurationOf(player.id),
  }
}

function closeLot(state: RoomState, now: number): RoomState {
  if (!state.lot) return state
  const lot = state.lot
  const buyer = lot.leader ? state.teams.find((team) => team.id === lot.leader) : undefined
  const result: RoomResult = {
    playerId: lot.playerId,
    teamId: buyer?.id ?? null,
    amount: buyer ? lot.current : 0,
  }
  const teams = buyer
    ? state.teams.map((team) => team.id === buyer.id
      ? {
          ...team,
          purse: round2(team.purse - lot.current),
          squad: [...team.squad, { playerId: lot.playerId, price: lot.current }],
        }
      : team)
    : state.teams
  return touch({
    ...state,
    phase: 'result',
    teams,
    lot: { ...lot, endsAt: now },
    lastResult: result,
    log: [result, ...state.log],
  }, now)
}

export function finalizeExpired(state: RoomState, now = Date.now()): RoomCommandResult {
  if (state.phase !== 'live' || !state.lot) return { state, events: [], changed: false }
  if (now < state.lot.endsAt) return { state, events: [], changed: false }
  return { state: closeLot(state, now), events: [], changed: true }
}

/**
 * The host pauses the lot clock while the cinematic marquee intro is on screen,
 * then extends the deadline by the pause length so no bidding time is lost.
 */
export function extendLotClock(state: RoomState, extensionMs: number, now = Date.now()): RoomCommandResult {
  if (state.phase !== 'live' || !state.lot) return { state, events: [], changed: false }
  const extension = Math.max(0, Math.round(extensionMs))
  if (!extension) return { state, events: [], changed: false }
  return {
    state: touch({ ...state, lot: { ...state.lot, endsAt: state.lot.endsAt + extension } }, now),
    events: [],
    changed: true,
  }
}

function isHost(state: RoomState, teamId: string): boolean {
  return teamId === state.hostId
}

function guestSecretOk(secrets: Map<string, string>, teamId: string, secret: string | undefined): boolean {
  return secret !== undefined && secrets.get(teamId) === secret
}

export function applyRoomCommand(
  state: RoomState,
  command: RoomCommand,
  secrets: Map<string, string>,
  now = Date.now(),
): RoomCommandResult {
  switch (command.type) {
    case 'join': {
      if (state.phase !== 'lobby') {
        return failResult(state, command.teamId, 'This auction has already started. Ask the host for a new room.')
      }
      const name = command.name.trim().slice(0, ROOM_MAX_NAME)
      if (!name) return failResult(state, command.teamId, 'Enter a display name first.')
      const existing = state.teams.find((team) => team.id === command.teamId)
      if (existing) {
        if (guestSecretOk(secrets, command.teamId, command.secret)) {
          return { state, events: [{ to: command.teamId, message: 'You are already in this room.', tone: 'info' }], changed: false }
        }
        return failResult(state, command.teamId, 'That team slot is already taken.')
      }
      if (state.teams.length >= ROOM_MAX_TEAMS) {
        return failResult(state, command.teamId, `This room is full (${ROOM_MAX_TEAMS} teams).`)
      }
      const franchise = FRANCHISES.find((candidate) => candidate.code === command.franchise)
      if (!franchise) return failResult(state, command.teamId, 'Choose an IPL franchise.')
      const taken = state.teams.some((team) => team.franchise === franchise.code)
      if (taken) return failResult(state, command.teamId, `${franchise.short} is already taken. Pick another franchise.`)
      if (!command.secret || command.secret.length < 8) {
        return failResult(state, command.teamId, 'Your room credentials are invalid. Rejoin the room.')
      }
      secrets.set(command.teamId, command.secret)
      const next = touch({
        ...state,
        teams: [...state.teams, {
          id: command.teamId,
          name,
          franchise: franchise.code,
          purse: purseFor(state.mode),
          squad: [],
        }],
      }, now)
      return {
        state: next,
        events: [{ to: command.teamId, message: `Joined ${state.code} as ${franchise.short}.`, tone: 'success' }],
        changed: true,
      }
    }

    case 'start': {
      if (!isHost(state, command.teamId)) return failResult(state, command.teamId, 'Only the host can start the auction.')
      if (state.phase !== 'lobby') return failResult(state, command.teamId, 'The auction has already started.')
      if (state.teams.length < ROOM_MIN_TEAMS) {
        return failResult(state, command.teamId, `Invite at least ${ROOM_MIN_TEAMS} teams before starting.`)
      }
      if (state.teams.length > ROOM_MAX_TEAMS) {
        return failResult(state, command.teamId, `A room can hold at most ${ROOM_MAX_TEAMS} teams.`)
      }
      const seed = (Math.floor(now) % 2147483646) + 1
      const retained = new Map(state.teams.map((team) => [team.id, retentionFor(team.franchise, state.mode)]))
      const excluded = new Set<string>()
      for (const entries of retained.values()) {
        for (const entry of entries) excluded.add(entry.playerId)
      }
      const pool = makeAuctionPool(seed, state.mode, excluded)
      if (pool.length === 0) return failResult(state, command.teamId, 'No priced players are available in the dataset.')
      const teams = state.teams.map((team) => {
        const squad = retained.get(team.id) ?? []
        const spent = squad.reduce((total, entry) => total + entry.price, 0)
        return { ...team, purse: round2(purseFor(state.mode) - spent), squad }
      })
      const next = touch({
        ...state,
        phase: 'live',
        seed,
        teams,
        index: 0,
        lot: makeLot(pool[0], now),
        lastResult: null,
        log: [],
      }, now)
      return { state: next, events: [], changed: true }
    }

    case 'bid': {
      if (!isHost(state, command.teamId) && !guestSecretOk(secrets, command.teamId, command.secret)) {
        return failResult(state, command.teamId, 'Your room credentials are invalid. Rejoin the room.')
      }
      const problem = bidProblem(state, command.teamId, command.amount, now)
      if (problem) return failResult(state, command.teamId, problem)
      if (!state.lot) return failResult(state, command.teamId, 'There is no live lot.')
      const lot = state.lot
      const next = touch({
        ...state,
        // Every accepted bid restarts the full countdown. The lot only closes
        // after a complete countdown passes without another bid.
        lot: {
          ...lot,
          current: command.amount,
          leader: command.teamId,
          endsAt: now + lotDurationOf(lot.playerId),
        },
      }, now)
      return { state: next, events: [], changed: true }
    }

    case 'sell': {
      if (!isHost(state, command.teamId)) return failResult(state, command.teamId, 'Only the host can close a lot.')
      if (state.phase !== 'live' || !state.lot) return failResult(state, command.teamId, 'No lot is open.')
      return { state: closeLot(state, now), events: [], changed: true }
    }

    case 'next': {
      if (!isHost(state, command.teamId)) return failResult(state, command.teamId, 'Only the host can open the next lot.')
      if (state.phase !== 'result') return failResult(state, command.teamId, 'Close the current lot first.')
      const pool = makeAuctionPool(state.seed, state.mode, retainedIdsFor(state))
      const nextIndex = state.index + 1
      if (nextIndex >= pool.length) {
        return { state: touch({ ...state, phase: 'finished', lot: null, lastResult: null }, now), events: [], changed: true }
      }
      const next = touch({
        ...state,
        phase: 'live',
        index: nextIndex,
        lot: makeLot(pool[nextIndex], now),
        lastResult: null,
      }, now)
      return { state: next, events: [], changed: true }
    }

    case 'end': {
      if (!isHost(state, command.teamId)) return failResult(state, command.teamId, 'Only the host can end the auction.')
      if (state.phase === 'lobby' || state.phase === 'finished') {
        return failResult(state, command.teamId, 'The auction is not running.')
      }
      return { state: touch({ ...state, phase: 'finished', lot: null }, now), events: [], changed: true }
    }

    case 'leave': {
      if (state.phase !== 'lobby') {
        return failResult(state, command.teamId, 'You cannot leave after the auction starts.')
      }
      if (command.teamId === state.hostId) {
        return failResult(state, command.by, 'The host cannot leave. Close the room instead.')
      }
      const hostRemoving = command.by === state.hostId
      const selfLeaving = command.by === command.teamId && guestSecretOk(secrets, command.teamId, command.secret)
      if (!hostRemoving && !selfLeaving) {
        return failResult(state, command.by, 'You can only remove your own team.')
      }
      const exists = state.teams.some((team) => team.id === command.teamId)
      if (!exists) return { state, events: [], changed: false }
      secrets.delete(command.teamId)
      const next = touch({ ...state, teams: state.teams.filter((team) => team.id !== command.teamId) }, now)
      return {
        state: next,
        events: [{ to: command.teamId, message: 'You were removed from the room.', tone: 'info' }],
        changed: true,
      }
    }
  }
}

export function teamScore(team: RoomTeam): { score: number; grade: 'A' | 'B' | 'C' | 'D'; keepers: number; bowlers: number; batters: number; allRounders: number; overseas: number } {
  const players = teamPlayers(team)
  const keepers = players.filter((player) => player.role === 'Wicketkeeper').length
  const bowlers = players.filter((player) => player.role === 'Bowler').length
  const batters = players.filter((player) => player.role === 'Batter').length
  const allRounders = players.filter((player) => player.role === 'All-rounder').length
  const overseas = players.filter((player) => player.isOverseas).length
  let score = 0
  if (players.length >= ROOM_MIN_SQUAD) score += 2
  else if (players.length >= 8) score += 1
  if (players.length >= 18) score += 1
  if (keepers >= 1) score += 1
  if (bowlers >= 5) score += 1
  if (allRounders >= 2) score += 1
  if (batters >= 5) score += 1
  if (overseas >= 3 && overseas <= ROOM_MAX_OVERSEAS) score += 1
  if (team.purse >= 10) score += 1
  const grade = score >= 8 ? 'A' : score >= 6 ? 'B' : score >= 4 ? 'C' : 'D'
  return { score, grade, keepers, bowlers, batters, allRounders, overseas }
}

export function makeRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)]
  }
  return code
}

export function makeClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`
}

export function stateTopic(code: string): string {
  return `xiarena/v${ROOM_VERSION}/room/${code}/state`
}

export function commandTopic(code: string): string {
  return `xiarena/v${ROOM_VERSION}/room/${code}/cmd`
}

export function eventTopic(code: string): string {
  return `xiarena/v${ROOM_VERSION}/room/${code}/evt`
}
