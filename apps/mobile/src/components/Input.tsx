import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, TextInputProps, View } from 'react-native';
import { colors, fonts, radius, spacing, touch } from '@/theme/tokens';
import { Icon } from './Icon';
import { Text } from './Text';

export interface InputProps extends Omit<TextInputProps, 'style'> {
  label: string; error?: string; rightLabel?: React.ReactNode; secureToggle?: boolean;
}

export function Input({ label, error, rightLabel, secureToggle, secureTextEntry, ...rest }: InputProps) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const secure = secureToggle ? hidden : secureTextEntry;
  return (
    <View style={{ gap: spacing.xs }}>
      <View style={styles.labelRow}>
        <Text variant="label-md">{label}</Text>
        {rightLabel}
      </View>
      <View style={styles.field}>
        <TextInput
          {...rest} secureTextEntry={secure} accessibilityLabel={label} placeholderTextColor={colors.outline}
          onFocus={(e) => { setFocused(true); rest.onFocus?.(e); }} onBlur={(e) => { setFocused(false); rest.onBlur?.(e); }}
          style={[styles.input, { borderColor: error ? colors.critical : focused ? colors.primary : colors.outlineVariant, paddingRight: secureToggle ? 48 : spacing.md }]}
        />
        {secureToggle ? (
          <Pressable accessibilityRole="button" accessibilityLabel={hidden ? 'Show password' : 'Hide password'} onPress={() => setHidden((h) => !h)} style={styles.toggle} hitSlop={8}>
            <Icon name={hidden ? 'visibility' : 'visibility_off'} size={20} color="onSurfaceVariant" />
          </Pressable>
        ) : null}
      </View>
      {error ? <Text variant="label-sm" color="critical" accessibilityRole="alert">{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  field: { justifyContent: 'center' },
  input: { minHeight: touch.min, paddingLeft: spacing.md, backgroundColor: colors.surface, color: colors.onSurface, borderWidth: 1, borderRadius: radius.DEFAULT, fontFamily: fonts.inter400, fontSize: 14 },
  toggle: { position: 'absolute', right: 8, width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
});
