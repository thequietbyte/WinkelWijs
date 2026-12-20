import { useEffect, useMemo, useState } from 'react'
import { PROVINCIES, zoekPlaats } from './data/regios'
import { haalWinkels, ontdubbel, type Winkel } from './lib/winkels'
import { bewaar, laad, type Instellingen } from './lib/opslag'

export default function App() {
  const [instellingen, setInstellingen] = useState<Instellingen>(() => laad())
  const [winkels, setWinkels] = useState<Winkel[]>([])
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState<string | null>(null)

  useEffect(() => bewaar(instellingen), [instellingen])

  const sleutel = instellingen.plaatsIds.join(',')
  useEffect(() => {
    const plaatsen = instellingen.plaatsIds.map(zoekPlaats).filter((p) => p !== undefined)
    if (plaatsen.length === 0) {
      setWinkels([])
      return
    }
    const ac = new AbortController()
    setBezig(true)
    setFout(null)
    Promise.all(plaatsen.map((p) => haalWinkels(p, ac.signal)))
      .then((lijsten) => setWinkels(ontdubbel(lijsten.flat())))
      .catch((e: unknown) => {
        if (!ac.signal.aborted) setFout(e instanceof Error ? e.message : 'Er ging iets mis')
      })
      .finally(() => !ac.signal.aborted && setBezig(false))
    return () => ac.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sleutel])

  const wijzig = (deel: Partial<Instellingen>) => setInstellingen((i) => ({ ...i, ...deel }))

  const wisselPlaats = (id: string) =>
    wijzig({
      plaatsIds: instellingen.plaatsIds.includes(id)
        ? instellingen.plaatsIds.filter((x) => x !== id)
        : [...instellingen.plaatsIds, id],
    })

  const kiesHoofd = (id: string) =>
    wijzig({
      hoofdWinkelId: id,
      extraWinkelIds: instellingen.extraWinkelIds.filter((x) => x !== id),
    })

  const wisselExtra = (id: string) =>
    wijzig({
      extraWinkelIds: instellingen.extraWinkelIds.includes(id)
        ? instellingen.extraWinkelIds.filter((x) => x !== id)
        : [...instellingen.extraWinkelIds, id],
    })

  const hoofd = useMemo(
    () => winkels.find((w) => w.id === instellingen.hoofdWinkelId),
    [winkels, instellingen.hoofdWinkelId],
  )

  return (
    <main>
      <header>
        <h1>WinkelWijs</h1>
        <p>Kies waar je woont en bij welke winkels je boodschappen doet.</p>
      </header>

      <section aria-labelledby="h-plaats">
        <h2 id="h-plaats">1. Waar woon je?</h2>
        {PROVINCIES.map((prov) => (
          <fieldset key={prov.id}>
            <legend>{prov.naam}</legend>
            {prov.plaatsen.map((p) => (
              <label key={p.id} className="keuze">
                <input
                  type="checkbox"
                  checked={instellingen.plaatsIds.includes(p.id)}
                  onChange={() => wisselPlaats(p.id)}
                />
                {p.naam}
              </label>
            ))}
          </fieldset>
        ))}
      </section>

      <section aria-labelledby="h-winkel">
        <h2 id="h-winkel">2. Jouw winkels</h2>
        {instellingen.plaatsIds.length === 0 && <p className="hint">Kies eerst minstens één plaats.</p>}
        {bezig && <p className="hint">Winkels zoeken…</p>}
        {fout && <p role="alert" className="fout">{fout}. Probeer het later opnieuw.</p>}
        {!bezig && !fout && instellingen.plaatsIds.length > 0 && winkels.length === 0 && (
          <p className="hint">Geen supermarkten gevonden.</p>
        )}
        <ul className="winkels">
          {winkels.map((w) => {
            const isHoofd = w.id === instellingen.hoofdWinkelId
            const isExtra = instellingen.extraWinkelIds.includes(w.id)
            return (
              <li key={w.id} className={isHoofd ? 'hoofd' : ''}>
                <div className="info">
                  <strong>{w.naam}</strong>
                  <small>
                    {w.adres || 'Adres onbekend'} · {zoekPlaats(w.plaatsId)?.naam}
                  </small>
                </div>
                <label className="keuze">
                  <input type="radio" name="hoofd" checked={isHoofd} onChange={() => kiesHoofd(w.id)} />
                  Hoofdwinkel
                </label>
                <label className="keuze">
                  <input type="checkbox" checked={isExtra} disabled={isHoofd} onChange={() => wisselExtra(w.id)} />
                  Ook hier
                </label>
              </li>
            )
          })}
        </ul>
      </section>

      {hoofd && (
        <section className="samenvatting" aria-live="polite">
          <strong>Hoofdwinkel:</strong> {hoofd.naam}
          {instellingen.extraWinkelIds.length > 0 && (
            <> · <strong>Ook:</strong> {instellingen.extraWinkelIds.length} andere winkel(s)</>
          )}
        </section>
      )}
      <footer>Winkelgegevens © OpenStreetMap-bijdragers</footer>
    </main>
  )
}
