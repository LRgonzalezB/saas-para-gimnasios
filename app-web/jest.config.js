// Configuración de las pruebas. Hay dos grupos:
// - "app": pantallas y lógica, con el preset de Expo.
// - "sql": el esquema de Supabase (supabase-tests/), con PGlite en Node puro.

const presetExpo = require('jest-expo/jest-preset');

// Las pruebas siempre usan la hora de Perú, en cualquier computadora.
process.env.TZ = 'America/Lima';

const CARPETA_SQL = '<rootDir>/supabase-tests/';

module.exports = {
  // Tiempo máximo por prueba. Va aquí y no dentro de un grupo: ahí Jest lo ignora.
  // Es amplio porque armar la base de prueba tarda, y más en computadoras lentas.
  testTimeout: 30000,
  projects: [
    {
      displayName: 'app',
      preset: 'jest-expo',
      setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
      testPathIgnorePatterns: ['/node_modules/', CARPETA_SQL],
    },
    {
      displayName: 'sql',
      testEnvironment: 'node',
      testMatch: [`${CARPETA_SQL}**/*.test.ts`],
      transform: {
        // PGlite usa import() dinámico, que Jest no permite: lo cambiamos por require.
        '/@electric-sql/pglite/dist/.+\\.cjs$': `${CARPETA_SQL}importar-con-require.js`,
        // TypeScript con el mismo Babel que usa Expo.
        '\\.ts$': presetExpo.transform['\\.[jt]sx?$'],
      },
      transformIgnorePatterns: ['/node_modules/(?!@electric-sql/pglite/)'],
      // La Edge Function (../supabase/functions) no tiene node_modules: usa los de aquí.
      modulePaths: ['<rootDir>/node_modules'],
    },
  ],
};
