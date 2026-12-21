import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, ViewStyle } from 'react-native';
import { ColorToken, colors, radius, spacing, touch } from '@/theme/tokens';
import { Icon } from './Icon';
import { Text } from './Text';

type Variant = 'primary' | 'secondary' | 'critical' | 'criticalSoft' | 'ghost';
const look: Record<Variant, { bg: string; fg: ColorToken; border?: string }> = {
  primary: { bg: colors.primary, fg: 'onPrimary' },
  secondary: { bg: colors.surface, fg: 'onSurface', border: colors.outlineVariant },
  critical: { bg: colors.critical, fg: 'onCritical' },
  criticalSoft: { bg: colors.criticalContainer, fg: 'onCriticalContainer', border: colors.critical },
  ghost: { bg: 'transparent', fg: 'onInfoContainer' },
};

export interface ButtonProps {
  label: string; onPress?: () => void; variant?: Variant; icon?: string; iconRight?: string;
  loading?: boolean; disabled?: boolean; size?: 'md' | 'lg' | 'xl'; style?: ViewStyle; testID?: string;
}

export function Button({ label, onPress, variant = 'primary', icon, iconRight, loading, disabled, size = 'lg', style, testID }: ButtonProps) {
  const l = look[variant];
  const height = size === 'md' ? touch.min : size === 'lg' ? touch.primary : touch.big;
  const inactive = disabled || loading;
  return (
    <Pressable
      testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      onPress={inactive ? undefined : onPress}
      style={({ pressed }) => [styles.base, { minHeight: height, backgroundColor: l.bg, borderColor: l.border ?? 'transparent', opacity: inactive ? 0.55 : pressed ? 0.92 : 1 }, style]}
    >
      {loading ? <ActivityIndicator color={colors[l.fg]} /> : (
        <View style={styles.row}>
          {icon ? <Icon name={icon} size={20} color={l.fg} /> : null}
          <Text variant="label-lg" color={l.fg}>{label}</Text>
          {iconRight ? <Icon name={iconRight} size={20} color={l.fg} /> : null}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.DEFAULT, borderWidth: 1, paddingHorizontal: spacing.xl, paddingVertical: spacing.md, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
