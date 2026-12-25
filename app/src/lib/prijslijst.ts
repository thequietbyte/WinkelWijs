// Prijslijsten van winkels: scripts/prijzen-ophalen.ts maakt ze, het scherm Besparen gebruikt ze.

import { haalGegevens } from './toestel.ts'

/** 'verpakking': de bon zegt niet hoeveel erin zit, dus alleen te vergelijken met hetzelfde artikel op een andere bon */
export type Maat = 'kg' | 'l' | 'stuk' | 'verpakking'

export interface Product {
  id: string
  merk: string
  /** zonder merk */
  naam: string
  inhoud: string
  /** soort product volgens de winkel */
  groep: string
  prijs: number
  per: { prijs: number; maat: Maat }
  /** het stuk van het fotoadres dat per product verschilt, zie `fotoAdres` */
  foto?: string
  /** prijs per verpakking als je er minstens `aantal` neemt */
  vanaf?: { aantal: number; prijs: number }
}

type Rij = [id: string, merk: string, naam: string, inhoud: string, groep: number, prijs: number, perPrijs: number, maat: Maat, foto?: string, vanafAantal?: number, vanafPrijs?: number]

/** Zoals bewaard in public/data/prijzen-<keten>.json: rijen in plaats van objecten, want het zijn er duizenden. */
export interface Bestand {
  keten: string
  bijgewerkt: string
  groepen: string[]
  producten: Rij[]
}

export interface Prijslijst {
  keten: string
  bijgewerkt: string
  producten: Product[]
}

/** Winkels waarvan we een prijslijst hebben. */
export const MET_PRIJSLIJST: Record<string, string> = { Aldi: 'aldi', Colruyt: 'colruyt', 'Albert Heijn': 'ah', Jumbo: 'jumbo' }

/** Van deze winkels hebben we alleen Nederlandse prijzen. In België kunnen ze hoger of lager zijn, dus ze geven enkel een hint. */
export const NEDERLANDS = new Set(['Albert Heijn', 'Jumbo'])

/** Foto op de site van de winkel zelf. Van Albert Heijn en Jumbo hebben we er geen. */
export function fotoAdres(keten: string, { foto }: Pick<Product, 'foto'>): string | null {
  if (!foto) return null
  if (keten === 'Colruyt') return `https://static.colruytgroup.com/images/200x200/std.lang.all/${foto}.jpg`
  if (keten === 'Aldi') return `https://s7g10.scene7.com/is/image/aldinord/${foto}?wid=200&fmt=webp-alpha`
  if (keten === 'Lidl') return foto
  return null
}

/** Pagina van het product op de site van de winkel. */
export function productAdres(keten: string, { id }: Pick<Product, 'id'>): string | null {
  if (id.startsWith('bon:')) return null
  if (keten === 'Colruyt') return `https://www.colruyt.be/nl/producten/${id}`
  if (keten === 'Aldi') return `https://www.aldi.be${id}`
  if (keten === 'Lidl') return `https://www.lidl.be${id}`
  if (keten === 'Albert Heijn') return `https://www.ah.be/producten/product/${id}`
  // De promoties van Jumbo komen uit de folder: die artikelen hebben geen eigen pagina.
  if (keten === 'Jumbo' && id.includes('-')) return `https://www.jumbo.com/producten/${id}`
  return null
}

/** Merk, naam en inhoud, zonder iets twee keer te zeggen. */
export const productNaam = ({ merk, naam, inhoud }: Pick<Product, 'merk' | 'naam' | 'inhoud'>) => {
  const metMerk = merk && !naam.toLowerCase().startsWith(merk.toLowerCase()) ? `${merk} ${naam}` : naam
  // Aldi vermeldt de inhoud apart, soms ook al in de naam.
  return inhoud && !metMerk.includes(inhoud) ? `${metMerk}, ${inhoud}` : metMerk
}

export function pakIn({ keten, bijgewerkt, producten }: Prijslijst): string {
  const groepen = [...new Set(producten.map((p) => p.groep))].sort()
  const rijen = producten
    .toSorted((a, b) => (a.id < b.id ? -1 : 1))
    .map((p): Rij => {
      const rij: Rij = [p.id, p.merk, p.naam, p.inhoud, groepen.indexOf(p.groep), p.prijs, p.per.prijs, p.per.maat]
      if (p.foto || p.vanaf) rij.push(p.foto ?? '')
      if (p.vanaf) rij.push(p.vanaf.aantal, p.vanaf.prijs)
      return rij
    })
  return `{"keten":${JSON.stringify(keten)},"bijgewerkt":${JSON.stringify(bijgewerkt)},"groepen":${JSON.stringify(groepen)},"producten":[\n${rijen
    .map((r) => JSON.stringify(r))
    .join(',\n')}\n]}\n`
}

export function pakUit({ keten, bijgewerkt, groepen, producten }: Bestand): Prijslijst {
  return {
    keten,
    bijgewerkt,
    producten: producten.map(([id, merk, naam, inhoud, g, prijs, perPrijs, maat, foto, vanafAantal, vanafPrijs]) => ({
      id, merk, naam, inhoud, groep: groepen[g], prijs, per: { prijs: perPrijs, maat }, ...(foto && { foto }),
      ...(vanafAantal && vanafPrijs && { vanaf: { aantal: vanafAantal, prijs: vanafPrijs } }),
    })),
  }
}

export async function haalPrijslijst(keten: string, signaal?: AbortSignal): Promise<Prijslijst> {
  const r = await haalGegevens(`/data/prijzen-${MET_PRIJSLIJST[keten]}.json`, { signal: signaal })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return pakUit((await r.json()) as Bestand)
}
