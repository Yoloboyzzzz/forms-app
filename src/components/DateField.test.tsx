import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { testIdFor } from '@/constants/testIds';
import { makeQuestion } from '@/testUtils/factories';
import type { DateQuestion, TimeQuestion } from '@/types/models';
import { DateField } from './DateField';
import { TimeField } from './TimeField';

type PickerProps = { onChange: (event: { type: string }, date?: Date) => void };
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

const dateQuestion = makeQuestion('d', { questionType: 'date', settings: { includeYear: true, includeTime: false } }) as DateQuestion;
const timeQuestion = makeQuestion('t', { questionType: 'time', settings: {} }) as TimeQuestion;

beforeEach(() => {
  mockPicker = undefined;
  jest.replaceProperty(Platform, 'OS', 'android');
});
afterEach(() => jest.restoreAllMocks());

describe('DateField picker', () => {
  it('turns a picked date into the stored answer', () => {
    const onChange = jest.fn();
    render(<DateField question={dateQuestion} value={undefined} onChange={onChange} />);
    fireEvent.press(screen.getByTestId(testIdFor.questionPicker('d')));
    act(() => mockPicker?.onChange({ type: 'set' }, new Date(2026, 11, 24)));
    expect(onChange).toHaveBeenCalledWith('2026-12-24');
    expect(screen.getByTestId(testIdFor.questionInput('d')).props.value).toBe('2026-12-24');
  });
});

describe('TimeField picker', () => {
  it('turns a picked time into the stored answer', () => {
    const onChange = jest.fn();
    render(<TimeField question={timeQuestion} value={undefined} onChange={onChange} />);
    fireEvent.press(screen.getByTestId(testIdFor.questionPicker('t')));
    act(() => mockPicker?.onChange({ type: 'set' }, new Date(2026, 11, 24, 7, 5)));
    expect(onChange).toHaveBeenCalledWith('07:05');
  });

  it('has no picker for a duration', () => {
    const duration = makeQuestion('t', { questionType: 'time', settings: { isDuration: true } }) as TimeQuestion;
    render(<TimeField question={duration} value={undefined} onChange={jest.fn()} />);
    expect(screen.queryByTestId(testIdFor.questionPicker('t'))).toBeNull();
  });
});
