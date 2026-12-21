import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { api, ApiError } from '@/api/client';
import type { IncidentListItem, IncidentStatus } from '@/api/types';
import { SeverityBadge, STATUS_LABEL } from '@/components/Badge';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { AppHeader, Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/States';
import { Text } from '@/components/Text';
import { useApi } from '@/hooks/useApi';
import { formatWhen } from '@/lib/format';
import { incidentTitle } from '@/lib/location';
import { colors, radius, spacing } from '@/theme/tokens';

interface Detail extends IncidentListItem {
  history: { id: string; previousStatus: IncidentStatus | null; newStatus: IncidentStatus; comment: string | null; createdAt: string }[];
  notes: { id: string; body: string; isCorrectiveAction: boolean; createdAt: string }[];
  attachments: { id: string; kind: string; mimeType: string }[];
  teams: { id: string; name: string }[];
  emergency: { id: string; state: string } | null;
  resolutionDetails: string | null;
}

/** Read-only incident detail for the reporter (no Stitch design exists for this screen; built in the same visual language). */
export default function IncidentDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { data, error, loading, reload } = useApi(() => api.get<Detail>(`/incidents/${id}`), [id]);
  return (
    <Screen header={
      <AppHeader>
        <View style={styles.head}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.back}><Icon name="arrow_back" size={20} /></Pressable>
          <Text variant="headline-md">Incident</Text>
        </View>
      </AppHeader>
    }>
      {loading && !data ? <LoadingState />
        : error || !data ? <ErrorState message={error instanceof ApiError && error.status === 404 ? 'This incident was not found or you do not have access.' : 'Could not load this incident.'} onRetry={reload} />
        : (
          <>
            <Card style={{ gap: spacing.sm }}>
              <View style={styles.row}><Text variant="mono-md" color="onSurfaceVariant">{data.reference}</Text><SeverityBadge severity={data.severity} status={data.status} /></View>
              <Text variant="title-lg">{incidentTitle(data.categoryLabel, data.location.breadcrumb)}</Text>
              <Text variant="body-md" color="onSurfaceVariant">{data.location.breadcrumb}</Text>
              <Text variant="label-sm" color="onSurfaceVariant" tabular>Reported {formatWhen(data.createdAt)}</Text>
              {data.description ? <Text variant="body-lg">{data.description}</Text> : null}
              {data.attachments.length ? <Text variant="label-md" color="onSurfaceVariant">{data.attachments.length} attachment{data.attachments.length > 1 ? 's' : ''}</Text> : null}
            </Card>
            {data.emergency ? (
              <Card tone="critical" onPress={() => router.push(`/emergency/${data.emergency!.id}`)} style={styles.row}>
                <Text variant="title-md" color="onCriticalContainer">Emergency broadcast {data.emergency.state === 'RESOLVED' ? 'cleared' : 'active'}</Text><Icon name="chevron_right" color="onCriticalContainer" />
              </Card>
            ) : null}
            {data.teams.length ? <Card><Text variant="label-sm" color="onSurfaceVariant">ASSIGNED TEAM</Text><Text variant="title-md">{data.teams.map((t) => t.name).join(', ')}</Text></Card> : null}
            {data.resolutionDetails ? <Card tone="success"><Text variant="label-sm" color="onSuccessContainer">RESOLUTION</Text><Text variant="body-md" color="onSuccessContainer">{data.resolutionDetails}</Text></Card> : null}
            <Card style={{ gap: spacing.md }}>
              <Text variant="title-md">Progress</Text>
              {data.history.map((h) => (
                <View key={h.id} style={{ gap: 2 }}>
                  <Text variant="label-md">{formatWhen(h.createdAt)} — {STATUS_LABEL[h.newStatus]}</Text>
                  {h.comment ? <Text variant="body-md" color="onSurfaceVariant">{h.comment}</Text> : null}
                </View>
              ))}
            </Card>
          </>
        )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  back: { width: 44, height: 44, borderRadius: radius.full, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.outlineVariant, alignItems: 'center', justifyContent: 'center' },
});
