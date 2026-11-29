import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { Fog } from 'three'
import type { Franchise, Player } from '../types'
import { Atmosphere, CameraRig, Floodlights, HeroEffects, LedBoards, Pitch, PlayerBillboards, Stands } from './StadiumElements'

interface Props {
  team: Franchise
  players: Player[]
  captainId: string | null
  progress: number
  activeIndex: number
  lowPower?: boolean
}

export function StadiumScene({ team, players, captainId, progress, activeIndex, lowPower }: Props) {
  const captainMoment = players[activeIndex]?.id === captainId
  return (
    <Canvas
      camera={{ position: [0, 46, 2], fov: 52, near: 0.1, far: 400 }}
      dpr={lowPower ? [1, 1] : [1, 1.5]}
      gl={{ antialias: false, powerPreference: 'high-performance', alpha: false }}
      onCreated={({ gl, scene }) => {
        gl.setClearColor('#020305')
        scene.fog = new Fog('#03060a', 50, 165)
      }}
    >
      <Suspense fallback={null}>
        <CameraRig progress={progress} activeIndex={activeIndex} playerCount={players.length} />
        <Pitch />
        <Stands team={team} progress={progress} />
        <LedBoards team={team} progress={progress} />
        <Floodlights team={team} progress={progress} />
        <PlayerBillboards players={players} team={team} captainId={captainId} progress={progress} />
        <HeroEffects team={team} players={players} progress={progress} activeIndex={activeIndex} captainMoment={captainMoment} />
        <Atmosphere progress={progress} fireworks={progress > 0.88} />
      </Suspense>
    </Canvas>
  )
}
