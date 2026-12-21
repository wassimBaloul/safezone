import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api, ApiError } from '@/api/client';
import type { NotificationItem } from '@/api/types';
import { useAuth } from '@/auth/AuthProvider';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Badge';
import { Icon } from '@/components/Icon';
import { AppHeader, Screen } from '@/components/Screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { Text } from '@/components/Text';
import { useNotificationSummary } from '@/hooks/useNotificationSummary';
import { formatWhen } from '@/lib/format';
import { isVisible, usePrefs } from '@/lib/prefs';
import { shortName } from '@/lib/location';
import { lookFor } from '@/lib/notificationLook';
import { colors, radius, spacing } from '@/theme/tokens';

const isEmergency = (t: NotificationItem['type']) => t === 'EMERGENCY_ALERT' || t === 'EMERGENCY_UPDATE';

export default function Alerts() {
  const router = useRouter();
  const { user } = useAuth();
  const { items, unread, error, loading, reload } = useNotificationSummary();
  const { prefs } = usePrefs();
  const [refreshing, setRefreshing] = useState(false);
  const visible = items.filter((n) => isVisible(n.type, prefs));
  const critical = visible.filter((n) => isEmergency(n.type) && !n.readAt).length;

  const open = async (n: NotificationItem) => {
    if (!n.readAt) { api.post(`/notifications/${n.id}/read`).then(reload).catch(() => undefined); }
    if (n.emergencyEventId) router.push(`/emergency/${n.emergencyEventId}`);
    else if (n.incidentId) router.push(`/incident/${n.incidentId}`);
  };

  return (
    <Screen
      refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await reload(); setRefreshing(false); }}
      header={
        <AppHeader>
          <View style={styles.headerRow}>
            <View>
              <Text variant="headline-md">Notifications</Text>
              <Text variant="label-md" color="onSurfaceVariant">{unread} Unread{user?.buildings[0] ? ` • ${shortName(user.buildings[0].name)}` : ''}</Text>
            </View>
            {critical > 0 ? <Chip label={`${critical} Critical`} bg={colors.criticalContainer} fg="onCriticalContainer" /> : null}
          </View>
        </AppHeader>
      }
    >
      {loading && items.length === 0 ? <LoadingState />
        : error && items.length === 0 ? <ErrorState message={error instanceof ApiError && error.isNetwork ? 'You appear to be offline.' : 'Could not load notifications.'} onRetry={reload} />
        : visible.length === 0 ? <EmptyState icon="notifications" title="You're all caught up" message="New alerts and updates will appear here." />
        : visible.map((n) => {
          const l = lookFor(n.type);
          const solid = l.bg === colors.critical;
          return (
            <Card key={n.id} onPress={() => open(n)} testID={`notification-${n.id}`} accessibilityLabel={`${l.label}. ${n.title}`}
              style={{ backgroundColor: l.bg, borderColor: solid ? colors.critical : colors.outlineVariant, gap: spacing.sm, opacity: n.readAt && !solid ? 0.85 : 1 }}>
              {solid ? (
                <>
                  <View style={styles.row}><View style={styles.inline}><Icon name={l.icon} size={16} color="onCritical" /><Text variant="label-sm" color="onCritical">{l.label}</Text></View><Text variant="mono-md" color="onCritical">{new Date(n.createdAt).toTimeString().slice(0, 5)}</Text></View>
                  <Text variant="title-lg" color="onCritical">{n.title === 'CRITICAL ALERT' ? String((n.data as any).categoryLabel ?? n.title).toUpperCase() + (n.data && (n.data as any).zone ? ` — ${String((n.data as any).zone).split(' — ')[0]}` : '') : n.title}</Text>
                  <Text variant="body-md" color="onCritical">{String((n.data as any).breadcrumb ?? n.body).split(' • ').map(shortName).slice(0, 3).join(' • ')}. Tap to view full-screen instructions and acknowledge.</Text>
                </>
              ) : (
                <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}>
                  <View style={styles.iconBox}><Icon name={l.icon} size={20} color={l.fg} /></View>
                  <View style={{ flex: 1, gap: spacing.xs }}>
                    <View style={styles.row}><Text variant="label-sm" color={l.fg}>{l.label}</Text><Text variant="mono-md" color="onSurfaceVariant">{formatWhen(n.createdAt)}</Text></View>
                    <Text variant="title-md">{n.title}</Text>
                    <Text variant="body-md" color="onSurfaceVariant">{n.body}</Text>
                  </View>
                </View>
              )}
            </Card>
          );
        })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  iconBox: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.7)', alignItems: 'center', justifyContent: 'center' },
});
