import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import type { TekstRegel } from '../lib/bonlezer'
import { leesBestand, LezerFout } from '../lib/bestand'
import { adres } from '../lib/route'
import { zetBezig } from '../lib/vernieuwen'
import { BonIllustratie } from '../onderdelen/BonIllustratie'
import { PijlRechts } from '../onderdelen/Iconen'
import { Kop } from '../onderdelen/Kop'

interface Props {
  /** bonnen die al gelezen zijn maar nog niet nagekeken */
  wachtend: number
  /** één tekst per gelezen bestand, en de namen van bestanden die niet lukten */
  opGelezen: (bonnen: TekstRegel[][], mislukt: string[]) => void
  opZelf: () => void
}

export function Scannen({ wachtend, opGelezen, opZelf }: Props) {
  const camera = useRef<HTMLInputElement>(null)
  const kiezer = useRef<HTMLInputElement>(null)
  /** gevuld tijdens het lezen; deel is 0-1 van dit bestand */
  const [bezig, setBezig] = useState<{ nr: number; aantal: number; deel: number } | null>(null)
  const [mislukt, setMislukt] = useState<'bestand' | 'lezer' | null>(null)

  useEffect(() => () => zetBezig('lezen', false), [])
  const kies = (invoer: HTMLInputElement | null) => {
    // Al vanaf het kiezen: herladen terwijl het keuzevenster openstaat, gooit de keuze weg.
    zetBezig('lezen', true)
    invoer?.addEventListener('cancel', () => zetBezig('lezen', false), { once: true })
    invoer?.click()
  }

  const lees = async (e: ChangeEvent<HTMLInputElement>) => {
    const bestanden = [...(e.target.files ?? [])]
    e.target.value = '' // zodat hetzelfde bestand opnieuw gekozen kan worden
    if (bestanden.length === 0) return
    setMislukt(null)
    zetBezig('lezen', true)
    let lezerFout = false
    const gelezen: TekstRegel[][] = []
    const nietGelukt: string[] = []
    // Eén voor één: een telefoon heeft niet genoeg geheugen om er meerdere tegelijk te lezen.
    for (const [i, bestand] of bestanden.entries()) {
      const toon = (deel: number) => setBezig({ nr: i + 1, aantal: bestanden.length, deel })
      toon(0)
      try {
        gelezen.push(await leesBestand(bestand, toon))
      } catch (fout) {
        console.error('Bon lezen mislukt', fout)
        lezerFout ||= fout instanceof LezerFout
        nietGelukt.push(bestand.name)
      }
    }
    setBezig(null)
    if (gelezen.length > 0) opGelezen(gelezen, nietGelukt)
    else setMislukt(lezerFout ? 'lezer' : 'bestand')
    // Na opGelezen: dan houdt de rij met na te kijken bonnen het herladen al tegen.
    setTimeout(() => zetBezig('lezen', false))
  }

  return (
    <>
      <Kop>
        <h1>Bonnetje scannen</h1>
        <p>Leg de bon plat, met het hele bonnetje in beeld.</p>
      </Kop>
      <main className="inhoud scan">
        <BonIllustratie />
        {bezig ? (
          <div className="kaart leeg" role="status">
            <h2>{bezig.aantal === 1 ? 'We lezen je bon' : `We lezen bon ${bezig.nr} van ${bezig.aantal}`}</h2>
            <progress aria-label="Voortgang" value={(bezig.nr - 1 + bezig.deel) / bezig.aantal} />
            <p className="sub">De eerste keer duurt dit wat langer.</p>
          </div>
        ) : (
          <>
            {mislukt === 'lezer' && (
              <div role="alert" className="kaart melding">
                De bonlezer kon niet geladen worden. Kijk of je internet hebt, herlaad de app en probeer het opnieuw.
                <button type="button" className="knop" onClick={() => location.reload()}>App herladen</button>
              </div>
            )}
            {mislukt === 'bestand' && (
              <p role="alert" className="kaart melding">
                Dit konden we niet lezen. Probeer een scherpere foto of een pdf zonder wachtwoord, of vul de bon zelf in.
              </p>
            )}
            {wachtend > 0 && (
              <a className="kaart rij wachtend" href={adres('controle')}>
                <span className="naam">
                  <strong>{wachtend === 1 ? 'Nog 1 bon na te kijken' : `Nog ${wachtend} bonnen na te kijken`}</strong>
                </span>
                <PijlRechts maat={20} />
              </a>
            )}
            <button type="button" className="knop" onClick={() => kies(camera.current)}>Foto maken</button>
            <button type="button" className="knop zacht" onClick={() => kies(kiezer.current)}>Pdf of foto importeren</button>
            <button type="button" className="tekstknop" onClick={opZelf}>Zelf invullen</button>
          </>
        )}
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={lees} />
        <input ref={kiezer} type="file" accept="application/pdf,.pdf,image/*" multiple hidden onChange={lees} />
      </main>
    </>
  )
}
