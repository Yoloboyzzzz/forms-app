import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import type { Theme } from '@/theme';
import { Button } from './Button';
import { IconButton } from './IconButton';

export type PickerMode = 'date' | 'time' | 'datetime';

interface DateTimePickerButtonProps {
  mode: PickerMode;
  /** Where the picker starts; now when omitted. */
  value?: Date;
  onPick: (date: Date) => void;
  /** Translated description of the button. */
  label: string;
  /** Translated text of the button that closes the picker on iOS. */
  doneLabel: string;
  disabled?: boolean;
  testID?: string;
}

/**
 * Opens the system date/time picker on a device. It renders nothing on the web, where the text input next to it
 * is used. Android has no combined picker, so "datetime" asks for the date and then the time.
 */
export function DateTimePickerButton({ mode, value, onPick, label, doneLabel, disabled = false, testID }: DateTimePickerButtonProps) {
  const styles = useThemedStyles(createStyles);
  const [step, setStep] = useState<'date' | 'time' | undefined>(undefined);
  const [pendingDate, setPendingDate] = useState<Date | undefined>(undefined);

  if (Platform.OS === 'web') {
    return null;
  }

  const isAndroid = Platform.OS === 'android';

  function open(): void {
    setPendingDate(undefined);
    setStep(isAndroid && mode === 'datetime' ? 'date' : mode === 'time' ? 'time' : 'date');
  }

  function handleChange(event: DateTimePickerEvent, selected: Date | undefined): void {
    if (event.type === 'dismissed' || selected === undefined) {
      setStep(undefined);
      return;
    }
    if (!isAndroid) {
      // iOS keeps the picker on screen and reports every change; the "done" button closes it.
      onPick(selected);
      return;
    }
    if (mode === 'datetime' && step === 'date') {
      setPendingDate(selected);
      setStep('time');
      return;
    }
    const base = pendingDate ?? selected;
    const picked = new Date(base);
    if (mode === 'datetime' && pendingDate !== undefined) {
      picked.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
    }
    setStep(undefined);
    onPick(picked);
  }

  const iosMode = mode === 'datetime' ? 'datetime' : mode;

  return (
    <View style={styles.container}>
      <IconButton icon={mode === 'time' ? 'time-outline' : 'calendar-outline'} label={label} onPress={open} disabled={disabled} testID={testID} />
      {step !== undefined && (
        <DateTimePicker
          value={value ?? new Date()}
          mode={isAndroid ? step : iosMode}
          display={isAndroid ? 'default' : 'spinner'}
          is24Hour
          onChange={handleChange}
          testID={testID === undefined ? undefined : `${testID}-picker`}
        />
      )}
      {step !== undefined && !isAndroid && (
        <Button label={doneLabel} variant="ghost" onPress={() => setStep(undefined)} testID={testID === undefined ? undefined : `${testID}-done`} />
      )}
    </View>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: { alignItems: 'flex-start', gap: theme.spacing.sm },
  });
