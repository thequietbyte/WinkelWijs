import type { CSSProperties } from 'react'
import type { BonWinkel } from './bonnen'

export interface Kleur {
  kleur: string
  diep: string
  tint: string
  licht: string
}

const PALET = {
  oranje: { kleur: '#f07a35', diep: '#b8480f', tint: '#fde3d2', licht: '#f6ab7f' },
  blauw: { kleur: '#3e8edb', diep: '#1f609f', tint: '#d9eafa', licht: '#8dbdeb' },
  paars: { kleur: '#7a5cc4', diep: '#4b2f86', tint: '#e6dff7', licht: '#ab97de' },
  roze: { kleur: '#e0567c', diep: '#a82a50', tint: '#fbdde6', licht: '#f09db4' },
  teal: { kleur: '#2aa3a0', diep: '#0f6765', tint: '#d3efee', licht: '#7fcac8' },
  geel: { kleur: '#e0a810', diep: '#7a5700', tint: '#fbeec4', licht: '#eccb6a' },
} satisfies Record<string, Kleur>

const PER_KETEN: Record<string, keyof typeof PALET> = {
  Colruyt: 'oranje',
  'Albert Heijn': 'blauw',
  Aldi: 'paars',
  Delhaize: 'roze',
  Lidl: 'teal',
  Jumbo: 'geel',
  Okay: 'geel',
  Spar: 'roze',
  Carrefour: 'blauw',
}

/** Elke winkel krijgt overal in de app dezelfde kleur. */
export function winkelKleur(w: Pick<BonWinkel, 'id' | 'keten'>): Kleur {
  const vast = w.keten ? PER_KETEN[w.keten] : undefined
  if (vast) return PALET[vast]
  const kleuren = Object.values(PALET)
  const som = [...(w.keten ?? w.id)].reduce((s, c) => s + c.charCodeAt(0), 0)
  return kleuren[som % kleuren.length]
}

export function kleurStijl(k: Kleur): CSSProperties {
  return { '--kleur': k.kleur, '--diep': k.diep, '--tint': k.tint, '--licht': k.licht } as CSSProperties
}
