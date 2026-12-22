import { euro, rond } from '../lib/bedrag'
import { aantalBonnen, gemiddeldePerMaand, inPeriode, maandNaam, maandTekst, maandVan, optellen, perMaand, perWinkel, schuifMaand, type Bon } from '../lib/bonnen'
import { winkelKleur } from '../lib/kleuren'
import { adres } from '../lib/route'
import { PijlLinks, PijlRechts } from '../onderdelen/Iconen'
import { Kop } from '../onderdelen/Kop'
import { WinkelIcoon } from '../onderdelen/WinkelIcoon'

const BOOG = 'M23 166a140 140 0 0 1 280 0'
const LENGTE = Math.PI * 140
const SPLEET = 4

interface Props {
  bonnen: Bon[]
  /** een maand (JJJJ-MM) of een heel jaar (JJJJ) */
  periode: string
  dezeMaand: string
  /** of een winkel meetelt bij Besparen en Promo's */
  isBoodschap: (winkelId: string) => boolean
  opPeriode: (periode: string) => void
}

export function Uitgaven({ bonnen, periode, dezeMaand, isBoodschap, opPeriode }: Props) {
  const isJaar = periode.length === 4
  const jaar = periode.slice(0, 4)
  const nu = dezeMaand.slice(0, periode.length)
  const schuif = (stap: number) => (isJaar ? String(Number(jaar) + stap) : schuifMaand(periode, stap))
  const groepen = perWinkel(bonnen, periode)
  const totaalVan = (p: string) => optellen(inPeriode(bonnen, p))
  const totaal = totaalVan(periode)
  const andere = groepen.filter((g) => !isBoodschap(g.winkel.id))
  const andereTotaal = rond(andere.reduce((s, g) => s + g.totaal, 0))
  const eerste = bonnen.reduce((m, b) => (maandVan(b.datum) < m ? maandVan(b.datum) : m), dezeMaand).slice(0, periode.length)
  const vorige = schuif(-1)
  const maanden = isJaar ? perMaand(bonnen, jaar, dezeMaand) : []
  const hoogste = Math.max(...maanden.map((m) => m.totaal), 1)
  const gemiddelde = gemiddeldePerMaand(maanden, dezeMaand)

  // Alleen positieve bedragen krijgen een stuk van de boog (een bon met enkel retour is negatief).
  const metDeel = groepen.filter((g) => g.totaal > 0)
  const som = metDeel.reduce((s, g) => s + g.totaal, 0)
  const bogen = metDeel.map((g, i) => {
    const begin = (metDeel.slice(0, i).reduce((s, x) => s + x.totaal, 0) / som) * LENGTE
    const lengte = (g.totaal / som) * LENGTE - (i < metDeel.length - 1 ? SPLEET : 0)
    return { id: g.winkel.id, kleur: winkelKleur(g.winkel).kleur, begin, lengte: Math.max(lengte, 1) }
  })

  return (
    <>
      <Kop>
        <div className="maandkiezer">
          <button type="button" className="kaal" aria-label={isJaar ? 'Vorig jaar' : 'Vorige maand'} disabled={periode <= eerste} onClick={() => opPeriode(vorige)}>
            <PijlLinks />
          </button>
          <h1 aria-live="polite">{isJaar ? jaar : maandTekst(periode)}</h1>
          <button type="button" className="kaal" aria-label={isJaar ? 'Volgend jaar' : 'Volgende maand'} disabled={periode >= nu} onClick={() => opPeriode(schuif(1))}>
            <PijlRechts />
          </button>
        </div>
        <nav className="periode" aria-label="Periode">
          <a href={adres('uitgaven', isJaar ? (jaar === dezeMaand.slice(0, 4) ? dezeMaand : `${jaar}-12`) : periode)} aria-current={isJaar ? undefined : 'page'}>Maand</a>
          <a href={adres('uitgaven', jaar)} aria-current={isJaar ? 'page' : undefined}>Jaar</a>
        </nav>
      </Kop>
      <main className="inhoud">
        <div className="boog">
          <svg aria-hidden="true" viewBox="0 0 326 186" fill="none" strokeWidth="30">
            <path d={BOOG} stroke="#d9e7df" />
            {bogen.map((b) => (
              <path key={b.id} d={BOOG} stroke={b.kleur} strokeDasharray={`${b.lengte} 2000`} strokeDashoffset={-b.begin} />
            ))}
          </svg>
          <p>
            <span>{groepen.length === 0 ? 'Nog geen bonnetjes' : periode === nu ? 'Tot nu toe' : 'Uitgegeven'}</span>
            <strong>{euro(totaal)}</strong>
          </p>
        </div>
        {andere.length > 0 && andere.length < groepen.length && (
          <p className="midden">
            Boodschappen <strong>{euro(rond(totaal - andereTotaal))}</strong>, andere <strong>{euro(andereTotaal)}</strong>
          </p>
        )}
        {gemiddelde !== null && <p className="midden">Gemiddeld <strong>{euro(gemiddelde)}</strong> per volle maand</p>}
        {periode > eerste && <p className="sub midden">{isJaar ? vorige : maandNaam(vorige)}: {euro(totaalVan(vorige))}</p>}

        {bonnen.length === 0 ? (
          <div className="kaart leeg">
            <svg aria-hidden="true" width="92" height="92" viewBox="0 0 92 92">
              <circle cx="46" cy="46" r="46" fill="#ffe99a" />
              <path d="M24 10h44v70l-5.5-5-5.5 5-5.5-5-5.5 5-5.5-5-5.5 5-5.5-5-5.5 5z" fill="#fff" />
              <path d="M36 22h20" stroke="#0f5b43" strokeWidth="5" strokeLinecap="round" />
              <path d="M32 36h17M58 36h2M32 46h13M58 46h2M32 56h19M58 56h2" stroke="#9db5a9" strokeWidth="4" strokeLinecap="round" />
            </svg>
            <h2>Scan je eerste bonnetje</h2>
            <p className="sub">Daarna zie je hier per winkel hoeveel je uitgeeft.</p>
            <a className="knop" href={adres('scan')}>Bonnetje scannen</a>
          </div>
        ) : (
          <>
            {isJaar && (
              <section className="jaar">
                <h2 className="tussenkop">Per maand</h2>
                <ul className="kaart regels">
                  {maanden.map((m) => (
                    <li key={m.maand}>
                      <a className="maandrij" href={adres('uitgaven', m.maand)}>
                        <span>{maandNaam(m.maand)}</span>
                        <span className="balk" aria-hidden="true">
                          {m.totaal > 0 && <i style={{ width: `${(m.totaal / hoogste) * 100}%` }} />}
                        </span>
                        <strong>{euro(m.totaal)}</strong>
                        <PijlRechts maat={20} />
                      </a>
                    </li>
                  ))}
                </ul>
                {groepen.length > 0 && <h2 className="tussenkop">Per winkel</h2>}
              </section>
            )}
            <ul className="lijst">
              {groepen.map((g) => (
                <li key={g.winkel.id}>
                  <a className="kaart rij" href={adres('winkel', g.winkel.id)}>
                    <WinkelIcoon winkel={g.winkel} maat={52} />
                    <span className="naam">
                      <strong>{g.winkel.naam}</strong>
                      <small>{aantalBonnen(g.aantal)}</small>
                    </span>
                    <span className="bedrag">{euro(g.totaal)}</span>
                    <PijlRechts maat={20} />
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </>
  )
}
