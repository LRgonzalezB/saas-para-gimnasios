// Ajustes que cambian según dónde se publique. Lo demás está en app.json.
// EXPO_PUBLIC_BASE_URL es la carpeta de la web (en GitHub Pages,
// "/saas-para-gimnasios"). En tu computadora va vacía.

import type { ConfigContext, ExpoConfig } from 'expo/config';

export default function ajustes({ config }: ConfigContext): ExpoConfig {
  return {
    ...(config as ExpoConfig),
    experiments: {
      ...config.experiments,
      baseUrl: process.env.EXPO_PUBLIC_BASE_URL ?? '',
    },
  };
}
