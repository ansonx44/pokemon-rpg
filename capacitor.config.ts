import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.pokemonrpg.standalone',
  appName: '宝可梦RPG',
  webDir: 'dist/android-web',
  android: {
    allowMixedContent: true,
    backgroundColor: '#090e1c',
  },
  server: {
    // HTTP scheme + cleartext allows direct LAN sync against PC http://192.168.x.x:3457 without mixed-content blocking
    androidScheme: 'http',
    cleartext: true,
  },
};

export default config;
