import { Component, Suspense, lazy } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { TopBar } from './components/Navigation'
import { ErrorState, Toasts } from './components/ui'
import { useArena } from './state/ArenaContext'
import { TeamSelection } from './pages/TeamSelection'
import { SquadExplorer } from './pages/SquadExplorer'
import { PlayingXIBuilder } from './pages/PlayingXIBuilder'
import { TacticalBuilder } from './pages/TacticalBuilder'
import { TeamAnalyzer } from './pages/TeamAnalyzer'
import { PosterGenerator } from './pages/PosterGenerator'
import { AdvancedLab } from './pages/AdvancedLab'
import { AuctionArena } from './pages/AuctionArena'
import type { Stage } from './types'

const StadiumReveal = lazy(() => import('./pages/StadiumReveal').then((m) => ({ default: m.StadiumReveal })))

class StageBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) { return { error } }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error('XI ARENA stage error:', error, info) }
  render() {
    if (this.state.error) {
      return (
        <div className="mx-auto max-w-[900px] px-4 py-16">
          <ErrorState
            message={`${this.state.error.message}. Your saved team is still stored in this browser; reload the app and try again.`}
            retry={() => window.location.reload()}
          />
        </div>
      )
    }
    return this.props.children
  }
}

function StageView({ stage }: { stage: Stage }) {
  switch (stage) {
    case 'teams': return <TeamSelection />
    case 'squad': return <SquadExplorer />
    case 'xi': return <PlayingXIBuilder />
    case 'tactics': return <TacticalBuilder />
    case 'analysis': return <TeamAnalyzer />
    case 'reveal': return <StadiumReveal />
    case 'poster': return <PosterGenerator />
    case 'lab': return <AdvancedLab />
    case 'auction': return <AuctionArena />
  }
}

export default function App() {
  const { stage, team } = useArena()
  return (
    <div className="relative min-h-screen">
      <div className="arena-bg" aria-hidden="true" />
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[1] h-px bg-gradient-to-r from-transparent via-cyan-300/30 to-transparent" aria-hidden="true" />
      <TopBar />
      <StageBoundary>
        <AnimatePresence mode="wait">
          <motion.main
            key={stage}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.28, ease: 'easeOut' }}
            className="relative z-10"
          >
            <Suspense fallback={<div className="mx-auto max-w-[900px] px-4 py-24 text-center"><div className="mono text-[11px] uppercase tracking-[0.2em] text-cyan-300">Loading stadium systems…</div><div className="meter mx-auto mt-4 max-w-xs"><span className="shimmer" style={{ width: '45%' }} /></div></div>}>
              <StageView stage={stage} />
            </Suspense>
          </motion.main>
        </AnimatePresence>
      </StageBoundary>
      <footer className="relative z-10 border-t border-white/[0.06] px-4 py-6 text-center">
        <p className="mono text-[9px] uppercase tracking-[0.16em] text-slate-600">
          XI ARENA · {team ? `${team.name} · ` : ''}Verified IPL 2025 dataset · Rule-based analysis · No real-player photographs or invented statistics
        </p>
      </footer>
      <Toasts />
    </div>
  )
}
