import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { api, ApiError } from '@/api/client';
import type { IncidentListItem, Paged, Severity } from '@/api/types';
import { IncidentCard } from '@/components/IncidentCard';
import { AppHeader, Screen } from '@/components/Screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { Text } from '@/components/Text';
import { useApi } from '@/hooks/useApi';
import { useRealtimeReload } from '@/realtime/RealtimeProvider';
import { FILTERS, filterIncidents } from '@/lib/incidentFilters';
import { colors, radius, spacing } from '@/theme/tokens';

const SEVERITIES: ('ALL' | Severity)[] = ['ALL', 'CRITICAL', 'HIGH', 'LOW'];

export default function AdminIncidents() {
  const router = useRouter();
  const [status, setStatus] = useState<(typeof FILTERS)[number]['key']>('ALL');
  const [sev, setSev] = useState<'ALL' | Severity>('ALL');
  const [refreshing, setRefreshing] = useState(false);
  const list = useApi(() => api.get<Paged<IncidentListItem>>(`/incidents?pageSize=100${sev === 'ALL' ? '' : `&severity=${sev}`}`), [sev]);
  useFocusEffect(useCallback(() => { list.reload(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []));
  useRealtimeReload(list.reload, ['incident.created', 'incident.updated', 'resync']);
  const shown = useMemo(() => filterIncidents(list.data?.items ?? [], status), [list.data, status]);

  const pill = (on: boolean) => [styles.pill, on ? { backgroundColor: colors.primary } : { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.outlineVariant }];
  return (
    <Screen refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await list.reload(); setRefreshing(false); }}
      header={
        <>
          <AppHeader><View><Text variant="headline-md">Incidents</Text><Text variant="label-md" color="onSurfaceVariant">{list.data ? `${list.data.total} total • ${list.data.open} open` : ' '}</Text></View></AppHeader>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters} style={{ flexGrow: 0 }}>
            {SEVERITIES.map((s) => <Pressable key={s} accessibilityRole="button" accessibilityState={{ selected: s === sev }} onPress={() => setSev(s)} style={pill(s === sev)} testID={`sev-${s}`}><Text variant="label-md" color={s === sev ? 'onPrimary' : 'onSurface'}>{s === 'ALL' ? 'All severities' : s}</Text></Pressable>)}
          </ScrollView>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters} style={{ flexGrow: 0 }}>
            {FILTERS.map((f) => <Pressable key={f.key} accessibilityRole="button" accessibilityState={{ selected: f.key === status }} onPress={() => setStatus(f.key)} style={pill(f.key === status)} testID={`status-${f.key}`}><Text variant="label-md" color={f.key === status ? 'onPrimary' : 'onSurface'}>{f.label}</Text></Pressable>)}
          </ScrollView>
        </>
      }>
      {list.loading && !list.data ? <LoadingState />
        : list.error ? <ErrorState message={list.error instanceof ApiError && list.error.isNetwork ? 'You appear to be offline.' : 'Could not load incidents.'} onRetry={list.reload} />
        : shown.length === 0 ? <EmptyState title="No incidents match" message="Try different filters." />
        : shown.map((i) => <IncidentCard key={i.id} item={i} onPress={() => router.push(`/incident/${i.id}`)} />)}
    </Screen>
  );
}
const styles = StyleSheet.create({
  filters: { paddingHorizontal: spacing.page, paddingTop: spacing.sm, gap: spacing.sm },
  pill: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs + 2, borderRadius: radius.full },
});
