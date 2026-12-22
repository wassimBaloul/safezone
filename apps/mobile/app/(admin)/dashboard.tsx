import React, { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { api, ApiError } from '@/api/client';
import type { EmergencySummary, IncidentListItem, Paged } from '@/api/types';
import { useAuth } from '@/auth/AuthProvider';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { IncidentCard } from '@/components/IncidentCard';
import { AppHeader, Screen } from '@/components/Screen';
import { EmptyState, ErrorState } from '@/components/States';
import { Text } from '@/components/Text';
import { useApi } from '@/hooks/useApi';
import { useRealtimeReload } from '@/realtime/RealtimeProvider';
import { ROLE_LABEL } from '@/lib/format';
import { shortBreadcrumb } from '@/lib/location';
import { colors, radius, spacing } from '@/theme/tokens';

interface Summary { totalIncidents: number; pendingReview: number; highPriorityPending: number; resolved: number; resolvedRatePercent: number; activeEmergencies: number }
interface Detail extends EmergencySummary { tracking?: { targeted: number; acknowledged: number; delivery: { delivered: number; sent: number; pending: number; failed: number; noDevice: number } } }

export function Kpi({ label, value, sub, tone }: { label: string; value: string | number; sub: string; tone?: 'critical' }) {
  return (
    <Card style={[styles.kpi, tone === 'critical' && { borderColor: colors.critical }]} testID={`kpi-${label}`}>
      <Text variant="label-sm" color="onSurfaceVariant">{label}</Text>
      <Text variant="display-lg-mobile" color={tone === 'critical' ? 'critical' : 'onSurface'} tabular>{value}</Text>
      <Text variant="label-sm" color="onSurfaceVariant">{sub}</Text>
    </Card>
  );
}

export default function AdminDashboard() {
  const router = useRouter();
  const { user, can } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const summary = useApi(() => (can('analytics:view') ? api.get<Summary>('/analytics/summary?period=month') : Promise.resolve(null)));
  const recent = useApi(() => api.get<Paged<IncidentListItem>>('/incidents?pageSize=5'));
  const active = useApi(async () => {
    const list = await api.get<EmergencySummary[]>('/emergencies/active');
    return list.length ? await api.get<Detail>(`/emergencies/${list[0].id}`) : null;
  });
  const reloadAll = useCallback(async () => { await Promise.all([summary.reload(), recent.reload(), active.reload()]); }, [summary, recent, active]);
  useFocusEffect(useCallback(() => { reloadAll(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []));
  useRealtimeReload(reloadAll);
  if (!user) return null;
  const s = summary.data; const em = active.data; const t = em?.tracking;

  return (
    <Screen refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await reloadAll(); setRefreshing(false); }}
      header={
        <AppHeader>
          <View style={styles.head}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <View style={styles.logo}><Icon name="shield" size={22} color="onPrimary" /></View>
              <View><Text variant="label-sm" color="onSurfaceVariant">SAFETY COMMAND</Text><Text variant="title-lg">{user.fullName}</Text><Text variant="label-sm" color="onSurfaceVariant">{ROLE_LABEL[user.role]}</Text></View>
            </View>
          </View>
        </AppHeader>
      }>
      {em ? (
        <Card tone="critical" onPress={() => router.push(can('emergency:view') ? `/emergency/console/${em.id}` : `/emergency/${em.id}`)} style={{ gap: spacing.sm }} testID="active-emergency" accessibilityLabel="Active emergency. Open">
          <View style={styles.row}><View style={styles.inline}><Icon name="emergency" size={18} color="onCriticalContainer" /><Text variant="label-sm" color="onCriticalContainer">ACTIVE EMERGENCY • {new Date(em.startedAt).toTimeString().slice(0, 5)}</Text></View><Icon name="arrow_forward" size={20} color="onCriticalContainer" /></View>
          <Text variant="title-lg" color="onCriticalContainer">{em.incident.categoryLabel} — {shortBreadcrumb(em.location.breadcrumb)}</Text>
          {t ? (
            <View style={{ gap: 2 }} testID="tracking">
              <Text variant="label-md" color="onCriticalContainer">Targeted {t.targeted} • Acknowledged {t.acknowledged}</Text>
              <Text variant="label-sm" color="onCriticalContainer">Delivery: {t.delivery.delivered} confirmed, {t.delivery.sent} sent, {t.delivery.pending} pending, {t.delivery.failed + t.delivery.noDevice} unreachable</Text>
            </View>
          ) : null}
        </Card>
      ) : null}

      {summary.error ? <ErrorState message={summary.error instanceof ApiError && summary.error.isNetwork ? 'You appear to be offline.' : 'Could not load the overview.'} onRetry={summary.reload} /> : null}
      {s ? (
        <View style={styles.grid}>
          <Kpi label="TOTAL INCIDENTS" value={s.totalIncidents} sub="Last 30 days" />
          <Kpi label="ACTIVE EMERGENCIES" value={s.activeEmergencies} sub={em ? shortBreadcrumb(em.location.breadcrumb).split(' • ')[0] : 'None'} tone={s.activeEmergencies ? 'critical' : undefined} />
          <Kpi label="PENDING REVIEW" value={s.pendingReview} sub={`${s.highPriorityPending} High-Priority`} />
          <Kpi label="RESOLVED" value={s.resolved} sub={`${s.resolvedRatePercent}% closed`} />
        </View>
      ) : null}

      <View style={{ gap: spacing.md }}>
        <View style={styles.row}><Text variant="title-lg">Recent Activity</Text><Text variant="label-md" color="onInfoContainer" onPress={() => router.navigate('/(admin)/incidents')}>View All</Text></View>
        {recent.error ? <ErrorState message="Could not load incidents." onRetry={recent.reload} />
          : recent.data && recent.data.items.length === 0 ? <EmptyState title="No incidents yet" />
          : recent.data?.items.map((i) => <IncidentCard key={i.id} item={i} onPress={() => router.push(`/incident/${i.id}`)} />)}
      </View>
    </Screen>
  );
}
const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  logo: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  kpi: { width: '47.8%', gap: spacing.xs },
});
