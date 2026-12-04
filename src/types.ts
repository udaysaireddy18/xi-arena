export type Role = 'Batter' | 'Bowler' | 'All-rounder' | 'Wicketkeeper'
export type Phase = 'powerplay' | 'middle' | 'death'
export type Stage = 'teams' | 'squad' | 'xi' | 'tactics' | 'analysis' | 'reveal' | 'poster' | 'lab' | 'auction'

export interface PlayerStats {
  runs?: number
  wickets?: number
}

export interface Player {
  id: string
  name: string
  nationality: string
  isOverseas: boolean
  battingStyle: string
  bowlingStyle: string
  role: Role
  roleDetail: string
  bowlingType: string
  salary: string | null
  isWithdrawn: boolean
  isCaptain: boolean
  isReplacement: boolean
  stats: PlayerStats
  roleSource: string
  squadNo: number
  photoUrl: string | null
  photoNote: string
}

export interface Franchise {
  code: string
  name: string
  short: string
  city: string
  colors: { primary: string; secondary: string; glow: string }
  ground: string
  officialCaptain: string
  monogram: string
  tagline: string
  players: Player[]
}

export interface SavedTeam {
  id: string
  name: string
  teamCode: string
  playerIds: string[]
  captainId: string | null
  viceCaptainId: string | null
  battingOrder: string[]
  createdAt: number
}

export interface FieldPosition {
  x: number
  y: number
}

export interface ArenaState {
  teamCode: string | null
  playerIds: string[]
  captainId: string | null
  viceCaptainId: string | null
  battingOrder: string[]
  fieldPositions: Record<Phase, Record<string, FieldPosition>>
  phase: Phase
  teamName: string
  savedTeams: SavedTeam[]
  history: Array<Pick<ArenaState, 'playerIds' | 'captainId' | 'viceCaptainId' | 'battingOrder'>>
}

export interface ValidationResult {
  valid: boolean
  issues: string[]
  warnings: string[]
  counts: {
    selected: number
    overseas: number
    batters: number
    bowlers: number
    allRounders: number
    wicketkeepers: number
  }
}

export interface AnalysisMetric {
  key: string
  label: string
  score: number
  detail: string
}

export interface Recommendation {
  tone: 'good' | 'watch' | 'info'
  title: string
  reason: string
}
