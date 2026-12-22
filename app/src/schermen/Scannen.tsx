import { useRef, useState, type ChangeEvent } from 'react'
import type { TekstRegel } from '../lib/bonlezer'
import { BonIllustratie } from '../onderdelen/BonIllustratie'
import { Kop } from '../onderdelen/Kop'

interface Props {
  opGelezen: (tekst: TekstRegel[]) => void
  opZelf: () => void
}

export function Scannen({ opGelezen, opZelf }: Props) {
  const camera = useRef<HTMLInputElement>(null)
  const galerij = useRef<HTMLInputElement>(null)
  /** 0-1 tijdens het lezen, anders null */
  const [voortgang, setVoortgang] = useState<number | null>(null)
  const [mislukt, setMislukt] = useState(false)

  const lees = async (e: ChangeEvent<HTMLInputElement>) => {
    const foto = e.target.files?.[0]
    e.target.value = '' // zodat dezelfde foto opnieuw gekozen kan worden
    if (!foto) return
    setMislukt(false)
    setVoortgang(0)
    try {
      const { leesFoto } = await import('../lib/ocr')
      opGelezen(await leesFoto(foto, setVoortgang))
    } catch (fout) {
      console.error('Bon lezen mislukt', fout)
      setMislukt(true)
      setVoortgang(null)
    }
  }

  return (
    <>
      <Kop>
        <h1>Bonnetje scannen</h1>
        <p>Leg de bon plat, met het hele bonnetje in beeld.</p>
      </Kop>
      <main className="inhoud scan">
        <BonIllustratie />
        {voortgang !== null ? (
          <div className="kaart leeg" role="status">
            <h2>We lezen je bon</h2>
            <progress aria-label="Voortgang" value={voortgang} />
            <p className="sub">De eerste keer duurt dit wat langer.</p>
          </div>
        ) : (
          <>
            {mislukt && (
              <p role="alert" className="kaart melding">
                Deze foto konden we niet lezen. Probeer een scherpere foto of vul de bon zelf in.
              </p>
            )}
            <button type="button" className="knop" onClick={() => camera.current?.click()}>Foto maken</button>
            <button type="button" className="knop zacht" onClick={() => galerij.current?.click()}>Foto kiezen</button>
            <button type="button" className="tekstknop" onClick={opZelf}>Zelf invullen</button>
          </>
        )}
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={lees} />
        <input ref={galerij} type="file" accept="image/*" hidden onChange={lees} />
      </main>
    </>
  )
}
