import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Vibration, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, ApiError } from '@/api/client';
import type { EmergencySummary } from '@/api/types';
import { homeFor, useAuth } from '@/auth/AuthProvider';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { useApi } from '@/hooks/useApi';
import { useRealtimeReload } from '@/realtime/RealtimeProvider';
import { alertHeadline, alertStage, locationCells, shouldVibrate, STAGES } from '@/lib/emergency';
import { colors, radius, spacing } from '@/theme/tokens';

const hhmm = (iso: string) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

export default function EmergencyAlert() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi(() => api.get<EmergencySummary>(`/emergencies/${id}`), [id]);
  const [busy, setBusy] = useState(false);
  const [ackError, setAckError] = useState<string | null>(null);

  // Realtime signals refresh this screen; a slow poll is the fallback if the socket is down. The database is the source of truth.
  useFocusEffect(useCallback(() => { const t = setInterval(reload, 30_000); return () => clearInterval(t); }, [reload]));

  useRealtimeReload(reload, ['emergency.updated', 'emergency.resolved', 'emergency.created', 'resync']);
  const vibrate = data ? shouldVibrate(data) : false;
  useEffect(() => {
    if (vibrate) Vibration.vibrate([0, 600, 300, 600, 300, 600], true); else Vibration.cancel();
    return () => Vibration.cancel();
  }, [vibrate]);

  const goHome = () => router.replace(user ? homeFor(user.role) : '/login');
  const acknowledge = async () => {
    setBusy(true); setAckError(null);
    try { await api.post(`/emergencies/${id}/ack`); await reload(); }
    catch (e) { setAckError(e instanceof ApiError && e.isNetwork ? 'No connection. Your acknowledgment was NOT sent. Move to the assembly point and try again.' : e instanceof ApiError && e.status === 409 ? 'This emergency has already been cleared.' : 'Could not send your acknowledgment. Try again.'); }
    finally { setBusy(false); }
  };

  if (loading && !data) return <View style={[styles.root, styles.center]}><ActivityIndicator color={colors.onCritical} size="large" /></View>;
  if (error || !data) {
    return (
      <View style={[styles.root, styles.center, { padding: spacing.xl, gap: spacing.lg }]}>
        <Icon name="error" size={40} color="onCritical" />
        <Text variant="headline-md" color="onCritical" style={{ textAlign: 'center' }}>{error instanceof ApiError && error.status === 404 ? 'Alert not found' : 'Could not load the alert'}</Text>
        <Text variant="body-md" color="onCritical" style={{ textAlign: 'center' }}>{error instanceof ApiError && error.isNetwork ? 'No connection. If you are in danger, follow your local emergency procedure.' : 'Please try again.'}</Text>
        <Pressable accessibilityRole="button" onPress={reload} style={styles.footBtn}><Text variant="title-lg" color="critical">Try again</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={goHome} style={styles.footBtn}><Text variant="title-lg">Return to Home</Text></Pressable>
      </View>
    );
  }

  const stage = alertStage(data);
  const cleared = data.state === 'RESOLVED';
  const bg = cleared ? colors.success : colors.critical;
  const canAck = !cleared && !data.acknowledgedByMe && !!user?.permissions.includes('emergency:acknowledge');

  return (
    <View style={[styles.root, { backgroundColor: bg, paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.sm }]}>
      <ScrollView contentContainerStyle={{ padding: spacing.page, gap: spacing.lg }}>
        <View style={{ gap: spacing.md }}>
          <View style={styles.topRow}>
            <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : goHome())} style={styles.back}><Icon name="arrow_back" size={20} /></Pressable>
            <Text variant="mono-md" color="onCritical" testID="alert-time">ALERT TIME: {hhmm(data.startedAt)}</Text>
          </View>
          <View style={styles.stages} accessibilityLabel={`Alert status: ${STAGES[stage]}`}>
            {STAGES.map((s, i) => (
              <View key={s} style={[styles.stage, i === stage ? { backgroundColor: colors.primary } : null]}>
                <Text variant="label-sm" color={i === stage ? 'onPrimary' : 'onSurfaceVariant'}>{s}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={{ alignItems: 'center', gap: spacing.md }}>
          <View style={styles.bigIcon}><Icon name={cleared ? 'check_circle' : 'warning'} size={44} color={cleared ? 'success' : 'critical'} /></View>
          <View style={{ alignItems: 'center', gap: spacing.xs }}>
            <Text variant="label-lg" color="onCritical" style={{ letterSpacing: 1.5 }}>{cleared ? 'ALL CLEAR' : 'CRITICAL ALERT'}</Text>
            <Text variant="display-lg-mobile" color="onCritical" style={{ textAlign: 'center' }} testID="alert-headline">{cleared ? 'EMERGENCY CLEARED' : alertHeadline(data)}</Text>
            <Text variant="mono-md" color="onCritical">{data.incident.reference}</Text>
          </View>
        </View>

        <View style={styles.panel}>
          <Text variant="label-sm" color="onSurfaceVariant">AFFECTED LOCATION</Text>
          <View style={styles.grid}>
            {locationCells(data).map(([k, v]) => (
              <View key={k} style={styles.cell}><Text variant="label-sm" color="onSurfaceVariant">{k}</Text><Text variant="title-md">{v}</Text></View>
            ))}
          </View>
        </View>

        <View style={[styles.panel, { gap: spacing.xs }]}>
          <Text variant="label-sm" color={cleared ? 'successText' : 'critical'}>{cleared ? 'MESSAGE FROM SAFETY' : 'EMERGENCY INSTRUCTIONS'}</Text>
          <Text variant="body-lg" testID="alert-instructions">{cleared ? data.allClearMessage ?? 'It is safe to resume normal activity.' : data.instructions}</Text>
        </View>

        {data.acknowledgedByMe && !cleared ? (
          <View style={styles.ackBanner} testID="ack-banner">
            <Icon name="verified_user" size={22} color="primary" />
            <View style={{ flex: 1 }}>
              <Text variant="title-md">Alert Acknowledged{data.acknowledgedAt ? ` (${hhmm(data.acknowledgedAt)})` : ''}</Text>
              <Text variant="body-md" color="onSurfaceVariant">Incident remains active until Safety issues All-Clear.</Text>
            </View>
          </View>
        ) : null}
        {ackError ? <View style={styles.ackBanner} accessibilityRole="alert" testID="ack-error"><Icon name="error" size={22} color="critical" /><Text variant="body-md" style={{ flex: 1 }}>{ackError}</Text></View> : null}
      </ScrollView>

      <View style={{ paddingHorizontal: spacing.page, gap: spacing.md, paddingTop: spacing.sm }}>
        {canAck ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Acknowledge Alert" onPress={acknowledge} disabled={busy} style={[styles.footBtn, busy && { opacity: 0.6 }]} testID="acknowledge">
            {busy ? <ActivityIndicator color={colors.critical} /> : <><Icon name="check_circle" size={24} color="critical" /><Text variant="title-lg" color="critical">Acknowledge Alert</Text></>}
          </Pressable>
        ) : null}
        {user?.permissions.includes('emergency:view') ? <Pressable accessibilityRole="button" onPress={() => router.push(`/emergency/console/${id}`)} style={styles.footBtn} testID="open-console"><Icon name="campaign" size={24} /><Text variant="title-lg">Open Emergency Console</Text></Pressable> : null}
        <Pressable accessibilityRole="button" onPress={goHome} style={styles.footBtn} testID="return-home"><Icon name="home" size={24} /><Text variant="title-lg">Return to {user?.role === 'WORKER' ? 'Worker ' : ''}Home</Text></Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.critical },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { width: 44, height: 44, borderRadius: radius.full, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.outlineVariant, alignItems: 'center', justifyContent: 'center' },
  stages: { flexDirection: 'row', gap: spacing.xs, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.outlineVariant, borderRadius: radius.md, padding: spacing.xs },
  stage: { flex: 1, paddingVertical: spacing.xs, borderRadius: radius.sm, alignItems: 'center', backgroundColor: colors.surface },
  bigIcon: { width: 80, height: 80, borderRadius: radius.full, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  panel: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  cell: { width: '48.5%', backgroundColor: colors.surfaceContainer, borderRadius: radius.sm, padding: spacing.sm },
  ackBanner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  footBtn: { minHeight: 60, borderRadius: radius.lg, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.xl },
});
