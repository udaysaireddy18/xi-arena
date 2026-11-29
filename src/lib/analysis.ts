import type { AnalysisMetric, Player, Recommendation } from '../types'
import { countRoles } from './validation'

function pct(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)))
}

export function analyseXI(players: Player[]): { metrics: AnalysisMetric[]; recommendations: Recommendation[] } {
  const c = countRoles(players)
  const bowlers = players.filter((p) => p.role === 'Bowler' || p.role === 'All-rounder')
  const pace = bowlers.filter((p) => p.bowlingType === 'Pace' || /fast|medium/i.test(p.bowlingStyle)).length
  const spin = bowlers.filter((p) => p.bowlingType === 'Spin' || /spin|orthodox|break|wrist|googly/i.test(p.bowlingStyle)).length
  const batters = players.filter((p) => p.role === 'Batter' || p.role === 'Wicketkeeper' || p.role === 'All-rounder')
  const deathOptions = players.filter((p) => /fast|medium-fast/i.test(p.bowlingStyle)).length

  const battingDepth = pct(((c.batters + c.wicketkeepers * 0.85 + c.allRounders * 0.65) / 7) * 100)
  const bowlingStrength = pct(((c.bowlers + c.allRounders * 0.5) / 6) * 100)
  const balanceTotal = Math.max(1, pace + spin)
  const paceSpinBalance = pct(100 - (Math.abs(pace - spin) / balanceTotal) * 85)
  const overseasCombination = c.overseas === 0 ? 45 : pct(100 - Math.abs(c.overseas - 3) * 17)
  const wicketkeeping = c.wicketkeepers === 0 ? 0 : c.wicketkeepers === 1 ? 78 : 100
  const allRounderCoverage = c.allRounders === 0 ? 0 : c.allRounders === 1 ? 62 : c.allRounders === 2 ? 85 : 100
  const deathBowling = pct((deathOptions / 3) * 100)

  const metrics: AnalysisMetric[] = [
    { key: 'batting', label: 'Batting depth', score: battingDepth, detail: `${c.batters} batters + ${c.wicketkeepers} keeper(s) + ${c.allRounders} all-rounder(s)` },
    { key: 'bowling', label: 'Bowling options', score: bowlingStrength, detail: `${c.bowlers} specialist bowlers + ${c.allRounders} all-rounder(s)` },
    { key: 'paceSpin', label: 'Pace / spin balance', score: paceSpinBalance, detail: `${pace} pace vs ${spin} spin options` },
    { key: 'overseas', label: 'Overseas combination', score: overseasCombination, detail: `${c.overseas} of 4 overseas slots used` },
    { key: 'keeping', label: 'Wicketkeeping', score: wicketkeeping, detail: `${c.wicketkeepers} designated wicketkeeper(s)` },
    { key: 'allround', label: 'All-rounder cover', score: allRounderCoverage, detail: `${c.allRounders} all-rounder(s) in XI` },
    { key: 'death', label: 'Death bowling', score: deathBowling, detail: `${deathOptions} medium/fast options` },
  ]

  const recommendations: Recommendation[] = []
  if (c.bowlers < 4) recommendations.push({ tone: 'watch', title: 'Add bowling depth', reason: `Only ${c.bowlers} specialist bowlers are selected. A fifth bowling option reduces reliance on part-timers if an over goes for runs.` })
  else recommendations.push({ tone: 'good', title: 'Bowling depth looks layered', reason: `${c.bowlers} specialist bowlers give you options across all three phases of the innings.` })
  if (spin === 0) recommendations.push({ tone: 'watch', title: 'No spin option selected', reason: 'None of the selected players has a recorded spin bowling style, which may limit options on slower surfaces.' })
  else if (pace === 0) recommendations.push({ tone: 'watch', title: 'No pace option selected', reason: 'No selected player has a recorded pace bowling style, which may limit death-overs options.' })
  else recommendations.push({ tone: 'good', title: 'Both pace and spin are covered', reason: `${pace} pace and ${spin} spin options allow match-up based selection.` })
  if (c.overseas === 4) recommendations.push({ tone: 'info', title: 'Full overseas quota', reason: 'Four overseas players maximise available slots but reduce domestic bench flexibility.' })
  if (c.allRounders >= 2) recommendations.push({ tone: 'good', title: 'All-rounder cover is strong', reason: `${c.allRounders} all-rounders provide batting depth and bowling flexibility.` })
  if (deathOptions < 2) recommendations.push({ tone: 'watch', title: 'Limited death-bowling options', reason: `Only ${deathOptions} player(s) have a recorded medium/fast bowling style for the final overs.` })
  if (batters.length < 6) recommendations.push({ tone: 'watch', title: 'Short batting order', reason: `Only ${batters.length} players can contribute with the bat based on their recorded roles.` })

  return { metrics, recommendations }
}
