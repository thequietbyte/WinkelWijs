import { useState } from 'react'
import type { Winkel } from '../lib/winkels'
import { Ster } from '../onderdelen/Iconen'
import { Kop } from '../onderdelen/Kop'
import { WinkelIcoon } from '../onderdelen/WinkelIcoon'

export interface WinkelKeuze {
  hoofdWinkelId: string | null
  extraWinkelIds: string[]
}

interface Props extends WinkelKeuze {
  winkels: Winkel[]
  bezig: boolean
  fout: string | null
  knop: string
  opKlaar: (keuze: WinkelKeuze) => void
  opTerug: () => void
  opOpnieuw: () => void
}

export function KiesWinkels({ winkels, bezig, fout, knop, opKlaar, opTerug, opOpnieuw, ...keuze }: Props) {
  const [ids, setIds] = useState(() => [keuze.hoofdWinkelId, ...keuze.extraWinkelIds].filter((x) => x !== null))
  const [ster, setSter] = useState(keuze.hoofdWinkelId)
  const wissel = (id: string) => setIds((i) => (i.includes(id) ? i.filter((x) => x !== id) : [...i, id]))
  const hoofd = ster !== null && ids.includes(ster) ? ster : (ids[0] ?? null)

  return (
    <div className="stap">
      <Kop terug={{ onClick: opTerug, tekst: 'Terug' }}>
        <h1>Welke winkels bezoek je?</h1>
        <p>Vink ze aan en geef je hoofdwinkel de ster.</p>
      </Kop>
      <main className="inhoud">
        {bezig && <p className="sub" role="status">Winkels zoeken…</p>}
        {fout && (
          <div role="alert" className="kaart melding">
            <p>De winkels konden niet geladen worden. Controleer je verbinding.</p>
            <button type="button" className="knop zacht" onClick={opOpnieuw}>Opnieuw proberen</button>
          </div>
        )}
        {!bezig && !fout && winkels.length === 0 && <p className="sub">Geen supermarkten gevonden in deze plaatsen.</p>}
        <ul className="lijst">
          {winkels.map((w) => {
            const aan = ids.includes(w.id)
            return (
              <li key={w.id} className="kaart winkelkeuze">
                <label>
                  <input type="checkbox" checked={aan} onChange={() => wissel(w.id)} />
                  <WinkelIcoon winkel={w} maat={44} />
                  <span className="naam">
                    <strong>{w.naam}</strong>
                    <small>{w.adres || 'Adres onbekend'}</small>
                  </span>
                </label>
                {aan && (
                  <button
                    type="button"
                    className="kaal"
                    aria-label={`${w.naam} als hoofdwinkel`}
                    aria-pressed={w.id === hoofd}
                    onClick={() => setSter(w.id)}
                  >
                    <Ster vol={w.id === hoofd} />
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      </main>
      <div className="onderaan">
        <button
          type="button"
          className="knop"
          disabled={hoofd === null}
          onClick={() => opKlaar({ hoofdWinkelId: hoofd, extraWinkelIds: ids.filter((x) => x !== hoofd) })}
        >
          {knop}
        </button>
      </div>
    </div>
  )
}
