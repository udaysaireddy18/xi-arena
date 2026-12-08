import { useMemo, useState } from 'react'
import { Gavel, Users } from 'lucide-react'
import type { CSSProperties } from 'react'
import { Breadcrumb } from '../components/Navigation'
import { SectionHeader } from '../components/ui'
import { AuctionRoom } from '../components/AuctionRoom'
import { MultiplayerAuction } from '../components/MultiplayerAuction'
import { cx } from '../lib/utils'

type AuctionMode = 'friends' | 'solo'

export function AuctionArena() {
  const initialRoomCode = useMemo(() => {
    const match = window.location.hash.match(/^#room=([A-Z2-9]{6})$/i)
    return match ? match[1].toUpperCase() : ''
  }, [])
  const [mode, setMode] = useState<AuctionMode>('friends')

  return (
    <div
      className="mx-auto max-w-[1500px] px-4 pb-20 pt-8 sm:px-6"
      style={{ '--team': '#35e6ff', '--team-2': '#f5c451' } as CSSProperties}
    >
      <Breadcrumb current="Auction" />
      <SectionHeader
        eyebrow="Multiplayer auction"
        title="The auction arena"
        right={<span className="chip"><Users size={11} /> 2–10 teams · room codes</span>}
      />

      <div className="glass mb-5 grid gap-2 rounded-2xl p-2 sm:grid-cols-2">
        <button
          className={cx('btn justify-start', mode === 'friends' && 'btn-primary')}
          onClick={() => setMode('friends')}
        >
          <Users size={15} />
          <span className="text-left">
            <span className="block text-[12px] font-bold">Play with friends</span>
            <span className="block text-[9px] font-normal opacity-70">Live room code · different devices</span>
          </span>
        </button>
        <button
          className={cx('btn justify-start', mode === 'solo' && 'btn-primary')}
          onClick={() => setMode('solo')}
        >
          <Gavel size={15} />
          <span className="text-left">
            <span className="block text-[12px] font-bold">Solo vs AI</span>
            <span className="block text-[9px] font-normal opacity-70">Up to 10 teams · no room needed</span>
          </span>
        </button>
      </div>

      {mode === 'friends' ? <MultiplayerAuction initialRoomCode={initialRoomCode} /> : <AuctionRoom />}

      <p className="mono mt-5 text-[9px] leading-relaxed text-slate-600">
        Switching between friends and solo closes any room you are hosting. Mega and Mini use the bundled IPL 2025 dataset. Mini Auction 2026 uses the published IPL 2027 retention lists and the 282-player auction shortlist, with source labels shown in the room. Lot prices are capped at ₹2.00 Cr and every bid resets the lot clock. Not the official IPL auction.
      </p>
    </div>
  )
}
