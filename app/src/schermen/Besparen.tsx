import { useEffect, useMemo, useState } from 'react'
import { euro, rond } from '../lib/bedrag'
import type { Bon } from '../lib/bonnen'
import { adres } from '../lib/route'
import {
  aldiAanbod, bewaarKeuzes, haalAldi, laadKeuzes, laatsteAankopen, zoekTips,
  type AldiPrijzen, type Keuzes, type Maat, type Tip,
} from '../lib/tips'
import { Kop } from '../onderdelen/Kop'
import { WinkelIcoon } from '../onderdelen/WinkelIcoon'

const dag = (datum: string) => new Date(datum).toLocaleDateString('nl-BE', { day: 'numeric', month: 'long' })
const perMaat = (p: { prijs: number; maat: Maat }) => (p.maat === 'verpakking' ? euro(p.prijs) : `${euro(p.prijs)} per ${p.maat}`)
const productNaam = ({ aanbod: { merk, naam, inhoud } }: Tip) =>
  [merk && !naam.toLowerCase().startsWith(merk.toLowerCase()) ? merk : '', naam, inhoud && `(${inhoud})`].filter(Boolean).join(' ')
const tipSleutel = (t: Tip) => t.aankoop.sleutel
const optellen = (tips: Tip[]) => rond(tips.reduce((s, t) => s + t.minder, 0))

/** Meer dan dit aantal tips per winkel klapt in, zodat het scherm kort blijft. */
const ZICHTBAAR = 3

function useAldi(aan: boolean) {
  const [aldi, setAldi] = useState<AldiPrijzen | null>(null)
  const [fout, setFout] = useState(false)
  useEffect(() => {
    if (!aan) return
    const ac = new AbortController()
    haalAldi(ac.signal)
      .then(setAldi)
      .catch(() => !ac.signal.aborted && setFout(true))
    return () => ac.abort()
  }, [aan])
  return { aldi: aan ? aldi : null, bezig: aan && !aldi && !fout, fout: aan && fout }
}

export function Besparen({ bonnen, metAldi }: { bonnen: Bon[]; metAldi: boolean }) {
  const [keuzes, setKeuzes] = useState<Keuzes>(() => laadKeuzes())
  const [open, setOpen] = useState<string | null>(null)
  const [alles, setAlles] = useState<string[]>([])
  const { aldi, bezig, fout } = useAldi(metAldi && bonnen.length > 0)

  const aankopen = useMemo(() => laatsteAankopen(bonnen), [bonnen])
  const aanbod = useMemo(() => (aldi ? aldiAanbod(aldi.producten) : []), [aldi])
  const { tips, voorstellen } = useMemo(() => zoekTips(aankopen, aanbod, keuzes), [aankopen, aanbod, keuzes])

  const kies = (t: Tip, goed: boolean) => {
    const oud = keuzes[tipSleutel(t)] ?? { nee: [] }
    const nieuw = { ...keuzes, [tipSleutel(t)]: goed ? { ...oud, ja: t.aanbod.id } : { nee: [...oud.nee, t.aanbod.id] } }
    setKeuzes(nieuw)
    bewaarKeuzes(nieuw)
  }
  const opnieuw = () => {
    const nieuw = Object.fromEntries(Object.entries(keuzes).flatMap(([k, v]) => (v.ja ? [[k, { ja: v.ja, nee: [] }]] : [])))
    setKeuzes(nieuw)
    bewaarKeuzes(nieuw)
  }

  const groepen = [...new Set(tips.map((t) => t.aanbod.keten))]
    .map((keten) => {
      const eigen = tips.filter((t) => t.aanbod.keten === keten)
      return { keten, eigen, totaal: optellen(eigen) }
    })
    .sort((a, b) => b.totaal - a.totaal)
  const voorstel = voorstellen.at(0)
  const afgewezen = Object.values(keuzes).some((k) => k.nee.length > 0)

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

  return (
    <>
      <Kop soort="geel">
        <div className="bespaarkop">
          <h1>Besparen</h1>
          {tips.length > 0 && (
            <p>
              op je laatste aankopen <strong>{euro(optellen(tips))} minder</strong>
            </p>
          )}
        </div>
      </Kop>
      <main className="inhoud besparen">
        {bezig && <p className="intro" role="status">Prijzen van Aldi ophalen…</p>}
        {fout && <p className="intro" role="alert">De prijzen van Aldi zijn nu niet te laden. Probeer het straks opnieuw.</p>}

        {voorstel && (
          <section className="kaart voorstel" aria-live="polite">
            <p className="sub">Is dit een goede vervanger?{voorstellen.length > 1 && ` Hierna nog ${voorstellen.length - 1}.`}</p>
            <dl>
              <div>
                <dt>Nu bij {voorstel.aankoop.winkelNaam}</dt>
                <dd>{voorstel.aankoop.naam}</dd>
                <dd className="sub">{perMaat(voorstel.aankoop.per)}</dd>
              </div>
              <div>
                <dt>Bij {voorstel.aanbod.keten}</dt>
                <dd>{productNaam(voorstel)}</dd>
                <dd className="sub">{perMaat(voorstel.aanbod.per)}</dd>
              </div>
            </dl>
            <p><span className="winst">{euro(voorstel.minder)} minder</span> voor evenveel als vorige keer</p>
            <div className="knoppen">
              <button className="knop zacht" onClick={() => kies(voorstel, false)}>Nee</button>
              <button className="knop" onClick={() => kies(voorstel, true)}>Ja, goede tip</button>
            </div>
          </section>
        )}

        {groepen.map(({ keten, eigen, totaal }) => {
          const helemaal = alles.includes(keten) || eigen.length <= ZICHTBAAR + 1
          const rest = eigen.slice(ZICHTBAAR)
          return (
            <section key={keten} className="kaart tipgroep">
              <header>
                <WinkelIcoon winkel={{ id: keten, keten }} maat={34} />
                <h2>Bij {keten}</h2>
                <span className="winst">{euro(totaal)} minder</span>
              </header>
              <ul>
                {(helemaal ? eigen : eigen.slice(0, ZICHTBAAR)).map((t) => {
                  const isOpen = open === tipSleutel(t)
                  return (
                    <li key={tipSleutel(t)}>
                      <button className="tip" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : tipSleutel(t))}>
                        <strong>{productNaam(t)}</strong>
                        <strong>{euro(t.aanbod.prijs)}</strong>
                        <small>nu {t.aankoop.naam}</small>
                        <small className="minder">{euro(t.minder)} minder</small>
                      </button>
                      {isOpen && (
                        <div className="tipuitleg">
                          <p>
                            Op {dag(t.aankoop.datum)} betaalde je {euro(t.aankoop.betaald)} bij {t.aankoop.winkelNaam}, dat is {perMaat(t.aankoop.per)}. Hier
                            is het {perMaat(t.aanbod.per)}. {t.aanbod.bonDatum ? `Die prijs komt van je bon van ${dag(t.aanbod.bonDatum)}.` : 'Die prijs komt van de website van Aldi.'}
                          </p>
                          <button className="tekstknop" onClick={() => kies(t, false)}>Toch geen goede vervanger</button>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
              {eigen.length > ZICHTBAAR + 1 && (
                <button className="tekstknop meer" onClick={() => setAlles((a) => (helemaal ? a.filter((k) => k !== keten) : [...a, keten]))}>
                  {helemaal ? 'Toon minder' : `Nog ${rest.length} tips, samen ${euro(optellen(rest))}`}
                </button>
              )}
            </section>
          )
        })}

        {!bezig && !fout && tips.length === 0 && !voorstel && (
          <p className="intro">Geen tips op dit moment. Voeg meer bonnetjes toe, dan kunnen we meer vergelijken.</p>
        )}
        {!metAldi && <p className="intro">Kies ook een Aldi bij <a className="link" href={adres('winkels')}>Winkels</a>, dan vergelijken we met hun prijzen.</p>}
        {!voorstel && afgewezen && (
          <button className="tekstknop" onClick={opnieuw}>Afgewezen voorstellen opnieuw bekijken</button>
        )}
        {aldi && <footer>Prijzen van aldi.be, opgehaald op {dag(aldi.bijgewerkt)}. In de winkel kan de prijs anders zijn.</footer>}
      </main>
    </>
  )
}
