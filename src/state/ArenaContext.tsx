import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { ArenaState, FieldPosition, Phase, Player, SavedTeam, Stage } from '../types'
import { getPlayer, getPlayers, getTeam } from '../data'
import { rejectionReason, validateSelection } from '../lib/validation'
import { EMPTY_FIELD_POSITIONS, loadState, makeSavedTeam, saveState } from '../lib/storage'
import { decodeTeam } from '../lib/share'

export interface Toast {
  id: number
  message: string
  tone: 'info' | 'error' | 'success'
}

interface ArenaContextValue extends ArenaState {
  stage: Stage
  setStage: (stage: Stage) => void
  team: ReturnType<typeof getTeam>
  selectedPlayers: Player[]
  toasts: Toast[]
  notify: (message: string, tone?: Toast['tone']) => void
  dismissToast: (id: number) => void
  selectTeam: (code: string) => void
  togglePlayer: (player: Player) => void
  removePlayer: (id: string) => void
  setCaptain: (id: string) => void
  setViceCaptain: (id: string) => void
  setBattingOrder: (order: string[]) => void
  moveInOrder: (id: string, direction: -1 | 1) => void
  setFieldPosition: (id: string, position: FieldPosition) => void
  setPhase: (phase: Phase) => void
  resetField: () => void
  setTeamName: (name: string) => void
  undo: () => void
  reset: () => void
  saveCurrentTeam: () => void
  loadSavedTeam: (team: SavedTeam) => void
  deleteSavedTeam: (id: string) => void
  importTeam: (team: Omit<SavedTeam, 'id' | 'createdAt'>) => void
  validation: ReturnType<typeof validateSelection>
}

const ArenaContext = createContext<ArenaContextValue | null>(null)

function initialStage(): Stage {
  return /^#room=[A-Z2-9]{6}$/i.test(window.location.hash) ? 'auction' : 'teams'
}

export function ArenaProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ArenaState>(() => loadState())
  const [stage, setStage] = useState<Stage>(initialStage)
  const [toasts, setToasts] = useState<Toast[]>([])
  const toastId = useRef(0)
  const importedHash = useRef<string | null>(null)

  useEffect(() => {
    saveState(state)
  }, [state])

  useEffect(() => {
    const hash = window.location.hash
    if (/^#room=[A-Z2-9]{6}$/i.test(hash)) {
      setStage('auction')
      return
    }
    if (!hash.startsWith('#team=') || importedHash.current === hash) return
    importedHash.current = hash
    const shared = decodeTeam(hash)
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
    if (!shared) {
      notify('This share link could not be read.', 'error')
      return
    }
    const franchise = getTeam(shared.teamCode)
    const memberIds = new Set(franchise?.players.map((p) => p.id) ?? [])
    if (!franchise || shared.playerIds.some((id) => !memberIds.has(id))) {
      notify('This share link references players not present in the current season dataset.', 'error')
      return
    }
    setState((prev) => ({
      ...prev,
      teamCode: shared.teamCode,
      playerIds: shared.playerIds,
      captainId: shared.captainId,
      viceCaptainId: shared.viceCaptainId,
      battingOrder: shared.battingOrder.length ? shared.battingOrder : shared.playerIds,
      teamName: shared.name,
      history: snapshot(prev),
    }))
    setStage('xi')
    notify('Shared team imported. Verify the season data before using it.', 'success')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const notify = useCallback((message: string, tone: Toast['tone'] = 'info') => {
    const id = ++toastId.current
    setToasts((prev) => [...prev, { id, message, tone }].slice(-4))
    window.setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4200)
  }, [])

  const dismissToast = useCallback((id: number) => setToasts((prev) => prev.filter((t) => t.id !== id)), [])

  const snapshot = (s: ArenaState): ArenaState['history'] => [
    ...s.history,
    { playerIds: [...s.playerIds], captainId: s.captainId, viceCaptainId: s.viceCaptainId, battingOrder: [...s.battingOrder] },
  ].slice(-20)

  const selectTeam = useCallback((code: string) => {
    setState((prev) => {
      if (prev.teamCode === code) return prev
      return {
        ...prev,
        teamCode: code,
        playerIds: [],
        captainId: null,
        viceCaptainId: null,
        battingOrder: [],
        fieldPositions: { ...EMPTY_FIELD_POSITIONS },
        teamName: `${getTeam(code)?.short ?? 'My'} Dream XI`,
        history: [],
      }
    })
    setStage('squad')
  }, [])

  const togglePlayer = useCallback((player: Player) => {
    setState((prev) => {
      const isSelected = prev.playerIds.includes(player.id)
      if (isSelected) {
        const playerIds = prev.playerIds.filter((id) => id !== player.id)
        return {
          ...prev,
          playerIds,
          captainId: prev.captainId === player.id ? null : prev.captainId,
          viceCaptainId: prev.viceCaptainId === player.id ? null : prev.viceCaptainId,
          battingOrder: prev.battingOrder.filter((id) => id !== player.id),
          history: snapshot(prev),
        }
      }
      const reason = rejectionReason(player, getPlayers(prev.playerIds))
      if (reason) {
        notify(reason, 'error')
        return prev
      }
      if (prev.playerIds.length >= 11) {
        notify('Your XI already has 11 players. Remove someone before adding another.', 'error')
        return prev
      }
      const playerIds = [...prev.playerIds, player.id]
      return {
        ...prev,
        playerIds,
        battingOrder: [...prev.battingOrder, player.id],
        history: snapshot(prev),
      }
    })
  }, [notify])

  const removePlayer = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      playerIds: prev.playerIds.filter((pid) => pid !== id),
      captainId: prev.captainId === id ? null : prev.captainId,
      viceCaptainId: prev.viceCaptainId === id ? null : prev.viceCaptainId,
      battingOrder: prev.battingOrder.filter((pid) => pid !== id),
      history: snapshot(prev),
    }))
  }, [])

  const setCaptain = useCallback((id: string) => {
    setState((prev) => {
      if (!prev.playerIds.includes(id)) {
        notify('Captain must be selected in your XI first.', 'error')
        return prev
      }
      if (prev.viceCaptainId === id) {
        notify('This player is already vice-captain. Choose a different captain.', 'error')
        return prev
      }
      return { ...prev, captainId: id }
    })
  }, [notify])

  const setViceCaptain = useCallback((id: string) => {
    setState((prev) => {
      if (!prev.playerIds.includes(id)) {
        notify('Vice-captain must be selected in your XI first.', 'error')
        return prev
      }
      if (prev.captainId === id) {
        notify('This player is already captain. Choose a different vice-captain.', 'error')
        return prev
      }
      return { ...prev, viceCaptainId: id }
    })
  }, [notify])

  const setBattingOrder = useCallback((order: string[]) => {
    setState((prev) => ({ ...prev, battingOrder: order }))
  }, [])

  const moveInOrder = useCallback((id: string, direction: -1 | 1) => {
    setState((prev) => {
      const order = [...prev.battingOrder]
      const index = order.indexOf(id)
      const target = index + direction
      if (index < 0 || target < 0 || target >= order.length) return prev
      ;[order[index], order[target]] = [order[target], order[index]]
      return { ...prev, battingOrder: order }
    })
  }, [])

  const setFieldPosition = useCallback((id: string, position: FieldPosition) => {
    setState((prev) => ({
      ...prev,
      fieldPositions: {
        ...prev.fieldPositions,
        [prev.phase]: { ...prev.fieldPositions[prev.phase], [id]: position },
      },
    }))
  }, [])

  const setPhase = useCallback((phase: Phase) => setState((prev) => ({ ...prev, phase })), [])
  const resetField = useCallback(() => setState((prev) => ({ ...prev, fieldPositions: { ...EMPTY_FIELD_POSITIONS } })), [])
  const setTeamName = useCallback((teamName: string) => setState((prev) => ({ ...prev, teamName })), [])

  const undo = useCallback(() => {
    setState((prev) => {
      const last = prev.history.at(-1)
      if (!last) {
        notify('Nothing to undo yet.', 'info')
        return prev
      }
      return {
        ...prev,
        ...last,
        history: prev.history.slice(0, -1),
      }
    })
  }, [notify])

  const reset = useCallback(() => {
    setState((prev) => ({
      ...prev,
      playerIds: [],
      captainId: null,
      viceCaptainId: null,
      battingOrder: [],
      fieldPositions: { ...EMPTY_FIELD_POSITIONS },
      history: snapshot(prev),
    }))
    notify('Playing XI cleared. You can undo this.', 'info')
  }, [notify])

  const saveCurrentTeam = useCallback(() => {
    const saved = makeSavedTeam(state)
    if (!saved) {
      notify('Select at least one player before saving.', 'error')
      return
    }
    setState((prev) => ({ ...prev, savedTeams: [saved, ...prev.savedTeams].slice(0, 24) }))
    notify(`Saved “${saved.name}”.`, 'success')
  }, [state, notify])

  const loadSavedTeam = useCallback((team: SavedTeam) => {
    const franchise = getTeam(team.teamCode)
    const memberIds = new Set(franchise?.players.map((p) => p.id) ?? [])
    const valid = team.playerIds.map(getPlayer).filter(Boolean) as Player[]
    if (!franchise || valid.length !== team.playerIds.length || team.playerIds.some((id) => !memberIds.has(id))) {
      notify('This saved team references players not present in the current season dataset.', 'error')
      return
    }
    setState((prev) => ({
      ...prev,
      teamCode: team.teamCode,
      playerIds: team.playerIds,
      captainId: team.captainId,
      viceCaptainId: team.viceCaptainId,
      battingOrder: team.battingOrder.length ? team.battingOrder : team.playerIds,
      teamName: team.name,
      history: snapshot(prev),
    }))
    setStage('xi')
    notify(`Loaded “${team.name}”.`, 'success')
  }, [notify])

  const deleteSavedTeam = useCallback((id: string) => {
    setState((prev) => ({ ...prev, savedTeams: prev.savedTeams.filter((t) => t.id !== id) }))
  }, [])

  const importTeam = useCallback((team: Omit<SavedTeam, 'id' | 'createdAt'>) => {
    setState((prev) => ({
      ...prev,
      teamCode: team.teamCode,
      playerIds: team.playerIds,
      captainId: team.captainId,
      viceCaptainId: team.viceCaptainId,
      battingOrder: team.battingOrder,
      teamName: team.name,
      history: snapshot(prev),
    }))
    setStage('xi')
  }, [])

  const selectedPlayers = useMemo(() => getPlayers(state.playerIds), [state.playerIds])
  const validation = useMemo(() => validateSelection(selectedPlayers, state.captainId, state.viceCaptainId), [selectedPlayers, state.captainId, state.viceCaptainId])
  const team = useMemo(() => getTeam(state.teamCode), [state.teamCode])

  const value: ArenaContextValue = {
    ...state,
    stage,
    setStage,
    team,
    selectedPlayers,
    toasts,
    notify,
    dismissToast,
    selectTeam,
    togglePlayer,
    removePlayer,
    setCaptain,
    setViceCaptain,
    setBattingOrder,
    moveInOrder,
    setFieldPosition,
    setPhase,
    resetField,
    setTeamName,
    undo,
    reset,
    saveCurrentTeam,
    loadSavedTeam,
    deleteSavedTeam,
    importTeam,
    validation,
  }

  return <ArenaContext.Provider value={value}>{children}</ArenaContext.Provider>
}

export function useArena(): ArenaContextValue {
  const ctx = useContext(ArenaContext)
  if (!ctx) throw new Error('useArena must be used inside ArenaProvider')
  return ctx
}
