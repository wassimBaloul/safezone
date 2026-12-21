import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { colors, radius, spacing } from '@/theme/tokens';
import { Icon } from './Icon';
import { AppHeader } from './Screen';
import { Text } from './Text';

export function StepHeader({ step, total = 4, title, onBack }: { step: number; total?: number; title: string; onBack?: () => void }) {
  const router = useRouter();
  return (
    <>
      <AppHeader>
        <View style={styles.row}>
          <View style={styles.left}>
            <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} style={styles.back}><Icon name="arrow_back" size={20} /></Pressable>
            <View>
              <Text variant="label-sm" color="onSurfaceVariant">STEP {step} OF {total}</Text>
              <Text variant="headline-md">{title}</Text>
            </View>
          </View>
          <Text variant="mono-md" color="primary">{step}/{total}</Text>
        </View>
      </AppHeader>
      <View style={styles.track}><View style={[styles.fill, { width: `${(step / total) * 100}%` }]} testID="progress" /></View>
    </>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  left: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  back: { width: 44, height: 44, borderRadius: radius.full, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.outlineVariant, alignItems: 'center', justifyContent: 'center' },
  track: { height: 4, backgroundColor: colors.surfaceContainerHigh },
  fill: { height: 4, backgroundColor: colors.primary },
});
