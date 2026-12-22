import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { api, ApiError } from '@/api/client';
import type { EmergencySummary } from '@/api/types';
import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ConfirmModal } from '@/components/ConfirmModal';
import { Icon } from '@/components/Icon';
import { AppHeader, Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/States';
import { Text } from '@/components/Text';
import { useApi } from '@/hooks/useApi';
import { shortBreadcrumb, shortName } from '@/lib/location';
import { DELIVERY_LABEL, Tracking, summarize } from '@/lib/tracking';
import { useRealtimeReload } from '@/realtime/RealtimeProvider';
import { colors, fonts, radius, spacing } from '@/theme/tokens';

interface Detail extends EmergencySummary { tracking?: Tracking }
const hhmm = (iso: string) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const err = (e: unknown) => (e instanceof ApiError ? (e.isNetwork ? 'No connection. Nothing was sent.' : e.status === 409 ? 'This emergency has already been cleared.' : e.message) : 'Something went wrong.');

/** Emergency console (design a06). Read-only for supervisors; managers with the right permissions can update instructions and issue the all-clear. */
export default function EmergencyConsole() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { can } = useAuth();
  const { data, error, loading, reload, setData } = useApi(() => api.get<Detail>(`/emergencies/${id}`), [id]);
  useRealtimeReload(reload, ['emergency.acknowledged', 'emergency.updated', 'emergency.resolved', 'emergency.created', 'notification.new', 'resync']);
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [clearMsg, setClearMsg] = useState('');
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [showPeople, setShowPeople] = useState(false);

  const header = (
    <AppHeader>
      <View style={styles.row}>
        <View style={styles.left}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.back}><Icon name="arrow_back" size={20} /></Pressable>
          <View><Text variant="label-sm" color={data?.state === 'RESOLVED' ? 'successText' : 'critical'}>{data?.state === 'RESOLVED' ? 'CLEARED' : 'LIVE BROADCAST'}</Text><Text variant="headline-md">Emergency Console</Text></View>
        </View>
        {data ? <Text variant="mono-md" color="onSurfaceVariant">{hhmm(data.startedAt)}</Text> : null}
      </View>
    </AppHeader>
  );
  if (loading && !data) return <Screen header={header}><LoadingState /></Screen>;
  if (error || !data) return <Screen header={header}><ErrorState message={error instanceof ApiError && error.status === 404 ? 'Emergency not found or outside your buildings.' : 'Could not load the emergency.'} onRetry={reload} /></Screen>;

  const t = data.tracking; const sum = t ? summarize(t) : null;
  const cleared = data.state === 'RESOLVED';
  const building = shortName(data.location.building);
  const draft = text ?? data.instructions;
  const canUpdate = !cleared && can('emergency:update'); const canClear = !cleared && can('emergency:all_clear');

  const push = async () => {
    setBusy(true); setProblem(null); setNotice(null);
    try { setData(await api.post<Detail>(`/emergencies/${id}/instructions`, { instructions: draft.trim() })); setText(null); setNotice(`Updated instructions queued for ${t?.targeted ?? 'all'} recipients. Push delivery is tracked above.`); }
    catch (e) { setProblem(err(e)); } finally { setBusy(false); }
  };
  const clear = async () => {
    setBusy(true); setDialogError(null);
    try { setData(await api.post<Detail>(`/emergencies/${id}/all-clear`, { message: clearMsg.trim() || undefined })); setConfirm(false); setNotice('All-clear issued.'); }
    catch (e) { setDialogError(err(e)); } finally { setBusy(false); }
  };

  return (
    <Screen header={header} refreshing={false} onRefresh={reload}>
      <Card tone={cleared ? 'success' : 'critical'} style={{ gap: spacing.xs }}>
        <Text variant="label-sm" color={cleared ? 'onSuccessContainer' : 'onCriticalContainer'}>{cleared ? 'EMERGENCY CLEARED' : 'AFFECTED BUILDING TARGETED'}</Text>
        <Text variant="title-lg" color={cleared ? 'onSuccessContainer' : 'onCriticalContainer'} testID="console-title">{data.incident.categoryLabel} — {shortBreadcrumb(data.location.breadcrumb)}</Text>
        <Text variant="body-md" color={cleared ? 'onSuccessContainer' : 'onCriticalContainer'}>{t ? `${t.targeted} people assigned to ${building} are targeted automatically.` : `People assigned to ${building} are targeted automatically.`}</Text>
        <Text variant="mono-md" color={cleared ? 'onSuccessContainer' : 'onCriticalContainer'}>{data.incident.reference} • v{data.version}</Text>
        <Text variant="label-md" color="onInfoContainer" onPress={() => router.push(`/incident/${data.incident.id}`)}>View incident</Text>
      </Card>

      {t && sum ? (
        <View style={{ gap: spacing.md }}>
          <Text variant="title-lg">Delivery & Acknowledgment Status</Text>
          <View style={styles.stats}>
            <Card style={styles.stat} testID="stat-delivery"><Text variant="label-sm" color="onSurfaceVariant">DELIVERED</Text><Text variant="display-lg-mobile" tabular>{t.delivery.delivered}<Text variant="title-md" color="onSurfaceVariant"> / {t.targeted}</Text></Text><Text variant="label-sm" color="onSurfaceVariant">{sum.deliveryLine}</Text></Card>
            <Card style={styles.stat} testID="stat-ack"><Text variant="label-sm" color="onSurfaceVariant">ACKNOWLEDGED</Text><Text variant="display-lg-mobile" tabular>{t.acknowledged}<Text variant="title-md" color="onSurfaceVariant"> / {t.targeted}</Text></Text><Text variant="label-sm" color="onSurfaceVariant">{sum.notAcknowledged} not acknowledged</Text></Card>
          </View>
          <Text variant="label-sm" color="onSurfaceVariant">"Sent" means the push service accepted it, not that the person saw it. Acknowledgment is the reliable signal.</Text>

          {sum.followUp.length ? (
            <Card tone="critical" style={{ gap: spacing.xs }} testID="follow-up">
              <Text variant="title-md" color="onCriticalContainer">Contact by radio / phone ({sum.followUp.length})</Text>
              <Text variant="body-md" color="onCriticalContainer">Unreachable by push and not acknowledged: {sum.followUp.map((p) => `${p.fullName} (${p.employeeCode})`).join(', ')}</Text>
            </Card>
          ) : null}

          <Pressable accessibilityRole="button" onPress={() => setShowPeople((v) => !v)} style={styles.row} testID="toggle-people">
            <Text variant="title-md">People ({t.targeted})</Text><Icon name={showPeople ? 'expand_less' : 'expand_more'} size={22} color="onSurfaceVariant" />
          </Pressable>
          {showPeople ? t.people.map((p) => (
            <Card key={p.userId} style={[styles.row, { paddingVertical: spacing.sm }]} testID={`person-${p.employeeCode}`}>
              <View style={{ flexShrink: 1 }}><Text variant="label-lg">{p.fullName}</Text><Text variant="label-sm" color="onSurfaceVariant">{p.employeeCode} • {DELIVERY_LABEL[p.delivery]}</Text></View>
              <View style={styles.row}><Icon name={p.acknowledgedAt ? 'check_circle' : 'schedule'} size={18} color={p.acknowledgedAt ? 'success' : 'onSurfaceVariant'} /><Text variant="label-sm" tabular>{p.acknowledgedAt ? hhmm(p.acknowledgedAt) : 'Waiting'}</Text></View>
            </Card>
          )) : null}
        </View>
      ) : <Text variant="body-md" color="onSurfaceVariant">Delivery tracking is available to Safety Managers and Administrators.</Text>}

      {canUpdate ? (
        <View style={{ gap: spacing.sm }}>
          <Text variant="title-lg">Send Updated Instructions</Text>
          <TextInput multiline value={draft} onChangeText={setText} accessibilityLabel="Emergency instructions" testID="instructions-input" maxLength={2000} style={styles.textarea} />
          <Button label="Push Updated Instructions" size="lg" variant="secondary" loading={busy && !confirm} disabled={!draft.trim() || draft.trim() === data.instructions} onPress={push} testID="push-instructions" />
        </View>
      ) : null}
      {notice ? <Card tone="success" style={styles.row} testID="notice"><Icon name="verified_user" size={20} color="onSuccessContainer" /><Text variant="label-md" color="onSuccessContainer" style={{ flex: 1 }}>{notice}</Text></Card> : null}
      {problem ? <Card tone="critical" testID="problem"><Text variant="label-md" color="onCriticalContainer" accessibilityRole="alert">{problem}</Text></Card> : null}

      {cleared ? <Card><Text variant="label-sm" color="onSurfaceVariant">ALL-CLEAR MESSAGE</Text><Text variant="body-lg">{data.allClearMessage}</Text></Card> : null}
      {canClear ? <Button label="Issue Authorized All-Clear" variant="critical" size="xl" icon="check_circle" onPress={() => { setDialogError(null); setConfirm(true); }} testID="all-clear" /> : null}

      <ConfirmModal visible={confirm} tone="critical" title="Issue Authorized All-Clear?" confirmLabel="Confirm All-Clear" busy={busy} error={dialogError} onCancel={() => setConfirm(false)} onConfirm={clear} testID="clear-dialog"
        message={`This will notify ${t ? `all ${t.targeted} people` : 'everyone'} targeted by this emergency that it is resolved. Only do this once ${building} is confirmed safe.`}>
        <TextInput value={clearMsg} onChangeText={setClearMsg} placeholder="Message to staff (optional)" placeholderTextColor={colors.outline} style={styles.input} accessibilityLabel="All-clear message" testID="clear-message" />
      </ConfirmModal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  left: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  back: { width: 44, height: 44, borderRadius: radius.full, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.outlineVariant, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', gap: spacing.md },
  stat: { flex: 1, gap: spacing.xs },
  textarea: { minHeight: 110, padding: spacing.md, backgroundColor: colors.surface, color: colors.onSurface, borderWidth: 1, borderColor: colors.outlineVariant, borderRadius: radius.DEFAULT, fontFamily: fonts.inter400, fontSize: 14, textAlignVertical: 'top' },
  input: { minHeight: 48, paddingHorizontal: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.outlineVariant, borderRadius: radius.DEFAULT, fontFamily: fonts.inter400, fontSize: 14, color: colors.onSurface },
});
