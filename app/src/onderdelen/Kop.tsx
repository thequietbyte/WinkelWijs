import { useEffect, type CSSProperties, type ReactNode } from 'react'
import { zetStatusbalk } from '../lib/toestel'
import { PijlLinks } from './Iconen'

interface Props {
  children: ReactNode
  soort?: 'groen' | 'geel' | 'winkel'
  terug?: { href?: string; onClick?: () => void; tekst: string }
  style?: CSSProperties
}

/** Gekleurde kop met daaronder een luifel. */
export function Kop({ children, soort = 'groen', terug, style }: Props) {
  useEffect(() => {
    void zetStatusbalk(soort === 'geel' ? 'licht' : 'donker')
    return () => void zetStatusbalk('licht')
  }, [soort])

  const inhoud = terug && (
    <>
      <PijlLinks />
      {terug.tekst}
    </>
  )
  return (
    <header className={`kop kop-${soort}`} style={style}>
      <div className="kop-inhoud">
        {terug?.href && <a className="terug" href={terug.href}>{inhoud}</a>}
        {terug?.onClick && <button type="button" className="terug" onClick={terug.onClick}>{inhoud}</button>}
        {children}
      </div>
      <div className="luifel" />
    </header>
  )
}
