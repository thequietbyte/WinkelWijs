// Prijslijsten van winkels: scripts/prijzen-ophalen.ts maakt ze, het scherm Besparen gebruikt ze.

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
}

type Rij = [id: string, merk: string, naam: string, inhoud: string, groep: number, prijs: number, perPrijs: number, maat: Maat]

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
export const MET_PRIJSLIJST: Record<string, string> = { Aldi: 'aldi', Colruyt: 'colruyt', 'Albert Heijn': 'ah' }

/** Van deze winkels hebben we alleen Nederlandse prijzen. In België kunnen ze hoger of lager zijn, dus ze geven enkel een hint. */
export const NEDERLANDS = new Set(['Albert Heijn'])

export function pakIn({ keten, bijgewerkt, producten }: Prijslijst): string {
  const groepen = [...new Set(producten.map((p) => p.groep))].sort()
  const rijen = producten
    .toSorted((a, b) => (a.id < b.id ? -1 : 1))
    .map((p): Rij => [p.id, p.merk, p.naam, p.inhoud, groepen.indexOf(p.groep), p.prijs, p.per.prijs, p.per.maat])
  return `{"keten":${JSON.stringify(keten)},"bijgewerkt":${JSON.stringify(bijgewerkt)},"groepen":${JSON.stringify(groepen)},"producten":[\n${rijen
    .map((r) => JSON.stringify(r))
    .join(',\n')}\n]}\n`
}

export function pakUit({ keten, bijgewerkt, groepen, producten }: Bestand): Prijslijst {
  return {
    keten,
    bijgewerkt,
    producten: producten.map(([id, merk, naam, inhoud, g, prijs, perPrijs, maat]) => ({
      id, merk, naam, inhoud, groep: groepen[g], prijs, per: { prijs: perPrijs, maat },
    })),
  }
}

export async function haalPrijslijst(keten: string, signaal?: AbortSignal): Promise<Prijslijst> {
  const r = await fetch(`/data/prijzen-${MET_PRIJSLIJST[keten]}.json`, { signal: signaal })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return pakUit((await r.json()) as Bestand)
}
