import { useEffect, useMemo, useState } from 'react'
import { euro, rond } from '../lib/bedrag'
import type { Bon } from '../lib/bonnen'
import { haalPrijslijst, MET_PRIJSLIJST, type Maat, type Prijslijst } from '../lib/prijslijst'
import { adres } from '../lib/route'
import { bewaarAfgewezen, laadAfgewezen, laatsteAankopen, maakCatalogus, optieSleutel, zoekTips, type Aanbod } from '../lib/tips'
import { Kruis } from '../onderdelen/Iconen'
import { Kop } from '../onderdelen/Kop'
import { WinkelIcoon } from '../onderdelen/WinkelIcoon'

const dag = (datum: string) => new Date(datum).toLocaleDateString('nl-BE', { day: 'numeric', month: 'long' })
const perMaat = (p: { prijs: number; maat: Maat }) => (p.maat === 'verpakking' ? euro(p.prijs) : `${euro(p.prijs)} per ${p.maat}`)
const productNaam = ({ merk, naam, inhoud }: Aanbod) => {
  const metMerk = merk && !naam.toLowerCase().startsWith(merk.toLowerCase()) ? `${merk} ${naam}` : naam
  // Aldi vermeldt de inhoud apart, soms ook al in de naam.
  return inhoud && !metMerk.includes(inhoud) ? `${metMerk}, ${inhoud}` : metMerk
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

/** Goedkopere vervangers voor wat je koopt, van een ander merk of uit een andere winkel. Alles staat meteen open. */
export function Besparen({ bonnen, ketens, vandaag }: { bonnen: Bon[]; ketens: string[]; vandaag: string }) {
  const [afgewezen, setAfgewezen] = useState(() => laadAfgewezen())
  // Ook van winkels waar je kocht maar die je niet koos, willen we de prijs van nu kennen.
  const nodig = [...new Set([...ketens, ...bonnen.map((b) => b.winkel.keten ?? b.winkel.naam)])].sort().join('|')
  const prijzen = usePrijslijsten(nodig, bonnen.length > 0)

  const catalogus = useMemo(() => (prijzen ? maakCatalogus(prijzen.lijsten) : null), [prijzen])
  const aankopen = useMemo(() => (catalogus ? laatsteAankopen(bonnen, catalogus) : []), [bonnen, catalogus])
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

  const zonderLijst = ketens.filter((k) => !(k in MET_PRIJSLIJST))
  return (
    <>
      <Kop soort="geel">
        <div className="bespaarkop">
          <h1>Besparen</h1>
          {tips.length > 0 && (
            <p>
              tot <strong>{euro(rond(tips.reduce((s, t) => s + t.opties[0].minder, 0)))} minder</strong>
            </p>
          )}
        </div>
      </Kop>
      <main className="inhoud besparen">
        {!prijzen && <p className="intro" role="status">Prijzen vergelijken…</p>}
        {prijzen && prijzen.mislukt.length > 0 && (
          <p className="intro" role="alert">De prijzen van {prijzen.mislukt.join(' en ')} zijn nu niet te laden. Probeer het straks opnieuw.</p>
        )}
        {tips.length > 0 && <p className="sub">Zoveel minder voor evenveel als je de laatste keer kocht. Past iets niet? Haal het weg met het kruisje.</p>}

        {tips.map(({ aankoop, opties }) => (
          <section key={aankoop.sleutel} className="kaart tipkaart">
            <h2>{aankoop.naam}</h2>
            <p className="sub">
              {aankoop.product ? `Nu ${perMaat(aankoop.per)} bij ${aankoop.winkelNaam}` : `${perMaat(aankoop.per)} bij ${aankoop.winkelNaam} op ${dag(aankoop.datum)}`}
            </p>
            <ul>
              {opties.map(({ aanbod, minder }) => (
                <li key={`${aanbod.keten}:${aanbod.id}`} className="optie">
                  <WinkelIcoon winkel={{ id: aanbod.keten, keten: aanbod.keten }} maat={30} />
                  <span className="naam">
                    <strong>{productNaam(aanbod)}</strong>
                    <span className="optieprijs">
                      <small>
                        {aanbod.keten}, {euro(aanbod.prijs)}
                        {aanbod.per.maat !== 'verpakking' && ` (${perMaat(aanbod.per)})`}
                        {aanbod.bonDatum && `, je bon van ${dag(aanbod.bonDatum)}`}
                      </small>
                      <span className="winst">{euro(minder)} minder</span>
                    </span>
                  </span>
                  <button
                    className="kaal"
                    aria-label={`${productNaam(aanbod)} is geen goede vervanger`}
                    onClick={() => zet(new Set(afgewezen).add(optieSleutel(aankoop, aanbod)))}
                  >
                    <Kruis />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}

        {prijzen && tips.length === 0 && prijzen.mislukt.length === 0 && (
          <p className="intro">Geen tips op dit moment. Voeg meer bonnetjes toe, dan kunnen we meer vergelijken.</p>
        )}
        {afgewezen.size > 0 && (
          <button className="tekstknop" onClick={() => zet(new Set())}>Weggehaalde tips terugzetten</button>
        )}
        {prijzen && prijzen.lijsten.length > 0 && (
          <footer>
            {prijzen.lijsten.map((l) => `Prijzen van ${l.keten}: ${dag(l.bijgewerkt)}.`).join(' ')} In jouw winkel kan de prijs anders zijn.
            {zonderLijst.length > 0 && ` Van ${zonderLijst.join(' en ')} kennen we alleen de prijzen op je eigen bonnen.`}
          </footer>
        )}
      </main>
    </>
  )
}
