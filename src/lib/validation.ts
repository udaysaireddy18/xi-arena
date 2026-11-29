import type { Player, ValidationResult } from '../types'

export const XI_SIZE = 11
export const MAX_OVERSEAS = 4

export function countRoles(players: Player[]) {
  return {
    selected: players.length,
    overseas: players.filter((p) => p.isOverseas).length,
    batters: players.filter((p) => p.role === 'Batter').length,
    bowlers: players.filter((p) => p.role === 'Bowler').length,
    allRounders: players.filter((p) => p.role === 'All-rounder').length,
    wicketkeepers: players.filter((p) => p.role === 'Wicketkeeper').length,
  }
}

export function validateSelection(
  players: Player[],
  captainId: string | null,
  viceCaptainId: string | null,
): ValidationResult {
  const counts = countRoles(players)
  const issues: string[] = []
  const warnings: string[] = []
  const ids = new Set(players.map((p) => p.id))

  if (counts.selected !== XI_SIZE) issues.push(`Select exactly ${XI_SIZE} players — ${counts.selected} selected, ${XI_SIZE - counts.selected} slot${Math.abs(XI_SIZE - counts.selected) === 1 ? '' : 's'} remaining.`)
  if (counts.overseas > MAX_OVERSEAS) issues.push(`Maximum ${MAX_OVERSEAS} overseas players allowed — ${counts.overseas} selected.`)
  if (counts.wicketkeepers < 1) issues.push('At least one wicketkeeper is required.')
  if (counts.bowlers < 3) issues.push('Role balance: select at least 3 bowlers.')
  if (counts.batters + counts.wicketkeepers < 3) issues.push('Role balance: select at least 3 batters (wicketkeepers count).')
  if (counts.allRounders < 1) issues.push('Role balance: select at least 1 all-rounder.')
  if (!captainId) issues.push('Choose a captain from your XI.')
  else if (!ids.has(captainId)) issues.push('Captain must be one of the 11 selected players.')
  if (!viceCaptainId) issues.push('Choose a vice-captain from your XI.')
  else if (!ids.has(viceCaptainId)) issues.push('Vice-captain must be one of the 11 selected players.')
  if (captainId && captainId === viceCaptainId) issues.push('Captain and vice-captain must be different players.')

  if (counts.bowlers === 3) warnings.push('Only three bowlers — bowling depth is thin if an early wicket falls.')
  if (counts.allRounders === 1) warnings.push('Single all-rounder — limited flexibility if the pitch favours spin or pace.')
  if (counts.overseas === 4) warnings.push('Four overseas players uses the full quota; verify availability for your selected season.')
  if (counts.wicketkeepers > 1) warnings.push('Multiple wicketkeepers — only one can keep wickets in the playing XI.')

  return { valid: issues.length === 0, issues, warnings, counts }
}

export function rejectionReason(player: Player, selected: Player[]): string | null {
  if (selected.some((p) => p.id === player.id)) return null
  if (selected.some((p) => p.isOverseas) && player.isOverseas && selected.filter((p) => p.isOverseas).length >= MAX_OVERSEAS) {
    return `Cannot add ${player.name}: the squad already has the maximum of ${MAX_OVERSEAS} overseas players. Remove one first.`
  }
  if (player.isWithdrawn) {
    return `${player.name} is marked as withdrawn in the IPL 2025 season dataset and cannot be selected.`
  }
  return null
}

export function phaseLabel(count: number): string {
  if (count < 1) return 'Openers & top order'
  if (count < 3) return 'Opening pair'
  if (count < 7) return 'Middle order'
  return 'Finishers'
}
