import type { ReactNode } from 'react'

export function Schakelaar({ titel, uitleg, aan, opWissel }: { titel: string; uitleg: ReactNode; aan: boolean; opWissel: (aan: boolean) => void }) {
  return (
    <label className="kaart wacht">
      <span>
        <strong>{titel}</strong>
        <small role="status">{uitleg}</small>
      </span>
      <input type="checkbox" role="switch" className="schakel" checked={aan} onChange={(e) => opWissel(e.target.checked)} />
    </label>
  )
}
