import { useEffect, useMemo, useState } from 'react'
import { zoekPlaats } from './data/regios'
import { andereWinkels, herkenAndere, teltMee } from './lib/andere'
import { kiesWinkel, ontleedBon, type TekstRegel } from './lib/bonlezer'
import { bewaarBonnen, laadBonnen, maandVan, vandaag, type Bon, type BonRegel, type BonWinkel } from './lib/bonnen'
import { conceptVanBon, conceptVanLezing, leegConcept, type Concept } from './lib/concept'
import { bewaarInhouden, laadInhouden } from './lib/inhouden'
import { bewaar, laad, zonderPlaatsen, type Instellingen } from './lib/opslag'
import { usePromos } from './lib/usePromos'
import { adres, ga, useRoute } from './lib/route'
import type { Inhouden } from './lib/tips'
import { zetBezig } from './lib/vernieuwen'
import { haalWinkels, type Winkel } from './lib/winkels'
import { Menu, type Tab } from './onderdelen/Menu'
import { Besparen } from './schermen/Besparen'
import { BonDetail } from './schermen/BonDetail'
import { Controle } from './schermen/Controle'
import { KiesWinkels } from './schermen/KiesWinkels'
import { MijnWinkels } from './schermen/MijnWinkels'
import { Plaatsen } from './schermen/Plaatsen'
import { Promos } from './schermen/Promos'
import { Scannen } from './schermen/Scannen'
import { Uitgaven } from './schermen/Uitgaven'
import { WinkelBonnen } from './schermen/WinkelBonnen'

function useWinkels(plaatsIds: string[]) {
  const [winkels, setWinkels] = useState<Winkel[]>([])
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState<string | null>(null)
  const [poging, setPoging] = useState(0)
  const sleutel = plaatsIds.join(',')

  useEffect(() => {
    const plaatsen = sleutel.split(',').map(zoekPlaats).filter((p) => p !== undefined)
    if (plaatsen.length === 0) {
      setWinkels([])
      return
    }
    const ac = new AbortController()
    setBezig(true)
    setFout(null)
    haalWinkels(plaatsen, ac.signal)
      .then((w) => !ac.signal.aborted && setWinkels(w))
      .catch((e: unknown) => {
        if (!ac.signal.aborted) setFout(e instanceof Error ? e.message : 'Er ging iets mis')
      })
      .finally(() => !ac.signal.aborted && setBezig(false))
    return () => ac.abort()
  }, [sleutel, poging])

  return { winkels, bezig, fout, opnieuw: () => setPoging((p) => p + 1) }
}

export default function App() {
  const [instellingen, setInstellingen] = useState<Instellingen>(() => laad())
  const [bonnen, setBonnen] = useState<Bon[]>(() => laadBonnen())
  /** bonnen die nog nagekeken moeten worden; de eerste staat op het scherm */
  const [wachtrij, setWachtrij] = useState<Concept[]>([])
  const [mislukt, setMislukt] = useState<string[]>([])
  const [opslagFout, setOpslagFout] = useState(false)
  const [scherm, deel] = useRoute()
  const concept = wachtrij.at(0)
  const { winkels, bezig, fout, opnieuw } = useWinkels(instellingen.plaatsIds)

  useEffect(() => bewaar(instellingen), [instellingen])
  useEffect(() => zetBezig('nakijken', wachtrij.length > 0), [wachtrij.length])
  // Accolades nodig: nieuwe browsers geven een Promise terug en React ziet die als opruimfunctie.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [scherm, deel, concept?.id])

  const wijzig = (nieuw: Partial<Instellingen>) => setInstellingen((i) => ({ ...i, ...nieuw }))
  const eigenIds = useMemo(
    () => [instellingen.hoofdWinkelId, ...instellingen.extraWinkelIds].filter((x) => x !== null),
    [instellingen.hoofdWinkelId, instellingen.extraWinkelIds],
  )

  const eigenKetens = useMemo(
    () => [...new Set(winkels.filter((w) => eigenIds.includes(w.id)).map((w) => w.keten ?? w.naam))],
    [winkels, eigenIds],
  )

  const nu = vandaag()
  const [inhouden, setInhouden] = useState(laadInhouden)
  const zetInhouden = (i: Inhouden) => {
    setInhouden(i)
    bewaarInhouden(i)
  }
  const { meetellen } = instellingen
  const spaarBonnen = useMemo(() => bonnen.filter((b) => teltMee(b.winkel.id, meetellen)), [bonnen, meetellen])
  const promos = usePromos(spaarBonnen, inhouden, eigenKetens, nu)

  const winkelScherm = (knop: string, klaar: () => void, terug: () => void) => (
    <KiesWinkels
      winkels={winkels}
      bezig={bezig}
      fout={fout}
      hoofdWinkelId={instellingen.hoofdWinkelId}
      extraWinkelIds={instellingen.extraWinkelIds}
      knop={knop}
      opKlaar={(keuze) => {
        wijzig(keuze)
        klaar()
      }}
      opTerug={terug}
      opOpnieuw={opnieuw}
    />
  )

  // Eerste keer: plaats en winkels kiezen. Daarna komt dit nooit meer vanzelf terug.
  if (instellingen.plaatsIds.length === 0) {
    return <Plaatsen gekozen={[]} knop="Verder" opKlaar={(plaatsIds) => wijzig({ plaatsIds })} />
  }
  if (instellingen.hoofdWinkelId === null) {
    return winkelScherm('Klaar', () => ga(adres('uitgaven'), true), () => wijzig({ plaatsIds: [] }))
  }

  /** Geeft false (en toont een melding) als het toestel niets meer kan bewaren. */
  const zetBonnen = (nieuw: Bon[]): boolean => {
    try {
      bewaarBonnen(nieuw)
    } catch {
      setOpslagFout(true)
      return false
    }
    setOpslagFout(false)
    setBonnen(nieuw)
    return true
  }

  /** Zet bonnen vooraan in de rij, zodat ze meteen op het scherm komen. */
  const controleer = (nieuw: Concept[], nietGelezen: string[] = []) => {
    setOpslagFout(false)
    setMislukt(nietGelezen)
    // Zelf invullen of aanpassen is af te breken door terug te gaan; alleen gelezen bonnen blijven wachten.
    setWachtrij((rij) => [...nieuw, ...rij.filter((c) => c.bron === 'gelezen')])
    ga(adres('controle'))
  }

  /** Haalt de huidige bon uit de rij en gaat naar de volgende, of naar `klaar` als dit de laatste was. */
  const volgende = (klaar: string) => {
    setOpslagFout(false)
    setMislukt([])
    setWachtrij((rij) => rij.slice(1))
    if (concept?.bron !== 'gelezen' || wachtrij.length === 1) ga(klaar, true)
  }

  const opGelezen = (teksten: TekstRegel[][], nietGelezen: string[]) => {
    const nieuw = teksten.map((tekst) => conceptVanLezing(ontleedBon(tekst), tekst.map((t) => t.tekst).join('\n'), nu))
    controleer(nieuw, nietGelezen)
  }

  const bewaarBon = (winkel: BonWinkel, datum: string, regels: BonRegel[], telt: boolean) => {
    const { id, naam, keten, adres: straat } = winkel
    const bon: Bon = { id: concept?.bonId ?? crypto.randomUUID(), winkel: { id, naam, keten, adres: straat }, datum, regels }
    if (!zetBonnen([...bonnen.filter((b) => b.id !== bon.id), bon])) return
    if (telt !== teltMee(id, meetellen)) wijzig({ meetellen: { ...meetellen, [id]: telt } })
    // Vraag de browser om de bonnen niet op te ruimen als het toestel vol raakt.
    void navigator.storage?.persist?.()
    volgende(adres('bon', bon.id))
  }

  if (scherm === 'plaatsen') {
    return (
      <Plaatsen
        gekozen={instellingen.plaatsIds}
        knop="Opslaan"
        opKlaar={(plaatsIds) => {
          setInstellingen((i) => zonderPlaatsen({ ...i, plaatsIds }, winkels))
          ga(adres('winkels'), true)
        }}
        opAnnuleer={() => ga(adres('winkels'), true)}
      />
    )
  }
  if (scherm === 'kies') {
    const klaar = () => ga(adres('winkels'), true)
    return winkelScherm('Opslaan', klaar, klaar)
  }
  if (scherm === 'controle' && concept) {
    const eigenEerst = winkels.toSorted((a, b) => Number(eigenIds.includes(b.id)) - Number(eigenIds.includes(a.id)))
    const { winkel, bonId, bron, herken } = concept
    const eerder = andereWinkels(bonnen)
    const herkend = herken && !herken.keten ? herkenAndere(herken.tekst, eerder) : null
    const voorstel = herkend?.id ?? (herken ? (kiesWinkel(herken.tekst, herken.keten, winkels, eigenIds)?.id ?? '') : concept.winkelId)
    const keuzes: BonWinkel[] = [...eigenEerst, ...eerder]
    for (const w of [winkel, herkend]) if (w && !keuzes.some((k) => k.id === w.id)) keuzes.unshift(w)
    return (
      <Controle
        key={concept.id}
        concept={concept}
        bonnen={bonnen}
        hierna={wachtrij.length - 1}
        mislukt={mislukt}
        winkels={keuzes}
        voorstel={voorstel}
        meetellen={meetellen}
        vandaag={nu}
        opslagFout={opslagFout}
        opTerug={() => volgende(bron === 'bewaard' && bonId ? adres('bon', bonId) : adres('scan'))}
        opBewaar={bewaarBon}
      />
    )
  }

  let inhoud
  let tab: Tab = 'uitgaven'
  const bon = scherm === 'bon' ? bonnen.find((b) => b.id === deel) : undefined
  const vanWinkel = scherm === 'winkel' ? bonnen.filter((b) => b.winkel.id === deel) : []

  if (scherm === 'scan' || scherm === 'controle') {
    tab = 'scan'
    inhoud = (
      <Scannen
        wachtend={wachtrij.filter((c) => c.bron === 'gelezen').length}
        opGelezen={opGelezen}
        opZelf={() => controleer([leegConcept(instellingen.hoofdWinkelId ?? '', nu)])}
      />
    )
  } else if (scherm === 'besparen') {
    tab = 'besparen'
    inhoud = <Besparen bonnen={spaarBonnen} inhouden={inhouden} opInhouden={zetInhouden} ketens={eigenKetens} vandaag={nu} />
  } else if (scherm === 'promos') {
    tab = 'promos'
    const buurt = [...new Set(winkels.flatMap((w) => w.keten ?? []))].filter((k) => !eigenKetens.includes(k))
    inhoud = <Promos staat={promos} ketens={eigenKetens} buurt={buurt} vandaag={nu} heeftBonnen={spaarBonnen.length > 0} />
  } else if (scherm === 'winkels') {
    tab = 'winkels'
    inhoud = <MijnWinkels instellingen={instellingen} winkels={winkels} bezig={bezig} fout={fout} />
  } else if (bon) {
    inhoud = (
      <BonDetail
        key={bon.id}
        bon={bon}
        opAanpassen={() => controleer([conceptVanBon(bon)])}
        opVerwijderen={() => {
          const over = bonnen.filter((b) => b.id !== bon.id)
          if (!zetBonnen(over)) return
          ga(over.some((b) => b.winkel.id === bon.winkel.id) ? adres('winkel', bon.winkel.id) : adres('uitgaven'), true)
        }}
      />
    )
  } else if (vanWinkel.length > 0) {
    inhoud = <WinkelBonnen bonnen={vanWinkel} meetellen={teltMee(vanWinkel[0].winkel.id, meetellen)} opMeetellen={(aan) => wijzig({ meetellen: { ...meetellen, [vanWinkel[0].winkel.id]: aan } })} />
  } else {
    const dezeMaand = maandVan(nu)
    // Een jaar (2026) of een maand (2026-12); zonder keuze altijd de huidige maand.
    const periode = scherm === 'uitgaven' && deel && /^\d{4}(-(0[1-9]|1[0-2]))?$/.test(deel) && deel <= dezeMaand ? deel : dezeMaand
    inhoud = <Uitgaven bonnen={bonnen} periode={periode} dezeMaand={dezeMaand} isBoodschap={(id) => teltMee(id, meetellen)} opPeriode={(p) => ga(adres('uitgaven', p), true)} />
  }

  return (
    <div className="metmenu">
      {inhoud}
      <Menu actief={tab} promos={promos.tips?.length ?? 0} />
    </div>
  )
}
