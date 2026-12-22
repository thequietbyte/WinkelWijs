import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'be.winkelwijs.app',
  appName: 'WinkelWijs',
  webDir: 'dist-android',
  backgroundColor: '#eef5f0',
  // Witte klok en iconen; de groene balken komen uit styles.xml.
  plugins: { SystemBars: { style: 'DARK' } },
}

export default config
