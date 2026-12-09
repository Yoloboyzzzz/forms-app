import { render, screen } from '@testing-library/react-native';
import { lightColors } from '@/theme/colors';
import { Text } from './Text';
import { Screen } from './Screen';

describe('Screen', () => {
  it('keeps content clear of the notch', () => {
    jest.spyOn(jest.requireMock('react-native-safe-area-context'), 'useSafeAreaInsets').mockReturnValue({ top: 47, bottom: 0, left: 10, right: 12 });
    render(<Screen testID="s"><Text>content</Text></Screen>);
    expect(screen.getByTestId('s-root')).toHaveStyle({ paddingTop: 47, paddingStart: 10, paddingEnd: 12 });
  });

  it('scrolls by default', () => {
    render(<Screen testID="s"><Text>content</Text></Screen>);
    expect(screen.getByTestId('s').props.keyboardShouldPersistTaps).toBe('handled');
    expect(screen.getByText('content')).toBeTruthy();
  });

  it('can be a fixed view with the themed background', () => {
    render(<Screen testID="s" scrollable={false} padding="none">{null}</Screen>);
    expect(screen.getByTestId('s')).toHaveStyle({ flex: 1, backgroundColor: lightColors.background });
  });
});
