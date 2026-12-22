import { Component, type ReactNode } from 'react'

/** Loopt er iets mis bij het tekenen, dan toont React een lege pagina. Dit toont in de plaats daarvan een uitweg. */
export class Vangnet extends Component<{ children: ReactNode }, { fout: boolean }> {
  state = { fout: false }

  static getDerivedStateFromError() {
    return { fout: true }
  }

  render() {
    if (!this.state.fout) return this.props.children
    return (
      <main className="inhoud" role="alert">
        <h1>Er ging iets mis</h1>
        <p className="intro">Je bewaarde bonnen zijn er nog. Herlaad de app om verder te gaan.</p>
        <button type="button" className="knop" onClick={() => location.assign('/')}>App herladen</button>
      </main>
    )
  }
}
