import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Franchise, Player } from '../types'
import { clamp } from '../lib/utils'
import { drawPortrait } from '../lib/portrait'

function makeGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(255,255,255,0.9)')
  g.addColorStop(0.3, 'rgba(255,255,255,0.35)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(canvas)
}

function makePortraitTexture(player: Player, team: Franchise, isCaptain: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  drawPortrait(canvas, player, team, isCaptain)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

export function playerSlot(index: number, count: number) {
  const spread = Math.max(1, count - 1)
  const angle = (index - spread / 2) * 0.165
  const radius = 18.5
  return {
    x: Math.sin(angle) * radius,
    y: 1.1,
    z: Math.cos(angle) * radius * 0.52 - 1.4,
    angle,
  }
}

function easeOutBack(t: number): number {
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}

export function Pitch() {
  const lines = useMemo(() => {
    const result: Array<{ pos: [number, number, number]; size: [number, number, number] }> = []
    result.push({ pos: [0, 0.035, 0], size: [22, 0.01, 0.12] })
    result.push({ pos: [0, 0.035, 3.2], size: [22, 0.01, 0.08] })
    result.push({ pos: [0, 0.035, -3.2], size: [22, 0.01, 0.08] })
    result.push({ pos: [0, 0.035, 6], size: [0.1, 0.01, 12] })
    result.push({ pos: [-10.98, 0.035, 0], size: [0.1, 0.01, 12] })
    result.push({ pos: [10.98, 0.035, 0], size: [0.1, 0.01, 12] })
    return result
  }, [])
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[26, 96]} />
        <meshStandardMaterial color="#123b2b" roughness={0.95} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]}>
        <ringGeometry args={[24.4, 24.65, 96]} />
        <meshBasicMaterial color="#e8fff5" transparent opacity={0.65} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <boxGeometry args={[22.4, 0.03, 12.6]} />
        <meshStandardMaterial color="#8b6b43" roughness={1} />
      </mesh>
      <mesh position={[0, 0.032, 0]} receiveShadow>
        <boxGeometry args={[20.4, 0.03, 9.8]} />
        <meshStandardMaterial color="#a88150" roughness={1} />
      </mesh>
      {lines.map((line, i) => (
        <mesh key={i} position={line.pos}>
          <boxGeometry args={line.size} />
          <meshBasicMaterial color="#f5f0dc" />
        </mesh>
      ))}
      {[-7.4, 7.4].map((x) => (
        <mesh key={x} position={[x, 0.045, 0]}>
          <boxGeometry args={[0.09, 0.01, 8]} />
          <meshBasicMaterial color="#e8e0c8" />
        </mesh>
      ))}
    </group>
  )
}

export function Stands({ team, progress }: { team: Franchise; progress: number }) {
  const tiers = useMemo(() => [
    { radius: 27.5, height: 3.2, y: 1.6, color: '#172230', seats: 72 },
    { radius: 31.5, height: 4.2, y: 5.2, color: '#1c2836', seats: 80 },
    { radius: 35.5, height: 4.8, y: 8.6, color: '#111b26', seats: 88 },
  ], [])
  return (
    <group>
      {tiers.map((tier, ti) => (
        <group key={ti}>
          <mesh position={[0, tier.y, 0]}>
            <cylinderGeometry args={[tier.radius, tier.radius, tier.height, 96, 1, true]} />
            <meshStandardMaterial color={tier.color} roughness={0.85} metalness={0.12} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, tier.y - tier.height / 2 + 0.08, 0]}>
            <cylinderGeometry args={[tier.radius + 0.05, tier.radius + 0.05, 0.16, 96, 1, true]} />
            <meshStandardMaterial color={team.colors.primary} emissive={team.colors.primary} emissiveIntensity={0.2 + progress * 1.4} side={THREE.DoubleSide} />
          </mesh>
          {Array.from({ length: tier.seats }, (_, i) => {
            const a = (i / tier.seats) * Math.PI * 2
            return (
              <mesh key={i} position={[Math.cos(a) * (tier.radius + 0.3), tier.y + tier.height * 0.12, Math.sin(a) * (tier.radius + 0.3)]}>
                <boxGeometry args={[0.6, 0.42, 0.4]} />
                <meshStandardMaterial color={i % 7 === 0 ? team.colors.secondary : '#263444'} emissive={i % 11 === 0 ? team.colors.primary : '#000000'} emissiveIntensity={i % 11 === 0 ? progress * 1.5 : 0} roughness={0.9} />
              </mesh>
            )
          })}
        </group>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
        <ringGeometry args={[25.2, 27.2, 96]} />
        <meshStandardMaterial color="#0b141d" roughness={1} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

export function Floodlights({ team, progress }: { team: Franchise; progress: number }) {
  const lights = useRef<Array<THREE.SpotLight | null>>([])
  const glowTexture = useMemo(() => makeGlowTexture(), [])
  useEffect(() => () => glowTexture.dispose(), [glowTexture])
  const positions: Array<[number, number, number]> = [[-30, 0, -30], [30, 0, -30], [-30, 0, 30], [30, 0, 30]]
  return (
    <group>
      <ambientLight intensity={0.05 + progress * 0.5} color="#8fb8d0" />
      <hemisphereLight args={['#b8d8ff', '#06110d', 0.05 + progress * 0.4]} />
      {positions.map((p, i) => (
        <group key={i} position={p}>
          <mesh position={[0, 9, 0]}>
            <cylinderGeometry args={[0.22, 0.38, 18, 8]} />
            <meshStandardMaterial color="#26313c" metalness={0.7} roughness={0.4} />
          </mesh>
          <mesh position={[0, 18.4, 0]}>
            <boxGeometry args={[4.6, 2.2, 0.7]} />
            <meshStandardMaterial color="#1b2732" metalness={0.6} />
          </mesh>
          {[-1.4, 0, 1.4].map((x) => (
            <mesh key={x} position={[x, 18.4, 0.42]}>
              <planeGeometry args={[1.1, 1.7]} />
              <meshBasicMaterial color="#e9faff" transparent opacity={progress * 0.95} blending={THREE.AdditiveBlending} />
            </mesh>
          ))}
          <sprite position={[0, 18.4, 0]} scale={[13, 13, 1]}>
            <spriteMaterial map={glowTexture} color={team.colors.primary} transparent opacity={progress * 0.38} blending={THREE.AdditiveBlending} depthWrite={false} />
          </sprite>
          <spotLight
            ref={(el) => { lights.current[i] = el }}
            position={[0, 18.4, 0]}
            angle={0.62}
            penumbra={0.85}
            intensity={progress * 900}
            distance={90}
            color={i % 2 === 0 ? '#eaf7ff' : team.colors.glow}
          />
        </group>
      ))}
    </group>
  )
}

export function LedBoards({ team, progress }: { team: Franchise; progress: number }) {
  const boards = useMemo(() => Array.from({ length: 64 }, (_, i) => {
    const a = (i / 64) * Math.PI * 2
    return { pos: [Math.cos(a) * 25.4, 0.9, Math.sin(a) * 25.4] as [number, number, number], rot: -a + Math.PI / 2, alt: i % 5 === 0 }
  }), [])
  return (
    <group>
      {boards.map((b, i) => (
        <mesh key={i} position={b.pos} rotation={[0, b.rot, 0]}>
          <planeGeometry args={[2.45, 1.5]} />
          <meshBasicMaterial color={b.alt ? team.colors.secondary : team.colors.primary} transparent opacity={0.18 + progress * 0.72} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  )
}

export function Atmosphere({ progress, fireworks }: { progress: number; fireworks: boolean }) {
  const smokeRef = useRef<THREE.Points>(null)
  const particleRef = useRef<THREE.Points>(null)
  const burstRef = useRef<THREE.Points>(null)
  const glowTexture = useMemo(() => makeGlowTexture(), [])
  useEffect(() => () => glowTexture.dispose(), [glowTexture])

  const smoke = useMemo(() => {
    const count = 260
    const positions = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 8 + Math.random() * 26
      positions[i * 3] = Math.cos(a) * r
      positions[i * 3 + 1] = Math.random() * 8
      positions[i * 3 + 2] = Math.sin(a) * r
    }
    return positions
  }, [])
  const particles = useMemo(() => {
    const count = 420
    const positions = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 70
      positions[i * 3 + 1] = Math.random() * 26
      positions[i * 3 + 2] = (Math.random() - 0.5) * 70
    }
    return positions
  }, [])
  const burst = useMemo(() => {
    const count = 520
    const positions = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(2 * Math.random() - 1)
      const r = 0.3 + Math.random() * 0.7
      positions[i * 3] = Math.sin(phi) * Math.cos(theta) * r
      positions[i * 3 + 1] = Math.cos(phi) * r
      positions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r
    }
    return positions
  }, [])

  useFrame((state) => {
    const t = state.clock.elapsedTime
    if (smokeRef.current) {
      smokeRef.current.rotation.y = t * 0.014
      const arr = smokeRef.current.geometry.attributes.position.array as Float32Array
      for (let i = 1; i < arr.length; i += 3) {
        arr[i] += 0.006
        if (arr[i] > 11) arr[i] = 0
      }
      smokeRef.current.geometry.attributes.position.needsUpdate = true
    }
    if (particleRef.current) {
      particleRef.current.rotation.y = -t * 0.01
    }
    if (burstRef.current && fireworks) {
      const scale = 7 + ((t * 2.2) % 10)
      burstRef.current.scale.setScalar(scale)
      burstRef.current.position.y = 16 + ((t * 1.4) % 8)
      const material = burstRef.current.material as THREE.PointsMaterial
      material.opacity = Math.max(0, 1 - ((t * 0.55) % 1))
    }
  })

  const smokeOpacity = clamp((progress - 0.06) / 0.12) * 0.3
  return (
    <group>
      <points ref={smokeRef}>
        <bufferGeometry><bufferAttribute attach="attributes-position" args={[smoke, 3]} /></bufferGeometry>
        <pointsMaterial map={glowTexture} size={7} transparent opacity={smokeOpacity} depthWrite={false} color="#9fd6e6" blending={THREE.AdditiveBlending} />
      </points>
      <points ref={particleRef}>
        <bufferGeometry><bufferAttribute attach="attributes-position" args={[particles, 3]} /></bufferGeometry>
        <pointsMaterial map={glowTexture} size={0.34} transparent opacity={clamp((progress - 0.1) / 0.2) * 0.85} depthWrite={false} color="#fff3c4" blending={THREE.AdditiveBlending} />
      </points>
      {fireworks && (
        <points ref={burstRef} position={[0, 16, 0]}>
          <bufferGeometry><bufferAttribute attach="attributes-position" args={[burst, 3]} /></bufferGeometry>
          <pointsMaterial size={0.42} transparent opacity={0.9} depthWrite={false} color="#f5c451" blending={THREE.AdditiveBlending} />
        </points>
      )}
    </group>
  )
}

export function PlayerBillboards({ players, team, captainId, progress }: { players: Player[]; team: Franchise; captainId: string | null; progress: number }) {
  const { camera } = useThree()
  const groupRefs = useRef<Array<THREE.Group | null>>([])
  const materialRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([])
  const textures = useMemo(() => players.map((p) => makePortraitTexture(p, team, p.id === captainId)), [players, team, captainId])
  useEffect(() => () => textures.forEach((t) => t.dispose()), [textures])

  useFrame(() => {
    players.forEach((_, i) => {
      const g = groupRefs.current[i]
      if (!g) return
      const start = 0.415 + i * 0.0315
      const local = clamp((progress - start) / 0.03)
      const eased = easeOutBack(local)
      const slot = playerSlot(i, players.length)
      const lift = Math.sin(clamp(local * Math.PI)) * 0.85
      g.position.set(slot.x, slot.y + eased * 3.05 + lift, slot.z)
      g.lookAt(camera.position.x, g.position.y + 0.5, camera.position.z)
      g.rotation.z = (1 - eased) * (i % 2 === 0 ? -0.18 : 0.18)
      g.scale.setScalar(Math.max(0.0001, eased))
      g.visible = progress > start - 0.012
      const material = materialRefs.current[i]
      if (material) material.opacity = clamp(local * 2.2)
    })
  })

  return (
    <group>
      {players.map((player, i) => (
        <group key={player.id} ref={(el) => { groupRefs.current[i] = el }} visible={false}>
          <mesh position={[0, 0, -0.08]}>
            <planeGeometry args={[4.9, 6.9]} />
            <meshBasicMaterial color={team.colors.primary} transparent opacity={0.2} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
          <mesh>
            <planeGeometry args={[4.35, 6.12]} />
            <meshBasicMaterial
              ref={(el) => { materialRefs.current[i] = el }}
              map={textures[i]}
              transparent
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0, -3.25, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[1.75, 2.15, 48]} />
            <meshBasicMaterial color={team.colors.secondary} transparent opacity={0.42} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

export function HeroEffects({ team, players, progress, activeIndex, captainMoment }: { team: Franchise; players: Player[]; progress: number; activeIndex: number; captainMoment: boolean }) {
  const beamRef = useRef<THREE.Mesh>(null)
  const ringRef = useRef<THREE.Mesh>(null)
  const sparkRef = useRef<THREE.Points>(null)
  const flashRef = useRef<THREE.Sprite>(null)
  const glowTexture = useMemo(() => makeGlowTexture(), [])
  const sparkPositions = useMemo(() => {
    const count = 140
    const positions = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2
      const p = Math.acos(2 * Math.random() - 1)
      const r = 0.2 + Math.random() * 0.8
      positions[i * 3] = Math.sin(p) * Math.cos(a) * r
      positions[i * 3 + 1] = Math.cos(p) * r
      positions[i * 3 + 2] = Math.sin(p) * Math.sin(a) * r
    }
    return positions
  }, [])
  useEffect(() => () => glowTexture.dispose(), [glowTexture])

  useFrame((state) => {
    const count = Math.max(1, players.length)
    const slot = playerSlot(clamp(activeIndex, 0, count - 1), count)
    const since = progress - (0.415 + activeIndex * 0.0315)
    const entry = clamp(since / 0.045)
    const outro = clamp((0.82 - progress) / 0.07)
    const intensity = entry * outro
    const t = state.clock.elapsedTime

    if (beamRef.current) {
      beamRef.current.position.set(slot.x, 12.2, slot.z)
      beamRef.current.rotation.y = t * 0.16
      const pulse = 1 + Math.sin(t * 3.2) * 0.06
      beamRef.current.scale.set(pulse, 1, pulse)
      const material = beamRef.current.material as THREE.MeshBasicMaterial
      material.opacity = intensity * (0.18 + (captainMoment ? 0.12 : 0))
    }
    if (ringRef.current) {
      ringRef.current.position.set(slot.x, 0.12, slot.z)
      const wave = clamp(since / 0.55)
      ringRef.current.scale.setScalar(0.5 + wave * 4.2)
      const material = ringRef.current.material as THREE.MeshBasicMaterial
      material.opacity = intensity * (1 - wave) * 0.7
    }
    if (sparkRef.current) {
      sparkRef.current.position.set(slot.x, slot.y + 3.4, slot.z + 0.2)
      sparkRef.current.rotation.y = t * 0.55
      const burst = clamp(since / 0.38)
      sparkRef.current.scale.setScalar(0.8 + burst * 4.5)
      const material = sparkRef.current.material as THREE.PointsMaterial
      material.opacity = intensity * (1 - burst) * (captainMoment ? 1 : 0.7)
    }
    if (flashRef.current) {
      flashRef.current.position.set(slot.x, slot.y + 3.6, slot.z + 0.6)
      const pulse = Math.max(0, 1 - Math.abs(since - 0.02) / 0.085)
      const material = flashRef.current.material as THREE.SpriteMaterial
      material.opacity = pulse * outro * (captainMoment ? 0.95 : 0.5)
    }
  })

  return (
    <group>
      <mesh ref={beamRef}>
        <coneGeometry args={[3.4, 24, 40, 1, true]} />
        <meshBasicMaterial color={team.colors.glow} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.2, 1.5, 56]} />
        <meshBasicMaterial color={team.colors.secondary} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <points ref={sparkRef}>
        <bufferGeometry><bufferAttribute attach="attributes-position" args={[sparkPositions, 3]} /></bufferGeometry>
        <pointsMaterial map={glowTexture} size={0.45} transparent opacity={0} depthWrite={false} color={captainMoment ? '#fff0a8' : team.colors.glow} blending={THREE.AdditiveBlending} toneMapped={false} />
      </points>
      <sprite ref={flashRef} scale={[10, 10, 1]}>
        <spriteMaterial map={glowTexture} color="#ffffff" transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} />
      </sprite>
    </group>
  )
}

export function CameraRig({ progress, activeIndex, playerCount }: { progress: number; activeIndex: number; playerCount: number }) {
  const { camera } = useThree()
  const curve = useMemo(() => new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 46, 2),
    new THREE.Vector3(-26, 18, 26),
    new THREE.Vector3(0, 9, 36),
    new THREE.Vector3(22, 7, 22),
    new THREE.Vector3(0, 13, 30),
  ]), [])
  const target = useMemo(() => new THREE.Vector3(), [])
  useFrame((state) => {
    const p = clamp(progress)
    const desired = curve.getPoint(p)
    const look = new THREE.Vector3(0, p < 0.3 ? 0 : 2.4, p > 0.75 ? 0 : -1)
    let focus = 0

    if (p >= 0.415 && p < 0.82 && activeIndex >= 0) {
      const slot = playerSlot(activeIndex, Math.max(1, playerCount))
      const hero = new THREE.Vector3(slot.x * 0.42, 5.6 + Math.sin(state.clock.elapsedTime * 1.3) * 0.14, slot.z + 9.6)
      focus = clamp((p - 0.415) / 0.05) * clamp((0.82 - p) / 0.06)
      desired.lerp(hero, focus * 0.86)
      look.lerp(new THREE.Vector3(slot.x, slot.y + 3.0, slot.z), focus * 0.92)
    }

    camera.position.lerp(desired, 0.075)
    target.lerp(look, 0.08)
    camera.lookAt(target)
    const perspective = camera as THREE.PerspectiveCamera
    perspective.fov = 52 - p * 6 - focus * 4
    perspective.updateProjectionMatrix()
  })
  return null
}
