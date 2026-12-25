// El video se comporta como un GIF: solo, en bucle, sin sonido y sin botones.

import { render, screen } from '@testing-library/react-native';

import { VideoEjercicio } from '../VideoEjercicio';

const mockPlayer = { loop: false, muted: false, play: jest.fn() };
const mockVista = jest.fn();
jest.mock('expo-video', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    useVideoPlayer: (_url: string, preparar?: (p: unknown) => void) => {
      preparar?.(mockPlayer);
      return mockPlayer;
    },
    VideoView: (props: unknown) => {
      mockVista(props);
      return <Text>reproductor</Text>;
    },
  };
});

test('reproduce en bucle, silenciado, automático y sin controles', async () => {
  await render(<VideoEjercicio url="https://ejemplo.pe/a.mp4" />);
  expect(screen.getByText('reproductor')).toBeOnTheScreen();
  expect(mockPlayer).toMatchObject({ loop: true, muted: true });
  expect(mockPlayer.play).toHaveBeenCalled();
  expect(mockVista).toHaveBeenLastCalledWith(
    expect.objectContaining({ nativeControls: false, playsInline: true }),
  );
});
