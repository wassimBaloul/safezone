import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '@/theme/tokens';
import { Button } from './Button';
import { Icon } from './Icon';
import { Text } from './Text';

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return <View style={styles.center} accessibilityRole="progressbar" accessibilityLabel={label}><ActivityIndicator color={colors.primary} /><Text variant="body-md" color="onSurfaceVariant">{label}</Text></View>;
}

export function EmptyState({ icon = 'assignment', title, message }: { icon?: string; title: string; message?: string }) {
  return (
    <View style={styles.center}>
      <View style={styles.iconWrap}><Icon name={icon} size={26} color="onSurfaceVariant" /></View>
      <Text variant="title-md" style={{ textAlign: 'center' }}>{title}</Text>
      {message ? <Text variant="body-md" color="onSurfaceVariant" style={{ textAlign: 'center' }}>{message}</Text> : null}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={styles.center} accessibilityRole="alert">
      <View style={[styles.iconWrap, { backgroundColor: colors.criticalContainer }]}><Icon name="error" size={26} color="critical" /></View>
      <Text variant="title-md" style={{ textAlign: 'center' }}>Something went wrong</Text>
      <Text variant="body-md" color="onSurfaceVariant" style={{ textAlign: 'center' }}>{message}</Text>
      {onRetry ? <Button label="Try again" variant="secondary" size="md" onPress={onRetry} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl },
  iconWrap: { width: 52, height: 52, borderRadius: radius.full, backgroundColor: colors.surfaceContainer, alignItems: 'center', justifyContent: 'center' },
});
