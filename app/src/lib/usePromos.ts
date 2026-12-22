import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Bon } from './bonnen'
import { haalPrijslijst, MET_PRIJSLIJST, NEDERLANDS } from './prijslijst'
import { geldigePromos, promoAfwijzen, promoSleutel, vaakGekocht, zoekPromos, type Promo, type PromoBestand, type PromoTip } from './promos'
import { bewaarAfgewezen, laadAfgewezen, maakCatalogus, type Aankoop, type Inhouden } from './tips'
import { haalGegevens } from './toestel'
import { geefDoor, meldGezien } from './wacht'

const SLEUTEL = 'winkelwijs.vaak.v2'

interface Vaak {
  /** verandert als de bonnen veranderen, en elke dag: dan zijn er nieuwe prijzen */
  van: string
  aankopen: Aankoop[]
}

/** Vergelijken met de volledige prijslijsten duurt even, dus dat doen we alleen als er iets veranderd is. */
async function haalVaak(bonnen: Bon[], inhouden: Inhouden, van: string, signaal: AbortSignal): Promise<Aankoop[]> {
  try {
    const bewaard = JSON.parse(localStorage.getItem(SLEUTEL) ?? 'null') as Vaak | null
    if (bewaard?.van === van) return bewaard.aankopen
  } catch {
    // opnieuw berekenen
  }
  // Zonder prijslijst weten we nog niet wat vaak gekocht is: een naam kan op elke foto anders gelezen zijn.
  const keren = new Map<string, number>()
  for (const b of bonnen) if (b.winkel.keten) keren.set(b.winkel.keten, (keren.get(b.winkel.keten) ?? 0) + 1)
  const ketens = [...keren].filter(([k, n]) => k in MET_PRIJSLIJST && !NEDERLANDS.has(k) && (n > 1 || keren.size > 1)).map(([k]) => k)
  const lijsten = await Promise.allSettled(ketens.map((k) => haalPrijslijst(k, signaal)))
  const aankopen = vaakGekocht(bonnen, maakCatalogus(lijsten.flatMap((l) => (l.status === 'fulfilled' ? [l.value] : []))), inhouden)
  if (lijsten.every((l) => l.status === 'fulfilled') && !signaal.aborted) {
    try {
      localStorage.setItem(SLEUTEL, JSON.stringify({ van, aankopen } satisfies Vaak))
    } catch {
      // Opslag vol: de volgende keer opnieuw.
    }
  }
  return aankopen
}

export interface PromoStaat {
  /** null zolang we laden */
  tips: PromoTip[] | null
  mislukt: boolean
  bijgewerkt: Record<string, string>
  wegGehaald: boolean
  weg: (aankoop: Aankoop, promo: Promo) => void
  zetTerug: () => void
  /** Wat op het scherm stond, hoeft de telefoon niet meer te melden. */
  gezien: () => void
}

/** Promoties op wat het gezin vaak koopt. */
export function usePromos(bonnen: Bon[], inhouden: Inhouden, ketens: string[], vandaag: string): PromoStaat {
  const [bestand, setBestand] = useState<PromoBestand | null>(null)
  const [mislukt, setMislukt] = useState(false)
  const [vaak, setVaak] = useState<Aankoop[] | null>(null)
  const [afgewezen, setAfgewezen] = useState(laadAfgewezen)

  useEffect(() => {
    const ac = new AbortController()
    haalGegevens('/data/promos.json', { signal: ac.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        const gelezen = (await r.json()) as PromoBestand
        if (ac.signal.aborted) return
        setBestand(gelezen)
        setMislukt(false)
      })
      .catch(() => !ac.signal.aborted && setMislukt(true))
    return () => ac.abort()
  }, [vandaag])

  useEffect(() => {
    const ac = new AbortController()
    const van = `${vandaag}|${JSON.stringify(inhouden)}|${bonnen.map((b) => `${b.id}:${b.datum}:${b.winkel.id}:${b.regels.map((r) => `${r.nr ?? ''}${r.naam}${r.aantal}${r.prijs}`).join()}`).join('|')}`
    // Even wachten tot het eerste scherm er staat.
    const t = setTimeout(() => void haalVaak(bonnen, inhouden, kort(van), ac.signal).then((v) => !ac.signal.aborted && setVaak(v)), 300)
    return () => {
      clearTimeout(t)
      ac.abort()
    }
  }, [bonnen, inhouden, vandaag])

  useEffect(() => {
    // Zonder ketens zijn de winkels nog aan het laden.
    if (vaak && ketens.length > 0) void geefDoor({ vaak, ketens, afgewezen: [...afgewezen] })
  }, [vaak, ketens, afgewezen])

  const tips = useMemo(
    () => (bestand && vaak ? zoekPromos(vaak, geldigePromos(bestand, vandaag), ketens, afgewezen, vandaag) : null),
    [bestand, vaak, ketens, afgewezen, vandaag],
  )
  const bijgewerkt = useMemo(() => Object.fromEntries(Object.entries(bestand?.winkels ?? {}).map(([k, w]) => [k, w.bijgewerkt])), [bestand])
  const gezien = useCallback(() => {
    if (tips) void meldGezien(tips.flatMap((t) => t.promos.filter((x) => (x.promo.begin ?? '') <= vandaag).map((x) => promoSleutel(x.promo))))
  }, [tips, vandaag])

  // Besparen bewaart zijn keuzes op dezelfde plaats, dus altijd vertrekken van wat er nu staat.
  const zet = (verander: (a: Set<string>) => void) => {
    const nieuw = laadAfgewezen()
    verander(nieuw)
    bewaarAfgewezen(nieuw)
    setAfgewezen(nieuw)
  }
  return {
    tips, mislukt, bijgewerkt, gezien,
    wegGehaald: afgewezen.size > 0,
    weg: (aankoop, promo) => zet((a) => a.add(promoAfwijzen(aankoop, promo))),
    zetTerug: () => zet((a) => a.clear()),
  }
}

/** Korte vingerafdruk van een lange tekst. */
function kort(s: string): string {
  let h = 5381
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0
  return `${s.length}-${h.toString(36)}`
}
