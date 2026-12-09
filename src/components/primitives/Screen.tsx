import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import type { Theme } from '@/theme';

interface ScreenProps {
  children: React.ReactNode;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  scrollable?: boolean;
  testID?: string;
}

export function Screen({ children, padding = 'md', scrollable = true, testID }: ScreenProps) {
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  // Content stays clear of the notch and rounded corners; the tab bar and the keyboard handle the bottom.
  const safeArea = { paddingTop: insets.top, paddingStart: insets.left, paddingEnd: insets.right };

  return (
    <KeyboardAvoidingView
      style={[styles.root, safeArea]}
      testID={testID === undefined ? undefined : `${testID}-root`}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {scrollable ? (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.content, styles[padding]]}
          keyboardShouldPersistTaps="handled"
          testID={testID}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.container, styles[padding]]} testID={testID}>
          {children}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.colors.background },
    scroll: { flex: 1, backgroundColor: theme.colors.background },
    container: { flex: 1, backgroundColor: theme.colors.background },
    content: { flexGrow: 1 },
    none: { padding: theme.spacing.none },
    sm: { padding: theme.spacing.sm },
    md: { padding: theme.spacing.md },
    lg: { padding: theme.spacing.lg },
  });
