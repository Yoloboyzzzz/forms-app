import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { DateTimePickerButton } from './DateTimePickerButton';

type PickerProps = { value: Date; mode: string; display: string; onChange: (event: { type: string }, date?: Date) => void };
let mockPicker: PickerProps | undefined;

jest.mock('@react-native-community/datetimepicker', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  return {
    __esModule: true,
    default: (props: PickerProps) => {
      mockPicker = props;
      return createElement('DateTimePicker', props);
    },
  };
});

function setup(mode: 'date' | 'time' | 'datetime' = 'date', value?: Date) {
  const onPick = jest.fn();
  render(<DateTimePickerButton mode={mode} value={value} onPick={onPick} label="Pick" doneLabel="Done" testID="p" />);
  return onPick;
}

const set = (date: Date) => act(() => mockPicker?.onChange({ type: 'set' }, date));

beforeEach(() => {
  mockPicker = undefined;
});

describe('DateTimePickerButton on iOS', () => {
  it('opens a spinner that starts at the given value and reports every change', () => {
    const start = new Date(2026, 11, 1, 9, 0);
    const onPick = setup('datetime', start);
    expect(mockPicker).toBeUndefined();

    fireEvent.press(screen.getByTestId('p'));
    expect(mockPicker).toMatchObject({ value: start, mode: 'datetime', display: 'spinner' });

    set(new Date(2026, 11, 2, 10, 15));
    expect(onPick).toHaveBeenCalledWith(new Date(2026, 11, 2, 10, 15));
  });

  it('closes with the done button', () => {
    setup();
    fireEvent.press(screen.getByTestId('p'));
    fireEvent.press(screen.getByTestId('p-done'));
    expect(screen.queryByTestId('p-picker')).toBeNull();
  });

  it('opens the time spinner for a time', () => {
    setup('time');
    fireEvent.press(screen.getByTestId('p'));
    expect(mockPicker?.mode).toBe('time');
  });

  it('closes when the picker is dismissed', () => {
    setup();
    fireEvent.press(screen.getByTestId('p'));
    act(() => mockPicker?.onChange({ type: 'dismissed' }));
    expect(screen.queryByTestId('p-picker')).toBeNull();
  });
});

describe('DateTimePickerButton on Android', () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'android');
  });
  afterEach(() => jest.restoreAllMocks());

  it('reports a picked date and closes the dialog', () => {
    const onPick = setup('date');
    fireEvent.press(screen.getByTestId('p'));
    expect(mockPicker).toMatchObject({ mode: 'date', display: 'default' });

    set(new Date(2026, 11, 24));

    expect(onPick).toHaveBeenCalledWith(new Date(2026, 11, 24));
    expect(screen.queryByTestId('p-picker')).toBeNull();
    expect(screen.queryByTestId('p-done')).toBeNull();
  });

  it('asks for the date and then the time for a combined value', () => {
    const onPick = setup('datetime');
    fireEvent.press(screen.getByTestId('p'));
    expect(mockPicker?.mode).toBe('date');

    set(new Date(2026, 11, 24, 0, 0));
    expect(onPick).not.toHaveBeenCalled();
    expect(mockPicker?.mode).toBe('time');

    set(new Date(2000, 0, 1, 18, 45));
    expect(onPick).toHaveBeenCalledWith(new Date(2026, 11, 24, 18, 45));
  });

  it('forgets a half-finished date when the dialog is cancelled', () => {
    const onPick = setup('datetime');
    fireEvent.press(screen.getByTestId('p'));
    set(new Date(2026, 11, 24));
    act(() => mockPicker?.onChange({ type: 'dismissed' }));

    fireEvent.press(screen.getByTestId('p'));
    expect(mockPicker?.mode).toBe('date');
    expect(onPick).not.toHaveBeenCalled();
  });

  it('picks a time on its own', () => {
    const onPick = setup('time');
    fireEvent.press(screen.getByTestId('p'));
    set(new Date(2026, 11, 24, 7, 5));
    expect(onPick).toHaveBeenCalledWith(new Date(2026, 11, 24, 7, 5));
  });
});

describe('DateTimePickerButton on the web', () => {
  afterEach(() => jest.restoreAllMocks());

  it('shows nothing; the text input is used instead', () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    setup();
    expect(screen.queryByTestId('p')).toBeNull();
  });
});
