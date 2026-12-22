import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'be.winkelwijs.app',
  appName: 'WinkelWijs',
  webDir: 'dist-android',
  backgroundColor: '#eef5f0',
  plugins: { SystemBars: { style: 'LIGHT', initialViewportFitValueHint: 'cover' } },
}

export default config
