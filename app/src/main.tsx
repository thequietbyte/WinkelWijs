import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/figtree/wght.css'
import '@fontsource-variable/gabarito/wght.css'
import './index.css'
import App from './App.tsx'
import { volgVernieuwing } from './lib/vernieuwen'
import { volgTerugknop } from './lib/toestel'
import { volgMelding } from './lib/wacht'
import { Vangnet } from './onderdelen/Vangnet'

volgVernieuwing()
void volgTerugknop()
void volgMelding()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Vangnet>
      <App />
    </Vangnet>
  </StrictMode>,
)
