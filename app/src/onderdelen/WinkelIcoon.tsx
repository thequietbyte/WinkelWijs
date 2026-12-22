import type { BonWinkel } from '../lib/bonnen'
import { winkelKleur } from '../lib/kleuren'

/** Klein winkeltje met luifel in de kleur van de winkel. */
export function WinkelIcoon({ winkel, maat = 48 }: { winkel: Pick<BonWinkel, 'id' | 'keten'>; maat?: number }) {
  const { kleur, diep, tint } = winkelKleur(winkel)
  return (
    <svg className="icoon" aria-hidden="true" width={maat} height={maat} viewBox="0 0 48 48">
      <rect width="48" height="48" rx="14" fill={tint} />
      <rect x="10" y="18" width="28" height="21" rx="2" fill="#fff" />
      <rect x="27" y="27" width="7" height="12" fill={diep} />
      <rect x="14" y="27" width="9" height="7" rx="1" fill={tint} />
      <path d="M8 10h32v11a4 4 0 0 1-8 0 4 4 0 0 1-8 0 4 4 0 0 1-8 0 4 4 0 0 1-8 0z" fill={kleur} />
      <path d="M16 10h8v11a4 4 0 0 1-8 0zM32 10h8v11a4 4 0 0 1-8 0z" fill="#fff" fillOpacity=".55" />
    </svg>
  )
}
