// Preparación común de las pruebas: activa las comprobaciones de
// Testing Library (por ejemplo, toBeOnTheScreen).
import '@testing-library/react-native';

// En las pruebas no hay almacenamiento del teléfono: se usa el falso del paquete.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// En las pruebas las letras se dan por cargadas.
jest.mock('expo-font', () => ({
  ...jest.requireActual('expo-font'),
  useFonts: () => [true, null],
}));
