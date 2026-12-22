import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { api, ApiError } from '@/api/client';
import type { IncidentListItem, IncidentStatus, Paged } from '@/api/types';
import { useAuth } from '@/auth/AuthProvider';
import { Icon } from '@/components/Icon';
import { IncidentCard } from '@/components/IncidentCard';
import { AppHeader, Screen } from '@/components/Screen';
import { SyncBanner } from '@/components/SyncBanner';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { Text } from '@/components/Text';
import { useApi } from '@/hooks/useApi';
import { useRealtimeReload } from '@/realtime/RealtimeProvider';
import { FILTERS, filterIncidents } from '@/lib/incidentFilters';
import { colors, radius, spacing } from '@/theme/tokens';

export default function MyReports() {
  const router = useRouter();
  const { user } = useAuth();
  const [filter, setFilter] = useState<'ALL' | IncidentStatus>('ALL');
  const [refreshing, setRefreshing] = useState(false);
  const list = useApi(() => api.get<Paged<IncidentListItem>>('/incidents/mine?pageSize=100'));
  useFocusEffect(useCallback(() => { list.reload(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []));
  useRealtimeReload(list.reload, ['incident.updated', 'notification.new', 'resync']);
  const shown = useMemo(() => filterIncidents(list.data?.items ?? [], filter), [list.data, filter]);

  return (
    <Screen
      refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await list.reload(); setRefreshing(false); }}
      header={
        <>
          <AppHeader>
            <View style={styles.headerRow}>
              <View>
                <Text variant="headline-md">My Reports</Text>
                <Text variant="label-md" color="onSurfaceVariant">{user?.fullName} • {user?.employeeCode}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="New report" onPress={() => router.push('/report/category')} style={styles.new} testID="new-report">
                <Icon name="add" size={18} color="onCritical" /><Text variant="label-md" color="onCritical">New</Text>
              </Pressable>
            </View>
          </AppHeader>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters} style={{ flexGrow: 0 }}>
            {FILTERS.map((f) => {
              const on = f.key === filter;
              const n = f.key === 'ALL' ? list.data?.items.length : undefined;
              return (
                <Pressable key={f.key} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setFilter(f.key)} testID={`filter-${f.key}`}
                  style={[styles.pill, on ? { backgroundColor: colors.primary } : { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.outlineVariant }]}>
                  <Text variant="label-md" color={on ? 'onPrimary' : 'onSurface'}>{f.label}{n !== undefined ? ` (${n})` : ''}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </>
      }
    >
      <SyncBanner />
      {list.loading && !list.data ? <LoadingState />
        : list.error ? <ErrorState message={list.error instanceof ApiError && list.error.isNetwork ? 'You appear to be offline.' : 'Could not load your reports.'} onRetry={list.reload} />
        : shown.length === 0 ? <EmptyState title={filter === 'ALL' ? 'No reports yet' : 'Nothing here'} message={filter === 'ALL' ? 'Tap New to report an incident.' : 'No reports with this status.'} />
        : shown.map((i) => <IncidentCard key={i.id} item={i} onPress={() => router.push(`/incident/${i.id}`)} />)}
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  new: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, backgroundColor: colors.critical, borderRadius: radius.DEFAULT, minHeight: 40 },
  filters: { paddingHorizontal: spacing.page, paddingTop: spacing.md, gap: spacing.sm },
  pill: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs + 2, borderRadius: radius.full },
});
