import { useEffect, useMemo, useRef, useState } from 'react'
import mqtt, { type MqttClient } from 'mqtt'
import {
  Check, Copy, Crown, Gavel, Hand, LogIn, Plus, RefreshCw, Share2, Shield,
  Users, Wifi, WifiOff, X,
} from 'lucide-react'
import { FRANCHISES } from '../data'
import { useArena } from '../state/ArenaContext'
import { cx } from '../lib/utils'
import { EmptyState, Kicker, Meter, PlayerThumb, StatTile } from './ui'
import { AuctionModePicker, LotHero, MarqueeReveal, MiniAuction2026Sources, RetentionPreview } from './AuctionShowcase'
import {
  applyRoomCommand,
  AUCTION_MODE_LABEL,
  bidProblem,
  commandTopic,
  createRoomState,
  currentBidOf,
  eventTopic,
  extendLotClock,
  finalizeExpired,
  getAuctionPlayer,
  isMarqueePlayer,
  lotDurationOf,
  makeAuctionPool,
  makeClientId,
  makeRoomCode,
  money,
  purseFor,
  retainedIdsFor,
  ROOM_MAX_NAME,
  ROOM_MAX_OVERSEAS,
  ROOM_MAX_SQUAD,
  ROOM_MAX_TEAMS,
  ROOM_MIN_SQUAD,
  ROOM_MIN_TEAMS,
  ROOM_MINI_RETENTIONS,
  ROOM_VERSION,
  stateTopic,
  teamOverseas,
  teamPlayers,
  teamRoleCount,
  teamScore,
} from '../lib/auctionRoom'
import type { AuctionMode, AuctionPlayer, RoomCommand, RoomState, RoomTeam } from '../lib/auctionRoom'
import { sfx } from '../lib/sfx'

const BROKER_URL = 'wss://broker.emqx.io:8084/mqtt'
const ROOM_CODE_PATTERN = /^[A-Z2-9]{6}$/
const MAX_ROOM_NAME = ROOM_MAX_NAME

function makeSecret(): string {
  return `${makeClientId()}${makeClientId()}`.replace(/-/g, '').slice(0, 48)
}

function franchiseOf(code: string) {
  return FRANCHISES.find((franchise) => franchise.code === code)
}

function relayLabel(relay: 'idle' | 'connecting' | 'live' | 'error'): string {
  if (relay === 'live') return 'Relay live'
  if (relay === 'connecting') return 'Connecting…'
  if (relay === 'error') return 'Relay error'
  return 'Offline'
}

interface MultiplayerAuctionProps {
  initialRoomCode?: string
}

export function MultiplayerAuction({ initialRoomCode = '' }: MultiplayerAuctionProps) {
  const { notify } = useArena()
  const [entryTab, setEntryTab] = useState<'create' | 'join'>(initialRoomCode ? 'join' : 'create')
  const [name, setName] = useState('')
  const [franchise, setFranchise] = useState(FRANCHISES[0].code)
  const [mode, setMode] = useState<AuctionMode>('mega')
  const [joinCode, setJoinCode] = useState(initialRoomCode.toUpperCase())
  const [roomCode, setRoomCode] = useState('')
  const [room, setRoom] = useState<RoomState | null>(null)
  const [me, setMe] = useState<{ id: string; secret: string } | null>(null)
  const [relay, setRelay] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle')
  const [searchExpired, setSearchExpired] = useState(false)
  const [lastStateAt, setLastStateAt] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [bidPending, setBidPending] = useState(false)
  const [marquee, setMarquee] = useState<AuctionPlayer | null>(null)

  const clientRef = useRef<MqttClient | null>(null)
  const roomRef = useRef<RoomState | null>(null)
  const codeRef = useRef('')
  const meRef = useRef<{ id: string; secret: string } | null>(null)
  const hostRef = useRef(false)
  const secretsRef = useRef(new Map<string, string>())
  const offsetRef = useRef(0)
  const joinedRef = useRef(false)
  const lastHeartbeatRef = useRef(0)
  const lastMarqueeKey = useRef('')
  const marqueeRef = useRef<AuctionPlayer | null>(null)
  const marqueePauseRef = useRef<number | null>(null)
  const cueRef = useRef('')

  useEffect(() => {
    codeRef.current = roomCode
  }, [roomCode])

  function publishState(state: RoomState) {
    const client = clientRef.current
    if (!client?.connected) return
    client.publish(stateTopic(state.code), JSON.stringify({ ...state, sentAt: Date.now() }), { qos: 0 })
  }

  function sendEvent(event: { to?: string; message: string; tone: 'info' | 'error' | 'success'; close?: boolean }) {
    const client = clientRef.current
    if (client?.connected) client.publish(eventTopic(codeRef.current), JSON.stringify(event), { qos: 0 })
    if (!event.to || event.to === meRef.current?.id) notify(event.message, event.tone)
  }

  /**
   * Sonify authoritative room transitions once, for the host and every guest.
   * Because both paths (local commit and received state) run through here, the
   * audio stays in step with the relay without playing duplicate cues.
   */
  function playTransition(previous: RoomState | null, next: RoomState) {
    if (!previous) return

    if (next.teams.length > previous.teams.length) sfx.play('join')

    if (previous.phase === 'live' && next.phase === 'result') {
      if (next.lastResult?.teamId) {
        sfx.play('sold')
        if (next.lastResult.teamId === meRef.current?.id) sfx.play('won', { delay: 0.5 })
      } else {
        sfx.play('unsold')
      }
    }

    if (next.phase === 'live' && next.lot) {
      const sameLot = Boolean(
        previous.lot
        && previous.lot.playerId === next.lot.playerId
        && previous.lot.openedAt === next.lot.openedAt,
      )
      if (!sameLot) {
        const player = getAuctionPlayer(next.lot.playerId)
        const marqueeLot = Boolean(player && isMarqueePlayer(player.id))
        if (previous.phase === 'lobby') {
          if (!marqueeLot) sfx.play('start')
        } else if (!marqueeLot) {
          sfx.play('lotOpen', { delay: 0.4 })
        }
      } else if (next.lot.leader !== previous.lot?.leader) {
        const meId = meRef.current?.id
        if (next.lot.leader === meId) sfx.play('bid')
        else if (previous.lot?.leader === meId) sfx.play('outbid')
        else sfx.play('bid')
      }
    }

    if (next.phase === 'finished' && previous.phase !== 'finished') sfx.play('end')
  }

  function commit(next: RoomState) {
    playTransition(roomRef.current, next)
    roomRef.current = next
    setRoom(next)
    publishState(next)
  }

  /**
   * While the marquee spotlight is on screen the host's clock is paused. On
   * dismissal the host extends the deadline by the pause, so the full countdown
   * still belongs to bidders on every device.
   */
  function dismissMarquee() {
    setMarquee(null)
    marqueeRef.current = null
    sfx.play('lotOpen')
    const startedAt = marqueePauseRef.current
    marqueePauseRef.current = null
    if (startedAt === null || !hostRef.current) return
    const current = roomRef.current
    if (!current) return
    const result = extendLotClock(current, Date.now() - startedAt, Date.now())
    if (result.changed) commit(result.state)
  }

  function runCommand(command: RoomCommand) {
    const current = roomRef.current
    if (!current) return
    if (!hostRef.current) {
      const client = clientRef.current
      if (!client?.connected) {
        notify('Still connecting to the room relay. Try again in a moment.', 'error')
        return
      }
      client.publish(commandTopic(current.code), JSON.stringify(command), { qos: 0 })
      return
    }
    const result = applyRoomCommand(current, command, secretsRef.current, Date.now())
    result.events.forEach(sendEvent)
    if (result.changed) commit(result.state)
  }

  function handleCommand(command: RoomCommand) {
    const current = roomRef.current
    if (!current) return
    const result = applyRoomCommand(current, command, secretsRef.current, Date.now())
    result.events.forEach(sendEvent)
    if (result.changed) commit(result.state)
  }

  function handleStateMessage(data: RoomState) {
    if (hostRef.current) return
    if (!data || data.v !== ROOM_VERSION || typeof data.seq !== 'number') return
    const previous = roomRef.current
    if (previous && (data.seq < previous.seq || (data.seq === previous.seq && data.sentAt <= previous.sentAt))) return
    const receivedAt = Date.now()
    offsetRef.current = (typeof data.sentAt === 'number' ? data.sentAt : receivedAt) - receivedAt
    playTransition(previous, data)
    roomRef.current = data
    setRoom(data)
    setLastStateAt(receivedAt)
    setRelay('live')
    setSearchExpired(false)
    if (!joinedRef.current && data.teams.some((team) => team.id === meRef.current?.id)) {
      joinedRef.current = true
    }
  }

  function handleMessage(topic: string, payload: Uint8Array) {
    let data: unknown
    try {
      data = JSON.parse(new TextDecoder().decode(payload))
    } catch {
      return
    }
    if (topic === stateTopic(codeRef.current)) {
      handleStateMessage(data as RoomState)
      return
    }
    if (topic === eventTopic(codeRef.current)) {
      const event = data as { to?: string; message?: string; tone?: 'info' | 'error' | 'success'; close?: boolean }
      if (event?.to && event.to !== meRef.current?.id) return
      if (typeof event?.message === 'string') notify(event.message, event.tone ?? 'info')
      if (event?.close && !hostRef.current) resetRoom()
      return
    }
    if (topic === commandTopic(codeRef.current) && hostRef.current) {
      handleCommand(data as RoomCommand)
    }
  }

  function resetRoom(clearHash = true) {
    if (clearHash) window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
    hostRef.current = false
    joinedRef.current = false
    roomRef.current = null
    meRef.current = null
    secretsRef.current.clear()
    offsetRef.current = 0
    setRoom(null)
    setMe(null)
    setRoomCode('')
    setRelay('idle')
    setSearchExpired(false)
    setLastStateAt(0)
    setBidPending(false)
    setMarquee(null)
    marqueeRef.current = null
    marqueePauseRef.current = null
    lastMarqueeKey.current = ''
    cueRef.current = ''
  }

  function createRoom() {
    const cleanName = name.trim().slice(0, MAX_ROOM_NAME)
    if (!cleanName) {
      notify('Enter the name friends should see.', 'error')
      return
    }
    sfx.unlock()
    const code = makeRoomCode()
    const hostId = makeClientId()
    const state = createRoomState(code, hostId, cleanName, franchise, mode)
    hostRef.current = true
    joinedRef.current = true
    roomRef.current = state
    meRef.current = { id: hostId, secret: '' }
    secretsRef.current = new Map()
    setMe({ id: hostId, secret: '' })
    setRoom(state)
    setRoomCode(code)
    setRelay('connecting')
    setSearchExpired(false)
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#room=${code}`)
  }

  function findRoom() {
    const code = joinCode.trim().toUpperCase()
    if (!ROOM_CODE_PATTERN.test(code)) {
      notify('Room codes are six characters, for example K7M2QA.', 'error')
      return
    }
    sfx.unlock()
    const cleanName = name.trim().slice(0, MAX_ROOM_NAME)
    if (!cleanName) {
      notify('Enter the name friends should see.', 'error')
      return
    }
    hostRef.current = false
    joinedRef.current = false
    const guest = { id: makeClientId(), secret: makeSecret() }
    meRef.current = guest
    secretsRef.current = new Map()
    roomRef.current = null
    setMe(guest)
    setRoom(null)
    setRoomCode(code)
    setRelay('connecting')
    setSearchExpired(false)
    setLastStateAt(0)
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#room=${code}`)
  }

  function joinRoom() {
    const current = roomRef.current
    const guest = meRef.current
    if (!current || !guest) return
    sfx.unlock()
    if (current.phase !== 'lobby') {
      notify('That auction has already started.', 'error')
      return
    }
    if (current.teams.length >= ROOM_MAX_TEAMS) {
      notify('This room is full.', 'error')
      return
    }
    const cleanName = name.trim().slice(0, MAX_ROOM_NAME)
    if (!cleanName) {
      notify('Enter the name friends should see.', 'error')
      return
    }
    if (current.teams.some((team) => team.franchise === franchise)) {
      notify('That franchise is already taken.', 'error')
      return
    }
    runCommand({
      type: 'join',
      teamId: guest.id,
      secret: guest.secret,
      name: cleanName,
      franchise,
    })
  }

  function leaveRoom() {
    const current = roomRef.current
    const guest = meRef.current
    if (current && guest && !hostRef.current && current.phase === 'lobby') {
      clientRef.current?.publish(commandTopic(current.code), JSON.stringify({
        type: 'leave', teamId: guest.id, by: guest.id, secret: guest.secret,
      }), { qos: 0 })
      window.setTimeout(() => resetRoom(), 250)
      return
    }
    resetRoom()
  }

  function closeRoom() {
    const current = roomRef.current
    if (current) {
      clientRef.current?.publish(eventTopic(current.code), JSON.stringify({
        message: 'The host closed the room.', tone: 'info', close: true,
      }), { qos: 0 })
      window.setTimeout(() => resetRoom(), 250)
      return
    }
    resetRoom()
  }

  function copyText(value: string, label: string) {
    if (!navigator.clipboard) {
      notify('Clipboard is unavailable in this browser. Select and copy manually.', 'error')
      return
    }
    void navigator.clipboard.writeText(value).then(
      () => notify(`${label} copied.`, 'success'),
      () => notify('Copy failed — select the text manually.', 'error'),
    )
  }

  // Relay connection: host and guests share the same room topics.
  useEffect(() => {
    if (!roomCode) return
    let closed = false
    setRelay('connecting')
    const client = mqtt.connect(BROKER_URL, {
      clientId: `xiarena_${makeClientId().replace(/-/g, '').slice(0, 20)}`,
      connectTimeout: 9000,
      reconnectPeriod: 2500,
      clean: true,
      resubscribe: true,
    })
    clientRef.current = client

    const subscribe = () => {
      const topics = hostRef.current
        ? [commandTopic(roomCode)]
        : [stateTopic(roomCode), eventTopic(roomCode)]
      client.subscribe(topics, { qos: 0 })
    }

    client.on('connect', () => {
      if (closed) return
      setRelay('live')
      subscribe()
      if (hostRef.current && roomRef.current) publishState(roomRef.current)
    })
    client.on('reconnect', () => { if (!closed) setRelay('connecting') })
    client.on('close', () => { if (!closed) setRelay('connecting') })
    client.on('error', () => { if (!closed) setRelay('error') })
    client.on('message', (topic, payload) => { if (!closed) handleMessage(topic, payload) })

    const timeout = window.setTimeout(() => {
      if (!closed && !hostRef.current && !roomRef.current) setSearchExpired(true)
    }, 9000)

    return () => {
      closed = true
      window.clearTimeout(timeout)
      client.end(true)
      if (clientRef.current === client) clientRef.current = null
    }
    // The message handler only reads refs; reconnecting on every render would reset the room.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomCode])

  // Warn the host before closing the tab that owns the room.
  useEffect(() => {
    if (!roomCode) return
    const warn = (event: BeforeUnloadEvent) => {
      if (!hostRef.current) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [roomCode])

  // Clock + host heartbeat.
  useEffect(() => {
    if (!roomCode) return
    const timer = window.setInterval(() => {
      setNow(Date.now())
      if (hostRef.current && roomRef.current && Date.now() - lastHeartbeatRef.current > 1800) {
        lastHeartbeatRef.current = Date.now()
        publishState(roomRef.current)
      }
    }, 500)
    return () => window.clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomCode])

  // Quiet crowd bed while lots are running; fades out in the lobby/results.
  useEffect(() => {
    if (room && (room.phase === 'live' || room.phase === 'result')) {
      sfx.startAmbience()
      return () => sfx.stopAmbience()
    }
    sfx.stopAmbience()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.phase])

  // Host closes the lot when the hammer falls.
  useEffect(() => {
    if (!roomCode) return
    const timer = window.setInterval(() => {
      if (!hostRef.current) return
      if (marqueeRef.current) return
      const current = roomRef.current
      if (!current || current.phase !== 'live' || !current.lot) return
      if (Date.now() < current.lot.endsAt) return
      const result = finalizeExpired(current, Date.now())
      result.events.forEach(sendEvent)
      if (result.changed) commit(result.state)
    }, 300)
    return () => window.clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomCode])

  // If the host removes a guest from the lobby, send them home.
  useEffect(() => {
    if (!room || hostRef.current || !joinedRef.current || !meRef.current) return
    if (!room.teams.some((team) => team.id === meRef.current?.id)) {
      notify('You are no longer in this room.', 'error')
      resetRoom()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room])

  // If the default franchise is taken when a guest finds a room, pick the next free one.
  const isParticipant = Boolean(room && me && room.teams.some((team) => team.id === me.id))
  useEffect(() => {
    if (!room || isParticipant) return
    const taken = room.teams.map((team) => team.franchise)
    if (!taken.includes(franchise)) return
    const free = FRANCHISES.find((candidate) => !taken.includes(candidate.code))
    if (free) setFranchise(free.code)
  }, [room, isParticipant, franchise])

  // Cinematic spotlight when a marquee lot opens. The animation is generated
  // artwork, not real footage, and can be skipped by tapping or pressing Esc.
  useEffect(() => {
    if (!room || room.phase !== 'live' || !room.lot) return
    const player = getAuctionPlayer(room.lot.playerId)
    if (!player || !isMarqueePlayer(player.id)) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const key = `${room.lot.openedAt}:${player.id}`
    if (lastMarqueeKey.current === key) return
    const elapsed = Date.now() + (hostRef.current ? 0 : offsetRef.current) - room.lot.openedAt
    if (elapsed > 5000) return
    lastMarqueeKey.current = key
    marqueeRef.current = player
    marqueePauseRef.current = hostRef.current ? Date.now() : null
    setMarquee(player)
    sfx.play('marquee')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.lot?.openedAt, room?.lot?.playerId, room?.phase])

  const pool = useMemo(
    () => (room?.seed ? makeAuctionPool(room.seed, room.mode, retainedIdsFor(room)) : []),
    [room?.seed, room?.mode, room?.teams],
  )
  const myTeam = room && me ? room.teams.find((team) => team.id === me.id) : undefined
  const currentLotPlayer = room?.lot ? getAuctionPlayer(room.lot.playerId) : undefined
  const currentBid = room?.lot ? currentBidOf(room.lot) : 0
  const offset = hostRef.current ? 0 : offsetRef.current
  const remainingMs = room?.lot
    ? (marquee
      ? lotDurationOf(room.lot.playerId)
      : Math.max(0, Math.min(lotDurationOf(room.lot.playerId), room.lot.endsAt - (now + offset))))
    : 0
  const remainingSeconds = Math.ceil(remainingMs / 1000)
  const leaderTeam = room?.lot?.leader ? room.teams.find((team) => team.id === room.lot?.leader) : undefined
  const hostOnline = hostRef.current || (lastStateAt > 0 && now - lastStateAt < 6500)
  const bidIssue = room && myTeam ? bidProblem(room, myTeam.id, currentBid, now) : 'Bidding is closed.'
  const iAmLeader = Boolean(room?.lot?.leader && room.lot.leader === me?.id)

  // Auctioneer cues during the final seconds, once per lot per second.
  useEffect(() => {
    const lot = room?.lot
    if (!room || room.phase !== 'live' || !lot || marquee || !lot.leader) return
    if (remainingSeconds !== 4 && remainingSeconds !== 2 && remainingSeconds !== 1) return
    const key = `${lot.playerId}:${lot.endsAt}:${remainingSeconds}`
    if (cueRef.current === key) return
    cueRef.current = key
    if (remainingSeconds === 4) sfx.play('goingOnce')
    else if (remainingSeconds === 2) sfx.play('goingTwice')
    else sfx.play('tick')
  }, [room, marquee, remainingSeconds])

  if (!roomCode) {
    return (
      <div className="grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="glass rounded-2xl p-6">
          <Kicker>Friends · different devices</Kicker>
          <h3 className="display mt-2 text-2xl font-bold text-white">Create or join a live auction room</h3>
          <p className="mt-2 max-w-xl text-[12px] leading-relaxed text-slate-400">
            Share a six-character room code. Friends open this site on their own phone or laptop, join the lobby, pick a franchise and bid live. The host keeps the room tab open.
          </p>

          <div className="mt-5 flex gap-2">
            <button className={cx('btn btn-sm', entryTab === 'create' && 'btn-primary')} onClick={() => setEntryTab('create')}>
              <Plus size={13} /> Create room
            </button>
            <button className={cx('btn btn-sm', entryTab === 'join' && 'btn-primary')} onClick={() => setEntryTab('join')}>
              <LogIn size={13} /> Join room
            </button>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label>
              <span className="mono text-[10px] uppercase tracking-[0.14em] text-slate-500">Your display name</span>
              <input
                className="input mt-2"
                value={name}
                maxLength={MAX_ROOM_NAME}
                placeholder="e.g. Uday"
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            {entryTab === 'create' ? (
              <label>
                <span className="mono text-[10px] uppercase tracking-[0.14em] text-slate-500">Room code</span>
                <div className="input mt-2 flex items-center gap-2 text-slate-500">
                  <SparkleMark /> Generated when you create the room
                </div>
              </label>
            ) : (
              <label>
                <span className="mono text-[10px] uppercase tracking-[0.14em] text-slate-500">Room code</span>
                <input
                  className="input mt-2 text-lg! font-bold! tracking-[0.28em]"
                  value={joinCode}
                  maxLength={6}
                  placeholder="K7M2QA"
                  autoCapitalize="characters"
                  onChange={(event) => setJoinCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                />
              </label>
            )}
          </div>

          <div className="mt-5">
            <span className="mono text-[10px] uppercase tracking-[0.14em] text-slate-500">Your franchise</span>
            <FranchisePicker value={franchise} onChange={setFranchise} />
          </div>

          {entryTab === 'create' && (
            <div className="mt-5">
              <span className="mono text-[10px] uppercase tracking-[0.14em] text-slate-500">Auction type</span>
              <div className="mt-2">
                <AuctionModePicker value={mode} onChange={setMode} />
              </div>
              {mode !== 'mega' && (
                <div className="mt-4">
                  <RetentionPreview
                    franchiseCode={franchise}
                    mode={mode}
                    title={mode === 'mini2026' ? 'Your published retained squad' : 'Retained before the auction'}
                  />
                </div>
              )}
              {mode === 'mini2026' && <div className="mt-4"><MiniAuction2026Sources /></div>}
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-2">
            {entryTab === 'create' ? (
              <button className="btn btn-primary" onClick={createRoom}><Plus size={14} /> Create room</button>
            ) : (
              <button className="btn btn-primary" onClick={findRoom}><LogIn size={14} /> Find room</button>
            )}
            <span className="mono text-[9px] text-slate-600">No account needed · 2–10 teams</span>
          </div>
        </div>

        <div className="glass rounded-2xl p-6">
          <Kicker>How the room works</Kicker>
          <div className="mt-4 space-y-3 text-[12px] leading-relaxed text-slate-400">
            <Rule n="1" text="The host creates a room, chooses Mega, Mini or Mini Auction 2026, and shares the six-character code or invite link." />
            <Rule n="2" text="Friends join from their own devices, pick an unused franchise and enter the lobby." />
            <Rule n="3" text="Each team starts with its mode purse. Lots open at a base price of at most ₹2 Cr, and every new bid restarts the full countdown. The hammer falls only when a complete countdown passes without a bid." />
            <Rule n="4" text="Mega starts every squad at zero. Mini keeps each franchise's four highest-priced 2025 players. Mini Auction 2026 keeps each franchise's real published IPL 2027 retained squad, then auctions the 282-player shortlist." />
          </div>
          <div className="mt-5 rounded-xl border border-cyan-300/15 bg-cyan-300/[0.04] p-4 text-[11px] leading-relaxed text-slate-400">
            <Shield size={14} className="mb-2 text-cyan-300" />
            Rooms use a free public realtime relay. Anyone who knows the code can join the lobby, so share it privately. The host’s tab is the room server — if it closes, the room ends. No payments or accounts are involved.
          </div>
          <div className="mt-5 grid grid-cols-3 gap-2">
            <StatTile label="Purse" value={`₹${purseFor(mode)} Cr`} />
            <StatTile label="Teams" value={`2–${ROOM_MAX_TEAMS}`} />
            <StatTile label="Squad cap" value={ROOM_MAX_SQUAD} />
          </div>
        </div>
      </div>
    )
  }

  if (!room) {
    return (
      <div className="glass mx-auto max-w-2xl rounded-2xl p-8 text-center">
        {searchExpired ? (
          <>
            <WifiOff size={28} className="mx-auto text-red-300" />
            <h3 className="display mt-3 text-xl font-bold text-white">Room not found</h3>
            <p className="mx-auto mt-2 max-w-md text-[12px] leading-relaxed text-slate-400">
              No host is broadcasting <span className="mono text-cyan-300">{roomCode}</span>. Check the code, or ask the host to keep the auction tab open.
            </p>
            <div className="mt-5 flex justify-center gap-2">
              <button className="btn btn-sm" onClick={() => resetRoom()}><RefreshCw size={13} /> Try another code</button>
            </div>
          </>
        ) : (
          <>
            <Wifi size={28} className="mx-auto animate-pulse text-cyan-300" />
            <h3 className="display mt-3 text-xl font-bold text-white">Finding room {roomCode}…</h3>
            <p className="mx-auto mt-2 max-w-md text-[12px] leading-relaxed text-slate-400">
              Looking for the host on the room relay. This usually takes a couple of seconds.
            </p>
            <div className="mx-auto mt-5 max-w-xs"><Meter value={65} /></div>
            <button className="btn btn-sm mt-5" onClick={() => resetRoom()}><X size={13} /> Cancel</button>
          </>
        )}
      </div>
    )
  }

  if (!isParticipant) {
    const taken = room.teams.map((team) => team.franchise)
    const available = FRANCHISES.filter((candidate) => !taken.includes(candidate.code))
    const host = room.teams.find((team) => team.id === room.hostId)
    const canJoin = room.phase === 'lobby' && room.teams.length < ROOM_MAX_TEAMS && available.length > 0
    return (
      <div className="grid gap-5 lg:grid-cols-[1fr_0.8fr]">
        <div className="glass rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Kicker>Room found</Kicker>
              <div className="display mt-1 text-3xl font-black tracking-[0.18em] text-white">{room.code}</div>
            </div>
            <div className="flex gap-2">
              <button className="btn btn-sm" onClick={() => copyText(room.code, 'Room code')}><Copy size={12} /> Code</button>
              <button className="btn btn-sm" onClick={() => resetRoom()}><X size={12} /> Back</button>
            </div>
          </div>

          <p className="mt-3 text-[12px] leading-relaxed text-slate-400">
            Host: <span className="text-slate-200">{host?.name ?? 'Unknown'}</span> · {room.teams.length}/{ROOM_MAX_TEAMS} teams in the lobby · {AUCTION_MODE_LABEL[room.mode]}
            {room.phase === 'lobby' ? '' : ' · auction already started'}.
          </p>

          <div className="mt-5">
            <span className="mono text-[10px] uppercase tracking-[0.14em] text-slate-500">Choose your franchise</span>
            <FranchisePicker value={franchise} onChange={setFranchise} taken={taken} />
          </div>

          <label className="mt-4 block">
            <span className="mono text-[10px] uppercase tracking-[0.14em] text-slate-500">Display name</span>
            <input className="input mt-2" value={name} maxLength={MAX_ROOM_NAME} onChange={(event) => setName(event.target.value)} />
          </label>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <button className="btn btn-primary" disabled={!canJoin} onClick={joinRoom}><LogIn size={14} /> Join this room</button>
            {!canJoin && <span className="mono text-[9px] text-slate-500">{room.phase !== 'lobby' ? 'Auction started' : room.teams.length >= ROOM_MAX_TEAMS ? 'Room full' : 'No franchises free'}</span>}
          </div>
        </div>

        <div className="glass rounded-2xl p-6">
          <Kicker>Lobby · {room.teams.length} teams</Kicker>
          <div className="mt-4 space-y-2">
            {room.teams.map((team) => <TeamRow key={team.id} team={team} hostId={room.hostId} />)}
          </div>
          <p className="mono mt-4 text-[9px] leading-relaxed text-slate-600">
            Franchises are unique inside a room. Once you join, the host can start the auction.
          </p>
        </div>
      </div>
    )
  }

  if (room.phase === 'lobby') {
    const canStart = room.teams.length >= ROOM_MIN_TEAMS
    const shareLink = `${window.location.origin}${window.location.pathname}#room=${room.code}`
    return (
      <div className="space-y-5">
        <div className="glass rounded-2xl p-5">
          <div className="flex flex-wrap items-center gap-4">
            <div className="min-w-[170px]">
              <Kicker>Room code</Kicker>
              <div className="display mt-1 text-4xl font-black tracking-[0.2em] text-white">{room.code}</div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-sm" onClick={() => copyText(room.code, 'Room code')}><Copy size={13} /> Copy code</button>
              <button className="btn btn-sm" onClick={() => copyText(shareLink, 'Invite link')}><Share2 size={13} /> Copy invite link</button>
              {hostRef.current
                ? <button className="btn btn-sm btn-danger" onClick={closeRoom}><X size={13} /> Close room</button>
                : <button className="btn btn-sm btn-danger" onClick={leaveRoom}><X size={13} /> Leave room</button>}
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <span className="chip"><Users size={11} /> {room.teams.length}/{ROOM_MAX_TEAMS} teams</span>
              <span className="chip"><Crown size={11} /> {AUCTION_MODE_LABEL[room.mode]}</span>
              <span className={cx('chip', relay === 'live' ? 'text-emerald-300' : 'text-amber-300')}>
                {relay === 'live' ? <Wifi size={11} /> : <WifiOff size={11} />} {relayLabel(relay)}
              </span>
            </div>
          </div>
          <p className="mt-4 text-[11px] leading-relaxed text-slate-400">
            Send the code or invite link to your friends. They can join from any device on this site. The room supports {ROOM_MIN_TEAMS}–{ROOM_MAX_TEAMS} teams; every team gets ₹{purseFor(room.mode)} Cr and the same 25-player / {ROOM_MAX_OVERSEAS}-overseas limits.
            {room.mode === 'mini' && <> Mini mode retains the four highest-priced 2025 players from each franchise before the first lot.</>}
            {room.mode === 'mini2026' && <> Mini Auction 2026 starts from each franchise&apos;s real published IPL 2027 retained squad, then bids on the 282-player shortlist.</>}
          </p>
        </div>

        {myTeam && room.mode !== 'mega' && (
          <RetentionPreview
            franchiseCode={myTeam.franchise}
            mode={room.mode}
            title={room.mode === 'mini2026' ? 'Your published IPL 2027 retained squad' : 'Your retained players'}
          />
        )}

        <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="glass rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Kicker>Lobby</Kicker>
              <span className="mono text-[9px] text-slate-600">{room.teams.length} of {ROOM_MAX_TEAMS} teams</span>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {room.teams.map((team) => (
                <TeamRow
                  key={team.id}
                  team={team}
                  hostId={room.hostId}
                  youId={me?.id}
                  onRemove={hostRef.current && team.id !== room.hostId
                    ? () => runCommand({ type: 'leave', teamId: team.id, by: room.hostId })
                    : undefined}
                />
              ))}
              {Array.from({ length: Math.max(0, ROOM_MIN_TEAMS - room.teams.length) }, (_, i) => (
                <div key={i} className="flex items-center gap-3 rounded-xl border border-dashed border-white/[0.1] p-3 text-slate-600">
                  <span className="grid h-8 w-8 place-items-center rounded-full border border-white/[0.08]"><Users size={13} /></span>
                  <span className="text-[11px]">Waiting for a friend…</span>
                </div>
              ))}
            </div>
          </div>

          <div className="glass rounded-2xl p-5">
            <Kicker>Start auction</Kicker>
            {hostRef.current ? (
              <>
                <p className="mt-3 text-[12px] leading-relaxed text-slate-400">
                  {canStart
                    ? room.mode === 'mini2026'
                      ? 'Each franchise starts from its real published IPL 2027 retained squad. The remaining purse goes into the 282-player Mini Auction 2026 shortlist.'
                      : room.mode === 'mini'
                        ? `Everyone builds from the same 2025 pool after each franchise retains its four highest-priced players. ${ROOM_MINI_RETENTIONS} retained players per team, then live bidding.`
                        : 'Everyone in the lobby builds from the same 2025 priced player pool. Every team starts with zero players.'
                    : 'Invite at least one friend before starting. For a quick game against the computer, use Solo vs AI.'}
                </p>
                <div className="mt-5 grid grid-cols-2 gap-2">
                  <StatTile label="Teams" value={room.teams.length} />
                  <StatTile label="Mode" value={AUCTION_MODE_LABEL[room.mode]} />
                </div>
                <button className="btn btn-primary mt-5 w-full" disabled={!canStart} onClick={() => runCommand({ type: 'start', teamId: room.hostId })}>
                  <Gavel size={14} /> Start live auction
                </button>
                <p className="mono mt-3 text-[9px] leading-relaxed text-slate-600">
                  Late joiners are blocked once the auction starts. Keep this tab open — closing it ends the room.
                </p>
              </>
            ) : (
              <>
                <p className="mt-3 text-[12px] leading-relaxed text-slate-400">
                  You are in the lobby. The host will start the auction when everyone is ready.
                </p>
                <div className="mt-5 flex items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-300/60" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-cyan-300" />
                  </span>
                  <span className="text-[11px] text-slate-300">Waiting for the host to start…</span>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-2">
                  <StatTile label="Your purse" value={`₹${purseFor(room.mode)} Cr`} />
                  <StatTile label="Your team" value={franchiseOf(myTeam?.franchise ?? '')?.short ?? '—'} />
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    )
  }

  if (room.phase === 'finished') {
    return (
      <RoomResults
        room={room}
        myTeam={myTeam}
        isHost={hostRef.current}
        onClose={hostRef.current ? closeRoom : leaveRoom}
        onAnother={hostRef.current ? closeRoom : leaveRoom}
      />
    )
  }

  const lotOpen = room.phase === 'live' && Boolean(room.lot)
  const result = room.lastResult
  const resultTeam = result?.teamId ? room.teams.find((team) => team.id === result.teamId) : undefined
  const resultPlayer = result ? getAuctionPlayer(result.playerId) : undefined
  const progress = pool.length ? ((room.index + (room.phase === 'result' ? 1 : 0)) / pool.length) * 100 : 0
  const lotDurationMs = room.lot ? lotDurationOf(room.lot.playerId) : 0
  const timerPct = lotDurationMs ? Math.max(0, Math.min(100, (remainingMs / lotDurationMs) * 100)) : 0

  return (
    <div className="space-y-5">
      <div className="glass flex flex-wrap items-center gap-4 rounded-2xl p-4">
        <div>
          <Kicker>Room {room.code}</Kicker>
          <div className="display mt-1 text-lg font-bold text-white">
            Lot {Math.min(room.index + 1, pool.length)} <span className="text-slate-600">/ {pool.length}</span>
          </div>
        </div>
        <div className="min-w-[180px] flex-1">
          <Meter value={progress} />
          <div className="mono mt-2 text-[9px] text-slate-500">{room.teams.length} teams · {room.log.length} lots closed</div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={cx('chip', relay === 'live' ? 'text-emerald-300' : 'text-amber-300')}>
            {relay === 'live' ? <Wifi size={11} /> : <WifiOff size={11} />} {relayLabel(relay)}
          </span>
          <span className={cx('chip', remainingMs > 0 && remainingMs < 4000 ? 'text-amber-300' : '')}>
            {room.phase === 'live' ? `${Math.max(0, remainingSeconds)}s` : room.phase === 'result' ? 'Hammer down' : 'Live'}
          </span>
          {hostRef.current
            ? <button className="btn btn-sm btn-danger" onClick={() => runCommand({ type: 'end', teamId: room.hostId })}><X size={12} /> End auction</button>
            : <button className="btn btn-sm" onClick={leaveRoom}><X size={12} /> Leave</button>}
        </div>
      </div>

      {!hostOnline && (
        <div className="rounded-xl border border-amber-300/20 bg-amber-300/[0.05] p-3 text-[11px] text-amber-200">
          <WifiOff size={13} className="mr-2 inline" /> Host connection lost. Waiting for the host to reconnect…
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-5">
          {room.phase === 'result' && result && (
            <div className="glass relative overflow-hidden rounded-2xl p-5">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-40 opacity-40" style={{ background: `radial-gradient(ellipse at 18% 0%, ${franchiseOf(resultTeam?.franchise ?? '')?.colors.primary ?? '#35e6ff'}55, transparent 65%)` }} />
              <div className="relative flex flex-wrap items-center gap-4">
                {resultPlayer
                  ? <PlayerThumb player={resultPlayer} size={54} accent={franchiseOf(resultTeam?.franchise ?? '')?.colors.primary} />
                  : null}
                <div className="min-w-0 flex-1">
                  <Kicker>{result.teamId ? 'Sold' : 'Unsold'}</Kicker>
                  <div className="display mt-1 text-xl font-bold text-white">{resultPlayer?.name ?? result.playerId}</div>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {result.teamId && resultTeam
                      ? <>To <span className="text-slate-200">{resultTeam.name}</span> for <span className="mono text-amber-300">{money(result.amount)}</span></>
                      : 'No team placed a bid. The player goes unsold.'}
                  </p>
                </div>
                {hostRef.current ? (
                  <button className="btn btn-primary" onClick={() => runCommand({ type: 'next', teamId: room.hostId })}>
                    <Gavel size={14} /> Next lot
                  </button>
                ) : (
                  <span className="chip"><Wifi size={11} /> Waiting for host</span>
                )}
              </div>
            </div>
          )}

          {lotOpen && room.lot && currentLotPlayer && (
            <div className="glass relative overflow-hidden rounded-2xl p-5">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-40 opacity-40" style={{ background: `radial-gradient(ellipse at 20% 0%, ${leaderTeam ? franchiseOf(leaderTeam.franchise)?.colors.primary ?? '#35e6ff' : '#35e6ff'}55, transparent 65%)` }} />
              <div className="relative">
                <LotHero
                  player={currentLotPlayer}
                  accent={leaderTeam ? franchiseOf(leaderTeam.franchise)?.colors.primary : franchiseOf(currentLotPlayer.teamCode)?.colors.primary}
                  tiles={[
                    { label: 'Base price', value: money(room.lot.base) },
                    { label: 'Current bid', value: money(room.lot.leader ? room.lot.current : room.lot.base), tone: '#f5c451' },
                    { label: 'Leader', value: leaderTeam?.name ?? (iAmLeader ? 'You' : 'No bids') },
                  ]}
                  right={(
                    <div className="text-right">
                      <div className="mono text-[9px] uppercase tracking-[0.16em] text-slate-500">Time left</div>
                      <div className={cx('display text-3xl font-black', remainingMs < 4000 ? 'text-amber-300' : 'text-white')}>{Math.max(0, remainingSeconds)}s</div>
                      <div className="mono mt-1 text-[8px] uppercase tracking-[0.14em] text-slate-500">{AUCTION_MODE_LABEL[room.mode]}</div>
                    </div>
                  )}
                />
              </div>

              <div className="relative mt-4"><Meter value={timerPct} color={remainingMs < 4000 ? '#f5c451' : undefined} /></div>

              <div className="relative mt-4 flex flex-col gap-2 sm:flex-row">
                <button
                  className="btn btn-primary flex-1"
                  disabled={Boolean(bidIssue) || bidPending || remainingMs <= 0 || iAmLeader}
                  onClick={() => {
                    if (!me) return
                    setBidPending(true)
                    runCommand({
                      type: 'bid',
                      teamId: me.id,
                      secret: hostRef.current ? undefined : me.secret,
                      amount: currentBid,
                    })
                    window.setTimeout(() => setBidPending(false), 1200)
                  }}
                >
                  {iAmLeader ? <><Check size={14} /> You hold the highest bid</> : <><Gavel size={14} /> Bid {money(currentBid)}</>}
                </button>
                {hostRef.current && !room.lot.leader && (
                  <button className="btn flex-1" onClick={() => runCommand({ type: 'sell', teamId: room.hostId })}>
                    <Hand size={14} /> No bids · skip
                  </button>
                )}
              </div>
              <p className="relative mt-2 text-[10px] text-slate-500">Every accepted bid resets the full countdown. The lot closes only when the clock runs out without another bid.</p>
              {bidIssue && !iAmLeader && <p className="relative mt-1 text-[10px] text-slate-500">{bidIssue}</p>}
              {iAmLeader && <p className="relative mt-1 text-[10px] text-emerald-300">You are leading this lot. The hammer falls when the clock hits zero.</p>}

              {room.lot.leader && leaderTeam && (
                <div className="relative mt-3 flex items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[11px]">
                  <span className="h-2 w-2 rounded-full" style={{ background: franchiseOf(leaderTeam.franchise)?.colors.primary }} />
                  <span className="min-w-0 flex-1 truncate text-slate-300">{leaderTeam.name}{leaderTeam.id === me?.id ? ' · You' : ''}</span>
                  <span className="mono text-amber-300">{money(room.lot.current)}</span>
                </div>
              )}
            </div>
          )}

          <div className="glass rounded-2xl p-5">
            <div className="flex items-center justify-between gap-3">
              <Kicker>Auction log</Kicker>
              <span className="mono text-[9px] text-slate-600">{room.log.length} results</span>
            </div>
            {room.log.length === 0 ? (
              <p className="mt-3 text-[11px] text-slate-500">Sold and unsold results will appear here.</p>
            ) : (
              <div className="mt-3 max-h-[260px] space-y-1.5 overflow-y-auto pr-1">
                {room.log.slice(0, 60).map((entry, index) => {
                  const buyer = entry.teamId ? room.teams.find((team) => team.id === entry.teamId) : undefined
                  const player = getAuctionPlayer(entry.playerId)
                  return (
                    <div key={`${entry.playerId}-${index}`} className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2 text-[11px]">
                      <span className={cx('h-1.5 w-1.5 rounded-full', entry.teamId ? 'bg-emerald-300' : 'bg-slate-600')} />
                      <span className="min-w-0 flex-1 truncate text-slate-300">{player?.name ?? entry.playerId}</span>
                      <span className="truncate text-slate-500">{buyer?.name ?? 'Unsold'}</span>
                      <span className="mono text-amber-300">{entry.amount > 0 ? money(entry.amount) : '—'}</span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          {myTeam && (
            <div className="glass rounded-2xl p-5">
              <Kicker>Your purse · {franchiseOf(myTeam.franchise)?.short ?? ''}</Kicker>
              <div className="display mt-2 text-4xl font-black text-white">{money(myTeam.purse)}</div>
              <div className="mono mt-1 text-[10px] text-slate-500">of ₹{purseFor(room.mode)} Cr · spent {money(Number((purseFor(room.mode) - myTeam.purse).toFixed(2)))}</div>
              <div className="mt-4"><Meter value={(myTeam.purse / purseFor(room.mode)) * 100} color={franchiseOf(myTeam.franchise)?.colors.primary} /></div>
              <div className="mt-4 grid grid-cols-3 gap-2">
                <StatTile label="Squad" value={`${myTeam.squad.length}/${ROOM_MAX_SQUAD}`} />
                <StatTile label="Overseas" value={`${teamOverseas(myTeam)}/${ROOM_MAX_OVERSEAS}`} />
                <StatTile label="Keepers" value={teamRoleCount(myTeam, 'Wicketkeeper')} />
              </div>
              <p className="mono mt-3 text-[9px] leading-relaxed text-slate-600">
                Keep at least {money(Number((Math.max(0, ROOM_MIN_SQUAD - myTeam.squad.length) * 0.3).toFixed(2)))} available to complete a legal {ROOM_MIN_SQUAD}-player squad.
              </p>
            </div>
          )}

          <div className="glass rounded-2xl p-5">
            <Kicker>Teams · {room.teams.length}/{ROOM_MAX_TEAMS}</Kicker>
            <div className="mt-3 max-h-[320px] space-y-2 overflow-y-auto pr-1">
              {room.teams.map((team) => (
                <div
                  key={team.id}
                  className={cx('flex items-center gap-2 rounded-lg border p-2', team.id === me?.id ? 'bg-white/[0.05]' : 'border-white/[0.07] bg-white/[0.02]', room.lot?.leader === team.id && 'ring-1 ring-amber-300/60')}
                  style={team.id === me?.id ? { borderColor: `${franchiseOf(team.franchise)?.colors.primary ?? '#35e6ff'}66` } : undefined}
                >
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: franchiseOf(team.franchise)?.colors.primary }} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11px] font-semibold text-slate-100">
                      {team.name}{team.id === me?.id ? ' · You' : ''}{team.id === room.hostId ? ' · Host' : ''}
                    </div>
                    <div className="mono text-[9px] text-slate-500">{franchiseOf(team.franchise)?.short} · {team.squad.length}/{ROOM_MAX_SQUAD} · {teamOverseas(team)} overseas</div>
                  </div>
                  <div className="mono text-[10px] text-amber-300">{money(team.purse)}</div>
                </div>
              ))}
            </div>
          </div>

          {myTeam && (
            <div className="glass rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2">
                <Kicker>Your squad</Kicker>
                <span className="mono text-[9px] text-slate-600">{myTeam.squad.length} players</span>
              </div>
              {myTeam.squad.length === 0 ? (
                <p className="mt-3 text-[11px] leading-relaxed text-slate-500">No players yet. Bid on the live lot to start building.</p>
              ) : (
                <div className="mt-3 max-h-[260px] space-y-1.5 overflow-y-auto pr-1">
                  {teamPlayers(myTeam).map((player) => (
                    <div key={player.id} className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                      <PlayerThumb player={player} size={28} accent={franchiseOf(myTeam.franchise)?.colors.primary} />
                      <span className="min-w-0 flex-1 truncate text-[11px] text-slate-200">{player.name}</span>
                      <span className="mono text-[9px] text-slate-500">{player.role}</span>
                      <span className="mono text-[10px] text-amber-300">{money(myTeam.squad.find((entry) => entry.playerId === player.id)?.price ?? 0)}</span>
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

function TeamRow({ team, hostId, youId, onRemove }: { team: RoomTeam; hostId: string; youId?: string; onRemove?: () => void }) {
  const franchise = franchiseOf(team.franchise)
  return (
    <div
      className={cx('flex items-center gap-3 rounded-xl border p-3', team.id === youId ? 'bg-white/[0.05]' : 'border-white/[0.08] bg-white/[0.02]')}
      style={team.id === youId ? { borderColor: `${franchise?.colors.primary ?? '#35e6ff'}66` } : undefined}
    >
      <span className="h-8 w-1.5 rounded-full" style={{ background: franchise?.colors.primary }} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[12px] font-semibold text-slate-100">{team.name}{team.id === youId ? ' · You' : ''}</div>
        <div className="mono text-[9px] text-slate-500">{franchise?.short ?? team.franchise}{team.id === hostId ? ' · Host' : ''}</div>
      </div>
      {onRemove && <button className="btn btn-icon btn-ghost" onClick={onRemove} aria-label={`Remove ${team.name}`}><X size={13} /></button>}
    </div>
  )
}

function FranchisePicker({ value, onChange, taken = [] }: { value: string; onChange: (code: string) => void; taken?: string[] }) {
  return (
    <div className="mt-2 grid max-h-[250px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
      {FRANCHISES.map((franchise) => {
        const isTaken = taken.includes(franchise.code)
        const active = value === franchise.code
        return (
          <button
            key={franchise.code}
            type="button"
            disabled={isTaken}
            onClick={() => onChange(franchise.code)}
            className={cx(
              'flex items-center gap-2 rounded-xl border p-2.5 text-left transition',
              active ? 'bg-white/[0.06]' : 'border-white/[0.08] bg-white/[0.02] hover:border-white/20',
              isTaken && 'cursor-not-allowed opacity-35',
            )}
            style={active ? { borderColor: `${franchise.colors.primary}99` } : undefined}
          >
            <span className="h-7 w-1.5 rounded-full" style={{ background: franchise.colors.primary }} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12px] font-semibold text-slate-100">{franchise.name}</span>
              <span className="mono block text-[9px] text-slate-500">{franchise.city}</span>
            </span>
            {isTaken
              ? <span className="mono text-[8px] uppercase text-slate-500">Taken</span>
              : active ? <Check size={14} className="text-emerald-300" /> : null}
          </button>
        )
      })}
    </div>
  )
}

function Rule({ n, text }: { n: string; text: string }) {
  return (
    <div className="flex gap-3">
      <span className="mono grid h-6 w-6 shrink-0 place-items-center rounded-full border border-cyan-300/20 bg-cyan-300/[0.06] text-[10px] text-cyan-200">{n}</span>
      <p className="text-[11px] leading-relaxed text-slate-400">{text}</p>
    </div>
  )
}

function SparkleMark() {
  return <span className="grid h-5 w-5 place-items-center rounded-full border border-dashed border-cyan-300/30 text-[9px] text-cyan-300">#</span>
}

function RoomResults({ room, myTeam, isHost, onClose, onAnother }: { room: RoomState; myTeam?: RoomTeam; isHost: boolean; onClose: () => void; onAnother: () => void }) {
  const scored = [...room.teams]
    .map((team) => ({ team, ...teamScore(team) }))
    .sort((a, b) => b.score - a.score || b.team.squad.length - a.team.squad.length || b.team.purse - a.team.purse)
  const champion = scored[0]
  const myScore = myTeam ? scored.find((entry) => entry.team.id === myTeam.id) : undefined
  const spent = myTeam ? Number((purseFor(room.mode) - myTeam.purse).toFixed(2)) : 0

  if (!myTeam) {
    return <EmptyState title="No auction data" message="Start a new room to create an auction." action={<button className="btn btn-sm" onClick={onClose}>Back to auction</button>} />
  }

  return (
    <div className="space-y-5">
      <div className="glass relative overflow-hidden rounded-2xl p-5">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-44 opacity-40" style={{ background: `radial-gradient(ellipse at 15% 0%, ${franchiseOf(myTeam.franchise)?.colors.primary ?? '#35e6ff'}66, transparent 60%)` }} />
        <div className="relative flex flex-wrap items-center gap-5">
          <div className="grid h-20 w-20 place-items-center rounded-2xl border border-white/10 bg-white/[0.03]">
            <span className="display text-4xl font-black text-amber-300">{myScore?.grade ?? '—'}</span>
          </div>
          <div className="min-w-0 flex-1">
            <Kicker>Auction complete</Kicker>
            <div className="display mt-1 text-2xl font-bold text-white">{myTeam.name}</div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              {myTeam.squad.length} players · {money(spent)} spent · {money(myTeam.purse)} left · {teamOverseas(myTeam)} overseas. Grade is a transparent role-balance heuristic, not a prediction.
            </p>
          </div>
          <div className="flex gap-2">
            <button className="btn btn-primary" onClick={onAnother}>{isHost ? <><Plus size={14} /> New room</> : <><LogIn size={14} /> Leave room</>}</button>
          </div>
        </div>

        <div className="relative mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          <StatTile label="Squad" value={myTeam.squad.length} />
          <StatTile label="Spent" value={money(spent)} />
          <StatTile label="Purse left" value={money(myTeam.purse)} />
          <StatTile label="Overseas" value={teamOverseas(myTeam)} />
          <StatTile label="Keepers" value={teamRoleCount(myTeam, 'Wicketkeeper')} />
          <StatTile label="Bowlers" value={teamRoleCount(myTeam, 'Bowler')} />
        </div>
      </div>

      {champion && (
        <div className="glass rounded-2xl p-5">
          <div className="flex flex-wrap items-center gap-4">
            <Crown size={24} className="text-amber-300" />
            <div className="min-w-0 flex-1">
              <Kicker>Auction champion</Kicker>
              <div className="display mt-1 text-xl font-bold text-white">{champion.team.name}</div>
              <p className="mt-1 text-[11px] text-slate-400">
                {franchiseOf(champion.team.franchise)?.short} · grade {champion.grade} · {champion.team.squad.length} players. Winner is the best role-balance score; ties go to squad size then purse left.
              </p>
            </div>
            <span className="chip">Grade {champion.grade}</span>
          </div>
        </div>
      )}

      <div className="glass rounded-2xl p-5">
        <Kicker>Final room</Kicker>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[11px]">
            <thead>
              <tr className="mono text-[9px] uppercase tracking-[0.12em] text-slate-500">
                <th className="py-2">#</th>
                <th>Team</th>
                <th>Squad</th>
                <th>Overseas</th>
                <th>Spent</th>
                <th>Purse left</th>
                <th>K / B / AR</th>
                <th>Grade</th>
              </tr>
            </thead>
            <tbody>
              {scored.map((entry, index) => (
                <tr key={entry.team.id} className={cx('border-t border-white/[0.06]', entry.team.id === myTeam.id ? 'text-white' : 'text-slate-300')}>
                  <td className="py-2">{index + 1}</td>
                  <td>
                    <span className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full" style={{ background: franchiseOf(entry.team.franchise)?.colors.primary }} />
                      {entry.team.name}{entry.team.id === myTeam.id ? ' · You' : ''}{entry.team.id === room.hostId ? ' · Host' : ''}
                    </span>
                  </td>
                  <td>{entry.team.squad.length}</td>
                  <td>{entry.overseas}</td>
                  <td>{money(Number((purseFor(room.mode) - entry.team.purse).toFixed(2)))}</td>
                  <td className="text-amber-300">{money(entry.team.purse)}</td>
                  <td>{entry.keepers} / {entry.bowlers} / {entry.allRounders}</td>
                  <td><span className="chip">{entry.grade}</span></td>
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
            <span className="mono text-[9px] text-slate-600">{myTeam.squad.length} players</span>
          </div>
          {myTeam.squad.length === 0 ? (
            <p className="mt-3 text-[11px] text-slate-500">You did not buy any players in this auction.</p>
          ) : (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {teamPlayers(myTeam).map((player) => (
                <div key={player.id} className="flex items-center gap-2 rounded-lg border border-white/[0.07] bg-white/[0.02] p-2">
                  <PlayerThumb player={player} size={30} accent={franchiseOf(myTeam.franchise)?.colors.primary} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11px] font-semibold text-slate-100">{player.name}</div>
                    <div className="mono text-[9px] text-slate-500">{player.role}{player.isOverseas ? ' · OS' : ''}</div>
                  </div>
                  <span className="mono text-[10px] text-amber-300">{money(myTeam.squad.find((entry) => entry.playerId === player.id)?.price ?? 0)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <Kicker>Full auction log</Kicker>
            <span className="mono text-[9px] text-slate-600">{room.log.length} results</span>
          </div>
          <div className="mt-3 max-h-[360px] space-y-1.5 overflow-y-auto pr-1">
            {room.log.length === 0 ? (
              <p className="text-[11px] text-slate-500">No sold lots recorded.</p>
            ) : room.log.map((entry, index) => {
              const buyer = entry.teamId ? room.teams.find((team) => team.id === entry.teamId) : undefined
              const player = getAuctionPlayer(entry.playerId)
              return (
                <div key={`${entry.playerId}-${index}`} className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2 text-[11px]">
                  <span className={cx('h-1.5 w-1.5 rounded-full', entry.teamId ? 'bg-emerald-300' : 'bg-slate-600')} />
                  <span className="min-w-0 flex-1 truncate text-slate-300">{player?.name ?? entry.playerId}</span>
                  <span className="truncate text-slate-500">{buyer?.name ?? 'Unsold'}</span>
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
          {room.mode === 'mini2026'
            ? 'Simulation only. Retained squads and reserve prices come from the published IPL 2027 lists; lot prices are capped at ₹2.00 Cr and every bid resets the lot clock. Room state lives in the host’s tab and is relayed over a free public MQTT broker; no accounts, payments or official IPL data feed are involved.'
            : 'Simulation only. Lot base prices are derived from published 2025 salaries and capped at ₹2.00 Cr, and every bid resets the lot clock. Room state lives in the host’s tab and is relayed over a free public MQTT broker; no accounts, payments or official IPL data are involved.'}
        </p>
        <button className="btn btn-sm" onClick={onClose}><X size={12} /> Close</button>
      </div>
    </div>
  )
}
