import { euro, rond } from '../lib/bedrag'
import { aantalBonnen, maandNaam, maandTekst, maandVan, optellen, perWinkel, schuifMaand, type Bon } from '../lib/bonnen'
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
  maand: string
  dezeMaand: string
  /** of een winkel meetelt bij Besparen en Promo's */
  isBoodschap: (winkelId: string) => boolean
  opMaand: (maand: string) => void
}

export function Uitgaven({ bonnen, maand, dezeMaand, isBoodschap, opMaand }: Props) {
  const groepen = perWinkel(bonnen, maand)
  const inMaand = (m: string) => optellen(bonnen.filter((b) => maandVan(b.datum) === m))
  const totaal = inMaand(maand)
  const andere = groepen.filter((g) => !isBoodschap(g.winkel.id))
  const andereTotaal = rond(andere.reduce((s, g) => s + g.totaal, 0))
  const eerste = bonnen.reduce((m, b) => (maandVan(b.datum) < m ? maandVan(b.datum) : m), dezeMaand)
  const vorige = schuifMaand(maand, -1)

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
          <button type="button" className="kaal" aria-label="Vorige maand" disabled={maand <= eerste} onClick={() => opMaand(vorige)}>
            <PijlLinks />
          </button>
          <h1 aria-live="polite">{maandTekst(maand)}</h1>
          <button type="button" className="kaal" aria-label="Volgende maand" disabled={maand >= dezeMaand} onClick={() => opMaand(schuifMaand(maand, 1))}>
            <PijlRechts />
          </button>
        </div>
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
            <span>{groepen.length === 0 ? 'Nog geen bonnetjes' : maand === dezeMaand ? 'Tot nu toe' : 'Uitgegeven'}</span>
            <strong>{euro(totaal)}</strong>
          </p>
        </div>
        {andere.length > 0 && andere.length < groepen.length && (
          <p className="midden">
            Boodschappen <strong>{euro(rond(totaal - andereTotaal))}</strong>, andere <strong>{euro(andereTotaal)}</strong>
          </p>
        )}
        {maand > eerste && <p className="sub midden">{maandNaam(vorige)}: {euro(inMaand(vorige))}</p>}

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
        )}
      </main>
    </>
  )
}
