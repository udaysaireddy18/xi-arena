import type { ArenaState, SavedTeam } from '../types'

const KEY = 'xi-arena-state-v1'

export const EMPTY_FIELD_POSITIONS = {
  powerplay: {},
  middle: {},
  death: {},
}

export const initialState: ArenaState = {
  teamCode: null,
  playerIds: [],
  captainId: null,
  viceCaptainId: null,
  battingOrder: [],
  fieldPositions: { ...EMPTY_FIELD_POSITIONS },
  phase: 'powerplay',
  teamName: 'My Dream XI',
  savedTeams: [],
  history: [],
}

export function loadState(): ArenaState {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return { ...initialState }
    const parsed = JSON.parse(raw) as Partial<ArenaState>
    return {
      ...initialState,
      ...parsed,
      fieldPositions: { ...EMPTY_FIELD_POSITIONS, ...(parsed.fieldPositions ?? {}) },
      history: Array.isArray(parsed.history) ? parsed.history.slice(-20) : [],
    }
  } catch {
    return { ...initialState }
  }
}

export function saveState(state: ArenaState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    /* Storage may be disabled — the app still works in memory. */
  }
}

export function makeSavedTeam(state: ArenaState): SavedTeam | null {
  if (!state.teamCode || state.playerIds.length === 0) return null
  return {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name: state.teamName || 'Untitled XI',
    teamCode: state.teamCode,
    playerIds: [...state.playerIds],
    captainId: state.captainId,
    viceCaptainId: state.viceCaptainId,
    battingOrder: [...state.battingOrder],
    createdAt: Date.now(),
  }
}
