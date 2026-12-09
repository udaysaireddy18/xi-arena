import { useEffect, useRef, useState } from 'react'
import { Check, Gavel, RotateCcw, Shield, Sparkles, Users, Wallet, X } from 'lucide-react'
import { FRANCHISES } from '../data'
import { useArena } from '../state/ArenaContext'
import type { Franchise, Player } from '../types'
import { cx, hashString } from '../lib/utils'
import { EmptyState, Kicker, Meter, PlayerThumb, StatTile } from './ui'
import { AuctionModePicker, LotHero, MarqueeReveal, MiniAuction2026Sources, RetentionPreview } from './AuctionShowcase'
import { AUCTION_MODE_LABEL, basePriceOf, getAuctionPlayer, isMarqueePlayer, lotDurationOf, makeAuctionPool, marketPriceOf, purseFor, retentionFor, round2 } from '../lib/auctionRoom'
import type { AuctionMode } from '../lib/auctionRoom'
import { sfx } from '../lib/sfx'

type AuctionPlayer = Player & { teamCode: string }

const MIN_SQUAD = 11
const TARGET_SQUAD = 13
const MAX_SQUAD = 25
const MAX_OVERSEAS_SQUAD = 8
const MIN_PRICE = 0.3
const MAX_TEAMS = 10

interface SquadEntry {
  player: AuctionPlayer
  price: number
}

interface AuctionTeam {
  code: string
  name: string
  short: string
  colors: Franchise['colors']
  purse: number
  squad: SquadEntry[]
  isUser: boolean
}

interface Bid {
  team: string
  amount: number
}

interface Lot {
  player: AuctionPlayer
  base: number
  current: number
  leader: string | null
  bids: Bid[]
  endsAt: number
}

interface LogEntry {
  key: number
  player: string
  team: string | null
  amount: number
  status: 'sold' | 'unsold'
}

function money(value: number): string {
  return `₹${value.toFixed(2)} Cr`
}

function incrementBid(bid: number): number {
  if (bid < 1) return 0.05
  if (bid < 5) return 0.1
  if (bid < 10) return 0.2
  return 0.25
}

function nextBid(bid: number): number {
  return round2(bid + incrementBid(bid))
}

function overseasCount(team: AuctionTeam): number {
  return team.squad.filter((entry) => entry.player.isOverseas).length
}

function roleCount(team: AuctionTeam, role: string): number {
  return team.squad.filter((entry) => entry.player.role === role).length
}

function makeLot(player: AuctionPlayer): Lot {
  const base = basePriceOf(player)
  return {
    player,
    base,
    current: base,
    leader: null,
    bids: [],
    endsAt: Date.now() + lotDurationOf(player.id),
  }
}

/** Highest price an AI franchise is willing to reach for this player. */
function ceilingFor(team: AuctionTeam, player: AuctionPlayer, base: number): number {
  if (team.squad.length >= MAX_SQUAD) return 0
  if (player.isOverseas && overseasCount(team) >= MAX_OVERSEAS_SQUAD) return 0

  // Mini Auction 2026 franchises arrive with up to 22 retained players, so the
  // legacy 13-player budget target would make them sit out almost every lot.
  // The 2027 simulation budgets towards a fuller squad and applies a transparent
  // auction premium over the published reserve price.
  const is2027 = player.id.startsWith('i27-')
  const targetSquad = is2027 ? 18 : TARGET_SQUAD
  const reserve = Math.max(0, targetSquad - team.squad.length - 1) * MIN_PRICE
  const room = team.purse - reserve
  if (room < base) return 0

  // Valuations use the uncapped salary, so capping the opening bid at ₹2 Cr
  // does not make the AI value a superstar like a fringe player.
  const premium = player.role === 'All-rounder' ? 2.7 : player.role === 'Bowler' ? 2.5 : 2.2
  const market = is2027
    ? Math.max(base, round2(base * premium * (player.isOverseas ? 1.2 : 1)))
    : Math.max(base, marketPriceOf(player))
  const roleMin = player.role === 'Wicketkeeper' ? 1 : player.role === 'All-rounder' ? 2 : 4
  const quota = player.role === 'Wicketkeeper' ? 2 : player.role === 'All-rounder' ? 3 : 5
  const have = roleCount(team, player.role)
  let need = have < roleMin ? 1.3 : have < quota ? 1.1 : 0.92
  if (team.squad.length >= targetSquad && have >= roleMin) need *= 0.55
  const overseasNeed = player.isOverseas ? (overseasCount(team) < 4 ? 1.05 : 0.94) : 1
  const jitter = 1 + ((hashString(`${player.id}:${team.code}`) % 1000) / 1000) * 0.6

  const slotsLeft = Math.max(1, targetSquad - team.squad.length)
  const perSlot = room / slotsLeft
  const slotCap = Math.max(base * 1.05, perSlot * 1.8)
  const cap = Math.min(market + Math.max(2, market * 0.6), market * 2.2, room, slotCap)
  return Math.max(0, round2(Math.min(market * need * overseasNeed * jitter, cap)))
}

function pickChallenger(challengers: AuctionTeam[], ceilings: Map<string, number>, player: AuctionPlayer): AuctionTeam {
  return [...challengers].sort((a, b) => {
    const gap = (ceilings.get(b.code) ?? 0) - (ceilings.get(a.code) ?? 0)
    if (Math.abs(gap) > 0.001) return gap
    return (hashString(a.code + player.id) % 1000) - (hashString(b.code + player.id) % 1000)
  })[0]
}

interface RunBidsInput {
  startBid: number
  startLeader: string | null
  teams: AuctionTeam[]
  player: AuctionPlayer
  base: number
  includeUser: boolean
  initialBids?: Bid[]
}

function runBids({ startBid, startLeader, teams, player, base, includeUser, initialBids = [] }: RunBidsInput): { current: number; leader: string | null; bids: Bid[] } {
  let current = startBid
  let leader = startLeader
  const bids = [...initialBids]
  const bidders = teams.filter((team) => includeUser || !team.isUser)
  const ceilings = new Map(bidders.map((team) => [team.code, ceilingFor(team, player, base)]))

  let guard = 0
  while (guard < 160) {
    guard += 1
    const target = leader ? nextBid(current) : base
    const challengers = bidders.filter((team) => {
      if (team.code === leader) return false
      if ((ceilings.get(team.code) ?? 0) < target) return false
      if (team.squad.length >= MAX_SQUAD) return false
      if (player.isOverseas && overseasCount(team) >= MAX_OVERSEAS_SQUAD) return false
      return true
    })
    if (challengers.length === 0) break
    const challenger = pickChallenger(challengers, ceilings, player)
    current = target
    leader = challenger.code
    bids.push({ team: challenger.code, amount: current })
  }

  return { current, leader, bids }
}

export function AuctionRoom() {
  const { notify, team } = useArena()
  const [started, setStarted] = useState(false)
  const [finished, setFinished] = useState(false)
  const [teamCount, setTeamCount] = useState(MAX_TEAMS)
  const [mode, setMode] = useState<AuctionMode>('mega')
  const [marquee, setMarquee] = useState<AuctionPlayer | null>(null)
  const [myTeamCode, setMyTeamCode] = useState(team?.code ?? FRANCHISES[0].code)
  const [teams, setTeams] = useState<AuctionTeam[]>([])
  const [pool, setPool] = useState<AuctionPlayer[]>([])
  const [index, setIndex] = useState(0)
  const [lot, setLot] = useState<Lot | null>(null)
  const [log, setLog] = useState<LogEntry[]>([])
  const logKey = useRef(1)
  const [now, setNow] = useState(() => Date.now())
  const lotRef = useRef<Lot | null>(null)
  const aiTimer = useRef<number | null>(null)
  const closingRef = useRef(false)
  const cueRef = useRef('')

  useEffect(() => {
    lotRef.current = lot
  }, [lot])

  useEffect(() => {
    if (!started || finished) return
    const timer = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(timer)
  }, [started, finished])

  // A quiet crowd bed while the room is live; fades out on results/exit.
  useEffect(() => {
    if (started && !finished) {
      sfx.startAmbience()
      return () => sfx.stopAmbience()
    }
    sfx.stopAmbience()
  }, [started, finished])

  useEffect(() => () => {
    if (aiTimer.current) window.clearTimeout(aiTimer.current)
  }, [])

  function clearAiTimer() {
    if (aiTimer.current) {
      window.clearTimeout(aiTimer.current)
      aiTimer.current = null
    }
  }

  /**
   * A real auction has an auctioneer opening the lot and rivals countering.
   * This schedules one AI response per accepted bid, after a short beat, so the
   * price visibly climbs instead of resolving in a single click.
   */
  function scheduleAiResponse(currentLot: Lot, snapshotTeams: AuctionTeam[]) {
    clearAiTimer()
    const delay = 650 + Math.floor(Math.random() * 700)
    aiTimer.current = window.setTimeout(() => {
      const live = lotRef.current
      if (!live || live.player.id !== currentLot.player.id || closingRef.current) return
      if (live.leader === null) return
      const target = nextBid(live.current)
      const challengers = snapshotTeams.filter((team) => !team.isUser)
      const ceilings = new Map(challengers.map((team) => [team.code, ceilingFor(team, live.player, live.base)]))
      const eligible = challengers.filter((team) => {
        if (team.code === live.leader) return false
        if ((ceilings.get(team.code) ?? 0) < target) return false
        if (team.squad.length >= MAX_SQUAD) return false
        if (live.player.isOverseas && overseasCount(team) >= MAX_OVERSEAS_SQUAD) return false
        return true
      })
      if (eligible.length === 0) return
      const challenger = pickChallenger(eligible, ceilings, live.player)
      const accepted: Lot = {
        ...live,
        current: target,
        leader: challenger.code,
        bids: [...live.bids, { team: challenger.code, amount: target }],
        endsAt: Date.now() + lotDurationOf(live.player.id),
      }
      setLot(accepted)
      lotRef.current = accepted
      setNow(Date.now())
      const userCode = snapshotTeams.find((team) => team.isUser)?.code
      sfx.play(live.leader === userCode ? 'outbid' : 'bid')
    }, delay)
  }

  /** Open the bidding when a new lot appears, so the room never looks frozen. */
  function scheduleAiOpening(currentLot: Lot, snapshotTeams: AuctionTeam[]) {
    clearAiTimer()
    const delay = 1200 + Math.floor(Math.random() * 900)
    aiTimer.current = window.setTimeout(() => {
      const live = lotRef.current
      if (!live || live.player.id !== currentLot.player.id || live.leader !== null || closingRef.current) return
      const challengers = snapshotTeams.filter((team) => !team.isUser)
      const ceilings = new Map(challengers.map((team) => [team.code, ceilingFor(team, live.player, live.base)]))
      const eligible = challengers.filter((team) => {
        if ((ceilings.get(team.code) ?? 0) < live.base) return false
        if (team.squad.length >= MAX_SQUAD) return false
        if (live.player.isOverseas && overseasCount(team) >= MAX_OVERSEAS_SQUAD) return false
        return true
      })
      if (eligible.length === 0) return
      const challenger = pickChallenger(eligible, ceilings, live.player)
      const accepted: Lot = {
        ...live,
        current: live.base,
        leader: challenger.code,
        bids: [{ team: challenger.code, amount: live.base }],
        endsAt: Date.now() + lotDurationOf(live.player.id),
      }
      setLot(accepted)
      lotRef.current = accepted
      setNow(Date.now())
      sfx.play('bid')
    }, delay)
  }

  function closeCurrentLot() {
    const live = lotRef.current
    if (!live || closingRef.current) return
    closingRef.current = true
    clearAiTimer()
    finalizeSale(live, live.leader, live.current)
  }

  /**
   * The cinematic marquee intro pauses the lot clock: the full countdown starts
   * once the user dismisses the spotlight, so an intro never eats bidding time.
   */
  function dismissMarquee() {
    setMarquee(null)
    const live = lotRef.current
    if (!live) return
    const fresh: Lot = { ...live, endsAt: Date.now() + lotDurationOf(live.player.id) }
    setLot(fresh)
    lotRef.current = fresh
    setNow(Date.now())
    sfx.play('lotOpen')
    if (live.leader === null) scheduleAiOpening(fresh, teams)
  }

  const previewUser = FRANCHISES.find((franchise) => franchise.code === myTeamCode) ?? FRANCHISES[0]
  const previewOthers = FRANCHISES.filter((franchise) => franchise.code !== previewUser.code).slice(0, Math.max(0, teamCount - 1))
  const previewTeams = [previewUser, ...previewOthers]

  function startAuction() {
    const user = FRANCHISES.find((franchise) => franchise.code === myTeamCode) ?? FRANCHISES[0]
    const others = FRANCHISES.filter((franchise) => franchise.code !== user.code).slice(0, teamCount - 1)
    const selected = [user, ...others]
    const retainedIds = new Set<string>()
    const retainedByTeam = new Map<string, SquadEntry[]>()

    for (const franchise of selected) {
      const retained = retentionFor(franchise.code, mode)
        .map((entry) => {
          const player = getAuctionPlayer(entry.playerId)
          return player ? { player, price: entry.price } : null
        })
        .filter((entry): entry is SquadEntry => Boolean(entry))
      for (const entry of retained) retainedIds.add(entry.player.id)
      retainedByTeam.set(franchise.code, retained)
    }

    const seed = (Date.now() % 100000) + 1
    const orderedPool = makeAuctionPool(seed, mode, retainedIds)
    const purse = purseFor(mode)

    const selectedTeams: AuctionTeam[] = selected.map((franchise) => {
      const retained = retainedByTeam.get(franchise.code) ?? []
      const spent = retained.reduce((total, entry) => total + entry.price, 0)
      return {
        code: franchise.code,
        name: franchise.name,
        short: franchise.short,
        colors: franchise.colors,
        purse: round2(purse - spent),
        squad: retained,
        isUser: franchise.code === user.code,
      }
    })

    setTeams(selectedTeams)
    setPool(orderedPool)
    setIndex(0)
    closingRef.current = false
    const first = orderedPool[0]
    const firstLot = first ? makeLot(first) : null
    const firstIsMarquee = Boolean(first && isMarqueePlayer(first.id))
    setLot(firstLot)
    lotRef.current = firstLot
    setNow(Date.now())
    setMarquee(firstIsMarquee ? first : null)
    setLog([])
    setFinished(false)
    setStarted(true)
    cueRef.current = ''
    sfx.unlock()
    if (firstIsMarquee) sfx.play('marquee')
    else sfx.play('start')
    if (firstLot && !firstIsMarquee) scheduleAiOpening(firstLot, selectedTeams)
  }

  function resetAuction() {
    clearAiTimer()
    closingRef.current = false
    setStarted(false)
    setFinished(false)
    setTeams([])
    setPool([])
    setIndex(0)
    setLot(null)
    setLog([])
    setMarquee(null)
  }

  function advanceAuction(nextTeams: AuctionTeam[] = teams) {
    clearAiTimer()
    closingRef.current = false
    const next = index + 1
    if (next >= pool.length) {
      setIndex(next)
      setLot(null)
      setFinished(true)
      return
    }
    const nextPlayer = pool[next]
    const nextLot = makeLot(nextPlayer)
    const nextIsMarquee = isMarqueePlayer(nextPlayer.id)
    setIndex(next)
    setLot(nextLot)
    lotRef.current = nextLot
    setNow(Date.now())
    setMarquee(nextIsMarquee ? nextPlayer : null)
    cueRef.current = ''
    if (nextIsMarquee) sfx.play('marquee', { delay: 0.3 })
    else sfx.play('lotOpen', { delay: 0.4 })
    if (!nextIsMarquee) scheduleAiOpening(nextLot, nextTeams)
  }

  function finalizeSale(currentLot: Lot, teamCode: string | null, amount: number) {
    const buyer = teamCode ? teams.find((candidate) => candidate.code === teamCode) : undefined
    const entry: LogEntry = {
      key: logKey.current++,
      player: currentLot.player.name,
      team: teamCode,
      amount,
      status: teamCode ? 'sold' : 'unsold',
    }

    let nextTeams = teams
    if (teamCode) {
      nextTeams = teams.map((candidate) => candidate.code === teamCode
        ? {
            ...candidate,
            purse: round2(candidate.purse - amount),
            squad: [...candidate.squad, { player: currentLot.player, price: amount }],
          }
        : candidate)
      setTeams(nextTeams)
      notify(`${currentLot.player.name} sold to ${buyer?.short ?? teamCode} for ${money(amount)}.`, 'success')
    } else {
      notify(`${currentLot.player.name} goes unsold.`, 'info')
    }

    setLog((previous) => [entry, ...previous])
    if (teamCode) {
      sfx.play('sold')
      if (buyer?.isUser) sfx.play('won', { delay: 0.5 })
    } else {
      sfx.play('unsold')
    }
    advanceAuction(nextTeams)
  }

  function placeBid() {
    if (!lot || finished || closingRef.current) return
    const me = teams.find((candidate) => candidate.isUser)
    if (!me) return
    if (lot.leader === me.code) {
      notify('You already hold the highest bid. Wait for a rival to raise it.', 'info')
      return
    }

    const amount = lot.leader ? nextBid(lot.current) : lot.base
    const reserve = Math.max(0, MIN_SQUAD - me.squad.length - 1) * MIN_PRICE
    if (me.squad.length >= MAX_SQUAD) { notify('Your squad is full (25 players).', 'error'); return }
    if (lot.player.isOverseas && overseasCount(me) >= MAX_OVERSEAS_SQUAD) { notify('Maximum eight overseas players in a squad.', 'error'); return }
    if (amount > round2(me.purse - reserve)) {
      notify(`Insufficient purse. Keep ${money(reserve)} in reserve to complete a legal 11-player squad.`, 'error')
      return
    }

    const accepted: Lot = {
      ...lot,
      current: amount,
      leader: me.code,
      bids: [...lot.bids, { team: me.code, amount }],
      endsAt: Date.now() + lotDurationOf(lot.player.id),
    }
    setLot(accepted)
    lotRef.current = accepted
    setNow(Date.now())
    sfx.play('bid')
    notify(`Bid ${money(amount)} on ${lot.player.name}.`, 'info')
    scheduleAiResponse(accepted, teams)
  }

  function passLot() {
    if (!lot || finished || closingRef.current) return
    closingRef.current = true
    clearAiTimer()
    if (lot.leader) finalizeSale(lot, lot.leader, lot.current)
    else finalizeSale(lot, null, 0)
  }

  function simulateRest() {
    if (!lot && finished) return
    closingRef.current = true
    clearAiTimer()
    const localTeams = teams.map((candidate) => ({ ...candidate, squad: [...candidate.squad] }))
    const entries: LogEntry[] = []
    let cursor = index

    while (cursor < pool.length) {
      const player = pool[cursor]
      const base = basePriceOf(player)
      const result = runBids({ startBid: base, startLeader: null, teams: localTeams, player, base, includeUser: true })
      if (result.leader) {
        const winner = localTeams.find((candidate) => candidate.code === result.leader)
        if (winner) {
          winner.purse = round2(winner.purse - result.current)
          winner.squad.push({ player, price: result.current })
          entries.push({ key: logKey.current++, player: player.name, team: winner.code, amount: result.current, status: 'sold' })
        }
      } else {
        entries.push({ key: logKey.current++, player: player.name, team: null, amount: 0, status: 'unsold' })
      }
      cursor += 1
    }

    setTeams(localTeams)
    setLog((previous) => [...entries.reverse(), ...previous])
    setIndex(cursor)
    setLot(null)
    lotRef.current = null
    setFinished(true)
    setMarquee(null)
    sfx.play('end')
    notify('The remaining lots were simulated to completion.', 'success')
  }

  // The hammer falls when a full countdown passes without a bid. The clock is
  // paused while the cinematic marquee intro is on screen.
  useEffect(() => {
    if (!started || finished || !lot || marquee) return
    if (now < lot.endsAt) return
    closeCurrentLot()
    // closeCurrentLot only reads refs; re-running on every tick is harmless.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, started, finished, lot, marquee])

  // Auctioneer cues during the final seconds, but only once per lot per second.
  useEffect(() => {
    if (!started || finished || !lot || marquee || !lot.leader) return
    const duration = lotDurationOf(lot.player.id)
    const remaining = Math.max(0, Math.min(duration, lot.endsAt - now))
    const seconds = Math.ceil(remaining / 1000)
    if (seconds !== 4 && seconds !== 2 && seconds !== 1) return
    const key = `${lot.player.id}:${lot.endsAt}:${seconds}`
    if (cueRef.current === key) return
    cueRef.current = key
    if (seconds === 4) sfx.play('goingOnce')
    else if (seconds === 2) sfx.play('goingTwice')
    else sfx.play('tick')
  }, [now, started, finished, lot, marquee])

  if (!started) {
    return (
      <div className="grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="glass rounded-2xl p-6">
          <Kicker>Auction setup</Kicker>
          <h3 className="display mt-2 text-2xl font-bold text-white">Create a live IPL auction room</h3>
          <p className="mt-2 max-w-xl text-[12px] leading-relaxed text-slate-400">
            Up to all <strong className="text-slate-200">10 IPL franchises</strong> can bid. You control one team; the other franchises bid automatically using their purse, squad needs and role balance.
          </p>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <label>
              <span className="mono text-[10px] uppercase tracking-[0.14em] text-slate-500">Your franchise</span>
              <select className="input mt-2" value={myTeamCode} onChange={(event) => setMyTeamCode(event.target.value)}>
                {FRANCHISES.map((franchise) => (
                  <option key={franchise.code} value={franchise.code} className="bg-[#0d121b]">{franchise.name}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="mono text-[10px] uppercase tracking-[0.14em] text-slate-500">Teams in auction (max 10)</span>
              <select className="input mt-2" value={teamCount} onChange={(event) => setTeamCount(Number(event.target.value))}>
                {Array.from({ length: MAX_TEAMS - 1 }, (_, i) => i + 2).map((count) => (
                  <option key={count} value={count} className="bg-[#0d121b]">{count} teams</option>
                ))}
              </select>
            </label>
          </div>

          <div className="mt-5">
            <span className="mono text-[10px] uppercase tracking-[0.14em] text-slate-500">Auction type</span>
            <div className="mt-2"><AuctionModePicker value={mode} onChange={setMode} /></div>
            {mode !== 'mega' && (
              <div className="mt-4">
                <RetentionPreview
                  franchiseCode={myTeamCode}
                  mode={mode}
                  title={mode === 'mini2026' ? 'Your published IPL 2027 retained squad' : 'Retained before the auction'}
                />
              </div>
            )}
            {mode === 'mini2026' && <div className="mt-4"><MiniAuction2026Sources /></div>}
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2">
            <StatTile label="Purse" value={`₹${purseFor(mode)} Cr`} />
            <StatTile label="Squad cap" value={String(MAX_SQUAD)} />
            <StatTile label="Overseas cap" value={String(MAX_OVERSEAS_SQUAD)} />
          </div>

          <div className="mt-5 rounded-xl border border-cyan-300/15 bg-cyan-300/[0.04] p-4 text-[11px] leading-relaxed text-slate-400">
            <Sparkles size={14} className="mb-2 text-cyan-300" />
            {mode === 'mini2026'
              ? 'Mini Auction 2026 starts from the real published IPL 2027 retained squads, deducts those retention salaries, then opens the 282-player auction shortlist at the published reserve prices. Lot prices are capped at ₹2.00 Cr and every bid resets the clock. AI bids are a transparent heuristic based on role need, overseas limits, purse and a deterministic jitter.'
              : 'Mega starts every team at zero players with the full 2025 priced pool. Mini keeps the four highest-priced players from each franchise and deducts their salaries before bidding. Lot base prices are capped at ₹2.00 Cr, while AI valuations use the published 2025 salary as market value. There is no hidden player rating: AI bids are a transparent heuristic based on role need, overseas limits, purse and a deterministic jitter. AI franchises budget for a 13-player squad so every team can still field a legal XI with backups.'}
          </div>

          <button className="btn btn-primary mt-5" onClick={startAuction}><Gavel size={14} /> Start auction</button>
        </div>

        <div className="glass rounded-2xl p-6">
          <Kicker>Room preview · {previewTeams.length} teams</Kicker>
          <div className="mt-4 space-y-2">
            {previewTeams.map((franchise) => (
              <div
                key={franchise.code}
                className={cx('flex items-center gap-3 rounded-xl border p-3', franchise.code === previewUser.code ? 'bg-white/[0.04]' : 'border-white/[0.08] bg-white/[0.02]')}
                style={franchise.code === previewUser.code ? { borderColor: `${franchise.colors.primary}66` } : undefined}
              >
                <span className="h-8 w-1.5 rounded-full" style={{ background: franchise.colors.primary }} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-semibold text-slate-100">{franchise.name}</div>
                  <div className="mono text-[9px] text-slate-500">{franchise.short} · {franchise.city}</div>
                </div>
                {franchise.code === previewUser.code && <span className="chip chip-active">You</span>}
              </div>
            ))}
          </div>
          <p className="mono mt-4 text-[9px] leading-relaxed text-slate-600">
            {AUCTION_MODE_LABEL[mode]} · {mode === 'mini2026'
              ? 'real IPL 2027 retained squads, then the 282-player Mini Auction 2026 shortlist'
              : mode === 'mini'
                ? 'each team keeps its four highest-priced players'
                : 'every team starts with an empty squad'} · all 10 franchises are eligible. Reduce the room size if you want a faster auction. This is a simulation, not the official IPL auction.
          </p>
        </div>
      </div>
    )
  }

  if (finished) {
    return <AuctionResults teams={teams} log={log} mode={mode} onRestart={resetAuction} />
  }

  const me = teams.find((candidate) => candidate.isUser)
  const leaderTeam = lot?.leader ? teams.find((candidate) => candidate.code === lot.leader) : undefined
  const buyers = lot?.bids.length ?? 0
  const progress = pool.length === 0 ? 0 : (index / pool.length) * 100
  const openingBid = lot ? (lot.leader ? nextBid(lot.current) : lot.base) : 0
  const iAmLeader = Boolean(lot?.leader && me && lot.leader === me.code)
  const lotDuration = lot ? lotDurationOf(lot.player.id) : 0
  // While the marquee spotlight is open the clock is paused, so the visible
  // countdown holds at the full lot duration instead of draining behind the intro.
  const remainingMs = lot ? (marquee ? lotDuration : Math.max(0, Math.min(lotDuration, lot.endsAt - now))) : 0
  const remainingSeconds = Math.ceil(remainingMs / 1000)
  const timerPct = lotDuration ? Math.max(0, Math.min(100, (remainingMs / lotDuration) * 100)) : 0

  return (
    <div className="space-y-5">
      <div className="glass flex flex-wrap items-center gap-4 rounded-2xl p-4">
        <div className="min-w-[150px]">
          <Kicker>{AUCTION_MODE_LABEL[mode]} · Live auction</Kicker>
          <div className="display mt-1 text-xl font-bold text-white">Lot {Math.min(index + 1, pool.length)} <span className="text-slate-600">/ {pool.length}</span></div>
        </div>
        <div className="min-w-[180px] flex-1">
          <Meter value={progress} />
          <div className="mono mt-2 text-[9px] text-slate-500">{buyers} bid{buyers === 1 ? '' : 's'} on this lot</div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-sm" onClick={simulateRest}><Sparkles size={13} /> Simulate rest</button>
          <button className="btn btn-sm" onClick={() => { clearAiTimer(); setMarquee(null); sfx.play('end'); setFinished(true) }}><Check size={13} /> End auction</button>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-5">
          {lot && (
            <div className="glass relative overflow-hidden rounded-2xl p-5">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-40 opacity-40" style={{ background: `radial-gradient(ellipse at 20% 0%, ${leaderTeam?.colors.primary ?? '#35e6ff'}55, transparent 65%)` }} />
              <div className="relative">
                <LotHero
                  player={lot.player}
                  accent={leaderTeam?.colors.primary ?? '#35e6ff'}
                  tiles={[
                    { label: 'Base price', value: money(lot.base) },
                    { label: 'Current bid', value: money(lot.current), tone: '#f5c451' },
                    { label: 'Leader', value: leaderTeam?.short ?? 'No bids' },
                  ]}
                  right={(
                    <div className="text-right">
                      <div className="mono text-[9px] uppercase tracking-[0.16em] text-slate-500">Time left</div>
                      <div className={cx('display text-3xl font-black', remainingMs < 4000 ? 'text-amber-300' : 'text-white')}>{Math.max(0, remainingSeconds)}s</div>
                      <div className="mono mt-1 text-[8px] uppercase tracking-[0.14em] text-slate-500">Lot {Math.min(index + 1, pool.length)} · {AUCTION_MODE_LABEL[mode]}</div>
                    </div>
                  )}
                />
              </div>

              <div className="relative mt-4"><Meter value={timerPct} color={remainingMs < 4000 ? '#f5c451' : undefined} /></div>

              <div className="relative mt-4 flex flex-wrap items-end justify-between gap-3 rounded-xl border border-white/[0.07] bg-black/25 px-4 py-3">
                <div>
                  <div className="mono text-[9px] uppercase tracking-[0.16em] text-slate-500">Live bid</div>
                  <div key={lot.current} className="live-bid display text-3xl font-black text-amber-300">{money(lot.current)}</div>
                </div>
                <div className="text-right">
                  <div className="mono text-[9px] uppercase tracking-[0.16em] text-slate-500">Highest bidder</div>
                  <div className="text-sm font-bold" style={{ color: leaderTeam?.colors.primary ?? '#8ea3b3' }}>
                    {leaderTeam ? `${leaderTeam.short}${leaderTeam.isUser ? ' · You' : ''}` : 'Waiting for a bid'}
                  </div>
                  <div className="mono text-[9px] text-slate-500">{lot.bids.length} bid{lot.bids.length === 1 ? '' : 's'} · clock resets on every bid</div>
                </div>
              </div>

              {lot.leader && remainingMs > 0 && remainingMs <= 4000 && (
                <p className="relative mt-2 text-[11px] font-semibold text-amber-300">
                  {remainingMs <= 2000 ? `Going twice at ${money(lot.current)}…` : `Going once at ${money(lot.current)}…`}
                </p>
              )}

              <div className="relative mt-4 flex flex-col gap-2 sm:flex-row">
                <button className="btn btn-primary flex-1" onClick={placeBid} disabled={iAmLeader || remainingMs <= 0}>
                  {iAmLeader
                    ? <><Check size={14} /> You hold the highest bid</>
                    : <><Gavel size={14} /> Bid {money(openingBid)}</>}
                </button>
                {!lot.leader && (
                  <button className="btn flex-1" onClick={passLot}>
                    Pass / unsold
                  </button>
                )}
              </div>
              <p className="relative mt-2 text-[10px] text-slate-500">
                Every accepted bid restarts the full countdown. The hammer falls only when the clock runs out without another bid.
              </p>
              {iAmLeader && <p className="relative mt-1 text-[10px] text-emerald-300">You are leading this lot. Waiting for a rival bid…</p>}

              <div className="relative mt-4 rounded-xl border border-white/[0.07] bg-black/20 p-3">
                <div className="mono text-[9px] uppercase tracking-[0.16em] text-slate-500">Bid log</div>
                {lot.bids.length === 0 ? (
                  <p className="mt-2 text-[11px] text-slate-500">No bids yet. Open the lot at {money(lot.base)}.</p>
                ) : (
                  <div className="mt-2 max-h-[150px] space-y-1 overflow-y-auto pr-1">
                    {[...lot.bids].reverse().map((bid, i) => {
                      const bidder = teams.find((candidate) => candidate.code === bid.team)
                      return (
                        <div key={`${bid.team}-${bid.amount}-${i}`} className="flex items-center gap-2 text-[11px]">
                          <span className="h-1.5 w-1.5 rounded-full" style={{ background: bidder?.colors.primary ?? '#9fb4c4' }} />
                          <span className="flex-1 truncate text-slate-300">{bidder?.short ?? bid.team}{bidder?.isUser ? ' · You' : ''}</span>
                          <span className="mono text-amber-300">{money(bid.amount)}</span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="glass rounded-2xl p-5">
            <div className="flex items-center justify-between gap-3">
              <Kicker>Auction log</Kicker>
              <span className="mono text-[9px] text-slate-600">{log.length} result{log.length === 1 ? '' : 's'}</span>
            </div>
            {log.length === 0 ? (
              <p className="mt-3 text-[11px] text-slate-500">Sold and unsold results will appear here.</p>
            ) : (
              <div className="mt-3 max-h-[280px] space-y-1.5 overflow-y-auto pr-1">
                {log.map((entry) => {
                  const buyer = entry.team ? teams.find((candidate) => candidate.code === entry.team) : undefined
                  return (
                    <div key={entry.key} className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2 text-[11px]">
                      <span className={cx('h-1.5 w-1.5 rounded-full', entry.status === 'sold' ? 'bg-emerald-300' : 'bg-slate-600')} />
                      <span className="min-w-0 flex-1 truncate text-slate-300">{entry.player}</span>
                      <span className="truncate text-slate-500">{buyer?.short ?? 'Unsold'}</span>
                      <span className="mono text-amber-300">{entry.amount > 0 ? money(entry.amount) : '—'}</span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          {me && (
            <div className="glass rounded-2xl p-5">
              <Kicker>Your purse · {me.short}</Kicker>
              <div className="display mt-2 text-4xl font-black text-white">{money(me.purse)}</div>
              <div className="mono mt-1 text-[10px] text-slate-500">of ₹{purseFor(mode)} Cr · spent {money(round2(purseFor(mode) - me.purse))}</div>
              <div className="mt-4"><Meter value={(me.purse / purseFor(mode)) * 100} /></div>
              <div className="mt-4 grid grid-cols-3 gap-2">
                <StatTile label="Squad" value={`${me.squad.length}/${MAX_SQUAD}`} />
                <StatTile label="Overseas" value={`${overseasCount(me)}/${MAX_OVERSEAS_SQUAD}`} />
                <StatTile label="Keepers" value={roleCount(me, 'Wicketkeeper')} />
              </div>
            </div>
          )}

          <div className="glass rounded-2xl p-5">
            <Kicker>Teams · {teams.length}/{MAX_TEAMS}</Kicker>
            <div className="mt-3 max-h-[300px] space-y-2 overflow-y-auto pr-1">
              {teams.map((candidate) => (
                <div
                  key={candidate.code}
                  className={cx(
                    'flex items-center gap-2 rounded-lg border p-2',
                    candidate.isUser ? 'bg-white/[0.05]' : 'border-white/[0.07] bg-white/[0.02]',
                    lot?.leader === candidate.code && 'ring-1 ring-amber-300/60',
                  )}
                  style={candidate.isUser ? { borderColor: `${candidate.colors.primary}66` } : undefined}
                >
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: candidate.colors.primary }} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11px] font-semibold text-slate-100">{candidate.short}{candidate.isUser ? ' · You' : ''}</div>
                    <div className="mono text-[9px] text-slate-500">{candidate.squad.length}/{MAX_SQUAD} · {overseasCount(candidate)} overseas</div>
                  </div>
                  <div className="mono text-[10px] text-amber-300">{money(candidate.purse)}</div>
                </div>
              ))}
            </div>
          </div>

          {me && (
            <div className="glass rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2">
                <Kicker>Your squad</Kicker>
                <span className="mono text-[9px] text-slate-600">{me.squad.length} players</span>
              </div>
              {me.squad.length === 0 ? (
                <p className="mt-3 text-[11px] leading-relaxed text-slate-500">No players yet. Bid on the current lot to start building your squad.</p>
              ) : (
                <div className="mt-3 max-h-[260px] space-y-1.5 overflow-y-auto pr-1">
                  {me.squad.map((entry) => (
                    <div key={entry.player.id} className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                      <PlayerThumb player={entry.player} size={28} accent={me.colors.primary} />
                      <span className="min-w-0 flex-1 truncate text-[11px] text-slate-200">{entry.player.name}</span>
                      <span className="mono text-[9px] text-slate-500">{entry.player.role}</span>
                      <span className="mono text-[10px] text-amber-300">{money(entry.price)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <MarqueeReveal player={marquee} onDone={dismissMarquee} />
    </div>
  )
}

function AuctionResults({ teams, log, mode, onRestart }: { teams: AuctionTeam[]; log: LogEntry[]; mode: AuctionMode; onRestart: () => void }) {
  const me = teams.find((candidate) => candidate.isUser)
  if (!me) {
    return <EmptyState title="No auction data" message="Start a new auction to create a room." action={<button className="btn btn-sm" onClick={onRestart}>New auction</button>} />
  }

  const spent = round2(purseFor(mode) - me.purse)
  const keepers = roleCount(me, 'Wicketkeeper')
  const bowlers = roleCount(me, 'Bowler')
  const allRounders = roleCount(me, 'All-rounder')
  const batters = roleCount(me, 'Batter')
  const overseas = overseasCount(me)

  let score = 0
  if (me.squad.length >= MIN_SQUAD) score += 2
  else if (me.squad.length >= 8) score += 1
  if (me.squad.length >= 18) score += 1
  if (keepers >= 1) score += 1
  if (bowlers >= 5) score += 1
  if (allRounders >= 2) score += 1
  if (batters >= 5) score += 1
  if (overseas >= 3 && overseas <= MAX_OVERSEAS_SQUAD) score += 1
  if (me.purse >= 10) score += 1
  const grade = score >= 8 ? 'A' : score >= 6 ? 'B' : score >= 4 ? 'C' : 'D'

  return (
    <div className="space-y-5">
      <div className="glass relative overflow-hidden rounded-2xl p-5">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-44 opacity-40" style={{ background: `radial-gradient(ellipse at 15% 0%, ${me.colors.primary}66, transparent 60%)` }} />
        <div className="relative flex flex-wrap items-center gap-5">
          <div className="grid h-20 w-20 place-items-center rounded-2xl border border-white/10 bg-white/[0.03]">
            <span className="display text-4xl font-black text-amber-300">{grade}</span>
          </div>
          <div className="min-w-0 flex-1">
            <Kicker>Auction complete</Kicker>
            <div className="display mt-1 text-2xl font-bold text-white">{me.name}</div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              {AUCTION_MODE_LABEL[mode]} · {me.squad.length} players · {money(spent)} spent · {money(me.purse)} left · {overseas} overseas. Grade is a transparent role-balance heuristic, not a prediction.
            </p>
          </div>
          <div className="flex gap-2">
            <button className="btn btn-primary" onClick={onRestart}><RotateCcw size={14} /> New auction</button>
          </div>
        </div>

        <div className="relative mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          <StatTile label="Squad" value={me.squad.length} />
          <StatTile label="Spent" value={money(spent)} />
          <StatTile label="Purse left" value={money(me.purse)} />
          <StatTile label="Overseas" value={overseas} />
          <StatTile label="Keepers" value={keepers} />
          <StatTile label="Bowlers" value={bowlers} />
        </div>
      </div>

      <div className="glass rounded-2xl p-5">
        <Kicker>Final room</Kicker>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-[11px]">
            <thead>
              <tr className="mono text-[9px] uppercase tracking-[0.12em] text-slate-500">
                <th className="py-2">Team</th>
                <th>Squad</th>
                <th>Overseas</th>
                <th>Spent</th>
                <th>Purse left</th>
                <th>K / B / AR</th>
              </tr>
            </thead>
            <tbody>
              {teams.map((candidate) => (
                <tr key={candidate.code} className={cx('border-t border-white/[0.06]', candidate.isUser ? 'text-white' : 'text-slate-300')}>
                  <td className="py-2">
                    <span className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full" style={{ background: candidate.colors.primary }} />
                      {candidate.short}{candidate.isUser ? ' · You' : ''}
                    </span>
                  </td>
                  <td>{candidate.squad.length}</td>
                  <td>{overseasCount(candidate)}</td>
                  <td>{money(round2(purseFor(mode) - candidate.purse))}</td>
                  <td className="text-amber-300">{money(candidate.purse)}</td>
                  <td>{roleCount(candidate, 'Wicketkeeper')} / {roleCount(candidate, 'Bowler')} / {roleCount(candidate, 'All-rounder')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="glass rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <Kicker>Your final squad</Kicker>
            <span className="mono text-[9px] text-slate-600">{me.squad.length} players</span>
          </div>
          {me.squad.length === 0 ? (
            <p className="mt-3 text-[11px] text-slate-500">You did not buy any players in this auction.</p>
          ) : (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {me.squad.map((entry) => (
                <div key={entry.player.id} className="flex items-center gap-2 rounded-lg border border-white/[0.07] bg-white/[0.02] p-2">
                  <PlayerThumb player={entry.player} size={30} accent={me.colors.primary} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11px] font-semibold text-slate-100">{entry.player.name}</div>
                    <div className="mono text-[9px] text-slate-500">{entry.player.role}{entry.player.isOverseas ? ' · OS' : ''}</div>
                  </div>
                  <span className="mono text-[10px] text-amber-300">{money(entry.price)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <Kicker>Full auction log</Kicker>
            <span className="mono text-[9px] text-slate-600">{log.length} results</span>
          </div>
          <div className="mt-3 max-h-[360px] space-y-1.5 overflow-y-auto pr-1">
            {log.length === 0 ? (
              <p className="text-[11px] text-slate-500">No sold lots recorded.</p>
            ) : log.map((entry) => {
              const buyer = entry.team ? teams.find((candidate) => candidate.code === entry.team) : undefined
              return (
                <div key={entry.key} className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2 text-[11px]">
                  <span className={cx('h-1.5 w-1.5 rounded-full', entry.status === 'sold' ? 'bg-emerald-300' : 'bg-slate-600')} />
                  <span className="min-w-0 flex-1 truncate text-slate-300">{entry.player}</span>
                  <span className="truncate text-slate-500">{buyer?.short ?? 'Unsold'}</span>
                  <span className="mono text-amber-300">{entry.amount > 0 ? money(entry.amount) : '—'}</span>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      <div className="glass flex flex-wrap items-center gap-3 rounded-2xl p-4">
        <Shield size={16} className="text-cyan-300" />
        <p className="min-w-[220px] flex-1 text-[10px] leading-relaxed text-slate-500">
          {mode === 'mini2026'
            ? 'Simulation only. Retained squads and reserve prices come from the published IPL 2027 lists; lot prices are capped at ₹2.00 Cr and AI valuations are heuristic. Every franchise follows the same purse, 25-player and 8-overseas squad limits.'
            : 'Simulation only. Lot base prices are derived from published 2025 salaries and capped at ₹2.00 Cr; AI valuations are heuristic and every franchise follows the same purse, 25-player and 8-overseas squad limits.'}
        </p>
        <div className="flex gap-2">
          <span className="chip"><Wallet size={11} /> ₹{purseFor(mode)} Cr purse</span>
          <span className="chip"><Users size={11} /> {teams.length} teams</span>
          <span className="chip" onClick={onRestart} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') onRestart() }}><X size={11} /> Close</span>
        </div>
      </div>
    </div>
  )
}
