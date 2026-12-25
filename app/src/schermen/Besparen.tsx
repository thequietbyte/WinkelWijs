import { useEffect, useMemo, useState } from 'react'
import { euro, rond } from '../lib/bedrag'
import type { Bon } from '../lib/bonnen'
import { haalPrijslijst, MET_PRIJSLIJST, NEDERLANDS, productAdres, productNaam, type Maat, type Prijslijst } from '../lib/prijslijst'
import { zonderInhoud } from '../lib/inhouden'
import { adres } from '../lib/route'
import { bewaarAfgewezen, laadAfgewezen, laatsteAankopen, maakCatalogus, optieSleutel, perMaandGekocht, voordeel, voordeelPerMaand, zoekTips, type Aanbod, type Inhouden, type Optie, type Tip } from '../lib/tips'
import { Foto, ProductLink } from '../onderdelen/Artikel'
import { Kruis } from '../onderdelen/Iconen'
import { InhoudVraag } from '../onderdelen/InhoudVraag'
import { Kop } from '../onderdelen/Kop'

const dag = (datum: string) => new Date(datum).toLocaleDateString('nl-BE', { day: 'numeric', month: 'long' })
const perMaat = (p: { prijs: number; maat: Maat }) => (p.maat === 'verpakking' ? euro(p.prijs) : `${euro(p.prijs)} per ${p.maat}`)

/** Iets dat je maar één keer kocht, verdwijnt na een half jaar uit de tips. */
const EENMALIG_DAGEN = 182
/** Zoveel vragen over de inhoud tonen we tegelijk. */
const MAX_VRAGEN = 3

/** De prijs die geldt vanaf een aantal, of null als de gewone prijs geldt. */
const vanafAantal = (a: Aanbod) => (a.vanaf && a.vanaf.prijs === a.prijs ? a.vanaf.aantal : null)
const SOORT: Record<Optie['soort'], string> = {
  zelfde: 'Zelfde artikel', verpakking: 'Zelfde artikel, andere verpakking', variant: 'Zelfde merk, soort kan verschillen', meer: 'Zelfde artikel, meer tegelijk', merk: 'Ander merk', type: 'Ander type',
}

/** De site van Jumbo toont alleen Nederlandse prijzen, dus die link dient om het artikel te herkennen. */
const HINT_LINK: Record<string, string> = { 'Albert Heijn': 'Prijs bekijken op ah.be', Jumbo: 'Artikel bekijken op jumbo.com' }

/** Eén artikel dat je koopt, met daaronder hetzelfde artikel elders en een vervanger. */
function TipKaart({ tip: { aankoop, opties }, maandelijks, weg }: { tip: Tip; maandelijks: number | null; weg: (aanbod: Aanbod) => void }) {
  return (
    <section className="kaart tipkaart">
      <div className="gekocht">
        {aankoop.product && <Foto keten={aankoop.keten} product={aankoop.product} />}
        <div>
          <h2>{aankoop.product ? <ProductLink keten={aankoop.keten} product={aankoop.product} naam={aankoop.naam} /> : aankoop.naam}</h2>
          <p className="sub">
            {aankoop.product ? `Nu ${perMaat(aankoop.per)} bij ${aankoop.winkelNaam}` : `${perMaat(aankoop.per)} bij ${aankoop.winkelNaam} op ${dag(aankoop.datum)}`}
          </p>
          {maandelijks !== null && <p className="sub">Koop je vaak: tot <strong>{euro(maandelijks)} minder per maand</strong></p>}
        </div>
      </div>
      <ul>
        {opties.map(({ aanbod, soort, minder }) => (
          <li key={`${aanbod.keten}:${aanbod.id}`} className="optie">
            <Foto keten={aanbod.keten} product={aanbod} />
            <span className="naam">
              <small className="soort">{SOORT[soort]}</small>
              <strong><ProductLink keten={aanbod.keten} product={aanbod} naam={productNaam(aanbod)} /></strong>
              {minder === null ? (
                <span className="optieprijs">
                  <small>Misschien goedkoper bij {aanbod.keten}. We kennen alleen de Nederlandse prijs.</small>
                  <a className="controleer" href={productAdres(aanbod.keten, aanbod) ?? undefined} target="_blank" rel="noreferrer">
                    {HINT_LINK[aanbod.keten]}
                  </a>
                </span>
              ) : (
                <span className="optieprijs">
                  <small>
                    {soort === 'meer' && aankoop.product
                      ? `Neem er ${aanbod.vanaf?.aantal}: ${euro(aanbod.prijs)} per stuk in plaats van ${euro(aankoop.product.prijs)}`
                      : `${aanbod.keten}, ${euro(aanbod.prijs)}${vanafAantal(aanbod) ? ` vanaf ${vanafAantal(aanbod)} stuks` : ''}`}
                    {aanbod.per.maat !== 'verpakking' && ` (${perMaat(aanbod.per)})`}
                    {aanbod.bonDatum && `, je bon van ${dag(aanbod.bonDatum)}`}
                  </small>
                  <span className="winst">{euro(minder)} minder</span>
                </span>
              )}
            </span>
            <button className="kaal" aria-label={`${productNaam(aanbod)} weghalen, past niet`} onClick={() => weg(aanbod)}>
              <Kruis />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Haalt de prijslijsten op. `null` zolang ze laden. */
function usePrijslijsten(ketens: string, aan: boolean) {
  const [staat, setStaat] = useState<{ ketens: string; lijsten: Prijslijst[]; mislukt: string[] } | null>(null)
  useEffect(() => {
    if (!aan) return
    const ac = new AbortController()
    const namen = ketens.split('|').filter((k) => k in MET_PRIJSLIJST)
    void Promise.allSettled(namen.map((k) => haalPrijslijst(k, ac.signal))).then((uit) => {
      if (ac.signal.aborted) return
      setStaat({
        ketens,
        lijsten: uit.flatMap((u) => (u.status === 'fulfilled' ? [u.value] : [])),
        mislukt: namen.filter((_, i) => uit[i].status === 'rejected'),
      })
    })
    return () => ac.abort()
  }, [ketens, aan])
  return staat?.ketens === ketens ? staat : null
}

/** Waar je hetzelfde artikel goedkoper vindt, en welke vervanger goedkoper is. Alles staat meteen open. */
export function Besparen({ bonnen, inhouden, opInhouden, ketens, vandaag }: {
  bonnen: Bon[]
  inhouden: Inhouden
  opInhouden: (i: Inhouden) => void
  ketens: string[]
  vandaag: string
}) {
  const [afgewezen, setAfgewezen] = useState(() => laadAfgewezen())
  // Ook van winkels waar je kocht maar die je niet koos, willen we de prijs van nu kennen.
  const nodig = [...new Set([...ketens, ...bonnen.map((b) => b.winkel.keten ?? b.winkel.naam)])].sort().join('|')
  const prijzen = usePrijslijsten(nodig, bonnen.length > 0)

  const catalogus = useMemo(() => (prijzen ? maakCatalogus(prijzen.lijsten) : null), [prijzen])
  const perMaand = useMemo(() => (catalogus ? perMaandGekocht(bonnen, catalogus, vandaag, inhouden) : new Map<string, number>()), [bonnen, catalogus, vandaag, inhouden])
  const aankopen = useMemo(() => {
    const grens = new Date(Date.parse(vandaag) - EENMALIG_DAGEN * 86_400_000).toISOString().slice(0, 10)
    return catalogus ? laatsteAankopen(bonnen, catalogus, inhouden).filter((a) => a.datum >= grens || perMaand.has(a.sleutel)) : []
  }, [bonnen, catalogus, inhouden, perMaand, vandaag])
  const tips = useMemo(
    () => (catalogus ? zoekTips(aankopen, catalogus, ketens, afgewezen, vandaag) : []),
    [aankopen, catalogus, ketens, afgewezen, vandaag],
  )

  const zet = (nieuw: Set<string>) => {
    setAfgewezen(nieuw)
    bewaarAfgewezen(nieuw)
  }

  if (bonnen.length === 0) {
    return (
      <>
        <Kop soort="geel">
          <h1>Besparen</h1>
        </Kop>
        <main className="inhoud">
          <p className="intro">Hier komen tips om minder te betalen voor wat je al koopt. Daarvoor is minstens één bonnetje nodig.</p>
          <a className="knop" href={adres('scan')}>Bonnetje toevoegen</a>
        </main>
      </>
    )
  }

  const maandelijks = (t: Tip) => {
    const hoeveel = perMaand.get(t.aankoop.sleutel)
    return hoeveel && voordeel(t) > 0 ? voordeelPerMaand(t, hoeveel) : null
  }
  // Eerst wat je vaak koopt, want daar bespaar je elke maand op.
  const vaak = tips.filter((t) => maandelijks(t) !== null).sort((a, b) => maandelijks(b)! - maandelijks(a)!)
  const soms = tips.filter((t) => maandelijks(t) === null)
  const vragen = prijzen ? zonderInhoud(aankopen, inhouden).slice(0, MAX_VRAGEN) : []
  const kaart = (tip: Tip) => (
    <TipKaart key={tip.aankoop.sleutel} tip={tip} maandelijks={maandelijks(tip)} weg={(aanbod) => zet(new Set(afgewezen).add(optieSleutel(tip.aankoop, aanbod)))} />
  )
  const totaal = rond(vaak.reduce((s, t) => s + maandelijks(t)!, 0))
  const zonderLijst = ketens.filter((k) => !(k in MET_PRIJSLIJST))
  return (
    <>
      <Kop soort="geel">
        <div className="bespaarkop">
          <h1>Besparen</h1>
          {totaal > 0 && (
            <p>
              tot <strong>{euro(totaal)} minder</strong> per maand
            </p>
          )}
        </div>
      </Kop>
      <main className="inhoud besparen">
        {!prijzen && <p className="intro" role="status">Prijzen vergelijken…</p>}
        {prijzen && prijzen.mislukt.length > 0 && (
          <p className="intro" role="alert">De prijzen van {prijzen.mislukt.join(' en ')} zijn nu niet te laden. Probeer het straks opnieuw.</p>
        )}
        {tips.length > 0 && <p className="sub">Zoveel minder voor evenveel als je de laatste keer kocht. Past iets niet? Haal het weg met het kruisje. Tik op een naam om het artikel bij de winkel te bekijken.</p>}

        {tips.length > 0 && vaak.length === 0 && <p className="sub">Staat een artikel op twee bonnetjes, dan zie je hier ook hoeveel je per maand bespaart.</p>}

        {vaak.map(kaart)}
        {vaak.length > 0 && soms.length > 0 && <h2 className="tussenkop"><span>Andere artikelen</span></h2>}
        {soms.map(kaart)}

        {vragen.length > 0 && (
          <section className="besparen">
            <h2 className="tussenkop"><span>Hoeveel zit erin?</span></h2>
            <p className="sub">Dit staat niet op de bon. Vul het één keer in, dan kunnen we de prijs vergelijken.</p>
            {vragen.map((a) => <InhoudVraag key={a.sleutel} aankoop={a} opAntwoord={(inhoud) => opInhouden({ ...inhouden, [a.sleutel]: inhoud })} />)}
          </section>
        )}

        {prijzen && tips.length === 0 && prijzen.mislukt.length === 0 && (
          <p className="intro">Geen tips op dit moment. Voeg meer bonnetjes toe, dan kunnen we meer vergelijken.</p>
        )}
        {afgewezen.size > 0 && (
          <button className="tekstknop" onClick={() => zet(new Set())}>Weggehaalde tips terugzetten</button>
        )}
        {prijzen && prijzen.lijsten.length > 0 && (
          <footer>
            {prijzen.lijsten.filter((l) => !NEDERLANDS.has(l.keten)).map((l) => `Prijzen van ${l.keten}: ${dag(l.bijgewerkt)}.`).join(' ')} In jouw winkel kan de prijs anders zijn.
            {zonderLijst.length > 0 && ` Van ${zonderLijst.join(' en ')} kennen we alleen de prijzen op je eigen bonnen.`}
          </footer>
        )}
      </main>
    </>
  )
}
