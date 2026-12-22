import { zoekPlaats } from '../data/regios'
import type { Instellingen } from '../lib/opslag'
import { adres } from '../lib/route'
import type { Winkel } from '../lib/winkels'
import { Kop } from '../onderdelen/Kop'
import { WinkelIcoon } from '../onderdelen/WinkelIcoon'

const opsomming = new Intl.ListFormat('nl', { type: 'conjunction' })

interface Props {
  instellingen: Instellingen
  winkels: Winkel[]
  bezig: boolean
  fout: string | null
}

export function MijnWinkels({ instellingen, winkels, bezig, fout }: Props) {
  const { hoofdWinkelId, extraWinkelIds, plaatsIds } = instellingen
  const eigen = [hoofdWinkelId, ...extraWinkelIds].flatMap((id) => winkels.find((w) => w.id === id) ?? [])
  return (
    <>
      <Kop>
        <h1>Mijn winkels</h1>
        <p>Bewaard op dit toestel. Pas aan wanneer je wilt.</p>
      </Kop>
      <main className="inhoud">
        <section>
          <h2 className="tussenkop">
            Plaatsen <a className="tekstknop" href={adres('plaatsen')} aria-label="Plaatsen wijzigen">Wijzigen</a>
          </h2>
          <p className="kaart uitleg vet">{opsomming.format(plaatsIds.flatMap((id) => zoekPlaats(id)?.naam ?? []))}</p>
        </section>
        <section>
          <h2 className="tussenkop">
            Winkels <a className="tekstknop" href={adres('kies')} aria-label="Winkels wijzigen">Wijzigen</a>
          </h2>
          {bezig && <p className="sub" role="status">Winkels laden…</p>}
          {fout && <p className="sub" role="alert">De winkels konden niet geladen worden. Je keuze blijft bewaard.</p>}
          <ul className="lijst">
            {eigen.map((w) => (
              <li key={w.id} className="kaart rij">
                <WinkelIcoon winkel={w} />
                <span className="naam">
                  <strong>
                    {w.naam}
                    {w.id === hoofdWinkelId && <span className="label">Hoofdwinkel</span>}
                  </strong>
                  <small>{w.adres || 'Adres onbekend'}</small>
                </span>
              </li>
            ))}
          </ul>
        </section>
        <footer>Winkelgegevens © OpenStreetMap-bijdragers. WinkelWijs {__VERSIE__}</footer>
      </main>
    </>
  )
}
