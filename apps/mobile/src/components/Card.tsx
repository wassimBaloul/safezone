import React from 'react';
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { colors, radius, spacing } from '@/theme/tokens';

export interface CardProps { children: React.ReactNode; onPress?: () => void; radiusSize?: 'md' | 'lg'; style?: StyleProp<ViewStyle>; tone?: 'default' | 'critical' | 'success'; testID?: string; accessibilityLabel?: string }

/** White surface, 1px hairline border, no heavy shadows (design system: tonal layering). */
export function Card({ children, onPress, radiusSize = 'md', style, tone = 'default', testID, accessibilityLabel }: CardProps) {
  const toneStyle = tone === 'critical' ? { backgroundColor: colors.criticalContainer, borderColor: colors.critical } : tone === 'success' ? { backgroundColor: colors.successContainer, borderColor: colors.success } : null;
  const base = [styles.card, { borderRadius: radiusSize === 'md' ? radius.md : radius.lg }, toneStyle, style];
  if (!onPress) return <View testID={testID} style={base}>{children}</View>;
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={({ pressed }) => [base, pressed && { opacity: 0.92 }]}>{children}</Pressable>;
}

const styles = StyleSheet.create({ card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.outlineVariant, padding: spacing.lg } });
