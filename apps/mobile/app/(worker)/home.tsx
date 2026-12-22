import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { api, ApiError } from '@/api/client';
import type { EmergencySummary, IncidentListItem, Paged } from '@/api/types';
import { useAuth } from '@/auth/AuthProvider';
import { CountBadge, Chip } from '@/components/Badge';
import { Card } from '@/components/Card';
import { IncidentCard } from '@/components/IncidentCard';
import { Icon } from '@/components/Icon';
import { AppHeader, Screen } from '@/components/Screen';
import { SyncBanner } from '@/components/SyncBanner';
import { EmptyState, ErrorState } from '@/components/States';
import { Text } from '@/components/Text';
import { useApi } from '@/hooks/useApi';
import { useNotificationSummary } from '@/hooks/useNotificationSummary';
import { useRealtimeReload } from '@/realtime/RealtimeProvider';
import { greeting, initials } from '@/lib/format';
import { shortBreadcrumb } from '@/lib/location';
import { assignedSiteLabel } from '@/lib/site';
import { colors, radius, spacing } from '@/theme/tokens';

export default function WorkerHome() {
  const router = useRouter();
  const { user } = useAuth();
  const mine = useApi(() => api.get<Paged<IncidentListItem>>('/incidents/mine?pageSize=5'));
  const active = useApi(() => api.get<EmergencySummary[]>('/emergencies/active'));
  const notes = useNotificationSummary();
  const [refreshing, setRefreshing] = useState(false);

  const reloadAll = useCallback(async () => { await Promise.all([mine.reload(), active.reload(), notes.reload()]); }, [mine, active, notes]);
  useFocusEffect(useCallback(() => { reloadAll(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []));
  useRealtimeReload(reloadAll);
  const onRefresh = async () => { setRefreshing(true); await reloadAll(); setRefreshing(false); };
  if (!user) return null;

  const openEmergency = active.data?.[0];
  const unreachable = active.error instanceof ApiError && active.error.isNetwork;

  return (
    <Screen
      refreshing={refreshing} onRefresh={onRefresh}
      header={
        <AppHeader>
          <View style={styles.headerRow}>
            <View style={styles.who}>
              <View style={styles.avatar} accessibilityLabel={user.fullName}><Text variant="label-lg">{initials(user.fullName)}</Text></View>
              <View>
                <Text variant="label-md" color="onSurfaceVariant">{greeting()}</Text>
                <Text variant="title-lg">{user.fullName}</Text>
              </View>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Notifications, ${notes.unread} unread`} onPress={() => router.navigate('/(worker)/alerts')} style={styles.bell} testID="bell">
              <Icon name="notifications" size={22} />
              {notes.unread > 0 ? <View style={styles.bellBadge}><CountBadge count={notes.unread} /></View> : null}
            </Pressable>
          </View>
        </AppHeader>
      }
    >
      <SyncBanner />
      <View style={{ gap: spacing.md }}>
        <Card style={styles.siteCard}>
          <View style={styles.siteLeft}>
            <Icon name="location_on" size={20} color="primary" />
            <View style={{ flexShrink: 1 }}>
              <Text variant="label-sm" color="onSurfaceVariant">ASSIGNED SITE</Text>
              <Text variant="label-lg" testID="assigned-site">{assignedSiteLabel(user)}</Text>
            </View>
          </View>
          {unreachable ? <Chip label="Offline" icon="cloud_off" bg={colors.surfaceContainer} fg="onSurfaceVariant" />
            : openEmergency ? <Chip label="Emergency" icon="emergency" bg={colors.criticalContainer} fg="onCriticalContainer" />
            : active.data ? <Chip label="Safe" icon="check_circle" bg={colors.successContainer} fg="onSuccessContainer" /> : null}
        </Card>

        {openEmergency ? (
          <Card tone="critical" onPress={() => router.push(`/emergency/${openEmergency.id}`)} style={styles.emergency} testID="active-emergency-card" accessibilityLabel="Active emergency. Open alert">
            <View style={styles.siteLeft}>
              <View style={styles.emIcon}><Icon name="emergency" size={22} color="onCritical" /></View>
              <View style={{ flexShrink: 1 }}>
                <Text variant="label-sm" color="onCriticalContainer">ACTIVE EMERGENCY</Text>
                <Text variant="title-md" color="onCriticalContainer">{openEmergency.incident.categoryLabel} — {shortBreadcrumb(openEmergency.location.breadcrumb)}</Text>
              </View>
            </View>
            <Icon name="chevron_right" size={20} color="onCriticalContainer" />
          </Card>
        ) : null}
      </View>

      <Pressable accessibilityRole="button" accessibilityLabel="Report Incident" onPress={() => router.push('/report/category')} style={styles.report} testID="report-incident">
        <View style={styles.siteLeft}>
          <View style={styles.reportIcon}><Icon name="report" size={28} color="onCritical" /></View>
          <View style={{ flexShrink: 1 }}>
            <Text variant="headline-md" color="onCritical">Report Incident</Text>
            <Text variant="body-md" color="onCritical">Hazards, injuries, or emergencies</Text>
          </View>
        </View>
        <Icon name="arrow_forward" size={24} color="onCritical" />
      </Pressable>

      <View style={{ gap: spacing.md }}>
        <View style={styles.sectionHead}>
          <Text variant="title-lg">Recent Incident Reports</Text>
          {mine.data ? <Text variant="label-md" color="onInfoContainer">{mine.data.open} Active</Text> : null}
        </View>
        {mine.error ? <ErrorState message={mine.error instanceof ApiError && mine.error.isNetwork ? 'You appear to be offline.' : 'Could not load your reports.'} onRetry={mine.reload} />
          : mine.data && mine.data.items.length === 0 ? <EmptyState title="No reports yet" message="Incidents you report will appear here." />
          : mine.data?.items.map((i) => <IncidentCard key={i.id} item={i} onPress={() => router.push(`/incident/${i.id}`)} />)}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  who: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: { width: 44, height: 44, borderRadius: radius.full, backgroundColor: colors.primaryContainer, borderWidth: 1, borderColor: colors.outlineVariant, alignItems: 'center', justifyContent: 'center' },
  bell: { width: 44, height: 44, borderRadius: radius.full, backgroundColor: colors.surfaceContainer, borderWidth: 1, borderColor: colors.outlineVariant, alignItems: 'center', justifyContent: 'center' },
  bellBadge: { position: 'absolute', top: -4, right: -4 },
  siteCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, paddingVertical: spacing.md },
  siteLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
  emergency: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, paddingVertical: spacing.md },
  emIcon: { width: 40, height: 40, borderRadius: radius.full, backgroundColor: colors.critical, alignItems: 'center', justifyContent: 'center' },
  report: { minHeight: 76, paddingHorizontal: spacing.xl, paddingVertical: spacing.lg, backgroundColor: colors.critical, borderRadius: radius.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  reportIcon: { width: 48, height: 48, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
