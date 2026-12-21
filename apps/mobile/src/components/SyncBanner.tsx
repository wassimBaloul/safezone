import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useQueue } from '@/offline/QueueProvider';
import { colors, radius, spacing } from '@/theme/tokens';
import { Icon } from './Icon';
import { Text } from './Text';

/** Honest sync status: what is still only on this device, and what the server rejected. */
export function SyncBanner() {
  const { items, syncing, syncNow, discard } = useQueue();
  const pending = items.filter((i) => i.state === 'pending');
  const failed = items.filter((i) => i.state === 'failed');
  if (!items.length) return null;
  return (
    <View style={{ gap: spacing.sm }}>
      {pending.length ? (
        <Pressable accessibilityRole="button" onPress={syncNow} style={[styles.box, { backgroundColor: colors.warningContainer, borderColor: colors.warning }]} testID="sync-pending">
          <Icon name={syncing ? 'sync' : 'cloud_off'} size={20} color="onWarningContainer" />
          <View style={{ flex: 1 }}>
            <Text variant="label-lg" color="onWarningContainer">{pending.length} report{pending.length > 1 ? 's' : ''} saved on this device, NOT yet sent</Text>
            <Text variant="label-sm" color="onWarningContainer">{syncing ? 'Sending…' : 'Tap to retry. Sending resumes automatically when you are back online.'}</Text>
          </View>
        </Pressable>
      ) : null}
      {failed.map((f) => (
        <View key={f.key} style={[styles.box, { backgroundColor: colors.criticalContainer, borderColor: colors.critical }]} testID="sync-failed">
          <Icon name="error" size={20} color="onCriticalContainer" />
          <View style={{ flex: 1 }}>
            <Text variant="label-lg" color="onCriticalContainer">Report not accepted: {f.label}</Text>
            <Text variant="label-sm" color="onCriticalContainer">{f.lastError}</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={() => discard(f.key)}><Text variant="label-md" color="onCriticalContainer">Discard</Text></Pressable>
        </View>
      ))}
    </View>
  );
}
const styles = StyleSheet.create({ box: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md } });
